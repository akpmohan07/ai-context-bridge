import { defineConfig } from 'wxt';

// Manifest is generated from this config + each entrypoint's own options
// (matches / run_at live in the entrypoint files). version/name/description
// come from package.json unless overridden here.
export default defineConfig({
  // Firefox's sources zip is built from the working tree: keep local test and
  // coverage output out of what AMO reviewers get.
  zip: {
    excludeSources: ['coverage/**', 'test-results/**', 'playwright-report/**', 'e2e/.auth/**'],
  },
  // Firefox builds are Manifest V2, where chrome.* only takes callbacks and
  // returns undefined; `browser.*` is the same API with promises. Our code
  // awaits chrome.* throughout, so point it there for Firefox.
  vite: ({ browser }) => (browser === 'firefox' ? { define: { chrome: 'browser' } } : {}),
  hooks: {
    // WXT adds a runtime-registered content script's matches to
    // host_permissions. The "Worth it?" Inoreader script (#39) must stay
    // optional — granted from the popup toggle — so take them back out.
    'build:manifestGenerated': (_wxt, manifest) => {
      const optional = new Set(manifest.optional_host_permissions ?? []);
      if (manifest.host_permissions) manifest.host_permissions = manifest.host_permissions.filter(h => !optional.has(h));
      if (manifest.permissions) manifest.permissions = manifest.permissions.filter(p => !optional.has(p));
    },
  },
  manifest: {
    name: 'AI Context Bridge',
    description:
      "One click carries full context into your AI chat, no copy-paste, and adds what it's missing, like a sense of time, and more.",
    // Every permission here has a real call site (audit each release, see the
    // release-extension skill). 'alarms' = background usage capture (#27).
    // 'scripting' = Second Viewer link (#36/#40): puts the YouTube and Netflix
    // scripts into tabs that were already open at install or reload.
    // 'contextMenus' + 'activeTab' = right-click selected text (#23): activeTab
    // gives access to the page only for that click.
    permissions: ['webRequest', 'tabs', 'storage', 'alarms', 'scripting', 'contextMenus', 'activeTab'],
    host_permissions: [
      'https://claude.ai/*', // background usage capture (#27)
      'https://chatgpt.com/*',
      'https://www.reddit.com/*',
      'https://medium.com/*',
      'https://*.medium.com/*',
      // Second Viewer link (#36, #40): YouTube and Netflix pages, and the
      // Second Viewer app's server on this machine.
      'https://www.youtube.com/*',
      'https://www.netflix.com/*',
      'http://127.0.0.1/*',
    ],
    // "Worth it?" (#39): asked for only when the user turns it on in the popup.
    // 'scripting' and www.youtube.com are already required (Second Viewer), so
    // Worth it? asks only for native messaging plus the Inoreader / bare
    // youtube.com origins it adds.
    optional_permissions: ['nativeMessaging'],
    optional_host_permissions: [
      'https://www.inoreader.com/*', 'https://inoreader.com/*',
      'https://youtube.com/*',
    ],
    action: {
      default_title: 'AI Context Bridge - Transfer context between AI platforms',
    },
    icons: {
      16: 'icons/16-icon.png',
      32: 'icons/32-icon.png',
      48: 'icons/48-icon.png',
      128: 'icons/128-icon.png',
    },
    // Firefox-only. gecko.id: Mozilla's own warning is specifically scoped
    // to "loaded temporarily using about:debugging" — without a stable id,
    // storage.sync can't attach reliably to a temp-loaded identity that
    // changes every reload. Observed exactly that locally: every popup
    // toggle read as off because popup/main.js's storage.sync.get(...)
    // callback never resolved. A real AMO-signed install gets a permanent
    // identity regardless, so this is a local-testing fix more than a
    // production one — but Mozilla recommends setting it outright anyway
    // ("will become mandatory"), so worth having either way. data_collection
    // _permissions is required for any new AMO listing since 2025-11-03;
    // 'none' is accurate — see README § Privacy (all processing is local,
    // nothing is ever sent to a server).
    browser_specific_settings: {
      gecko: {
        id: 'ai-context-bridge@akpmohan07.github.io',
        data_collection_permissions: { required: ['none'] },
      },
    },
  },
});
