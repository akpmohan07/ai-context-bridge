import { describe, it, expect } from 'vitest';
import { audit, stripComments } from '../scripts/audit-permissions.mjs';

const code = "chrome.storage.local.get('x'); fetch('https://claude.ai/api');";

describe('permission audit', () => {
  it('passes when everything declared is used', () => {
    expect(audit({ permissions: ['storage'], host_permissions: ['https://claude.ai/*'] }, code))
      .toMatchObject({ unused: [], undeclared: [], unusedHosts: [] });
  });
  it('finds unused permissions and sites, optional ones too', () => {
    const r = audit({ permissions: ['storage', 'alarms'], optional_permissions: ['nativeMessaging'], host_permissions: ['https://*.medium.com/*'] }, code);
    expect(r.unused).toEqual(['alarms', 'nativeMessaging']);
    expect(r.unusedHosts).toEqual(['https://*.medium.com/*']);
  });
  it('finds an API that was never declared', () => {
    expect(audit({ permissions: [] }, code).undeclared).toEqual(['storage']);
  });
  it('ignores comments but keeps web addresses', () => {
    expect(stripComments("a(); // chrome.alarms.x\n/* chrome.y.z */ 'https://claude.ai/'")).toBe("a(); \n 'https://claude.ai/'");
  });
});
