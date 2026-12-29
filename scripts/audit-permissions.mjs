// Release check (#24): every permission in the built manifest must be used by
// our own code, and every chrome API our code calls must be declared.
// Usage: npm run audit:permissions   (after a build)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Permission → the code that proves it's used. Default: `chrome.<name>.`
const USED_BY = {
  tabs: /\.tabs\.(query|get|sendMessage|onUpdated)\b/,        // tabs.create alone needs no permission
  activeTab: /contextMenus\.onClicked|chrome\.action\.onClicked/, // granted by the click
  nativeMessaging: /runtime\??\.(sendNativeMessage|connectNative)\b/,
};
// APIs that work without being listed under "permissions".
const FREE = new Set(['runtime', 'permissions', 'action', 'extension', 'i18n', 'tabs', 'windows']);

export function audit(manifest, source) {
  const isHost = (p) => p.includes('://') || p === '<all_urls>';
  const declared = [...(manifest.permissions ?? []), ...(manifest.optional_permissions ?? [])].filter(p => !isHost(p));
  const hosts = [manifest.permissions, manifest.optional_permissions, manifest.host_permissions, manifest.optional_host_permissions]
    .flatMap(list => list ?? []).filter(isHost);
  const unused = declared.filter(p => !(USED_BY[p] ?? new RegExp(`chrome\\.${p}\\b`)).test(source));
  const called = new Set([...source.matchAll(/\bchrome\.([a-zA-Z]+)\??\./g)].map(m => m[1]));
  const undeclared = [...called].filter(api => !FREE.has(api) && !declared.includes(api));
  // A host's bare name (www. and wildcards aside) must appear in our code.
  const unusedHosts = hosts.filter(h => !source.includes(h.replace(/^[^:]+:\/\//, '').replace(/^(\*\.|www\.)/, '').replace(/\/.*$/, '')));
  return { declared, hosts, unused, undeclared, unusedHosts };
}

const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && /\.(js|ts)$/.test(f.name)).map(f => join(f.parentPath, f.name));
// Comments mention APIs and hosts too; only code counts. `://` isn't a comment.
export const stripComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

if (import.meta.url === `file://${process.argv[1]}`) {
  const manifest = JSON.parse(readFileSync('.output/chrome-mv3/manifest.json', 'utf8'));
  const source = ['src', 'entrypoints'].flatMap(files).map(f => stripComments(readFileSync(f, 'utf8'))).join('\n');
  const { declared, hosts, unused, undeclared, unusedHosts } = audit(manifest, source);
  console.log(`Permissions: ${declared.join(', ')}\nSites: ${hosts.join(', ')}`);
  const problems = [
    ...unused.map(p => `"${p}" is declared but never used: remove it from wxt.config.ts`),
    ...unusedHosts.map(h => `"${h}" is declared but never used: remove it from wxt.config.ts`),
    ...undeclared.map(p => `chrome.${p} is called but "${p}" isn't declared`),
  ];
  for (const p of problems) console.error(`✘ ${p}`);
  if (problems.length) process.exit(1);
  console.log('✓ every permission is used, and every API used is declared');
}
