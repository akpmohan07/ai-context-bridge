import { ContentSource } from './base.js';
import { Budget } from '../core/budget.js';
import { Formatter } from '../core/formatter.js';
import { createContentDocument } from '../core/schema.js';
import { createOpenInAI } from '../ui/open-in-ai.js';
import { pageContext } from '../second-viewer/youtube-adapter.js';
import { buildBody, parseComments, watchVideoId } from './youtube-parse.js';

const CONTEXT_TIMEOUT_MS = 20_000;
const COMMENT_WORD_BUDGET = 1000;

const timeout = (ms) => new Promise((_, reject) => {
    setTimeout(() => reject(new Error('YouTube took too long to answer, reload the page and try again')), ms);
});

export class YouTubeSource extends ContentSource {
    constructor() {
        super({ name: 'YouTube' });
        this._loading = null; // { id, promise } for the video on screen
    }

    isMatch() {
        return !!watchVideoId(location.href);
    }

    // Details and captions, read once per video. Starts when the menu opens, so
    // it's usually ready by the time a destination is picked.
    _context() {
        const id = watchVideoId(location.href);
        if (!id) return Promise.reject(new Error('no video on this page'));
        if (this._loading?.id === id) return this._loading.promise;

        const promise = Promise.race([pageContext(), timeout(CONTEXT_TIMEOUT_MS)]).then((ctx) => {
            // With a videoId, `error` only means the captions failed.
            if (!ctx?.videoId) throw new Error(ctx?.error || 'could not read this video');
            if (ctx.videoId !== id) throw new Error('the video changed, try again');
            console.log('[ACB] YouTube: %s read, transcript: %s', id, ctx.srv3 ? `yes (${ctx.track?.via})` : `no (${ctx.error})`);
            return ctx;
        });
        const entry = { id, promise };
        this._loading = entry;
        // Keep only a complete result; anything else is retried on the next click.
        const forget = () => { if (this._loading === entry) this._loading = null; };
        promise.then((ctx) => { if (!ctx.srv3) forget(); }, forget);
        return promise;
    }

    async fetchContent() {
        const ctx = await this._context();
        return createContentDocument({
            title: ctx.title,
            body: buildBody(ctx),
            sourceUrl: `https://www.youtube.com/watch?v=${ctx.videoId}`,
            platform: 'youtube',
            community: ctx.channel ?? '',
            items: parseComments(document.querySelectorAll('ytd-comment-thread-renderer'), ctx.videoId),
        });
    }

    async getFormattedContent() {
        const doc = await this.fetchContent();
        // The transcript has its own limit (youtube-parse.js), so comments get
        // a budget of their own instead of what the transcript leaves over.
        const { items } = Budget.trim({ items: doc.items }, COMMENT_WORD_BUDGET);
        return Formatter.format({ ...doc, items }, {
            communityLabel: 'Channel',
            titleLabel: 'Video',
            bodyLabel: 'Details',
            scoreLabel: '👍',
            itemsLabel: 'Top comments',
        });
    }

    injectUI(actions) {
        const { button, close } = createOpenInAI({
            ...actions,
            onOpen: () => this._context().catch(() => {}), // reported on click
        });

        const mount = () => {
            if (!this.isMatch()) { button.remove(); return; }
            const row = document.querySelector('ytd-watch-metadata #top-level-buttons-computed');
            if (!row || button.parentElement === row) return;
            const like = row.querySelector(':scope > segmented-like-dislike-button-view-model, :scope > ytd-segmented-like-dislike-button-renderer')
                ?? row.firstElementChild;
            if (!like) return; // the row isn't filled in yet
            like.after(button);
            console.log('[ACB] YouTube: Open in AI button shown');
        };

        // YouTube is a single-page app that redraws this row, so keep watching.
        let timer = null;
        const schedule = () => { timer ??= setTimeout(() => { timer = null; mount(); }, 250); };
        new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
        // The event also fires late on first load, so close the menu only when
        // the video really changed.
        let shown = watchVideoId(location.href);
        window.addEventListener('yt-navigate-finish', () => {
            const id = watchVideoId(location.href);
            if (id !== shown) close();
            shown = id;
            schedule();
        });
        mount();
    }
}
