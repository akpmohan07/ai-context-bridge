#!/usr/bin/env node
// "Worth it?" companion (#39) — the imperative shell around src/worth-it/score.js.
// Fetches a video's metadata, comments and captions (yt-dlp), crowd data
// (SponsorBlock, DeArrow), asks `claude -p` for an anchored rating, combines it
// into a 0-100 score and keeps it in ~/.worth-it/scores.json. Each video is
// scored once; every later lookup reads the store.
//
//   worth-it score <url|id>... [--force]   score (or show the stored score)
//   worth-it show <url|id>                  print the stored record as JSON
//   worth-it list                           stored scores, best first
//   worth-it batch [--limit 20] [--days 3]  score new long-form videos from the
//                                           feeds in ~/.worth-it/feeds.opml
import { spawn } from 'node:child_process';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PROMPT_VERSION, parseVideoId, pickCaptionUrl, buildTranscript, selectComments,
  crowdSummary, buildPrompt, parseRating, combineScore, formatTime,
} from '../../src/worth-it/score.js';
import { feedUrlsFromOpml, parseFeed, pickBatch, skipReason } from '../../src/worth-it/feeds.js';

const HOME = process.env.WORTH_IT_HOME || join(homedir(), '.worth-it');
const STORE = join(HOME, 'scores.json');
const HERE = dirname(fileURLToPath(import.meta.url));
const MODEL = process.env.WORTH_IT_MODEL || 'sonnet';
const log = (...a) => console.error('[worth-it]', ...a);

// ── store ────────────────────────────────────────────────────────────────
export async function loadStore() {
  try { return JSON.parse(await readFile(STORE, 'utf8')); } catch { return { version: 1, videos: {} }; }
}
// Write-then-rename so a reader (the badge helper) never sees half a file.
async function saveRecord(id, record) {
  await mkdir(HOME, { recursive: true });
  const store = await loadStore();
  store.videos[id] = record;
  const tmp = `${STORE}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(store, null, 1));
  await rename(tmp, STORE);
}

// ── processes and fetches ────────────────────────────────────────────────
function run(cmd, args, { input, timeoutMs = 300_000, cwd, env } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, env: env ? { ...process.env, ...env } : process.env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => { p.kill('SIGTERM'); reject(new Error(`${cmd} timed out`)); }, timeoutMs);
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { err += d; });
    p.on('error', e => { clearTimeout(timer); reject(e); });
    p.on('close', code => {
      clearTimeout(timer);
      code === 0 ? resolve(out) : reject(new Error(`${cmd} exited ${code}: ${err.trim().split('\n').slice(-3).join(' | ')}`));
    });
    p.stdin.end(input ?? '');
  });
}

async function fetchJson(url, { tries = 1, timeoutMs = 20_000 } = {}) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'worth-it/1' }, signal: AbortSignal.timeout(timeoutMs) });
      if (r.ok) return await r.json();
      if (r.status !== 429) return null;
    } catch { /* retry */ }
    await new Promise(res => setTimeout(res, 5000 * (i + 1)));
  }
  return null;
}

async function videoInfo(id) {
  const json = await run('yt-dlp', [
    '-J', '--skip-download', '--no-warnings', '--write-comments',
    '--extractor-args', 'youtube:max_comments=120,all,0,0;comment_sort=top',
    `https://www.youtube.com/watch?v=${id}`,
  ], { timeoutMs: 180_000 });
  return JSON.parse(json);
}

async function profileText() {
  for (const p of [join(HOME, 'profile.md'), join(HERE, 'profile.example.md')]) {
    try { return (await readFile(p, 'utf8')).split('\n').filter(l => !/^Copy this to/.test(l)).join('\n'); } catch { /* next */ }
  }
  return '';
}

// ── score one video ──────────────────────────────────────────────────────
export async function scoreVideo(id, { force = false, minMinutes = 0 } = {}) {
  const store = await loadStore();
  const have = store.videos[id];
  if (have && !have.error && !force) return { ...have, cached: true };

  const started = Date.now();
  const info = await videoInfo(id);
  const skip = minMinutes ? skipReason(info, minMinutes) : null;
  if (skip) {
    const rec = { id, title: info.title, channel: info.channel, duration: info.duration, skipped: skip, scoredAt: new Date().toISOString() };
    await saveRecord(id, rec);
    return rec;
  }
  const captionUrl = pickCaptionUrl(info);
  const transcript = captionUrl ? buildTranscript(await fetchJson(captionUrl, { tries: 4 })) : '';
  const base = {
    id, title: info.title, channel: info.channel, duration: info.duration,
    uploadDate: info.upload_date, promptVersion: PROMPT_VERSION, scoredAt: new Date().toISOString(),
  };
  if (!transcript) {
    const rec = { ...base, error: 'no transcript' };
    await saveRecord(id, rec);
    return rec;
  }

  const [segments, branding] = await Promise.all([
    fetchJson(`https://sponsor.ajay.app/api/skipSegments?videoID=${id}&categories=${encodeURIComponent(JSON.stringify(['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'preview', 'filler']))}`),
    fetchJson(`https://sponsor.ajay.app/api/branding?videoID=${id}`),
  ]);
  const prompt = buildPrompt({
    info, transcript,
    comments: selectComments(info.comments, 60),
    crowd: crowdSummary({ info, segments, branding }),
    profile: await profileText(),
  });

  await mkdir(HOME, { recursive: true });
  // No tools: the transcript and comments are untrusted text. Run from the
  // store folder so no project instructions are pulled into the prompt.
  const raw = JSON.parse(await run('claude', ['-p', '--model', MODEL, '--output-format', 'json', '--tools', ''], {
    input: prompt, cwd: HOME,
    // One prompt per video is never reused, so writing it to the prompt
    // cache only adds cost (the 1-hour cache bills input at twice the rate).
    env: { DISABLE_PROMPT_CACHING: '1' },
  }));
  try {
    const rating = parseRating(raw.result);
    const scored = combineScore(rating, info.duration);
    const rec = {
      ...base, ...scored,
      reason: rating.reason, headline: rating.headline, fit: rating.fit, audience: rating.audience,
      worthMinutes: rating.worthMinutes, comments: rating.comments,
      costUsd: raw.total_cost_usd, seconds: Math.round((Date.now() - started) / 1000), model: MODEL,
    };
    await saveRecord(id, rec);
    return rec;
  } catch (e) {
    const rec = { ...base, error: `bad rating: ${e.message}`, rawResult: String(raw.result).slice(0, 2000) };
    await saveRecord(id, rec);
    return rec;
  }
}

export function line(r) {
  if (r.skipped) return `  ·  ${r.id}  ${r.title ?? ''}  (skipped: ${r.skipped})`;
  if (r.error) return `  —  ${r.id}  ${r.title ?? ''}  (${r.error})`;
  const p = r.parts;
  return `${String(r.score).padStart(3)}  ${r.verdict.padEnd(5)}  ${r.title}  [${formatTime(r.duration)}]\n` +
    `      ${r.reason}\n` +
    `      narrative ${p.narrative} · density ${p.density} · promise ${p.promise} · crowd ${p.crowd ?? '—'}${r.fanAudience ? ' (fans, half weight)' : ''}` +
    (r.cached ? '  (stored)' : `  · ${r.seconds}s, $${(r.costUsd ?? 0).toFixed(2)}`);
}

// ── nightly batch ────────────────────────────────────────────────────────
async function batch({ limit = 20, days = 3, opml = join(HOME, 'feeds.opml') } = {}) {
  let xml;
  try { xml = await readFile(opml, 'utf8'); } catch {
    throw new Error(`no feed list at ${opml}: export OPML from Inoreader (Preferences → Import/Export) and save it there`);
  }
  const urls = feedUrlsFromOpml(xml);
  const videos = [];
  for (let i = 0; i < urls.length; i += 8) {
    const chunk = await Promise.all(urls.slice(i, i + 8).map(async u => {
      try {
        const r = await fetch(u, { signal: AbortSignal.timeout(20_000) });
        return r.ok ? parseFeed(await r.text()) : [];
      } catch { return []; }
    }));
    videos.push(...chunk.flat());
  }
  const todo = pickBatch(videos, await loadStore(), { days, limit });
  log(`${urls.length} feeds, ${videos.length} videos, ${todo.length} to score`);
  let scored = 0;
  for (const v of todo) {
    try {
      const r = await scoreVideo(v.id, { minMinutes: 10 });
      if (r.score != null) scored++;
      console.log(line(r));
    } catch (e) { log(`${v.id} failed: ${e.message}`); }
  }
  log(`done: ${scored} scored`);
}

// ── CLI ──────────────────────────────────────────────────────────────────
async function main(argv) {
  const [cmd, ...rest] = argv;
  const force = rest.includes('--force');
  const ids = cmd === 'batch' ? [] : rest.filter(a => !a.startsWith('--')).map(a => [a, parseVideoId(a)]);
  for (const [arg, id] of ids) if (!id) throw new Error(`not a YouTube video: ${arg}`);

  if (cmd === 'score' && ids.length) {
    for (const [, id] of ids) {
      log(`scoring ${id}…`);
      try { console.log(line(await scoreVideo(id, { force }))); } catch (e) { log(`${id} failed: ${e.message}`); process.exitCode = 1; }
    }
  } else if (cmd === 'show' && ids.length === 1) {
    console.log(JSON.stringify((await loadStore()).videos[ids[0][1]] ?? null, null, 2));
  } else if (cmd === 'batch') {
    const opt = (name, d) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? Number(rest[i + 1]) : d; };
    await batch({ limit: opt('limit', 20), days: opt('days', 3) });
  } else if (cmd === 'list') {
    const all = Object.values((await loadStore()).videos).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    for (const r of all) console.log(line(r));
  } else {
    console.error('usage: worth-it score <url|id>... [--force] | show <url|id> | list | batch [--limit N] [--days D]');
    process.exitCode = 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(e => { log(e.message); process.exitCode = 1; });
}
