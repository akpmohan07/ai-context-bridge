import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildBody, capTranscript, commentItems, parseLikes, srv3ToTranscript, timestamp, watchVideoId,
} from '../src/content-sources/youtube-parse.js';
import { fetchComments } from '../src/content-sources/youtube-comments.js';
import { GeminiPlatform } from '../src/ai-platforms/gemini.js';

const srv3 = (ps) => `<?xml version="1.0" encoding="utf-8" ?><timedtext format="3"><body>${ps}</body></timedtext>`;

describe('watchVideoId', () => {
  it('reads the ID on watch pages only', () => {
    expect(watchVideoId('https://www.youtube.com/watch?v=abc&t=10s')).toBe('abc');
    expect(watchVideoId('https://www.youtube.com/shorts/abc')).toBeNull();
    expect(watchVideoId('https://www.youtube.com/')).toBeNull();
  });
});

describe('timestamp', () => {
  it('adds hours only when needed', () => {
    expect(timestamp(65.9)).toBe('1:05');
    expect(timestamp(3725)).toBe('1:02:05');
  });
});

describe('srv3ToTranscript', () => {
  it('joins word segments, decodes entities, skips blanks, one paragraph a minute', () => {
    const xml = srv3(
      '<p t="0" d="900"><s>it&#39;s</s><s t="200"> on</s></p><p t="900" a="1">\n</p>' +
      '<p t="30000">two\nlines</p><p t="61000">next</p>');
    expect(srv3ToTranscript(xml)).toBe("[0:00] it's on two lines\n[1:01] next");
  });
});

describe('capTranscript', () => {
  it('leaves a short one alone', () => {
    expect(capTranscript('abc', 3)).toEqual({ text: 'abc', cut: false });
  });
  it('cuts at a paragraph, or hard when there is none', () => {
    expect(capTranscript('aaaa\nbbbb', 6)).toEqual({ text: 'aaaa', cut: true });
    expect(capTranscript('aaaaaaaa', 6)).toEqual({ text: 'aaaaaa', cut: true });
  });
});

describe('parseLikes', () => {
  it('reads plain, grouped and short numbers', () => {
    expect(['12', ' 1.2K ', '3M', '1,234', '', undefined].map(parseLikes)).toEqual([12, 1200, 3e6, 1234, 0, 0]);
  });
});

describe('commentItems', () => {
  const c = (text, more = {}) => ({ id: text, author: '@ann', owner: false, when: '1 day ago', likes: '1.2K', text, ...more });
  it("keeps YouTube's order, labels them, and skips one that doesn't fit", () => {
    const items = commentItems([c('one two', { owner: true }), c('far too long for this'), c('ok', { when: '', likes: ' ' })], 3);
    expect(items.map((i) => [i.author, i.score, i.text])).toEqual([
      ['@ann (channel owner, 1 day ago)', 1200, 'one two'], ['@ann', 0, 'ok'],
    ]);
  });
});

describe('fetchComments', () => {
  const entity = (id, replyLevel = 0) => ({ payload: { commentEntityPayload: {
    properties: { commentId: id, content: { content: `text\n${id}` }, publishedTime: 'now', replyLevel },
    author: { displayName: '@' + id }, toolbar: { likeCountNotliked: '3' },
  } } });
  const page = (ids, next, extra = {}) => ({
    frameworkUpdates: { entityBatchUpdate: { mutations: [{}, ...ids.map((i) => entity(i)), entity('reply', 1)] } },
    onResponseReceivedEndpoints: [{ appendContinuationItemsAction: { continuationItems: next
      ? [{ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: next } } } }] : [] } }],
    ...extra,
  });
  const command = (token) => ({ serviceEndpoint: { continuationCommand: { token } } });
  const watch = { contents: [{ itemSectionRenderer: { sectionIdentifier: 'related', token: 'no' } },
    { itemSectionRenderer: { sectionIdentifier: 'comment-item-section', contents: [{ token: 'T1' }] } }] };
  const responses = {
    T1: page(['a', 'b'], 'T2', { header: { sortFilterSubMenuRenderer: { subMenuItems: [command('T1'), command('N1')] } } }),
    T2: page(['c'], 'T3'), T3: page(['never']), N1: page(['b', 'x'], 'N2'), N2: page(['y']),
  };
  const post = (over = {}) => async ({ videoId, continuation }) => {
    if (videoId) return watch;
    const r = { ...responses, ...over }[continuation];
    if (!r) throw new Error('down');
    return r;
  };
  const ids = ({ top, latest }) => [top, latest].map((l) => l.map((c) => c.id).join(''));

  it('reads two pages of each sort, without replies or repeats', async () => {
    const result = await fetchComments('v', post());
    expect(ids(result)).toEqual(['abc', 'xy']);
    expect(result.top[0]).toEqual({ id: 'a', author: '@a', owner: false, when: 'now', likes: '3', text: 'text a' });
  });
  it('keeps what it has when a later page or the Newest sort fails', async () => {
    expect(ids(await fetchComments('v', post({ T2: null, N1: null })))).toEqual(['ab', '']);
  });
  it('is empty when comments are turned off', async () => {
    expect(await fetchComments('v', async () => ({}))).toEqual({ top: [], latest: [] });
  });
});

describe('buildBody', () => {
  it('has facts, description and a labelled transcript', () => {
    expect(buildBody({
      videoId: 'abc', published: '2026-01-02T00:00:00-08:00', length: 65, description: ' About ',
      srv3: srv3('<p t="0">hi</p>'), track: { language: 'en', auto: true },
    })).toBe('https://www.youtube.com/watch?v=abc · published 2026-01-02 · length 1:05\n\nDescription:\nAbout\n\nTranscript (en, auto-generated):\n[0:00] hi');
  });
  it('says when there is no transcript', () => {
    expect(buildBody({ videoId: 'abc', srv3: null })).toContain('[No transcript was available');
  });
  it('says when the transcript or description was cut', () => {
    const body = buildBody({ videoId: 'abc', description: 'd'.repeat(3000), srv3: srv3(`<p t="0">${'x'.repeat(200_000)}</p>`) });
    expect(body).toContain('d…');
    expect(body).toContain('[Transcript cut here');
  });
});

describe('blocked popup', () => {
  afterEach(() => vi.restoreAllMocks());
  it('asks the background to open the tab', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    const send = vi.fn(() => Promise.resolve());
    const before = chrome.runtime;
    chrome.runtime = { ...before, sendMessage: send };
    await new GeminiPlatform().openWithContext('x');
    chrome.runtime = before;
    expect(send).toHaveBeenCalledWith({ action: 'openHandoffTab', url: expect.stringContaining('gemini.google.com/app#acb=') });
  });
});
