import { Theme } from './theme.js';
import { createMenuItem } from './menu-item.js';

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

export function showToast(message) {
    document.querySelectorAll('.acb-toast').forEach((n) => n.remove());
    const toast = document.createElement('div');
    toast.className = 'acb-toast';
    toast.setAttribute('role', 'status');
    toast.style.cssText = `
        position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
        background: ${Theme.ui.toastBg}; color: ${Theme.ui.toastText};
        padding: 10px 20px; border-radius: 20px; font: 500 14px ${FONT};
        z-index: 99999; pointer-events: none; white-space: nowrap;
    `;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// "Open in AI" button plus its dropdown. Returns the button for the caller to
// place, and close(). The dropdown lives in <body> with fixed positioning, so
// the host page's overflow rules can't clip it.
// onOpen runs as the menu opens, e.g. to start loading what will be sent.
export function createOpenInAI({ destinations, openIn, copyForAI, onOpen }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'acb-open-in-ai';
    button.textContent = 'Open in AI ▾';
    button.setAttribute('aria-label', 'Open with AI');
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-expanded', 'false');
    button.style.cssText = `
        display: inline-flex; align-items: center; flex-shrink: 0;
        height: 36px; margin: 0 8px; padding: 0 14px;
        border: none; border-radius: 18px; cursor: pointer;
        background: ${Theme.ui.triggerBg}; color: white;
        font: 500 14px ${FONT}; white-space: nowrap;
    `;
    button.addEventListener('mouseenter', () => { button.style.background = Theme.ui.triggerHoverBg; });
    button.addEventListener('mouseleave', () => { button.style.background = Theme.ui.triggerBg; });

    const menu = document.createElement('div');
    menu.className = 'acb-open-in-ai-menu';
    menu.setAttribute('role', 'menu');
    menu.style.cssText = `
        display: none; flex-direction: column; position: fixed; z-index: 99999;
        min-width: 200px; padding: 4px 0; overflow: hidden;
        background: ${Theme.ui.dropdownBg}; border: 1px solid ${Theme.ui.dropdownBorder};
        border-radius: 12px; box-shadow: 0 4px 20px ${Theme.ui.shadow};
    `;

    const close = () => {
        menu.style.display = 'none';
        button.setAttribute('aria-expanded', 'false');
    };
    const place = () => {
        if (menu.style.display === 'none') return;
        const at = button.getBoundingClientRect();
        const size = menu.getBoundingClientRect();
        const below = at.bottom + 8;
        const fits = below + size.height <= window.innerHeight - 8;
        menu.style.top = `${fits ? below : Math.max(8, at.top - size.height - 8)}px`;
        menu.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - size.width - 8))}px`;
    };
    const open = () => {
        if (!menu.isConnected) document.body.appendChild(menu);
        menu.style.display = 'flex';
        place();
        button.setAttribute('aria-expanded', 'true');
        onOpen?.();
    };

    const addItem = (label, theme, icon, run) => {
        menu.appendChild(createMenuItem({
            label,
            accentColor: theme.accent,
            bgGradient: `linear-gradient(135deg, ${theme.bg} 0%, ${theme.bgTo} 100%)`,
            icon,
            onClick: async () => {
                close();
                try {
                    await run();
                } catch (e) {
                    console.warn('[ACB] Open in AI failed:', e);
                    showToast(`Couldn't do that: ${e.message}`);
                }
            },
        }));
    };
    for (const dest of destinations) {
        addItem(dest.label, Theme[dest.theme], 'arrow', async () => {
            showToast(`Opening in ${dest.platform.name}…`);
            await openIn(dest.platform);
        });
    }
    addItem('Copy for AI', Theme.copy, 'copy', async () => {
        await copyForAI();
        showToast('Copied to clipboard!');
    });

    button.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        menu.style.display === 'none' ? open() : close();
    });
    // Capture phase: YouTube stops some clicks from reaching the document.
    document.addEventListener('click', (e) => {
        if (!menu.contains(e.target) && !button.contains(e.target)) close();
    }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);

    return { button, close };
}
