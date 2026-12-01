import { videoIdFrom, badgeView } from '../src/worth-it/badge.js';

// "Worth it?" scores on Inoreader (#39). This script is registered only
// after the user enables the Inoreader toggle and grants optional access.
export default defineContentScript({
  matches: ['https://www.inoreader.com/*', 'https://inoreader.com/*'],
  registration: 'runtime',
  runAt: 'document_idle',
  main() {
    console.log('[ACB] Worth it? Inoreader badges running');
    const views = new Map();
    const asked = new Map();
    const RETRY_MS = 5 * 60 * 1000;

    const style = document.createElement('style');
    style.textContent = `
      .acb-wi-widget { display:block; margin:5px 0 2px; font:500 13px/1.4 Roboto,Arial,sans-serif; }
      .acb-wi-trigger { display:flex; align-items:center; gap:8px; width:100%; min-width:0; padding:0;
        border:0; background:transparent; color:inherit; text-align:left; font:inherit; cursor:pointer; }
      .acb-wi-trigger:focus-visible { outline:2px solid #065fd4; outline-offset:2px; border-radius:5px; }
      .acb-wi-score { flex:none; padding:2px 8px; border-radius:999px; color:#fff; font-size:11px; font-weight:700; line-height:17px; }
      .acb-wi-widget.watch .acb-wi-score { background:#188038; }
      .acb-wi-widget.skip .acb-wi-score { background:#b3261e; }
      .acb-wi-fit { flex:none; color:inherit; opacity:.72; font-size:12px; }
      .acb-wi-payoff { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .acb-wi-portal { position:fixed; left:12px; top:12px; z-index:2147483647; display:none; }
      .acb-wi-portal[data-open="true"] { display:block; }
      .acb-wi-portal-card { width:330px; max-width:calc(100vw - 24px); max-height:calc(100vh - 24px); overflow:auto;
        padding:16px; border:1px solid rgba(0,0,0,.12); border-radius:12px; background:#fff; color:#0f0f0f;
        box-shadow:0 6px 24px rgba(0,0,0,.28); font:13px/1.45 Roboto,Arial,sans-serif; }
      .acb-wi-portal-top { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px; }
      .acb-wi-portal-heading { font-size:15px; font-weight:600; }
      .acb-wi-portal-close { width:28px; height:28px; border:0; border-radius:50%; background:transparent;
        color:#606060; font-size:20px; cursor:pointer; }
      .acb-wi-portal-close:hover { background:#f2f2f2; }
      .acb-wi-portal-summary { margin:0 0 8px; font-size:15px; font-weight:600; }
      .acb-wi-portal-summary.watch { color:#188038; }
      .acb-wi-portal-summary.skip { color:#b3261e; }
      .acb-wi-portal-fit,.acb-wi-portal-reason,.acb-wi-portal-audience { color:#606060; }
      .acb-wi-portal-fit,.acb-wi-portal-payoff,.acb-wi-portal-reason { margin:0 0 8px; }
      .acb-wi-portal-parts { display:grid; grid-template-columns:1fr 1fr; gap:7px; margin-top:12px; }
      .acb-wi-portal-part { display:flex; align-items:center; justify-content:space-between; gap:8px; min-width:0;
        padding:7px 9px; border-radius:8px; background:#f2f2f2; }
      .acb-wi-portal-label { color:#606060; font-size:12px; }
      .acb-wi-portal-value { font-weight:600; font-variant-numeric:tabular-nums; }
      .acb-wi-portal-audience { margin:9px 0 0; }
      @media (prefers-color-scheme: dark) {
        .acb-wi-portal-card { border-color:rgba(255,255,255,.14); background:#212121; color:#f1f1f1; }
        .acb-wi-portal-close:hover,.acb-wi-portal-part { background:#303030; }
        .acb-wi-portal-fit,.acb-wi-portal-reason,.acb-wi-portal-audience,.acb-wi-portal-label { color:#aaa; }
      }`;
    document.head.append(style);

    const portal = document.createElement('div');
    portal.className = 'acb-wi-portal';
    portal.innerHTML = `
      <section class="acb-wi-portal-card" role="dialog" aria-label="Worth it score details">
        <div class="acb-wi-portal-top">
          <span class="acb-wi-portal-heading">Worth it?</span>
          <button class="acb-wi-portal-close" type="button" aria-label="Close score details">×</button>
        </div>
        <div class="acb-wi-portal-content"></div>
      </section>`;
    document.body.append(portal);
    const portalContent = portal.querySelector('.acb-wi-portal-content');
    let activeButton = null;

    function closePortal() {
      portal.dataset.open = 'false';
      activeButton?.setAttribute('aria-expanded', 'false');
      activeButton = null;
    }

    portal.querySelector('.acb-wi-portal-close').addEventListener('click', closePortal);
    document.addEventListener('pointerdown', (event) => {
      const path = event.composedPath();
      if (path.includes(portal)) { event.stopPropagation(); return; }
      if (activeButton && !path.includes(activeButton)) closePortal();
    }, true);
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closePortal(); });

    function addPart(parent, label, value) {
      const row = document.createElement('div');
      row.className = 'acb-wi-portal-part';
      const name = document.createElement('span');
      name.className = 'acb-wi-portal-label';
      name.textContent = label;
      const number = document.createElement('span');
      number.className = 'acb-wi-portal-value';
      number.textContent = typeof value === 'number' && Number.isFinite(value) ? String(value) : '—';
      row.append(name, number);
      parent.append(row);
    }

    function showDetails(button, record) {
      if (activeButton === button) { closePortal(); return; }
      activeButton?.setAttribute('aria-expanded', 'false');
      activeButton = button;
      button.setAttribute('aria-expanded', 'true');
      portalContent.replaceChildren();

      const verdict = document.createElement('p');
      verdict.className = `acb-wi-portal-summary ${record.verdict === 'Watch' ? 'watch' : 'skip'}`;
      verdict.textContent = `${record.verdict} · ${record.score}/100`;
      portalContent.append(verdict);
      if (typeof record.fit === 'number') {
        const fit = document.createElement('p');
        fit.className = 'acb-wi-portal-fit';
        fit.textContent = `Personal fit · ${record.fit}/100`;
        portalContent.append(fit);
      }
      if (record.headline) {
        const payoff = document.createElement('p');
        payoff.className = 'acb-wi-portal-payoff';
        payoff.textContent = record.headline;
        portalContent.append(payoff);
      }
      if (record.reason) {
        const reason = document.createElement('p');
        reason.className = 'acb-wi-portal-reason';
        reason.textContent = record.reason;
        portalContent.append(reason);
      }
      const parts = document.createElement('div');
      parts.className = 'acb-wi-portal-parts';
      for (const [key, label] of [['narrative', 'Narrative'], ['density', 'Useful content'], ['promise', 'Promise kept'], ['crowd', 'Viewer response']]) {
        addPart(parts, label, record.parts?.[key]);
      }
      portalContent.append(parts);
      if (record.audience || record.fanAudience) {
        const audience = document.createElement('p');
        audience.className = 'acb-wi-portal-audience';
        audience.textContent = `${record.audience || 'Commenters'}${record.fanAudience ? ' · mostly fan audience' : ''}`;
        portalContent.append(audience);
      }

      portal.dataset.open = 'true';
      requestAnimationFrame(() => {
        const rect = button.getBoundingClientRect();
        const card = portal.firstElementChild;
        const panelRect = card.getBoundingClientRect();
        const left = Math.max(12, Math.min(window.innerWidth - panelRect.width - 12, rect.left));
        let top = rect.bottom + 8;
        if (top + panelRect.height > window.innerHeight - 12) top = rect.top - panelRect.height - 8;
        portal.style.left = `${left}px`;
        portal.style.top = `${Math.max(12, top)}px`;
      });
    }

    // Prefer the card's title link as the insertion point, but put the score
    // control beside it as a sibling so clicking details never opens YouTube.
    function targets() {
      const titles = [];
      const titleIds = new Set();
      for (const a of document.querySelectorAll('a[href*="youtube.com/"], a[href*="youtu.be/"]')) {
        const id = videoIdFrom(a.href);
        if (id && a.textContent.trim()) {
          titles.push({ el: a, id, inline: true });
          titleIds.add(id);
        }
      }
      const out = [...titles];
      const fallbackIds = new Set();
      for (const el of document.querySelectorAll('img, [style*="background-image"]')) {
        const id = videoIdFrom(el.currentSrc || el.getAttribute('src') || el.getAttribute('style'));
        if (id && !titleIds.has(id) && !fallbackIds.has(id)) {
          out.push({ el, id, inline: false });
          fallbackIds.add(id);
        }
      }
      return out;
    }

    function makeWidget(id, entry) {
      const { record, badge } = entry;
      const widget = document.createElement('div');
      widget.className = `acb-wi-widget ${badge.tone}`;
      widget.dataset.id = id;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'acb-wi-trigger';
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-label', `Worth it? ${record.verdict}, ${record.score} out of 100. Show details.`);

      const score = document.createElement('span');
      score.className = 'acb-wi-score';
      score.textContent = `${record.verdict === 'Watch' ? 'WATCH' : 'SKIP'} · ${record.score}`;
      const fit = document.createElement('span');
      fit.className = 'acb-wi-fit';
      fit.textContent = typeof record.fit === 'number' ? `Fit ${record.fit}` : 'Fit n/a';
      const payoff = document.createElement('span');
      payoff.className = 'acb-wi-payoff';
      payoff.textContent = record.headline || record.reason || 'Show score details';
      button.append(score, fit, payoff);
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        showDetails(button, record);
      });
      widget.append(button);
      return widget;
    }

    function draw() {
      let drawn = 0;
      for (const { el, id, inline } of targets()) {
        const entry = views.get(id);
        if (!entry) continue;
        const slot = inline ? el : (el.closest('a[href*="youtube.com/"], a[href*="youtu.be/"]') || el);
        const parent = slot.parentElement;
        if (!parent || parent.querySelector(`:scope > .acb-wi-widget[data-id="${id}"]`)) continue;
        slot.after(makeWidget(id, entry));
        drawn++;
      }
      if (drawn) console.log('[ACB] Worth it? Inoreader: %d badge(s) shown', drawn);
    }

    async function refresh() {
      const now = Date.now();
      const ids = [...new Set(targets().map(t => t.id))]
        .filter(id => !views.get(id) && now - (asked.get(id) ?? 0) > RETRY_MS);
      if (ids.length) {
        ids.forEach(id => asked.set(id, now));
        try {
          const res = await chrome.runtime.sendMessage({ action: 'worthItScores', ids });
          if (res?.error) console.log('[ACB] Worth it? scores unavailable:', res.error);
          for (const id of ids) {
            const record = res?.scores?.[id];
            const badge = badgeView(record);
            views.set(id, badge ? { record, badge } : null);
          }
        } catch (e) {
          console.log('[ACB] Worth it? lookup failed:', e.message);
        }
      }
      draw();
    }

    let timer = null;
    const schedule = () => { clearTimeout(timer); timer = setTimeout(refresh, 400); };
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    setInterval(schedule, RETRY_MS);
    schedule();
  },
});
