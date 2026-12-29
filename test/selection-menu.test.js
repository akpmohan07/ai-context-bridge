import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createSelectionMenu, handleSelectionClick, selectionMessage } from '../src/selection/selection-menu.js';
import { fakeChrome } from './helpers/fake-chrome.js';

const tab = { id: 7, index: 2, title: 'A page', url: 'https://example.com/a?token=secret#x' };
let pageResult; // what a script run in the page returns; an Error throws
let chrome;

beforeEach(() => {
  chrome = fakeChrome();
  pageResult = 'line one\nline two';
  chrome.tabs.create = vi.fn(async () => ({}));
  chrome.contextMenus = { removeAll: vi.fn(async () => {}), create: vi.fn() };
  chrome.scripting = { executeScript: vi.fn(async () => {
    if (pageResult instanceof Error) throw pageResult;
    return [{ result: pageResult }];
  }) };
  vi.stubGlobal('chrome', chrome);
});
afterEach(() => vi.unstubAllGlobals());

const click = (item, extra = {}) =>
  handleSelectionClick({ parentMenuItemId: 'acb-selection', menuItemId: `acb-selection:${item}`, selectionText: 'line one line two', frameId: 0, ...extra }, tab);
const handoffs = () => Object.entries(chrome.storage.local.data).filter(([k]) => k.startsWith('handoff:'));

describe('selectionMessage', () => {
  it('names the page but drops the query and fragment', () => {
    const m = selectionMessage({ text: ' hi ', title: tab.title, url: tab.url });
    expect(m).toContain('From: A page\nhttps://example.com/a\n\nSelected text:\n---\nhi\n---');
    expect(m).not.toContain('secret');
  });
  it('works without a page address', () => {
    expect(selectionMessage({ text: 'hi', url: 'file:///Users/me/x.txt' })).not.toMatch(/From:|Users/);
    expect(selectionMessage({ text: 'hi' })).toContain('hi');
  });
});

describe('selection menu', () => {
  it('has every destination plus copy, only on selected text', async () => {
    await createSelectionMenu();
    const items = chrome.contextMenus.create.mock.calls.map(([i]) => i);
    expect(chrome.contextMenus.removeAll).toHaveBeenCalled();
    expect(items.map(i => i.title)).toEqual(['Open selection in AI', 'Open in Claude', 'Open in ChatGPT', 'Open in Gemini', 'Copy for AI']);
    expect(items.every(i => i.contexts[0] === 'selection')).toBe(true);
  });

  it('stores the text, then opens the chosen AI beside the page', async () => {
    chrome.tabs.create.mockImplementation(async () => { expect(handoffs()).toHaveLength(1); });
    await click('gemini');
    const [[key, { text }]] = handoffs();
    expect(text).toContain('line one\nline two');
    expect(chrome.tabs.create).toHaveBeenCalledWith({
      url: `https://gemini.google.com/app#acb=${key.slice('handoff:'.length)}`, openerTabId: 7, index: 3,
    });
  });

  it("falls back to the browser's copy of the text where scripts can't run", async () => {
    pageResult = new Error('Cannot access a chrome:// URL');
    await click('claude');
    expect(handoffs()[0][1].text).toContain('line one line two');
  });

  it('copies through the page and opens nothing', async () => {
    await click('copy');
    expect(chrome.scripting.executeScript.mock.calls.at(-1)[0].args[0]).toContain('line one\nline two');
    expect(chrome.tabs.create).not.toHaveBeenCalled();
  });

  it("ignores an empty selection and other extensions' items", async () => {
    pageResult = '';
    await click('claude', { selectionText: ' ' });
    await click('claude', { parentMenuItemId: 'other' });
    expect(chrome.tabs.create).not.toHaveBeenCalled();
  });
});
