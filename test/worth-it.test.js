// "Worth it?" score core (#39): prompt inputs and the score formula. The two
// calibration videos from #35 are the anchor: the jumpy careers list must come
// out Skip and the narrative neuroscience podcast Watch.
import { describe, it, expect } from 'vitest';
import {
  parseVideoId, formatTime, buildTranscript, pickCaptionUrl, selectComments,
  crowdSummary, buildPrompt, parseRating, crowdPart, combineScore, WATCH_AT,
} from '../src/worth-it/score.js';

const stances = (o) => ({ praise: 0, takeaway: 0, correction: 0, question: 0, disappointment: 0, off_topic: 0, ...o });

// Ratings as the v3 run judged them (see #35).
const careers = {
  narrative: 40, promise: 40, worthMinutes: 7,
  comments: stances({ praise: 22, takeaway: 3, correction: 7, question: 14, disappointment: 9, off_topic: 12 }),
};
const podcast = {
  narrative: 70, promise: 55, worthMinutes: 70,
  comments: stances({ praise: 60, takeaway: 22, correction: 0, question: 2, disappointment: 1, off_topic: 18 }),
};

describe('parseVideoId', () => {
  it.each([
    ['4Vz6L8B73i4', '4Vz6L8B73i4'],
    ['https://www.youtube.com/watch?v=4Vz6L8B73i4&t=6006s', '4Vz6L8B73i4'],
    ['https://m.youtube.com/watch?v=Pyl5yyT7h-g', 'Pyl5yyT7h-g'],
    ['https://youtu.be/Pyl5yyT7h-g?si=x', 'Pyl5yyT7h-g'],
    ['https://www.youtube.com/shorts/Pyl5yyT7h-g', 'Pyl5yyT7h-g'],
    ['https://www.youtube-nocookie.com/embed/Pyl5yyT7h-g', 'Pyl5yyT7h-g'],
  ])('%s → %s', (input, id) => expect(parseVideoId(input)).toBe(id));

  it.each([undefined, '', 'not a url', 'https://example.com/watch?v=Pyl5yyT7h-g', 'https://youtube.com/watch?v=short', 'https://youtube.com/feed/subscriptions'])(
    'rejects %s', (input) => expect(parseVideoId(input)).toBeNull());
});

describe('formatTime', () => {
  it('formats minutes and hours', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(95.7)).toBe('1:35');
    expect(formatTime(10506)).toBe('2:55:06');
    expect(formatTime(-3)).toBe('0:00');
  });
});

describe('buildTranscript', () => {
  it('groups cues into 30-second lines with timestamps', () => {
    const json3 = {
      events: [
        { tStartMs: 0, segs: [{ utf8: 'hello' }, { utf8: ' world' }] },
        { tStartMs: 12000, segs: [{ utf8: '\n' }] },
        { tStartMs: 20000, segs: [{ utf8: 'again' }] },
        { tStartMs: 31000, segs: [{ utf8: 'next\nline' }] },
        { segs: [{}] },
        {},
      ],
    };
    expect(buildTranscript(json3)).toBe('[0:00] hello world again\n[0:30] next line');
  });

  it('is empty without captions', () => {
    expect(buildTranscript(undefined)).toBe('');
  });
});

describe('pickCaptionUrl', () => {
  const track = (url) => [{ ext: 'vtt', url: 'vtt' }, { ext: 'json3', url }];
  it('prefers a human English track over auto captions', () => {
    expect(pickCaptionUrl({ subtitles: { en: track('human') }, automatic_captions: { 'en-orig': track('auto') } })).toBe('human');
  });
  it('falls back to the auto original in the video language', () => {
    expect(pickCaptionUrl({ language: 'ta', automatic_captions: { 'ta-orig': track('tamil'), en: track('translated') } })).toBe('tamil');
  });
  it('returns null when there is no json3 track', () => {
    expect(pickCaptionUrl({ automatic_captions: { en: [{ ext: 'vtt', url: 'x' }] } })).toBeNull();
    expect(pickCaptionUrl(undefined)).toBeNull();
  });
});

describe('selectComments', () => {
  it('keeps top-level comments, most-liked first, tagging the creator and pins', () => {
    const out = selectComments([
      { text: 'reply', like_count: 999, parent: 'abc' },
      { text: 'ok', like_count: 3 },
      { text: 'subscribe!', like_count: 50, author_is_uploader: true, is_pinned: true, parent: 'root' },
      { text: 'line\nbreak' },
    ], 2);
    expect(out).toBe('- (50 likes) [CREATOR] [PINNED] subscribe!\n- (3 likes) ok');
  });
  it('trims long comments and handles none', () => {
    expect(selectComments([{ text: 'x'.repeat(500), like_count: 1 }], 5, 10)).toBe('- (1 likes) xxxxxxxxxx');
    expect(selectComments(undefined)).toBe('');
  });
});

describe('crowdSummary', () => {
  it('summarises SponsorBlock, DeArrow and Most Replayed', () => {
    const out = crowdSummary({
      info: { view_count: 1000, like_count: 15, duration: 600, heatmap: [
        { start_time: 300, value: 1 }, { start_time: 60, value: 0.5 }, { start_time: 0, value: 0.1 },
      ] },
      segments: [{ category: 'sponsor', segment: [30, 90] }, { category: 'intro', segment: [0, 30] }],
      branding: { titles: [{ title: 'Original', original: true }, { title: 'Plain title', original: false }] },
    });
    expect(out).toContain('likes 15 (1.50% of views)');
    expect(out).toContain('sponsor 0:30-1:30; intro 0:00-0:30');
    expect(out).toContain('SponsorBlock total: 1.5 min of 10 min');
    expect(out).toContain('DeArrow (viewer-rewritten title): Plain title');
    expect(out).toContain('Most Replayed peaks: 0:00 (0.10), 1:00 (0.50), 5:00 (1.00)');
  });
  it('says when crowd data is missing', () => {
    const out = crowdSummary({ info: {}, segments: 'Not Found', branding: {} });
    expect(out).toContain('(0.00% of views)');
    expect(out).toContain('SponsorBlock: nothing submitted');
    expect(out).toContain('DeArrow (viewer-rewritten title): none submitted');
    expect(out).toContain('Most Replayed: not available');
  });
});

describe('buildPrompt', () => {
  it('includes the rubric, profile and every evidence section', () => {
    const p = buildPrompt({
      info: { title: 'T', channel: 'C', duration: 125, chapters: [{ start_time: 65, title: 'Part 2' }], description: 'D' },
      transcript: '[0:00] hi', comments: '- (1 likes) ok', crowd: 'CROWD', profile: '  I like narratives  ',
    });
    for (const s of ['narrative (0-100)', 'I like narratives', 'Title: T', 'Length: 2:05', 'Chapters: 1:05 Part 2', '=== CROWD\nCROWD', '- (1 likes) ok', '[0:00] hi']) {
      expect(p).toContain(s);
    }
  });
  it('fills gaps when details are missing', () => {
    const p = buildPrompt({ transcript: '' });
    expect(p).toContain('No profile given.');
    expect(p).toContain('Chapters: none');
    expect(p).toContain('=== COMMENTS\nnone');
  });
});

describe('parseRating', () => {
  it('reads the JSON out of the model text and clamps it', () => {
    const r = parseRating('Here you go:\n{"narrative": 120, "promise_kept": -5, "worth_minutes": 7.5, "comments": {"praise": 3.4, "takeaway": "x"}, "audience": "fans", "headline": "H", "reason": "R"}');
    expect(r).toEqual({
      narrative: 100, promise: 0, worthMinutes: 7.5,
      fit: null,
      comments: stances({ praise: 3 }),
      audience: 'fans', headline: 'H', reason: 'R',
    });
  });
  it('throws when there is no usable rating', () => {
    expect(() => parseRating('sorry')).toThrow('no JSON');
    expect(() => parseRating('{"narrative": 50}')).toThrow('missing');
    expect(() => parseRating(undefined)).toThrow('no JSON');
  });
  it('defaults optional text fields', () => {
    const r = parseRating('{"narrative": 1, "promise_kept": 2, "worth_minutes": -3}');
    expect(r.worthMinutes).toBe(0);
    expect(r).toMatchObject({ audience: '', headline: '', reason: '' });
  });
});

describe('crowdPart', () => {
  it('is unknown with too few specific comments', () => {
    expect(crowdPart(stances({ praise: 40, takeaway: 2, correction: 1 }))).toEqual({ value: null, trust: 0 });
  });
  it('rewards takeaways and penalises corrections and disappointment', () => {
    expect(crowdPart(stances({ takeaway: 10 })).value).toBe(100);
    expect(crowdPart(stances({ correction: 5, disappointment: 5 })).value).toBe(0);
    expect(crowdPart(careers.comments)).toMatchObject({ value: 16, trust: 1, fans: false });
  });
  it('halves trust for a fan audience', () => {
    expect(crowdPart(podcast.comments)).toMatchObject({ value: 96, trust: 0.5, fans: true });
  });
});

describe('combineScore', () => {
  it('separates the calibration pair: careers list → Skip, neuroscience podcast → Watch', () => {
    const a = combineScore(careers, 38 * 60);
    const b = combineScore(podcast, 175 * 60);
    expect(a).toMatchObject({ verdict: 'Skip', parts: { narrative: 40, density: 18, promise: 40, crowd: 16 } });
    expect(b).toMatchObject({ verdict: 'Watch', fanAudience: true, parts: { density: 40, crowd: 96 } });
    expect(a.score).toBeLessThan(WATCH_AT - 15);
    expect(b.score).toBeGreaterThan(WATCH_AT + 10);
  });

  it('drops the crowd part and re-weights when comments say nothing', () => {
    const r = combineScore({ narrative: 80, promise: 80, worthMinutes: 10, comments: stances({}) }, 600);
    expect(r.parts.crowd).toBeNull();
    expect(r.weights.crowd).toBe(0);
    expect(r.score).toBe(87); // (0.35*80 + 0.25*100 + 0.15*80) / 0.75 = 86.7
    expect(r.verdict).toBe('Watch');
  });

  it('caps density at 100 and survives a zero-length video', () => {
    const r = combineScore({ narrative: 0, promise: 0, worthMinutes: 50, comments: stances({}) }, 0);
    expect(r.parts.density).toBe(100);
  });
});
