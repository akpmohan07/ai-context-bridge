import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pageControl } from '../src/ui/page-control.js';

const html = readFileSync(resolve(__dirname, '../entrypoints/popup/index.html'), 'utf8');

describe('pageControl', () => {
  it.each([
    ['https://claude.ai/chat/1', 'claude', 'claudeTimerEnabled'],
    ['https://chatgpt.com/c/1', 'chatgpt', 'chatgptEnabled'],
    ['https://gemini.google.com/app', 'gemini', 'geminiTimerEnabled'],
    ['https://www.reddit.com/r/x/comments/1', 'sources', 'redditEnabled'],
    ['https://someone.medium.com/post', 'sources', 'mediumEnabled'],
    ['https://www.youtube.com/watch?v=1', 'sources', 'youtubeEnabled'],
    ['https://www.inoreader.com/feed/1', null, 'worthItEnabled'],
  ])('%s', (url, section, control) => {
    expect(pageControl(url)).toEqual({ section, control });
    expect(html).toContain(`id="${control}"`);
    if (section) expect(html).toContain(`data-section="${section}"`);
  });

  it.each(['https://example.com/', 'https://notclaude.ai/', 'https://google.com/?q=claude.ai', 'chrome://newtab/', '', undefined])(
    'nothing for %s', (url) => expect(pageControl(url)).toEqual({ section: null, control: null }));
});
