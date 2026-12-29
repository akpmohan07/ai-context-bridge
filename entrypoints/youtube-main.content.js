import { videoContext } from '../src/second-viewer/youtube-captions.js';
import { fetchComments } from '../src/content-sources/youtube-comments.js';

async function innerTubeNext(body) {
  const res = await fetch('/youtubei/v1/next?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ context: window.ytcfg.get('INNERTUBE_CONTEXT'), ...body }),
  });
  if (!res.ok) throw new Error(`comments: HTTP ${res.status}`);
  return res.json();
}

// Second Viewer link, page side. Runs in YouTube's own JS world so it can read the player's
// caption tracks. The isolated content script (youtube.content.js) asks through DOM events;
// strings are used for the event detail because they cross worlds cleanly.
export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  world: 'MAIN',
  runAt: 'document_idle',
  main() {
    if (window.__svMain) return; // injected again into a tab that already has it
    window.__svMain = true;
    document.addEventListener('sv-get-context', (e) => {
      const { req } = JSON.parse(e.detail || '{}');
      videoContext()
        .catch((err) => ({ error: String(err?.message || err) }))
        .then((result) => {
          document.dispatchEvent(new CustomEvent('sv-context', { detail: JSON.stringify({ req, result }) }));
        });
    });
    // Comments for "Open in AI" (#44). Separate, so the Second Viewer never waits for them.
    document.addEventListener('acb-get-comments', (e) => {
      const { req, videoId } = JSON.parse(e.detail || '{}');
      fetchComments(videoId, innerTubeNext)
        .catch((err) => ({ error: String(err?.message || err) }))
        .then((result) => {
          document.dispatchEvent(new CustomEvent('acb-comments', { detail: JSON.stringify({ req, result }) }));
        });
    });
  },
});
