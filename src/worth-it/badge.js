// "Worth it?" badges (#39) — the functional core of the Inoreader content
// script: find which YouTube video an element shows, and what its badge says.

export const NATIVE_HOST = 'com.akpmohan.worth_it';
export const INOREADER_ORIGINS = ['https://www.inoreader.com/*', 'https://inoreader.com/*'];

// Thumbnail URL (i.ytimg.com/vi/<id>/…), watch URL (?v=<id>), youtu.be/<id>,
// /shorts/<id> or /embed/<id> — also when Inoreader's image proxy has URL-
// encoded it into another URL.
const ID_IN = /(?:ytimg\.com\/vi(?:_webp)?\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#"'\s]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/;

// Inoreader's image proxy hides the thumbnail URL as base64:
// inoreader.com/camo/<sig>,q80,600x450,pf,b64/<base64 of https://i.ytimg.com/vi/…>
const CAMO_B64 = /[,/]b64\/([A-Za-z0-9+/_-]+=*)/;

function fromBase64(b64) {
  try { return atob(b64.replace(/-/g, '+').replace(/_/g, '/')); } catch { return ''; }
}

export function videoIdFrom(text) {
  if (!text) return null;
  let s = String(text);
  const camo = s.match(CAMO_B64);
  if (camo) s += ' ' + fromBase64(camo[1]);
  for (let i = 0; i < 2; i++) {
    const m = s.match(ID_IN);
    if (m) return m[1];
    try { s = decodeURIComponent(s); } catch { return null; }
  }
  return null;
}

// A stored record → what the badge shows, or null for "no badge" (not scored
// yet, skipped, or failed: a wrong-looking number is worse than none).
export function badgeView(rec) {
  if (!rec || rec.error || rec.skipped || typeof rec.score !== 'number') return null;
  const watch = rec.verdict === 'Watch';
  return {
    text: String(rec.score),
    tone: watch ? 'watch' : 'skip',
    title: `Worth it? ${rec.score}/100 · ${watch ? 'Watch' : 'Skip'}${rec.reason ? ` — ${rec.reason}` : ''}`,
  };
}
