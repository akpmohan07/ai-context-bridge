// SPDX-License-Identifier: AGPL-3.0-or-later
// Contains code ported from asbplayer (AGPL-3.0); see README, License.
// Pure helpers for the Netflix side of the Second Viewer link: no DOM, no chrome.*, so they
// are unit-tested directly (test/netflix-data.test.js).

/** The Netflix id in a /watch/<id> path, or null. */
export function watchIdFromPath(pathname) {
  const m = /^\/watch\/(\d+)/.exec(pathname || '');
  return m ? m[1] : null;
}

const isCC = (t) => /^closedcaptions$/i.test(t.rawTrackType || '');
const isEnglish = (t) => /^en\b/i.test(t.bcp47 || '');

/**
 * The subtitle track to read from the player's getTimedTextTrackList(), in this order:
 * English [CC] (it has sound cues and speaker names), then English, then the first usable
 * track. "Off", forced-narrative (foreign lines only) and image-based tracks are skipped,
 * as asbplayer does. Returns the player's track object, or null.
 */
export function chooseTextTrack(tracks) {
  const usable = (tracks || []).filter(
    (t) => t && t.bcp47 && t.trackId && !t.isNoneTrack && !t.isForcedNarrative && !t.isImageBased,
  );
  return usable.find((t) => isEnglish(t) && isCC(t)) || usable.find(isEnglish) || usable[0] || null;
}

/** { label, language, cc } describing a player track, for the server's prompt header. */
export function trackInfo(track) {
  if (!track) return null;
  const cc = isCC(track);
  return { label: `${track.displayName || track.bcp47}${cc ? ' [CC]' : ''}`, language: track.bcp47, cc };
}

/**
 * Title details from Netflix's metadata object (getVideoMetadataByVideoId(id).getCurrentVideo()).
 * Every getter is optional: Netflix renames things, and a missing one just leaves a field empty.
 */
export function describeVideo(id, video) {
  if (!video) return null;
  const call = (name) => {
    try {
      return typeof video[name] === 'function' ? video[name]() : undefined;
    } catch {
      return undefined;
    }
  };
  const title = call('getTitle');
  if (typeof title !== 'string' || !title) return null;
  const episodic = call('isEpisodic') === true;
  const d = { id: String(id), kind: episodic ? 'episode' : 'movie', title, year: call('getYear') ?? call('getReleaseYear') ?? null };
  const synopsis = call('getSynopsis');
  if (typeof synopsis === 'string') d.synopsis = synopsis;
  if (episodic) {
    const season = call('getSeason');
    d.season = season?._season?.seq ?? season?.seq ?? null;
    d.episode = call('getEpisodeNumber') ?? null;
    d.episodeTitle = call('getEpisodeTitle') || null;
  }
  return d;
}

/** "Show · S1:E5 Episode" for an episode, "Title" for a film. */
export function displayTitle(d) {
  if (!d) return null;
  if (d.kind !== 'episode') return d.title;
  const num =
    d.season != null && d.episode != null ? `S${d.season}:E${d.episode}` : d.episode != null ? `E${d.episode}` : '';
  return [d.title, [num, d.episodeTitle].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
}

/**
 * Subtitle download URLs by track id, found by walking a player session's state for objects
 * shaped { type: 'timedtext', trackId, urls: [{ url }] }. Matching on shape, not on minified
 * property paths, survives Netflix releases.
 *
 * Ported from asbplayer (https://github.com/asbplayer/asbplayer),
 * extension/src/entrypoints/netflix-page.ts, timedTextUrls(). AGPL-3.0.
 */
export function findTimedTextUrls(root, maxDepth = 20) {
  const urls = new Map();
  if (!root) return urls;
  const seen = new WeakSet();
  const stack = [{ node: root, depth: 0 }];
  while (stack.length > 0) {
    const { node, depth } = stack.pop();
    if (node === null || typeof node !== 'object' || depth > maxDepth || seen.has(node)) continue;
    seen.add(node);
    if (node instanceof ArrayBuffer || ArrayBuffer.isView(node)) continue;
    try {
      if (
        node.type === 'timedtext' &&
        typeof node.trackId === 'string' &&
        Array.isArray(node.urls) &&
        node.urls.length > 0 &&
        typeof node.urls[0]?.url === 'string' &&
        !urls.has(node.trackId)
      ) {
        urls.set(node.trackId, node.urls[0].url);
      }
    } catch {
      // properties that throw on access
    }
    const values = Array.isArray(node) ? node : Object.keys(node).map((k) => {
      try {
        return node[k];
      } catch {
        return null;
      }
    });
    for (const value of values) {
      if (value !== null && typeof value === 'object') stack.push({ node: value, depth: depth + 1 });
    }
  }
  return urls;
}
