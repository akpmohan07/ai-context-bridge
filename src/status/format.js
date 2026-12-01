// Pure formatter for the "[ACB] Status" report the background worker prints
// after startup, after a toggle change, and whenever acbStatus() is run in the
// service-worker console. Each feature gets one line: an icon, its name, and
// what it's doing right now, with the fix when something is wrong.
//   ✅ working   ⏸ turned off   ⏳ waiting for something   ❌ problem

const time = (iso) => (iso ? new Date(iso).toTimeString().slice(0, 5) : null);

export function usageLine(u) {
  const name = 'Claude usage';
  if (!u.enabled) return `⏸ ${name}: off (Usage Tracking toggle in the popup)`;
  if (u.noOrg) return `❌ ${name}: no Claude account found, log in to claude.ai in this browser`;
  if (!u.state) return `⏳ ${name}: on, first read not done yet`;
  if (u.state === 'ok') {
    const pct = u.util != null ? `${u.util}% of the weekly limit used` : 'read ok';
    return `✅ ${name}: ${pct}, last read ${time(u.lastSuccess)}, next within 5 min`;
  }
  if (u.state === 'logged_out') return `❌ ${name}: logged out of claude.ai, log in again`;
  return `❌ ${name}: last read failed (${u.state}${u.error ? `: ${u.error}` : ''}), retries every 5 min`;
}

export function secondViewerLine(sv) {
  const name = 'Second Viewer';
  if (sv.state === 'connected') return `✅ ${name}: connected to the app, ${sv.tabs} YouTube/Netflix tab(s)${sv.lastCommand ? `, last command ${sv.lastCommand}` : ''}`;
  if (sv.tabs === 0) return `⏳ ${name}: no YouTube/Netflix tab open, connects when one loads`;
  if (sv.state === 'connecting') return `⏳ ${name}: connecting to the app at ${sv.server}`;
  return `⏳ ${name}: app not running (nothing at ${sv.server}), ${sv.tabs} tab(s) open, retries on the next page load`;
}

export function worthItLine(label, w) {
  const name = `Worth it? ${label}`;
  if (!w.enabled) return `⏸ ${name}: off (popup toggle)`;
  if (!w.granted) return `❌ ${name}: on, but permission not granted, turn the toggle off and on and click Allow`;
  if (!w.registered) return `❌ ${name}: on, but the ${label} script isn't registered, reload the extension`;
  if (!w.companion?.ok) return `❌ ${name}: on, but the companion app isn't reachable (${w.companion?.error ?? 'no answer'}), see companion/worth-it/README.md`;
  return `✅ ${name}: on, script registered, companion app reachable`;
}

export function formatStatus({ version, now, usage, secondViewer, inoreader, youtube }) {
  return [
    `[ACB] Status · AI Context Bridge ${version} · ${time(now)}`,
    `  ${usageLine(usage)}`,
    `  ${secondViewerLine(secondViewer)}`,
    `  ${worthItLine('Inoreader', inoreader)}`,
    `  ${worthItLine('YouTube', youtube)}`,
    '  (run acbStatus() here any time to print this again)',
  ].join('\n');
}
