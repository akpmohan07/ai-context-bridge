import { videoIdFrom } from '../src/worth-it/badge.js';

// On-demand Worth it? control for YouTube watch pages. Registered only after
// the user enables the separate YouTube toggle in the popup.
export default defineContentScript({
  matches: ['https://www.youtube.com/*', 'https://youtube.com/*'],
  registration: 'runtime',
  runAt: 'document_idle',
  main() {
    console.log('[ACB] Worth it? YouTube button running');
    const host = document.createElement('span');
    host.style.display = 'none';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        .trigger { display:inline-flex; align-items:center; justify-content:center; min-height:36px;
          margin:0 8px; padding:0 14px; border:0; border-radius:18px;
          background:var(--yt-spec-badge-chip-background, #f2f2f2); color:var(--yt-spec-text-primary, #0f0f0f);
          font:500 14px/20px Roboto,Arial,sans-serif; white-space:nowrap; cursor:pointer; }
        .trigger:hover { filter:brightness(.94); }
        .trigger:not(.watch):not(.skip) { background:var(--yt-spec-call-to-action, #065fd4); color:var(--yt-spec-static-brand-white, #fff); }
        .trigger:focus-visible { outline:2px solid var(--yt-spec-call-to-action, #065fd4); outline-offset:2px; }
        .trigger.watch { background:#188038; color:#fff; }
        .trigger.watch:hover { background:#137333; }
        .trigger.skip { background:#b3261e; color:#fff; }
        .trigger.skip:hover { background:#961d16; }
      </style>
      <button class="trigger" type="button" aria-expanded="false">Score video</button>`;

    const panelHost = document.createElement('div');
    panelHost.style.cssText = 'position:fixed;left:12px;top:12px;z-index:2147483647;display:none;pointer-events:none;';
    const panelRoot = panelHost.attachShadow({ mode: 'open' });
    panelRoot.innerHTML = `
      <style>
        * { box-sizing:border-box; }
        .popover { width:330px; max-width:calc(100vw - 24px); max-height:calc(100vh - 24px); overflow:auto;
          padding:16px; border:1px solid var(--yt-spec-10-percent-layer, rgba(0,0,0,.1)); border-radius:12px;
          background:var(--yt-spec-base-background, #fff); color:var(--yt-spec-text-primary, #0f0f0f);
          box-shadow:0 6px 24px rgba(0,0,0,.28); font:13px/1.45 Roboto,Arial,sans-serif; pointer-events:auto; }
        .top { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px; }
        .heading { font-size:15px; font-weight:600; }
        .close { width:28px; height:28px; border:0; border-radius:50%; background:transparent;
          color:var(--yt-spec-text-secondary, #606060); font-size:20px; cursor:pointer; }
        .close:hover { background:var(--yt-spec-10-percent-layer, rgba(0,0,0,.1)); }
        .summary { margin:0 0 8px; font-size:15px; font-weight:600; }
        .summary.watch { color:#188038; }
        .summary.skip { color:#b3261e; }
        .fit { margin:0 0 8px; color:var(--yt-spec-text-secondary, #606060); }
        .payoff { margin:0 0 8px; }
        .reason { margin:0 0 10px; color:var(--yt-spec-text-secondary, #606060); }
        .score-parts { display:grid; grid-template-columns:1fr 1fr; gap:7px; margin-top:12px; }
        .part { display:flex; align-items:center; justify-content:space-between; gap:8px; min-width:0;
          padding:7px 9px; border-radius:8px; background:var(--yt-spec-badge-chip-background, #f2f2f2); }
        .part-label { color:var(--yt-spec-text-secondary, #606060); font-size:12px; }
        .part-value { font-weight:600; font-variant-numeric:tabular-nums; }
        .audience { margin:9px 0 0; color:var(--yt-spec-text-secondary, #606060); }
        .status { margin:4px 0 10px; color:var(--yt-spec-text-secondary, #606060); }
        .error { color:var(--yt-spec-error-indicator, #c00); }
        .action { width:100%; min-height:36px; margin-top:10px; padding:7px 12px; border:0; border-radius:18px;
          background:var(--yt-spec-call-to-action, #065fd4); color:var(--yt-spec-static-brand-white, #fff);
          font:500 14px/20px Roboto,Arial,sans-serif; cursor:pointer; }
        .action:disabled { opacity:.58; cursor:wait; }
      </style>
      <section class="popover" aria-live="polite">
        <div class="top"><span class="heading">Worth it?</span><button class="close" type="button" aria-label="Close score details">×</button></div>
        <div class="content"></div>
      </section>`;

    const trigger = root.querySelector('.trigger');
    const popover = panelRoot.querySelector('.popover');
    const content = panelRoot.querySelector('.content');
    let currentId = null;
    let currentRecord = null;
    let pending = false;
    let timedOut = false;
    let previousScoredAt = null;
    let requestId = 0;
    let startedAt = 0;
    let mountTimer = null;
    let panelOpen = false;

    document.documentElement.append(host, panelHost);
    root.querySelector('.trigger').addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (pending) return setOpen(true);
      if (currentRecord?.score != null && !currentRecord.error) return setOpen(!panelOpen);
      setOpen(true);
      scoreCurrent();
    }, true);
    panelRoot.querySelector('.close').addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    });
    document.addEventListener('pointerdown', (event) => {
      const path = event.composedPath();
      if (panelOpen && !path.includes(host) && !path.includes(panelHost)) setOpen(false);
    }, true);

    const THEME_VARS = [
      '--yt-spec-badge-chip-background', '--yt-spec-text-primary', '--yt-spec-text-secondary',
      '--yt-spec-base-background', '--yt-spec-10-percent-layer', '--yt-spec-call-to-action',
      '--yt-spec-static-brand-white', '--yt-spec-error-indicator',
    ];

    function syncTheme() {
      const styles = getComputedStyle(host);
      for (const name of THEME_VARS) {
        const value = styles.getPropertyValue(name).trim();
        if (value) panelHost.style.setProperty(name, value);
      }
      panelHost.style.colorScheme = styles.colorScheme;
    }

    function positionPanel() {
      if (!panelOpen) return;
      syncTheme();
      panelHost.style.display = 'block';
      const triggerRect = host.getBoundingClientRect();
      const panelRect = popover.getBoundingClientRect();
      const left = Math.max(12, Math.min(window.innerWidth - panelRect.width - 12, triggerRect.right - panelRect.width));
      let top = triggerRect.bottom + 8;
      if (top + panelRect.height > window.innerHeight - 12) top = triggerRect.top - panelRect.height - 8;
      panelHost.style.left = `${left}px`;
      panelHost.style.top = `${Math.max(12, top)}px`;
    }

    function setOpen(open) {
      panelOpen = open;
      panelHost.style.display = open ? 'block' : 'none';
      trigger.setAttribute('aria-expanded', String(open));
      if (open) requestAnimationFrame(positionPanel);
    }

    function mountNearLike() {
      if (!currentId) { host.style.display = 'none'; return; }
      const actions = document.querySelector('ytd-watch-metadata #top-level-buttons-computed')
        || document.querySelector('#top-level-buttons-computed');
      if (!actions) return;
      const like = actions.querySelector('ytd-segmented-like-dislike-button-renderer')
        || actions.querySelector('#segmented-like-button')
        || actions.firstElementChild;
      if (!like) return;
      if (host.parentElement !== like.parentElement) {
        like.after(host);
        console.log('[ACB] Worth it? YouTube: button shown for %s', currentId);
      }
      host.style.display = 'inline-flex';
      if (panelOpen) positionPanel();
    }

    function scheduleMount() {
      clearTimeout(mountTimer);
      mountTimer = setTimeout(mountNearLike, 250);
    }

    function addPart(parent, label, value) {
      const row = document.createElement('div');
      row.className = 'part';
      const name = document.createElement('span');
      name.className = 'part-label';
      name.textContent = label;
      const number = document.createElement('span');
      number.className = 'part-value';
      number.textContent = typeof value === 'number' && Number.isFinite(value) ? String(value) : '—';
      row.append(name, number);
      parent.append(row);
    }

    function render(status = '') {
      content.replaceChildren();
      if (currentRecord && !currentRecord.error && typeof currentRecord.score === 'number') {
        const summary = document.createElement('p');
        summary.className = `summary ${currentRecord.verdict === 'Watch' ? 'watch' : 'skip'}`;
        summary.textContent = `${currentRecord.verdict} · ${currentRecord.score}/100`;
        content.append(summary);
        if (currentRecord.fit != null) {
          const fit = document.createElement('p');
          fit.className = 'fit';
          fit.textContent = `Personal fit · ${currentRecord.fit}/100`;
          content.append(fit);
        }
        if (currentRecord.headline) {
          const payoff = document.createElement('p');
          payoff.className = 'payoff';
          payoff.textContent = currentRecord.headline;
          content.append(payoff);
        }
        if (currentRecord.reason) {
          const reason = document.createElement('p');
          reason.className = 'reason';
          reason.textContent = currentRecord.reason;
          content.append(reason);
        }
        const parts = document.createElement('div');
        parts.className = 'score-parts';
        for (const [key, label] of [['narrative', 'Narrative'], ['density', 'Useful content'], ['promise', 'Promise kept'], ['crowd', 'Viewer response']]) {
          addPart(parts, label, currentRecord.parts?.[key]);
        }
        content.append(parts);
        if (currentRecord.audience || currentRecord.fanAudience) {
          const audience = document.createElement('p');
          audience.className = 'audience';
          audience.textContent = `${currentRecord.audience || 'Commenters'}${currentRecord.fanAudience ? ' · mostly fan audience' : ''}`;
          content.append(audience);
        }
      } else if (currentRecord?.error) {
        const error = document.createElement('p');
        error.className = 'status error';
        error.textContent = `Couldn't score this video: ${currentRecord.error}`;
        content.append(error);
      }

      if (status) {
        const note = document.createElement('p');
        note.className = `status${status.startsWith('Couldn’t') ? ' error' : ''}`;
        note.textContent = status;
        content.append(note);
      }

      if (currentRecord?.score != null) {
        trigger.textContent = `Worth it? · ${currentRecord.score}`;
        trigger.classList.toggle('watch', currentRecord.verdict === 'Watch');
        trigger.classList.toggle('skip', currentRecord.verdict !== 'Watch');
      } else {
        trigger.textContent = pending ? 'Scoring…' : 'Score video';
        trigger.classList.remove('watch', 'skip');
      }

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'action';
      button.disabled = pending && !timedOut;
      button.textContent = pending ? 'Scoring this video…' : timedOut ? 'Check for result' : currentRecord?.score != null ? 'Score again' : 'Score this video';
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        timedOut ? checkCurrent() : scoreCurrent();
      });
      content.append(button);
      if (panelOpen) requestAnimationFrame(positionPanel);
    }

    async function loadScore(id, token) {
      try {
        const res = await chrome.runtime.sendMessage({ action: 'worthItScores', ids: [id] });
        if (token !== requestId || id !== currentId) return;
        if (res?.error) throw new Error(res.error);
        currentRecord = res?.scores?.[id] ?? null;
        console.log('[ACB] Worth it? YouTube: %s %s', id, currentRecord?.score != null
          ? `scored ${currentRecord.score}/100`
          : currentRecord?.skipped ? `skipped (${currentRecord.skipped})` : 'not scored yet');
        if (pending && currentRecord && (currentRecord.score != null || currentRecord.error || currentRecord.skipped) && currentRecord.scoredAt !== previousScoredAt) {
          pending = false;
          timedOut = false;
        }
        render(pending ? 'Scoring can take a few minutes. You can keep browsing.' : '');
      } catch (e) {
        if (token !== requestId) return;
        render(`Couldn’t check the score: ${e.message}`);
      }
    }

    async function scoreCurrent() {
      if (!currentId || pending) return;
      const id = currentId;
      const token = requestId;
      pending = true;
      timedOut = false;
      previousScoredAt = currentRecord?.scoredAt ?? null;
      startedAt = Date.now();
      render('Starting the local scorer…');
      try {
        const res = await chrome.runtime.sendMessage({
          action: 'worthItScoreNow', id, force: currentRecord?.score != null,
        });
        if (token !== requestId) return;
        if (res?.error) throw new Error(res.error);
        await loadScore(id, token);
      } catch (e) {
        if (token !== requestId) return;
        pending = false;
        render(`Couldn’t start scoring: ${e.message}`);
      }
    }

    async function checkCurrent() {
      const id = currentId;
      const token = requestId;
      timedOut = false;
      render('Checking the score store…');
      await loadScore(id, token);
      if (id !== currentId || token !== requestId) return;
      if (id && (!currentRecord?.scoredAt || currentRecord.scoredAt === previousScoredAt)) {
        timedOut = true;
        render('Scoring is still running. Check again in a moment.');
      }
    }

    function syncVideo() {
      const id = location.pathname === '/watch' || location.pathname.startsWith('/shorts/')
        ? videoIdFrom(location.href)
        : null;
      if (id === currentId) return;
      currentId = id;
      requestId++;
      currentRecord = null;
      pending = false;
      timedOut = false;
      previousScoredAt = null;
      setOpen(false);
      if (id) loadScore(id, requestId);
      else host.style.display = 'none';
    }

    document.addEventListener('pointerdown', (event) => {
      if (!panelOpen) return;
      const path = event.composedPath();
      if (path.includes(panelHost)) { event.stopPropagation(); return; }
      if (!path.includes(host)) setOpen(false);
    }, true);
    const observer = new MutationObserver(scheduleMount);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    syncVideo();
    scheduleMount();
    setInterval(() => {
      syncVideo();
      scheduleMount();
      if (currentId && pending) {
        if (Date.now() - startedAt > 10 * 60 * 1000) {
          pending = false;
          timedOut = true;
          render('Scoring is still running. Check again in a moment.');
        } else loadScore(currentId, requestId);
      }
    }, 5000);
    window.addEventListener('scroll', positionPanel, true);
    window.addEventListener('resize', positionPanel);
    window.addEventListener('yt-navigate-finish', syncVideo);
    window.addEventListener('popstate', syncVideo);
  },
});
