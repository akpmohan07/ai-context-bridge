import { test as base, chromium, type BrowserContext } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// process.cwd() is the repo root — playwright is always invoked from there (see package.json's test:e2e).
const EXTENSION_PATH = path.join(process.cwd(), '.output', 'chrome-mv3');

// No window on a developer's machine, so a run never takes over the screen.
// HEADED=1 shows it; CI is always headed, under xvfb (.github/workflows/ci.yml).
const WINDOWLESS = !process.env.CI && !process.env.HEADED;

// For specs on sites whose Cloudflare check turns windowless browsers away
// (403 on medium.com and chatgpt.com). Call at the top of the file.
export const skipWhenWindowless = () =>
  test.skip(WINDOWLESS, 'site blocks windowless browsers: run with HEADED=1, or let CI cover it');

export const test = base.extend<{
  context: BrowserContext;
  extensionId: string;
}>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    if (!fs.existsSync(EXTENSION_PATH)) {
      throw new Error(
        `Extension build not found at ${EXTENSION_PATH} — run "npm run build" first.`
      );
    }
    const context = await chromium.launchPersistentContext('', {
      // Extensions need Chromium's *new* headless mode, which channel 'chromium'
      // opts into; the default headless shell can't load them.
      channel: 'chromium',
      headless: WINDOWLESS,
      args: [
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
        '--mute-audio', // the YouTube spec plays real videos
      ],
    });
    await use(context);
    await context.close();
  },

  extensionId: async ({ context }, use) => {
    let [serviceWorker] = context.serviceWorkers();
    if (!serviceWorker) {
      serviceWorker = await context.waitForEvent('serviceworker');
    }
    const extensionId = serviceWorker.url().split('/')[2];
    await use(extensionId);
  },
});

export const expect = test.expect;
