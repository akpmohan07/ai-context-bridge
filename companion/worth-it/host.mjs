// "Worth it?" native messaging host (#39). The browser starts it on demand;
// it answers score lookups from ~/.worth-it/scores.json and can launch the CLI
// for an on-demand score. Scoring and network access stay in the CLI.
//
// Protocol (Chrome/Firefox native messaging): each message is a 32-bit
// little-endian length followed by that many bytes of UTF-8 JSON, both ways.
//   → {action: 'ping'}                      ← {ok: true}
//   → {action: 'scores', ids: ['…', …]}     ← {scores: {id: record, …}}
//   → {action: 'score', id: '…', force: false} ← {started: true}
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = process.env.WORTH_IT_HOME || join(homedir(), '.worth-it');
const STORE = join(HOME, 'scores.json');
const COMPANION = dirname(fileURLToPath(import.meta.url));
// Browsers start native hosts with a minimal PATH. Restore the usual user and
// Homebrew locations so the detached scorer can find `claude` and `yt-dlp`.
const TOOL_PATH = [join(homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', dirname(process.execPath), process.env.PATH]
  .filter(Boolean).join(':');
const MAX_IDS = 500;

function send(obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  const head = Buffer.alloc(4);
  head.writeUInt32LE(body.length, 0);
  process.stdout.write(Buffer.concat([head, body]));
}

async function handle(msg) {
  if (msg?.action === 'ping') return { ok: true };
  if (msg?.action === 'score' && /^[A-Za-z0-9_-]{11}$/.test(msg.id ?? '')) {
    const args = [join(COMPANION, 'worth-it.mjs'), 'score', msg.id];
    if (msg.force) args.push('--force');
    const child = spawn(process.execPath, args, {
      cwd: homedir(), detached: true, stdio: 'ignore',
      env: { ...process.env, PATH: TOOL_PATH, WORTH_IT_HOME: HOME },
    });
    child.once('error', (error) => console.error('[worth-it host] score launch failed:', error.message));
    child.unref();
    return { started: true, id: msg.id };
  }
  if (msg?.action === 'scores' && Array.isArray(msg.ids)) {
    let videos = {};
    try { videos = JSON.parse(await readFile(STORE, 'utf8')).videos ?? {}; } catch { /* no store yet */ }
    const scores = {};
    for (const id of msg.ids.slice(0, MAX_IDS)) {
      const r = videos[id];
      // Only what a badge needs.
      if (r) scores[id] = {
        score: r.score, verdict: r.verdict, reason: r.reason, headline: r.headline,
        fit: r.fit, parts: r.parts, audience: r.audience, fanAudience: r.fanAudience,
        scoredAt: r.scoredAt, promptVersion: r.promptVersion,
        error: r.error, skipped: r.skipped,
      };
    }
    return { scores };
  }
  return { error: 'unknown action' };
}

// Replies go out in order, and the process only exits once every message
// that arrived before the browser closed stdin has been answered.
let buf = Buffer.alloc(0);
let queue = Promise.resolve();
process.stdin.on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  while (buf.length >= 4) {
    const len = buf.readUInt32LE(0);
    if (buf.length < 4 + len) break;
    const raw = buf.subarray(4, 4 + len).toString('utf8');
    buf = buf.subarray(4 + len);
    queue = queue.then(async () => {
      let reply;
      try { reply = await handle(JSON.parse(raw)); } catch (e) { reply = { error: e.message }; }
      send(reply);
    });
  }
});
process.stdin.on('end', () => queue.then(() => process.exit(0)));
