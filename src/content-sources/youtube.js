import { ContentSource } from './base.js';
import { Formatter } from '../core/formatter.js';
import { createContentDocument } from '../core/schema.js';
import { createOpenInAI } from '../ui/open-in-ai.js';
import { pageContext } from '../second-viewer/youtube-adapter.js';
import { buildBody, commentItems, watchVideoId } from './youtube-parse.js';

const CONTEXT_TIMEOUT_MS = 20_000;
const COMMENTS_TIMEOUT_MS = 8_000;
const TOP_COMMENT_WORDS = 1500;
const LATEST_COMMENT_WORDS = 1000;

const timeout = (ms) => new Promise((_, reject) => {
    setTimeout(() => reject(new Error('YouTube took too long to answer, reload the page and try again')), ms);
});

// Asks the page-world script (youtube-main.content.js) for the comments. They're
// extra, so any failure means "none" rather than holding up the transcript.
function pageComments(videoId) {
    return new Promise((resolve) => {
        const req = crypto.randomUUID();
        const finish = (result) => {
            clearTimeout(timer);
            document.removeEventListener('acb-comments', onReply);
            if (result.error) console.warn('[ACB] YouTube: no comments:', result.error);
            resolve({ top: result.top ?? [], latest: result.latest ?? [] });
        };
        const onReply = (e) => {
            const msg = JSON.parse(e.detail || '{}');
            if (msg.req === req) finish(msg.result);
        };
        const timer = setTimeout(() => finish({ error: 'timed out' }), COMMENTS_TIMEOUT_MS);
        document.addEventListener('acb-comments', onReply);
        document.dispatchEvent(new CustomEvent('acb-get-comments', { detail: JSON.stringify({ req, videoId }) }));
    });
}

export class YouTubeSource extends ContentSource {
    constructor() {
        super({ name: 'YouTube' });
        this._loading = null; // { id, promise } for the video on screen
    }

    isMatch() {
        return !!watchVideoId(location.href);
    }

    // Details, captions and comments, read once per video. Starts when the menu opens, so
    // it's usually ready by the time a destination is picked.
    _context() {
        const id = watchVideoId(location.href);
        if (!id) return Promise.reject(new Error('no video on this page'));
        if (this._loading?.id === id) return this._loading.promise;

        const promise = Promise.all([
            Promise.race([pageContext(), timeout(CONTEXT_TIMEOUT_MS)]),
            pageComments(id),
        ]).then(([ctx, comments]) => {
            // With a videoId, `error` only means the captions failed.
            if (!ctx?.videoId) throw new Error(ctx?.error || 'could not read this video');
            if (ctx.videoId !== id) throw new Error('the video changed, try again');
            console.log('[ACB] YouTube: %s read, transcript: %s, comments: %d top, %d latest', id,
                ctx.srv3 ? `yes (${ctx.track?.via})` : `no (${ctx.error})`, comments.top.length, comments.latest.length);
            return { ...ctx, comments };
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
            items: commentItems(ctx.comments.top, TOP_COMMENT_WORDS),
        });
    }

    async getFormattedContent() {
        const { comments } = await this._context();
        const main = Formatter.format(await this.fetchContent(), {
            communityLabel: 'Channel',
            titleLabel: 'Video',
            bodyLabel: 'Details',
            scoreLabel: '👍',
            itemsLabel: 'Top comments',
        });
        const latest = Formatter.format(
            { items: commentItems(comments.latest, LATEST_COMMENT_WORDS) },
            { scoreLabel: '👍', itemsLabel: 'Latest comments' },
        );
        return [main, latest].filter(Boolean).join('\n\n');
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
