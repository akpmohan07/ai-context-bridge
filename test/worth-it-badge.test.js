// "Worth it?" badge helpers (#39).
import { describe, it, expect } from 'vitest';
import { videoIdFrom, badgeView } from '../src/worth-it/badge.js';

describe('videoIdFrom', () => {
  it.each([
    ['https://i.ytimg.com/vi/4Vz6L8B73i4/hqdefault.jpg', '4Vz6L8B73i4'],
    ['https://i.ytimg.com/vi_webp/4Vz6L8B73i4/maxresdefault.webp', '4Vz6L8B73i4'],
    ['https://www.youtube.com/watch?v=Pyl5yyT7h-g&t=10', 'Pyl5yyT7h-g'],
    ['https://www.youtube.com/watch?feature=share&v=Pyl5yyT7h-g', 'Pyl5yyT7h-g'],
    ['https://youtu.be/Pyl5yyT7h-g', 'Pyl5yyT7h-g'],
    ['https://www.youtube.com/shorts/Pyl5yyT7h-g', 'Pyl5yyT7h-g'],
    ['https://www.youtube-nocookie.com/embed/Pyl5yyT7h-g', 'Pyl5yyT7h-g'],
    ['url("https://i.ytimg.com/vi/4Vz6L8B73i4/mqdefault.jpg")', '4Vz6L8B73i4'],
    ['https://www.inoreader.com/img_proxy?u=https%3A%2F%2Fi.ytimg.com%2Fvi%2F4Vz6L8B73i4%2Fhqdefault.jpg', '4Vz6L8B73i4'],
    // Real Inoreader card thumbnail (camo proxy, base64 of the ytimg URL).
    ['background-image: url("https://www.inoreader.com/camo/sIDodgpMvgQtEXrk0jILreNkEVYKks5YJwIAPDSDFu38,q80,600x450,pf,b64/aHR0cHM6Ly9pLnl0aW1nLmNvbS92aS9DNkRFTlkzcmdxZy9ocWRlZmF1bHQuanBn"); --ar-thumb-fad', 'C6DENY3rgqg'],
  ])('%s → %s', (text, id) => expect(videoIdFrom(text)).toBe(id));

  it.each([null, '', 'https://example.com/x.jpg', 'https://youtu.be/tooLongVideoId12', 'https://x.com/%E0%A4%A', 'https://www.inoreader.com/camo/x,b64/!!!notbase64', 'https://www.inoreader.com/camo/x,b64/aGVsbG8='])(
    'finds nothing in %s', (text) => expect(videoIdFrom(text)).toBeNull());
});

describe('badgeView', () => {
  it('shows Watch and Skip scores with the reason', () => {
    expect(badgeView({ score: 58, verdict: 'Watch', reason: 'solid demos' }))
      .toEqual({ text: '58', tone: 'watch', title: 'Worth it? 58/100 · Watch — solid demos' });
    expect(badgeView({ score: 38, verdict: 'Skip' }))
      .toEqual({ text: '38', tone: 'skip', title: 'Worth it? 38/100 · Skip' });
  });
  it('shows nothing for unscored, skipped or failed videos', () => {
    expect(badgeView(null)).toBeNull();
    expect(badgeView({ skipped: 'live or upcoming' })).toBeNull();
    expect(badgeView({ error: 'no transcript' })).toBeNull();
    expect(badgeView({ verdict: 'Watch' })).toBeNull();
  });
});
