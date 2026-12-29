import type { BrowserContext, Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { DESTINATIONS, assertDestinationHandoff } from './helpers';

// "Open in AI" on YouTube video pages (#44), against live YouTube. The two
// oldest, most stable videos going: neither is likely to disappear.
const VIDEO = { id: 'dQw4w9WgXcQ', title: /Never Gonna Give You Up/ };
const OTHER = { id: 'jNQXAC9IVRw' }; // Me at the zoo

const button = (page: Page) => page.locator('.acb-open-in-ai');

// YouTube can serve CI something different from a home connection, so keep what
// a failing run saw. Both land in the playwright-report artifact.
test.afterEach(async ({ context }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  for (const page of context.pages().filter((p) => p.url().includes('youtube.com'))) {
    await testInfo.attach('youtube-page', { body: await page.screenshot(), contentType: 'image/png' });
    const state = await page.evaluate(() => ({
      url: location.href,
      title: document.title,
      metadata: document.querySelectorAll('ytd-watch-metadata').length,
      buttonRows: [...document.querySelectorAll('#top-level-buttons-computed')].map((row) => ({
        inMetadata: !!row.closest('ytd-watch-metadata'),
        children: [...row.children].map((child) => child.tagName.toLowerCase()),
      })),
      playerMessage: document.querySelector('yt-playability-error-supported-renderers, .ytp-error')?.textContent?.trim().slice(0, 300) ?? null,
    }));
    await testInfo.attach('youtube-state', { body: JSON.stringify(state, null, 2), contentType: 'application/json' });
  }
});

async function openVideo(context: BrowserContext, id: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`https://www.youtube.com/watch?v=${id}`, { waitUntil: 'domcontentloaded' });
  const reject = page.getByRole('button', { name: /Reject (all|the use)/i }).first();
  await expect(button(page).or(reject).first()).toBeVisible({ timeout: 20_000 });
  if (await reject.isVisible()) await reject.click(); // EU cookie dialog
  await expect(button(page)).toBeVisible({ timeout: 20_000 });
  return page;
}

async function copied(context: BrowserContext, page: Page): Promise<string> {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://www.youtube.com' });
  await page.bringToFront();
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await button(page).click();
  await page.getByRole('menuitem', { name: /Copy for AI/ }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()), { timeout: 25_000 }).not.toBe('');
  return page.evaluate(() => navigator.clipboard.readText());
}

test('YouTube: copies details and transcript, and follows an in-page navigation', async ({ context }) => {
  test.setTimeout(120_000);
  const page = await openVideo(context, VIDEO.id);
  const first = await copied(context, page);
  expect(first).toMatch(VIDEO.title);
  expect(first).toMatch(/Transcript \(en.*\):\n\[0:\d\d\]/);
  expect(first).toMatch(/Top comments:\n---\n👍/);
  expect(first).toMatch(/Latest comments:\n---\n👍/);

  // Same document, new video: what a click on a suggested video does.
  await page.evaluate((id) => {
    (window as any).__sameDocument = true;
    const app = document.querySelector('ytd-app') as any;
    app.fire('yt-navigate', { endpoint: {
      commandMetadata: { webCommandMetadata: { url: `/watch?v=${id}`, webPageType: 'WEB_PAGE_TYPE_WATCH', rootVe: 3832 } },
      watchEndpoint: { videoId: id },
    } });
  }, OTHER.id);
  await expect(page).toHaveURL(new RegExp(OTHER.id), { timeout: 15_000 });
  // Not the tab title: on CI YouTube can leave that as a bare "YouTube".
  await expect(page.locator(`ytd-watch-flexy[video-id="${OTHER.id}"]`)).toBeAttached({ timeout: 15_000 });
  expect(await page.evaluate(() => (window as any).__sameDocument)).toBe(true);
  // YouTube often blocks GitHub's servers on the second video ("Sign in to
  // confirm you're not a bot"). That page has no Like row, so there's nowhere
  // for the button to go: stop here, with what was checked so far still counting.
  const blocked = page.locator('ytd-watch-flexy').getByText(/confirm you.re not a bot/i).first();
  let state = '';
  await expect.poll(async () => (state = (await blocked.isVisible()) ? 'blocked' : /Me at the zoo/.test(await page.title()) ? 'loaded' : ''), { timeout: 20_000 }).not.toBe('');
  if (state === 'blocked' && process.env.CI) {
    test.info().annotations.push({ type: 'partial', description: 'YouTube bot check: second video not tested' });
    console.log('YouTube bot check: second video not tested');
    return;
  }
  await expect(button(page)).toHaveCount(1);
  const second = await copied(context, page);
  expect(second).toContain(`watch?v=${OTHER.id}`);
  expect(second).not.toMatch(VIDEO.title);
});

test('YouTube → Claude opens a correct handoff', async ({ context }) => {
  test.setTimeout(60_000);
  const page = await openVideo(context, VIDEO.id);
  await button(page).click();
  await page.screenshot({ path: 'test-results/youtube-menu.png' });
  await assertDestinationHandoff(context, page, DESTINATIONS.claude);
});
