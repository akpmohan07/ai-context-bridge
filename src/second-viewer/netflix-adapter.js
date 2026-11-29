// The Netflix player adapter for Second Viewer (isolated content script, personal branch).
// Netflix's player lives in the page's own JS world, so each request goes to
// netflix-main.content.js through DOM events and its answer comes back the same way.
//   status | pause | play | seek | context      (no frame: Netflix video is DRM-protected)

const TIMEOUT_MS = 20000;
const METHODS = new Set(['status', 'pause', 'play', 'seek', 'context']);

function callPage(method, params) {
  return new Promise((resolve, reject) => {
    const req = Math.random().toString(36).slice(2);
    const done = () => {
      clearTimeout(timer);
      document.removeEventListener('sv-nf-reply', onReply);
    };
    const timer = setTimeout(() => {
      done();
      reject(new Error(`the Netflix page did not answer ${method} (reload the tab?)`));
    }, TIMEOUT_MS);
    function onReply(e) {
      let msg;
      try {
        msg = JSON.parse(e.detail || '{}');
      } catch {
        return;
      }
      if (msg.req !== req) return;
      done();
      if (msg.error) reject(new Error(msg.error));
      else resolve(msg.result);
    }
    document.addEventListener('sv-nf-reply', onReply);
    document.dispatchEvent(new CustomEvent('sv-nf-call', { detail: JSON.stringify({ req, method, params }) }));
  });
}

export function netflixAdapter() {
  if (globalThis.__svAdapter) return; // injected again into a tab that already has it
  globalThis.__svAdapter = true;
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !METHODS.has(msg.sv)) return undefined;
    callPage(msg.sv, msg.params).then(
      (result) => sendResponse({ result }),
      (err) => sendResponse({ error: String(err?.message || err) }),
    );
    return true; // async response
  });

  // Wake the background worker so it (re)opens the link to Second Viewer. Local to the browser.
  const hello = () => chrome.runtime.sendMessage({ svHello: true }).catch(() => {});
  hello();
  setInterval(hello, 20_000);
}
