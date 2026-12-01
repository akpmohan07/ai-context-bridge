// Background side of the Second Viewer link: one WebSocket to the Second Viewer server on
// this Mac. The server sends {id, method, params}; we answer {id, result} or {id, error}.
// The socket stays quiet except for a ping every 20 s (that ping is what keeps an MV3
// service worker alive), and closes itself when no YouTube or Netflix tab is open.

const SERVER = 'ws://127.0.0.1:8781';
const PLAYER_TABS = { url: ['https://www.youtube.com/*', 'https://www.netflix.com/*'] };

// The two scripts per site: page world (player API, captions) and isolated (message relay).
const SCRIPTS = {
  youtube: ['content-scripts/youtube-main.js', 'content-scripts/youtube.js'],
  netflix: ['content-scripts/netflix-main.js', 'content-scripts/netflix.js'],
};
const siteOf = (url) => (/^https:\/\/www\.netflix\.com\//.test(url || '') ? 'netflix' : 'youtube');

let ws = null;
let pinger = null;
// For the background's status report (acbStatus()).
let linkState = 'idle'; // idle | connecting | connected | not running
let lastCommand = null;

export async function secondViewerState() {
  const tabs = (await chrome.tabs.query(PLAYER_TABS)).length;
  return { state: linkState, tabs, server: SERVER, lastCommand };
}

// Content scripts only reach pages loaded after the extension was installed or reloaded.
// A player tab that was already open has none, so put them in on first contact.
async function injectScripts(tabId) {
  const tab = await chrome.tabs.get(tabId);
  const [main, relay] = SCRIPTS[siteOf(tab.url)];
  await chrome.scripting.executeScript({ target: { tabId }, files: [main], world: 'MAIN' });
  await chrome.scripting.executeScript({ target: { tabId }, files: [relay] });
}

async function askTab(tabId, method, params) {
  try {
    return await chrome.tabs.sendMessage(tabId, { sv: method, params });
  } catch (e) {
    if (!/Receiving end does not exist|Could not establish connection/i.test(String(e?.message))) throw e;
    await injectScripts(tabId);
    return chrome.tabs.sendMessage(tabId, { sv: method, params });
  }
}

function sendToTab(tabId, method, timeoutMs, params) {
  return Promise.race([
    askTab(tabId, method, params).then((r) => {
      if (!r) throw new Error('no answer from the tab (reload it?)');
      if (r.error) throw new Error(r.error);
      return r.result;
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${method} timed out`)), timeoutMs)),
  ]);
}

async function listTabs() {
  const tabs = await chrome.tabs.query(PLAYER_TABS);
  const out = [];
  await Promise.all(
    tabs.map(async (tab) => {
      try {
        const s = await sendToTab(tab.id, 'status', 2500);
        if (s?.videoId) out.push({ tabId: tab.id, site: siteOf(tab.url), ...s, front: tab.active && s.visible });
      } catch {
        // tab without our content script (opened before install) or busy
      }
    }),
  );
  return out;
}

const TIMEOUTS = { status: 2000, pause: 2000, play: 2000, seek: 2000, frame: 4000, context: 25000 };

async function handle(msg) {
  const { id, method, params = {} } = msg;
  if (id === undefined) return;
  let reply;
  const quiet = method === 'list' || method === 'status'; // polled often; log the rest
  try {
    const result = method === 'list' ? await listTabs() : await sendToTab(params.tabId, method, TIMEOUTS[method] ?? 3000, params);
    reply = { id, result };
    if (!quiet) {
      lastCommand = `${method} ok`;
      console.log('[ACB] Second Viewer: %s on tab %s ok', method, params.tabId);
    }
  } catch (e) {
    reply = { id, error: String(e?.message || e) };
    lastCommand = `${method} failed`;
    console.warn('[ACB] Second Viewer: %s on tab %s failed: %s', method, params.tabId, reply.error);
  }
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(reply));
}

function connect() {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  const socket = new WebSocket(SERVER);
  ws = socket;
  linkState = 'connecting';
  let opened = false;
  socket.onopen = () => {
    opened = true;
    linkState = 'connected';
    console.log('[ACB] Second Viewer: connected to the app at %s', SERVER);
    clearInterval(pinger);
    pinger = setInterval(async () => {
      if ((await chrome.tabs.query(PLAYER_TABS)).length === 0) {
        socket.close(); // nothing to watch: let the worker sleep
        return;
      }
      if (socket.readyState === WebSocket.OPEN) socket.send('{"type":"ping"}');
    }, 20_000);
  };
  socket.onmessage = (e) => handle(JSON.parse(e.data));
  socket.onclose = () => {
    if (ws === socket) ws = null;
    clearInterval(pinger);
    linkState = opened ? 'idle' : 'not running';
    console.log(opened
      ? '[ACB] Second Viewer: disconnected from the app at %s'
      : '[ACB] Second Viewer: app not running (nothing on %s); will look again on the next YouTube/Netflix page load', SERVER);
  };
  socket.onerror = () => {}; // server not running; the next hello from a player tab retries
}

export function startSecondViewerLink() {
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.svHello) connect();
  });
  chrome.tabs.query(PLAYER_TABS).then((tabs) => tabs.length && connect());
}
