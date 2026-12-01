// "Worth it?" score (#39, design on #35) — the functional core.
//
// The model rates a few anchored parts of a video (narrative, promise kept,
// minutes of real content, comment stances); this module turns its inputs
// into a prompt and its answer into one number, so the same evidence always
// gives the same score and the weights can be tuned in one place. No I/O here:
// the companion CLI (companion/worth-it/) fetches, calls `claude -p` and stores.

export const PROMPT_VERSION = 5;
export const WATCH_AT = 50;

// Weights of the four parts. Crowd gets less (or none) when the comments
// can't be trusted — see crowdPart().
export const WEIGHTS = { narrative: 0.35, density: 0.25, promise: 0.15, crowd: 0.25 };

// Fewer specific comments than this → the crowd part is unknown, not zero.
export const MIN_SPECIFIC_COMMENTS = 5;

export const STANCES = ['praise', 'takeaway', 'correction', 'question', 'disappointment', 'off_topic'];

const ID_RE = /^[A-Za-z0-9_-]{11}$/;

// A bare ID, or any youtube.com / youtu.be / shorts / embed URL → the 11-char ID.
export function parseVideoId(input) {
  const s = String(input ?? '').trim();
  if (ID_RE.test(s)) return s;
  let url;
  try { url = new URL(s); } catch { return null; }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?]+)/)?.[1] || null;
  }
  return id && ID_RE.test(id) ? id : null;
}

export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

// YouTube json3 captions → "[m:ss] text" lines, one per `bucket` seconds, so
// the model can cite timestamps without reading every cue.
export function buildTranscript(json3, bucket = 30) {
  const lines = [];
  let cur = null;
  let buf = [];
  for (const ev of json3?.events ?? []) {
    const text = (ev.segs ?? []).map(s => s.utf8 ?? '').join('').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const b = Math.floor((ev.tStartMs ?? 0) / 1000 / bucket);
    if (cur !== null && b !== cur) { lines.push(`[${formatTime(cur * bucket)}] ${buf.join(' ')}`); buf = []; }
    cur = b;
    buf.push(text);
  }
  if (buf.length) lines.push(`[${formatTime(cur * bucket)}] ${buf.join(' ')}`);
  return lines.join('\n');
}

// Which caption track to read: a human-made English track first, then the
// auto-generated original, then auto English. Returns its json3 URL or null.
export function pickCaptionUrl(info) {
  const subs = info?.subtitles ?? {};
  const auto = info?.automatic_captions ?? {};
  const lang = (info?.language || 'en').split('-')[0];
  const tracks = [subs.en, subs['en-US'], subs['en-GB'], subs[lang], auto[`${lang}-orig`], auto['en-orig'], auto.en, auto[lang]];
  for (const t of tracks) {
    const url = t?.find(f => f.ext === 'json3')?.url;
    if (url) return url;
  }
  return null;
}

// Top-level comments, most-liked first, tagged when they're the creator's own
// or pinned (self-promotion the prompt is told to ignore), trimmed to `max`.
export function selectComments(comments, max = 60, chars = 300) {
  return (comments ?? [])
    .filter(c => (c.parent ?? 'root') === 'root')
    .sort((a, b) => (b.like_count ?? 0) - (a.like_count ?? 0))
    .slice(0, max)
    .map(c => {
      const tags = (c.author_is_uploader ? ' [CREATOR]' : '') + (c.is_pinned ? ' [PINNED]' : '');
      const text = String(c.text ?? '').replace(/\s+/g, ' ').trim().slice(0, chars);
      return `- (${c.like_count ?? 0} likes)${tags} ${text}`;
    })
    .join('\n');
}

// What earlier viewers did, as prompt lines. Missing data is said out loud so
// the model reads it as "unknown", not "good".
export function crowdSummary({ info, segments, branding }) {
  const lines = [];
  const views = info?.view_count ?? 0;
  const likes = info?.like_count ?? 0;
  lines.push(`Views ${views}, likes ${likes} (${views ? ((100 * likes) / views).toFixed(2) : '0.00'}% of views)`);

  const segs = Array.isArray(segments) ? segments : [];
  if (segs.length) {
    const marked = segs.reduce((sum, s) => sum + Math.max(0, s.segment[1] - s.segment[0]), 0);
    lines.push('SponsorBlock (viewer-marked): ' + segs.map(s => `${s.category} ${formatTime(s.segment[0])}-${formatTime(s.segment[1])}`).join('; '));
    lines.push(`SponsorBlock total: ${(marked / 60).toFixed(1)} min of ${Math.round((info?.duration ?? 0) / 60)} min`);
  } else lines.push('SponsorBlock: nothing submitted');

  const title = branding?.titles?.find(t => !t.original)?.title;
  lines.push(`DeArrow (viewer-rewritten title): ${title || 'none submitted'}`);

  const heat = info?.heatmap ?? [];
  if (heat.length) {
    const peaks = [...heat].sort((a, b) => b.value - a.value).slice(0, 5).sort((a, b) => a.start_time - b.start_time);
    lines.push('Most Replayed peaks: ' + peaks.map(p => `${formatTime(p.start_time)} (${p.value.toFixed(2)})`).join(', '));
  } else lines.push('Most Replayed: not available');
  return lines.join('\n');
}

const RUBRIC = `You are "Worth it?", a pre-watch judge. The viewer decides from their feed whether to spend time on this video; if they start it they watch ALL of it. Judge the CONTENT, not the title or thumbnail. Do not output a final score — rate the parts below; code combines them.

Rate against these anchors:

narrative (0-100): does the video build one line of thought?
  90-100 one argument built step by step to a payoff the viewer can retell
  60-80  mostly connected, some tangents or repetition
  30-50  a list hung loosely on one premise; parts could be reordered without loss
  0-20   rapid unconnected topic jumps, hype, no through-line
  Test: if the main sections could be shuffled and the video would still work, it is a list — at most 50.

promise_kept (0-100): title/thumbnail promise vs what is delivered
  100 fully delivered with explanation and evidence
  50  partly delivered, or a key part of the promise is thin or missing
  0   bait: the promise is not delivered

worth_minutes: minutes of real content — ideas that are explained (a mechanism, evidence or a worked example), not just named or asserted. Exclude hooks, intros, ads, self-promotion, recaps, repetition, filler, tangents, anecdotes that don't serve the argument, and claims or predictions given without support.

comments: count the comments below by stance. Like counts measure audience size, not value; ignore [CREATOR]/[PINNED] self-promotion.
  praise (generic), takeaway (states something learned), correction (pushback, fact-check), question (confusion), disappointment ("clickbait", "waste", "skip to"), off_topic (fans, jokes, unrelated)`;

export function buildPrompt({ info, transcript, comments, crowd, profile }) {
  const chapters = (info?.chapters ?? []).map(c => `${formatTime(c.start_time)} ${c.title}`).join('; ');
  return `${RUBRIC}

Viewer profile (judge relevance and level for this person):
${(profile || 'No profile given.').trim()}

Rate personal fit separately from video quality. If no viewer profile is given, set fit to null.
fit (0-100): how closely this video's useful content matches the viewer's interests and current level
  90-100 directly advances a stated goal at the right level
  60-80 relevant and mostly at the right level
  30-50 only a weak connection, or noticeably too basic/advanced
  0-20 unrelated to the profile, or unusable at the viewer's level

Return ONLY this JSON:
{"narrative": <0-100>, "promise_kept": <0-100>, "worth_minutes": <number>, "fit": <0-100 or null>,
 "comments": {"praise": 0, "takeaway": 0, "correction": 0, "question": 0, "disappointment": 0, "off_topic": 0},
 "audience": "<who is commenting, a few words>",
 "headline": "<max 12 words: the useful payoff for this viewer>",
 "reason": "<max 90 chars: the main reason to watch or skip>"}

=== DETAILS
Title: ${info?.title ?? ''}
Channel: ${info?.channel ?? ''}
Length: ${formatTime(info?.duration ?? 0)}
Chapters: ${chapters || 'none'}
Description:
${String(info?.description ?? '').slice(0, 2000)}

=== CROWD
${crowd}

=== COMMENTS
${comments || 'none'}

=== TRANSCRIPT
${transcript}`;
}

const clamp = (n, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : Number.NaN);

// The model's text → a validated rating. Throws on anything unusable so the
// caller stores an error instead of a made-up score.
export function parseRating(text) {
  const m = String(text ?? '').match(/\{[\s\S]*\}/);
  if (!m) throw new Error('no JSON in model output');
  const j = JSON.parse(m[0]);
  const narrative = num(j.narrative);
  const promise = num(j.promise_kept);
  const worthMinutes = num(j.worth_minutes);
  if ([narrative, promise, worthMinutes].some(Number.isNaN)) throw new Error('rating is missing narrative, promise_kept or worth_minutes');
  const comments = Object.fromEntries(STANCES.map(k => [k, Math.max(0, Math.round(num(j.comments?.[k]) || 0))]));
  return {
    narrative: clamp(narrative),
    promise: clamp(promise),
    worthMinutes: Math.max(0, worthMinutes),
    fit: Number.isFinite(j.fit) ? clamp(j.fit) : null,
    comments,
    audience: String(j.audience ?? ''),
    headline: String(j.headline ?? ''),
    reason: String(j.reason ?? ''),
  };
}

// Comments → crowd part (0-100) and how much to trust it. Specific comments
// (takeaways vs corrections + disappointment) count; generic praise doesn't.
// A comment section that is mostly praise is a fan audience, which never
// corrects anything, so its crowd part gets half weight.
export function crowdPart(c) {
  const specific = c.takeaway + c.correction + c.disappointment;
  if (specific < MIN_SPECIFIC_COMMENTS) return { value: null, trust: 0 };
  const balance = (c.takeaway - c.correction - c.disappointment) / specific; // -1..1
  const value = Math.round(((balance + 1) / 2) * 100);
  const fans = c.praise > 2 * specific;
  return { value, trust: fans ? 0.5 : 1, fans };
}

// Rating + video length → the Worth-it score. Parts the evidence can't speak
// to (no crowd) drop out and the rest are re-weighted, so a small channel isn't
// punished for having no comments.
export function combineScore(rating, durationSec, weights = WEIGHTS) {
  const minutes = Math.max(1, durationSec / 60);
  const crowd = crowdPart(rating.comments);
  const parts = {
    narrative: rating.narrative,
    density: clamp(Math.round((rating.worthMinutes / minutes) * 100)),
    promise: rating.promise,
    crowd: crowd.value,
  };
  const w = { ...weights, crowd: weights.crowd * crowd.trust };
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  const score = Math.round(Object.keys(w).reduce((sum, k) => sum + (parts[k] ?? 0) * w[k], 0) / total);
  return {
    score,
    verdict: score >= WATCH_AT ? 'Watch' : 'Skip',
    parts,
    weights: Object.fromEntries(Object.entries(w).map(([k, v]) => [k, +(v / total).toFixed(3)])),
    fanAudience: !!crowd.fans,
  };
}
