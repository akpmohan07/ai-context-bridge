import { USAGE_ALARM, scheduleUsageCapture, captureUsage } from '../src/usage/scheduler.js';
import { lastClaudeReading } from '../src/usage/claude-usage-capture.js';
import { startSecondViewerLink, secondViewerState } from '../src/second-viewer/link.js';
import { formatStatus } from '../src/status/format.js';
import { NATIVE_HOST, INOREADER_ORIGINS } from '../src/worth-it/badge.js';
import { Defaults } from '../src/core/defaults.js';
import { openTabBeside } from '../src/ai-platforms/base.js';
import { createSelectionMenu, handleSelectionClick } from '../src/selection/selection-menu.js';

// "Worth it?" (#39): the Inoreader badge script is registered at runtime, only
// while the feature is on and its optional permissions are granted.
const WORTH_IT_SCRIPT = 'worth-it-inoreader';
const YOUTUBE_ORIGINS = ['https://www.youtube.com/*', 'https://youtube.com/*'];
const WORTH_IT_YOUTUBE_SCRIPT = 'worth-it-youtube';
async function syncWorthItScript() {
  const { worthItEnabled } = await chrome.storage.sync.get({ worthItEnabled: Defaults.worthItEnabled });
  const granted = await chrome.permissions.contains({ permissions: ['scripting', 'nativeMessaging'], origins: INOREADER_ORIGINS });
  if (!chrome.scripting) return; // permission never granted: nothing registered
  const registered = (await chrome.scripting.getRegisteredContentScripts({ ids: [WORTH_IT_SCRIPT] })).length > 0;
  if (worthItEnabled && granted && !registered) {
    await chrome.scripting.registerContentScripts([{
      id: WORTH_IT_SCRIPT, matches: INOREADER_ORIGINS, js: ['content-scripts/inoreader.js'],
      runAt: 'document_idle', persistAcrossSessions: true,
    }]);
    console.log('[ACB] Worth it? badges on for Inoreader');
  } else if ((!worthItEnabled || !granted) && registered) {
    await chrome.scripting.unregisterContentScripts({ ids: [WORTH_IT_SCRIPT] });
    console.log('[ACB] Worth it? badges off');
  }
}
async function syncWorthItYouTubeScript() {
  const { worthItYouTubeEnabled } = await chrome.storage.sync.get({ worthItYouTubeEnabled: Defaults.worthItYouTubeEnabled });
  const granted = await chrome.permissions.contains({ permissions: ['scripting', 'nativeMessaging'], origins: YOUTUBE_ORIGINS });
  if (!chrome.scripting) return;
  const registered = (await chrome.scripting.getRegisteredContentScripts({ ids: [WORTH_IT_YOUTUBE_SCRIPT] })).length > 0;
  if (worthItYouTubeEnabled && granted && !registered) {
    await chrome.scripting.registerContentScripts([{
      id: WORTH_IT_YOUTUBE_SCRIPT, matches: YOUTUBE_ORIGINS, js: ['content-scripts/worth-it-youtube.js'],
      runAt: 'document_idle', persistAcrossSessions: true,
    }]);
    console.log('[ACB] Worth it? button on for YouTube');
  } else if ((!worthItYouTubeEnabled || !granted) && registered) {
    await chrome.scripting.unregisterContentScripts({ ids: [WORTH_IT_YOUTUBE_SCRIPT] });
    console.log('[ACB] Worth it? button off for YouTube');
  }
}
const syncWorthItScripts = () => Promise.all([syncWorthItScript(), syncWorthItYouTubeScript()]);

// Status report: one line per feature saying what it's doing right now.
// Printed after startup/install, after a Worth it? toggle change, and by
// acbStatus() in the service-worker console. Wording lives in format.js.
async function companionPing() {
  if (!chrome.runtime.sendNativeMessage) return { ok: false, error: 'native messaging not granted' };
  try {
    const res = await chrome.runtime.sendNativeMessage(NATIVE_HOST, { action: 'ping' });
    return res?.ok ? { ok: true } : { ok: false, error: 'unexpected answer' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function worthItState(enabled, origins, scriptId, companion) {
  const granted = await chrome.permissions.contains({ permissions: ['nativeMessaging'], origins });
  const ids = chrome.scripting ? (await chrome.scripting.getRegisteredContentScripts({ ids: [scriptId] })).map(c => c.id) : [];
  return { enabled, granted, registered: ids.includes(scriptId), companion: enabled && granted ? await companion() : undefined };
}

async function statusReport() {
  const s = await chrome.storage.sync.get({
    claudeUsageEnabled: Defaults.claudeUsageEnabled,
    worthItEnabled: Defaults.worthItEnabled,
    worthItYouTubeEnabled: Defaults.worthItYouTubeEnabled,
  });
  const { claudeUsage = {}, claudeOrgId } = await chrome.storage.local.get(['claudeUsage', 'claudeOrgId']);
  const account = claudeOrgId ? claudeUsage[claudeOrgId] : Object.values(claudeUsage)[0];
  let ping;
  const companion = () => (ping ??= companionPing());
  return formatStatus({
    version: chrome.runtime.getManifest().version,
    now: new Date().toISOString(),
    usage: {
      enabled: s.claudeUsageEnabled,
      noOrg: !account,
      state: account?.status?.state,
      error: account?.status?.lastError?.code,
      lastSuccess: lastClaudeReading?.at ?? account?.status?.lastSuccess,
      util: lastClaudeReading?.util,
    },
    secondViewer: await secondViewerState(),
    inoreader: await worthItState(s.worthItEnabled, INOREADER_ORIGINS, WORTH_IT_SCRIPT, companion),
    youtube: await worthItState(s.worthItYouTubeEnabled, ['https://youtube.com/*'], WORTH_IT_YOUTUBE_SCRIPT, companion),
  });
}

const printStatus = () => statusReport().then(r => console.log(r)).catch(e => console.warn('[ACB] status report failed:', e.message));
globalThis.acbStatus = printStatus;

export default defineBackground(() => {
  // Second Viewer link (#36, #40): YouTube and Netflix <-> the Second Viewer app on this machine.
  startSecondViewerLink();

  // Right-click selected text → AI (#23).
  chrome.runtime.onInstalled.addListener(createSelectionMenu);
  chrome.runtime.onStartup.addListener(createSelectionMenu);
  chrome.contextMenus.onClicked.addListener(handleSelectionClick);

  // v1.x had one shared `timerEnabled` for Time Awareness; v3 splits it per
  // platform. On update, carry the old value into all three so anyone who
  // turned it off keeps it off. No schema-version framework — one targeted
  // step (see docs/tech-backlog.md § storage keys).
  chrome.runtime.onInstalled.addListener(async ({ reason }) => {
    if (reason !== 'update') return;
    const { timerEnabled } = await chrome.storage.sync.get('timerEnabled');
    if (timerEnabled === undefined) return; // fresh key set or already migrated
    await chrome.storage.sync.set({
      claudeTimerEnabled: timerEnabled,
      chatgptTimerEnabled: timerEnabled,
      geminiTimerEnabled: timerEnabled,
    });
    await chrome.storage.sync.remove('timerEnabled');
    console.log('[ACB] migrated timerEnabled →', timerEnabled);
  });

  // Usage capture (#27): one shared timer for every platform, every 5 min,
  // plus on install/startup. A claude.ai page load or account switch captures
  // just Claude.
  // Print the status once startup work has finished, so it reports the result.
  const start = (trigger) => {
    scheduleUsageCapture();
    Promise.all([captureUsage(trigger), syncWorthItScripts().catch(() => {})]).then(printStatus);
  };
  chrome.runtime.onInstalled.addListener(() => start('installed'));
  chrome.runtime.onStartup.addListener(() => start('startup'));
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === USAGE_ALARM) captureUsage('alarm');
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.claudeOrgId) captureUsage('org id changed', { only: 'claude' });
    if (area === 'sync' && changes.worthItEnabled) syncWorthItScript().catch(e => console.log('[ACB] Worth it?', e.message)).then(printStatus);
    if (area === 'sync' && changes.worthItYouTubeEnabled) syncWorthItYouTubeScript().catch(e => console.log('[ACB] Worth it YouTube', e.message)).then(printStatus);
    if (area === 'sync' && changes.claudeUsageEnabled) printStatus();
  });
  chrome.permissions.onAdded.addListener(() => syncWorthItScripts().catch(() => {}).then(printStatus));
  chrome.permissions.onRemoved.addListener(() => syncWorthItScripts().catch(() => {}));

  let listeningTabId = null;

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "enableListener") {
      listeningTabId = message.tabId;
      console.log("[ACB] Background: enableListener received for tabId:", listeningTabId);
    }
    if (message.action === "captureClaudeUsage") {
      captureUsage('claude.ai opened', { only: 'claude', source: 'page' });
    }
    if (message.action === "worthItScores") {
      // Content scripts can't reach the native host themselves.
      if (!chrome.runtime.sendNativeMessage) {
        sendResponse({ error: 'native messaging not granted' });
        return;
      }
      chrome.runtime.sendNativeMessage(NATIVE_HOST, { action: 'scores', ids: message.ids })
        .then((res) => {
          const found = Object.keys(res?.scores ?? {}).length;
          console.log('[ACB] Worth it? companion answered: %d of %d videos have a record', found, message.ids.length);
          sendResponse(res);
        })
        .catch(e => { console.warn('[ACB] Worth it? companion not reachable:', e.message); sendResponse({ error: e.message }); });
      return true; // async response
    }
    if (message.action === "worthItScoreNow") {
      console.log('[ACB] Worth it? asked the companion to score', message.id);
      chrome.runtime.sendNativeMessage(NATIVE_HOST, { action: 'score', id: message.id, force: !!message.force })
        .then(sendResponse)
        .catch(e => sendResponse({ error: e.message }));
      return true;
    }
    if (message.action === "openHandoffTab") {
      // A source page's popup was blocked (src/ai-platforms/base.js).
      openTabBeside(message.url, sender.tab);
    }
    if (message.action === "getTabId") {
      sendResponse({ tabId: sender.tab.id });
    }
  });

  // Signal the armed tab when a ChatGPT summarize reply finishes streaming.
  chrome.webRequest.onCompleted.addListener(
    (details) => {
      if (listeningTabId !== null) {
        chrome.tabs.get(listeningTabId, (tab) => {
          if (tab && tab.url && tab.url.startsWith("https://chatgpt.com/")) {
            chrome.tabs.sendMessage(listeningTabId, { event: "conversation_completed" });
            console.log("[ACB] Sent 'conversation_completed' to tab:", listeningTabId, tab.url);
          } else {
            console.log("[ACB] Tab not found or not a ChatGPT page:", listeningTabId, tab ? tab.url : "no tab");
          }
          listeningTabId = null;
        });
      }
    },
    { urls: ["https://chatgpt.com/backend-api/f/conversation"] }
  );
});
