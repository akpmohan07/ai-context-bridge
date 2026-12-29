import { test, expect, skipWhenWindowless } from './fixtures';

skipWhenWindowless();

// The handoff round-trip needs a logged-in ChatGPT now (logged-out visitors
// get a login wall), so it lives in chatgpt-handoff.spec.ts, connected tier.
// This file keeps the checks that still work logged out.

test('the floating AI Context Bridge button stays hidden off a /c/ conversation page', async ({
  context,
}) => {
  // The content script only activates FloatingButton on /c/... (a real,
  // logged-in conversation) — see entrypoints/chatgpt.content.js maybeInit().
  const page = await context.newPage();
  await page.goto('https://chatgpt.com/', { waitUntil: 'domcontentloaded' });
  // logged-out visitors get the "welcome mat" <textarea>, not #prompt-textarea
  await expect(page.locator('#prompt-textarea, #mobile-composer-prompt')).toBeVisible({
    timeout: 15_000,
  });
  expect(new URL(page.url()).pathname).not.toMatch(/^\/c\//);

  await page.waitForTimeout(2000); // let maybeInit()'s storage.get + MutationObserver settle
  await expect(page.locator('#ai-context-bridge')).toHaveCount(0);
});
