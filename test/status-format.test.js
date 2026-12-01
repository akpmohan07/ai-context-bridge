import { describe, it, expect } from 'vitest';
import { usageLine, secondViewerLine, worthItLine, formatStatus } from '../src/status/format.js';

const T = '2026-12-01T22:10:00';

describe('usageLine', () => {
  it('covers every state', () => {
    expect(usageLine({ enabled: false })).toMatch(/^⏸ .*off/);
    expect(usageLine({ enabled: true, noOrg: true })).toMatch(/^❌ .*log in/);
    expect(usageLine({ enabled: true })).toMatch(/^⏳ .*first read/);
    expect(usageLine({ enabled: true, state: 'ok', util: 26, lastSuccess: T })).toBe('✅ Claude usage: 26% of the weekly limit used, last read 22:10, next within 5 min');
    expect(usageLine({ enabled: true, state: 'ok', lastSuccess: T })).toMatch(/read ok/);
    expect(usageLine({ enabled: true, state: 'logged_out' })).toMatch(/^❌ .*logged out/);
    expect(usageLine({ enabled: true, state: 'error', error: 'network' })).toMatch(/failed \(error: network\)/);
    expect(usageLine({ enabled: true, state: 'broken' })).toMatch(/failed \(broken\)/);
  });
});

describe('secondViewerLine', () => {
  const server = 'ws://127.0.0.1:8781';
  it('covers every state', () => {
    expect(secondViewerLine({ state: 'connected', tabs: 2, lastCommand: 'pause ok' })).toBe('✅ Second Viewer: connected to the app, 2 YouTube/Netflix tab(s), last command pause ok');
    expect(secondViewerLine({ state: 'connected', tabs: 1 })).toMatch(/1 YouTube\/Netflix tab\(s\)$/);
    expect(secondViewerLine({ state: 'idle', tabs: 0, server })).toMatch(/^⏳ .*no YouTube/);
    expect(secondViewerLine({ state: 'connecting', tabs: 1, server })).toMatch(/connecting/);
    expect(secondViewerLine({ state: 'not running', tabs: 1, server })).toMatch(/app not running \(nothing at ws:/);
  });
});

describe('worthItLine', () => {
  it('covers every state', () => {
    expect(worthItLine('Inoreader', { enabled: false })).toMatch(/^⏸ /);
    expect(worthItLine('Inoreader', { enabled: true, granted: false })).toMatch(/permission not granted/);
    expect(worthItLine('YouTube', { enabled: true, granted: true, registered: false })).toMatch(/YouTube script isn't registered/);
    expect(worthItLine('YouTube', { enabled: true, granted: true, registered: true, companion: { ok: false, error: 'host not found' } })).toMatch(/isn't reachable \(host not found\)/);
    expect(worthItLine('YouTube', { enabled: true, granted: true, registered: true })).toMatch(/\(no answer\)/);
    expect(worthItLine('Inoreader', { enabled: true, granted: true, registered: true, companion: { ok: true } })).toBe('✅ Worth it? Inoreader: on, script registered, companion app reachable');
  });
});

it('formatStatus puts one line per feature under a header', () => {
  const out = formatStatus({
    version: '2.1.0', now: T,
    usage: { enabled: false }, secondViewer: { tabs: 0 },
    inoreader: { enabled: false }, youtube: { enabled: false },
  }).split('\n');
  expect(out[0]).toBe('[ACB] Status · AI Context Bridge 2.1.0 · 22:10');
  expect(out).toHaveLength(6);
});
