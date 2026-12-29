import { test, expect } from './fixtures';

// Right-click selected text (#23). Playwright can't click the browser's own
// menu, so this sends the click to the worker's handler. Without that real
// click there's no activeTab, so it runs on a page the extension already has.
test('Selected text → Gemini opens with the text and its line breaks', async ({ context }) => {
  const sw = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  await context.route('https://www.reddit.com/selection-test', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<title>Test page</title><p>first line</p><p>second line</p>' }));
  const page = await context.newPage();
  await page.goto('https://www.reddit.com/selection-test');
  await page.evaluate(() => getSelection()!.selectAllChildren(document.body));

  await sw.evaluate(async () => {
    const c = (globalThis as any).chrome;
    c.storage.onChanged.addListener((changes: any) => {
      for (const [k, v] of Object.entries<any>(changes)) if (k.startsWith('handoff:') && v.newValue) (globalThis as any).__handoff = v.newValue.text;
    });
    const [tab] = await c.tabs.query({ url: 'https://www.reddit.com/selection-test' });
    c.contextMenus.onClicked.dispatch(
      { menuItemId: 'acb-selection:gemini', parentMenuItemId: 'acb-selection', selectionText: 'first line second line', frameId: 0 }, tab);
  });
  // Asked for, not loaded: what Gemini does next is covered by gemini-handoff.spec.ts.
  const tabs = () => sw.evaluate(async () =>
    (await (globalThis as any).chrome.tabs.query({})).map((t: any) => t.pendingUrl || t.url).join(' '));
  await expect.poll(tabs).toMatch(/https:\/\/gemini\.google\.com\/app/);
  const text = await sw.evaluate(() => (globalThis as any).__handoff);
  expect(text).toContain('From: Test page\nhttps://www.reddit.com/selection-test');
  expect(text).toMatch(/first line\n+second line/);
});
