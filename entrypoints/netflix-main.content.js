// SPDX-License-Identifier: AGPL-3.0-or-later
// Contains code ported from asbplayer (AGPL-3.0); see README, License.
import {
  chooseTextTrack,
  trackInfo,
  describeVideo,
  displayTitle,
  findTimedTextUrls,
  watchIdFromPath,
} from '../src/second-viewer/netflix-data.js';

// Second Viewer link, Netflix page side (personal branch, not in the store build).
// Runs in Netflix's own JS world because the player API and its state live there. Sends
// nothing anywhere by itself: it answers the isolated content script (netflix.content.js)
// through DOM events when Second Viewer asks.
//
// The approach is asbplayer's (https://github.com/asbplayer/asbplayer,
// extension/src/entrypoints/netflix-page.ts, AGPL-3.0): the player API for time, pause,
// play and seek; subtitle URLs read from the live player state; titles from Netflix's
// metadata API; and, when the wanted track has no URL yet, switching Netflix's subtitles
// to it for a moment so the player fetches one. No JSON.parse/stringify hooks, so it also
// works in tabs that were open before the extension loaded.
export default defineContentScript({
  matches: ['https://www.netflix.com/*'],
  world: 'MAIN',
  runAt: 'document_idle',
  main() {
    if (window.__svNetflix) return; // injected again into a tab that already has it
    window.__svNetflix = true;

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const appState = () => window.netflix?.appContext?.state?.playerApp;
    const videoPlayerApi = () => appState()?.getAPI?.()?.videoPlayer;

    function sessionId() {
      const ids = videoPlayerApi()?.getAllPlayerSessionIds?.() || [];
      // the 'watch-…' session is the main player; others are previews and trailers
      return ids.filter((s) => String(s).startsWith('watch')).pop() || ids[ids.length - 1] || null;
    }

    function player() {
      const id = sessionId();
      return id ? videoPlayerApi()?.getVideoPlayerBySessionId?.(id) : null;
    }

    function movieId() {
      const id = player()?.getMovieId?.();
      return id != null ? String(id) : watchIdFromPath(location.pathname);
    }

    function timedTextUrls() {
      const id = sessionId();
      const root = id && appState()?.getState?.()?.videoPlayer?.cadmiumPlayerRepository?.playersById?.[id];
      return findTimedTextUrls(root);
    }

    function titleDetails(id) {
      return describeVideo(id, appState()?.getAPI?.()?.getVideoMetadataByVideoId?.(id)?.getCurrentVideo?.());
    }

    function status() {
      const p = player();
      const id = movieId();
      if (!p || !id || !watchIdFromPath(location.pathname)) return { videoId: null };
      const d = titleDetails(id);
      return {
        site: 'netflix',
        videoId: id,
        time: (p.getCurrentTime?.() || 0) / 1000,
        duration: (p.getDuration?.() || 0) / 1000,
        playing: !!p.isPlaying?.(),
        title: displayTitle(d) || 'Netflix',
        visible: document.visibilityState === 'visible',
      };
    }

    // The chosen track's URL, switching Netflix's subtitles to it for a moment if the player
    // hasn't loaded it yet (asbplayer's fetchDataForLanguage), then switching back.
    async function urlFor(p, track) {
      let url = timedTextUrls().get(track.trackId);
      if (url) return url;
      const previous = p.getTimedTextTrack?.();
      try {
        await p.setTimedTextTrack(track);
        for (let i = 0; i < 10 && !url; i++) {
          await sleep(1000);
          url = timedTextUrls().get(track.trackId);
        }
      } finally {
        if (previous) await p.setTimedTextTrack(previous);
      }
      return url || null;
    }

    async function context() {
      const p = player();
      const id = movieId();
      if (!p || !id) return { error: 'nothing playing on this Netflix tab' };
      const d = titleDetails(id) || {};
      const track = chooseTextTrack(p.getTimedTextTrackList?.());
      const ctx = {
        videoId: id,
        ...d,
        display: displayTitle(d.title ? d : null),
        length: (p.getDuration?.() || 0) / 1000 || null,
        track: trackInfo(track),
        ttml: null,
        error: null,
      };
      if (!track) return { ...ctx, error: 'no text subtitles for this title' };
      const url = await urlFor(p, track);
      if (!url) return { ...ctx, error: `Netflix did not load the ${ctx.track.label} subtitles` };
      const res = await fetch(url);
      const body = res.ok ? await res.text() : '';
      if (!/<tt[\s>]/.test(body)) return { ...ctx, error: `subtitle file came back empty (${res.status})` };
      // Netflix moves to the next episode in place: never hand over another episode's subtitles.
      if (movieId() !== id) return { error: 'the episode changed while its subtitles were loading' };
      return { ...ctx, ttml: body };
    }

    const handlers = {
      status: async () => status(),
      pause: async () => {
        player()?.pause();
        return status();
      },
      play: async () => {
        player()?.play();
        return status();
      },
      // Setting video.currentTime directly makes Netflix's player error out; its seek doesn't.
      seek: async ({ t } = {}) => {
        const p = player();
        if (p && Number.isFinite(t)) await p.seek(Math.max(0, t) * 1000);
        return status();
      },
      context: () => context(),
    };

    document.addEventListener('sv-nf-call', (e) => {
      let call;
      try {
        call = JSON.parse(e.detail || '{}');
      } catch {
        return;
      }
      const { req, method, params } = call;
      const handler = handlers[method];
      Promise.resolve()
        .then(() => (handler ? handler(params) : Promise.reject(new Error(`unknown method ${method}`))))
        .then(
          (result) => ({ req, result }),
          (err) => ({ req, error: String(err?.message || err) }),
        )
        .then((reply) => document.dispatchEvent(new CustomEvent('sv-nf-reply', { detail: JSON.stringify(reply) })));
    });
  },
});
