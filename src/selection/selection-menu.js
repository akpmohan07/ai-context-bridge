// Right-click selected text on any page → open it in an AI, or copy it (#23).
// Runs in the background worker. No access to the page is needed up front:
// the click itself grants the tab for that moment (activeTab).
import { Destinations } from '../ai-platforms/registry.js';

const PARENT = 'acb-selection';
const COPY = 'acb-selection:copy';
const destinationId = (id) => `${PARENT}:${id}`;

// The page's address without its query or fragment, which can hold private
// tokens. null for pages with no web address.
function pageAddress(url) {
    try {
        const { protocol, origin, pathname } = new URL(url);
        return /^https?:$/.test(protocol) ? origin + pathname : null;
    } catch { return null; }
}

export function selectionMessage({ text, title, url }) {
    const from = [title, pageAddress(url)].filter(Boolean).join('\n');
    return `Here's some text I selected on a web page that I'd like to discuss.\n\n${from ? `From: ${from}\n\n` : ''}Selected text:\n---\n${text.trim()}\n---`;
}

// Rebuilt each time, so an update can't leave old items behind.
export async function createSelectionMenu() {
    await chrome.contextMenus.removeAll();
    const add = (item) => chrome.contextMenus.create({ contexts: ['selection'], ...item }, () => {
        if (chrome.runtime.lastError) console.warn('[ACB] selection menu:', chrome.runtime.lastError.message);
    });
    add({ id: PARENT, title: 'Open selection in AI' });
    for (const { id, label } of Destinations) add({ id: destinationId(id), parentId: PARENT, title: label });
    add({ id: COPY, parentId: PARENT, title: 'Copy for AI' });
}

// Both run inside the page.
const readSelection = () => {
    const field = document.activeElement;
    const inField = field?.matches?.('textarea, input') && field.value?.slice(field.selectionStart, field.selectionEnd);
    return inField || String(getSelection());
};
const writeClipboard = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* http page or no focus */ }
    const onCopy = (e) => { e.preventDefault(); e.stopImmediatePropagation(); e.clipboardData.setData('text/plain', text); };
    document.addEventListener('copy', onCopy, { capture: true, once: true });
    const copied = document.execCommand('copy');
    document.removeEventListener('copy', onCopy, { capture: true });
    return copied;
};

async function runInPage(tab, frameId, func, args = []) {
    try {
        const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [frameId] }, func, args });
        return res?.result;
    } catch { return undefined; } // browser pages, the web store, PDFs, some frames
}

export async function handleSelectionClick(info, tab) {
    if (info.parentMenuItemId !== PARENT) return;
    // The browser's own copy of the selection flattens line breaks; prefer the page's.
    const text = (await runInPage(tab, info.frameId ?? 0, readSelection)) || info.selectionText;
    if (!text?.trim()) return;
    const message = selectionMessage({ text, title: tab?.title, url: tab?.url ?? info.pageUrl });

    if (info.menuItemId === COPY) {
        const copied = await runInPage(tab, 0, writeClipboard, [message]);
        console.log('[ACB] selection: %s', copied ? `copied, ${message.length} chars` : "couldn't copy on this page");
        return;
    }
    const destination = Destinations.find(({ id }) => destinationId(id) === info.menuItemId);
    await destination?.platform.openFromBackground(message, tab);
}
