// "Worth it?" nightly batch selection (#39).
import { describe, it, expect } from 'vitest';
import { feedUrlsFromOpml, parseFeed, pickBatch, skipReason } from '../src/worth-it/feeds.js';

describe('feedUrlsFromOpml', () => {
  it('keeps YouTube feeds, switches channels to long-form playlists, drops duplicates', () => {
    const opml = `<opml><body>
      <outline text="Eng"><outline type="rss" xmlUrl="https://www.youtube.com/feeds/videos.xml?channel_id=UC9-y-6csu5WGm29I7JiwpnA"/></outline>
      <outline type="rss" xmlUrl="https://www.youtube.com/feeds/videos.xml?playlist_id=UULF9-y-6csu5WGm29I7JiwpnA"/>
      <outline type="rss" xmlUrl="https://www.youtube.com/feeds/videos.xml?channel_id=UCshort&amp;x=1"/>
      <outline type="rss" xmlUrl="https://example.com/blog.rss"/>
    </body></opml>`;
    expect(feedUrlsFromOpml(opml)).toEqual([
      'https://www.youtube.com/feeds/videos.xml?playlist_id=UULF9-y-6csu5WGm29I7JiwpnA',
      'https://www.youtube.com/feeds/videos.xml?channel_id=UCshort&x=1',
    ]);
  });
  it('is empty for nothing', () => expect(feedUrlsFromOpml(undefined)).toEqual([]));
});

describe('parseFeed', () => {
  it('reads id, title, channel and date from each entry', () => {
    const xml = `<feed><entry>
        <yt:videoId>4Vz6L8B73i4</yt:videoId><title>Focus &amp; Memory &quot;10X&quot; &#39;guide&#39; &lt;3&gt;</title>
        <author>\n <name>Raj Shamani</name></author><published>2026-11-20T10:00:00+00:00</published>
      </entry><entry><title>no id</title></entry><entry><yt:videoId>Pyl5yyT7h-g</yt:videoId></entry></feed>`;
    expect(parseFeed(xml)).toEqual([
      { id: '4Vz6L8B73i4', title: 'Focus & Memory "10X" \'guide\' <3>', channel: 'Raj Shamani', published: '2026-11-20T10:00:00+00:00' },
      { id: 'Pyl5yyT7h-g', title: '', channel: '', published: null },
    ]);
    expect(parseFeed(undefined)).toEqual([]);
  });
});

describe('pickBatch', () => {
  const now = Date.parse('2026-11-24T02:00:00Z');
  const v = (id, published) => ({ id, published });
  it('takes recent, unscored videos, newest first, up to the limit', () => {
    const videos = [
      v('old', '2026-11-10T00:00:00Z'),
      v('a', '2026-11-22T00:00:00Z'),
      v('b', '2026-11-23T00:00:00Z'),
      v('b', '2026-11-23T00:00:00Z'),
      v('done', '2026-11-23T12:00:00Z'),
      v('c', '2026-11-23T20:00:00Z'),
      v('nodate', null),
    ];
    const store = { videos: { done: { score: 40 } } };
    expect(pickBatch(videos, store, { now, limit: 2 }).map(x => x.id)).toEqual(['c', 'b']);
    expect(pickBatch(videos, undefined, { now }).map(x => x.id)).toEqual(['c', 'done', 'b', 'a']);
  });
  it('uses sensible defaults', () => {
    expect(pickBatch([v('x', new Date().toISOString())], { videos: {} })).toHaveLength(1);
  });
});

describe('skipReason', () => {
  it('skips live, upcoming and short videos', () => {
    expect(skipReason({ live_status: 'is_upcoming', duration: 3600 })).toBe('live or upcoming');
    expect(skipReason({ live_status: 'is_live' })).toBe('live or upcoming');
    expect(skipReason({ duration: 254 })).toBe('shorter than 10 min');
    expect(skipReason({ duration: 600 }, 10)).toBeNull();
    expect(skipReason(undefined)).toBe('shorter than 10 min');
  });
});
