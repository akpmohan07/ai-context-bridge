import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildBody, capTranscript, parseComments, parseLikes, srv3ToTranscript, timestamp, watchVideoId,
} from '../src/content-sources/youtube-parse.js';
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

describe('parseComments', () => {
  const thread = (v, text, likes = '5') => {
    const el = document.createElement('div');
    el.innerHTML = `<a id="author-text"> @ann </a><span id="published-time-text"><a href="/watch?v=${v}&lc=1">1d</a></span>
      <span id="content-text">${text}</span><span id="vote-count-middle">${likes}</span>`;
    return el;
  };
  it("drops the previous video's comments and empty ones", () => {
    const items = parseComments([thread('new', 'good\n one'), thread('old', 'stale'), thread('new', ' '), document.createElement('div')], 'new');
    expect(items).toEqual([{ author: '@ann', score: 5, text: 'good one', depth: 0, children: [] }]);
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
    const body = buildBody({ videoId: 'abc', description: 'd'.repeat(3000), srv3: srv3(`<p t="0">${'x'.repeat(80_000)}</p>`) });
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
