// Pure helpers for the YouTube source (#44): caption XML and comment elements
// in, text out. No chrome, no fetch — unit-tested in test/youtube.test.js.
import { createItem } from '../core/schema.js';

// About 12,000 words, or 80 minutes of speech. Counted in characters so it also
// holds for languages written without spaces.
export const MAX_TRANSCRIPT_CHARS = 70_000;
const MAX_DESCRIPTION_CHARS = 2_000;
const PARAGRAPH_SECONDS = 60;

export function timestamp(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const pad = (n) => String(n).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

// The video ID of a watch page, or null anywhere else on YouTube.
export function watchVideoId(url) {
    const u = new URL(url);
    return u.pathname === '/watch' ? u.searchParams.get('v') : null;
}

// YouTube's srv3 captions (<p t="ms">, words optionally in <s>) → one
// "[m:ss] text" paragraph per minute.
export function srv3ToTranscript(srv3) {
    const xml = new DOMParser().parseFromString(srv3, 'text/xml');
    const paragraphs = [];
    let current = null;
    for (const p of xml.querySelectorAll('p')) {
        const text = p.textContent.replace(/\s+/g, ' ').trim();
        if (!text) continue;
        const start = Number(p.getAttribute('t')) / 1000 || 0;
        if (!current || start - current.start >= PARAGRAPH_SECONDS) {
            current = { start, lines: [] };
            paragraphs.push(current);
        }
        current.lines.push(text);
    }
    return paragraphs.map((p) => `[${timestamp(p.start)}] ${p.lines.join(' ')}`).join('\n');
}

// Cuts at a paragraph boundary where there is one.
export function capTranscript(transcript, max = MAX_TRANSCRIPT_CHARS) {
    if (transcript.length <= max) return { text: transcript, cut: false };
    const end = transcript.lastIndexOf('\n', max);
    return { text: transcript.slice(0, end > 0 ? end : max), cut: true };
}

// "1.2K" → 1200. Anything unreadable counts as 0.
export function parseLikes(text) {
    const m = /^([\d.,]+)\s*([KMB])?$/i.exec((text ?? '').trim());
    if (!m) return 0;
    const unit = { K: 1e3, M: 1e6, B: 1e9 }[m[2]?.toUpperCase()];
    return unit
        ? Math.round(parseFloat(m[1].replace(',', '.')) * unit)
        : Number(m[1].replace(/[.,]/g, ''));
}

// Top-level comments already loaded on the page. YouTube keeps the previous
// video's comments around for a moment after navigating, so each one must link
// to this video.
export function parseComments(threads, videoId) {
    const items = [];
    for (const thread of threads) {
        const href = thread.querySelector('#published-time-text a')?.getAttribute('href');
        if (!href || new URL(href, 'https://www.youtube.com').searchParams.get('v') !== videoId) continue;
        const text = thread.querySelector('#content-text')?.textContent.replace(/\s+/g, ' ').trim();
        if (!text) continue;
        items.push(createItem({
            author: thread.querySelector('#author-text')?.textContent.trim() ?? '',
            score: parseLikes(thread.querySelector('#vote-count-middle')?.textContent),
            text,
        }));
    }
    return items;
}

// Everything about the video except its title, channel and comments.
// ctx is what videoContext() in second-viewer/youtube-captions.js returns.
export function buildBody(ctx) {
    const facts = [
        `https://www.youtube.com/watch?v=${ctx.videoId}`,
        ctx.published && `published ${ctx.published.slice(0, 10)}`,
        ctx.length && `length ${timestamp(ctx.length)}`,
    ].filter(Boolean).join(' · ');

    const parts = [facts];
    const description = (ctx.description ?? '').trim();
    if (description) {
        const cut = description.length > MAX_DESCRIPTION_CHARS;
        parts.push(`Description:\n${description.slice(0, MAX_DESCRIPTION_CHARS)}${cut ? '…' : ''}`);
    }

    const { text, cut } = capTranscript(ctx.srv3 ? srv3ToTranscript(ctx.srv3) : '');
    if (text) {
        const label = [ctx.track?.language, ctx.track?.auto && 'auto-generated'].filter(Boolean).join(', ');
        parts.push(`Transcript${label ? ` (${label})` : ''}:\n${text}`);
        if (cut) parts.push('[Transcript cut here because of its length. The rest of the video is not included.]');
    } else {
        parts.push('[No transcript was available for this video.]');
    }
    return parts.join('\n\n');
}
