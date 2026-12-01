// "Worth it?" nightly batch (#39) — the functional core: which feeds to read
// and which of their videos to score. The companion does the fetching.

// OPML (an Inoreader export) → YouTube feed URLs. Channel feeds are switched to
// their long-form-only uploads playlist (UC… → UULF…), the same swap the
// Inoreader subscriptions use, so Shorts never reach the scorer.
export function feedUrlsFromOpml(xml) {
  const urls = [...String(xml ?? '').matchAll(/xmlUrl="([^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&'));
  const out = urls
    .filter(u => /youtube\.com\/feeds\/videos\.xml/.test(u))
    .map(u => u.replace(/channel_id=UC([\w-]{22})/, 'playlist_id=UULF$1'));
  return [...new Set(out)];
}

// A YouTube Atom feed → its videos.
export function parseFeed(xml) {
  return [...String(xml ?? '').matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    id: e.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1],
    title: decode(e.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''),
    channel: decode(e.match(/<author>\s*<name>([^<]*)<\/name>/)?.[1] ?? ''),
    published: e.match(/<published>([^<]+)<\/published>/)?.[1] ?? null,
  })).filter(v => v.id);
}

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// Tonight's work: videos from the last `days`, not already in the store
// (scored, skipped or failed for good), newest first, at most `limit`.
export function pickBatch(videos, store, { now = Date.now(), days = 3, limit = 20 } = {}) {
  const since = now - days * 86_400_000;
  const seen = new Set();
  return videos
    .filter(v => {
      if (seen.has(v.id)) return false;
      seen.add(v.id);
      const t = Date.parse(v.published);
      return Number.isFinite(t) && t >= since && !store?.videos?.[v.id];
    })
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published))
    .slice(0, limit);
}

// Before spending a model call: skip what isn't a finished long-form video.
export function skipReason(info, minMinutes = 10) {
  if (info?.live_status === 'is_upcoming' || info?.live_status === 'is_live') return 'live or upcoming';
  if ((info?.duration ?? 0) < minMinutes * 60) return `shorter than ${minMinutes} min`;
  return null;
}
