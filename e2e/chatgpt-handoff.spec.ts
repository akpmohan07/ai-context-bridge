import { test, expect } from './connected-fixtures';
import { DESTINATIONS, handoffTo } from './helpers';

// ChatGPT handoff round-trip: receiveHandoff() types the stashed context into
// the composer and sends it. Connected tier: since ~Sep 2026 chatgpt.com shows
// a "Log in or sign up" wall to logged-out visitors on the handoff path, so the
// old no-login version of this spec could never pass (#31).
//
// PREREQUISITES (same as the other connected specs):
//   npm run e2e:login  →  sign into ChatGPT by hand
//   npm run e2e:connect
//   then once: chrome://extensions → Load unpacked → .output/chrome-mv3
//
// Deliberately NOT asserting on the assistant's reply: that depends on
// chatgpt.com's live generation, not this extension.
test('ChatGPT: receiveHandoff types the stashed context and sends it', async ({
  connectedContext,
}) => {
  test.setTimeout(60_000);
  const marker = `ACB-E2E-${Date.now()} please reply with any short answer.`;
  const page = await connectedContext.newPage();
  await handoffTo(connectedContext, page, DESTINATIONS.chatgpt, marker);

  await expect(page.locator('[data-user-message-copy]').getByText(marker)).toBeVisible({
    timeout: 25_000,
  });
});
