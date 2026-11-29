import { describe, it, expect } from 'vitest';
import {
  watchIdFromPath,
  chooseTextTrack,
  trackInfo,
  describeVideo,
  displayTitle,
  findTimedTextUrls,
} from '../src/second-viewer/netflix-data.js';

// Shapes as Netflix's player returns them (getTimedTextTrackList), trimmed.
const track = (bcp47, raw, extra = {}) => ({
  trackId: `T:${bcp47}:${raw}`,
  bcp47,
  displayName: { en: 'English', de: 'German', fr: 'French' }[bcp47] || bcp47,
  rawTrackType: raw,
  isNoneTrack: false,
  isForcedNarrative: false,
  isImageBased: false,
  ...extra,
});
const OFF = track(null, 'SUBTITLES', { isNoneTrack: true, displayName: 'Off' });

describe('watchIdFromPath', () => {
  it('reads the id from /watch/<id>', () => {
    expect(watchIdFromPath('/watch/81019214')).toBe('81019214');
    expect(watchIdFromPath('/watch/81019214/')).toBe('81019214');
  });
  it('is null elsewhere', () => {
    expect(watchIdFromPath('/browse')).toBeNull();
    expect(watchIdFromPath('/title/80237957')).toBeNull();
    expect(watchIdFromPath('')).toBeNull();
    expect(watchIdFromPath(undefined)).toBeNull();
  });
});

describe('chooseTextTrack', () => {
  it('prefers English [CC]', () => {
    const tracks = [OFF, track('de', 'SUBTITLES'), track('en', 'SUBTITLES'), track('en', 'CLOSEDCAPTIONS')];
    expect(chooseTextTrack(tracks).trackId).toBe('T:en:CLOSEDCAPTIONS');
  });
  it('falls back to English subtitles', () => {
    const tracks = [OFF, track('fr', 'CLOSEDCAPTIONS'), track('en-GB', 'SUBTITLES')];
    expect(chooseTextTrack(tracks).bcp47).toBe('en-GB');
  });
  it('then takes the first usable track', () => {
    expect(chooseTextTrack([OFF, track('de', 'SUBTITLES'), track('fr', 'SUBTITLES')]).bcp47).toBe('de');
  });
  it('skips Off, forced-narrative and image-based tracks', () => {
    const tracks = [
      OFF,
      track('en', 'CLOSEDCAPTIONS', { isForcedNarrative: true }),
      track('en', 'SUBTITLES', { isImageBased: true }),
      track('ja', 'SUBTITLES'),
    ];
    expect(chooseTextTrack(tracks).bcp47).toBe('ja');
  });
  it('is null when nothing is usable', () => {
    expect(chooseTextTrack([OFF])).toBeNull();
    expect(chooseTextTrack(undefined)).toBeNull();
  });
});

describe('trackInfo', () => {
  it('marks closed captions', () => {
    expect(trackInfo(track('en', 'CLOSEDCAPTIONS'))).toEqual({ label: 'English [CC]', language: 'en', cc: true });
    expect(trackInfo(track('de', 'SUBTITLES'))).toEqual({ label: 'German', language: 'de', cc: false });
    expect(trackInfo(null)).toBeNull();
  });
});

// Netflix's metadata object (getVideoMetadataByVideoId(id).getCurrentVideo()), faked.
const episodeMeta = {
  getTitle: () => 'Avatar: The Last Airbender',
  isEpisodic: () => true,
  getSeason: () => ({ _season: { seq: 1 } }),
  getEpisodeNumber: () => 5,
  getEpisodeTitle: () => 'Spirited Away',
  getYear: () => 2024, // what Netflix's player has (2026-11)
};
const movieMeta = { getTitle: () => 'Allen', isEpisodic: () => false, getReleaseYear: () => 2023 };

describe('describeVideo and displayTitle', () => {
  it('describes an episode', () => {
    const d = describeVideo(81019214, episodeMeta);
    expect(d).toEqual({
      id: '81019214',
      kind: 'episode',
      title: 'Avatar: The Last Airbender',
      year: 2024,
      season: 1,
      episode: 5,
      episodeTitle: 'Spirited Away',
    });
    expect(displayTitle(d)).toBe('Avatar: The Last Airbender · S1:E5 Spirited Away');
  });
  it('describes a film', () => {
    const d = describeVideo('1', movieMeta);
    expect(d).toEqual({ id: '1', kind: 'movie', title: 'Allen', year: 2023 });
    expect(displayTitle(d)).toBe('Allen');
  });
  it('survives missing or throwing getters', () => {
    const d = describeVideo('2', {
      getTitle: () => 'Show',
      isEpisodic: () => true,
      getSeason: () => {
        throw new Error('renamed');
      },
      getEpisodeNumber: () => 3,
    });
    expect(d).toMatchObject({ kind: 'episode', season: null, episode: 3, episodeTitle: null });
    expect(displayTitle(d)).toBe('Show · E3');
  });
  it('is null without a title', () => {
    expect(describeVideo('3', null)).toBeNull();
    expect(describeVideo('3', { getTitle: () => undefined })).toBeNull();
    expect(displayTitle(null)).toBeNull();
  });
});

describe('findTimedTextUrls', () => {
  it('finds timedtext URLs anywhere in the state, first URL per track', () => {
    const state = {
      a: { b: [{ c: { type: 'timedtext', trackId: 'T1', urls: [{ url: 'https://x/1' }, { url: 'https://x/1b' }] } }] },
      d: { type: 'timedtext', trackId: 'T2', urls: [{ url: 'https://x/2' }] },
      e: { type: 'timedtext', trackId: 'T1', urls: [{ url: 'https://x/other' }] },
      f: { type: 'audio', trackId: 'A1', urls: [{ url: 'https://x/a' }] },
      g: { type: 'timedtext', trackId: 'T3', urls: [] },
    };
    const urls = findTimedTextUrls(state);
    expect(urls.get('T2')).toBe('https://x/2');
    expect(['https://x/1', 'https://x/other']).toContain(urls.get('T1'));
    expect(urls.has('A1')).toBe(false);
    expect(urls.has('T3')).toBe(false);
  });
  it('handles cycles, typed arrays and throwing getters', () => {
    const state = { buf: new Uint8Array(4), t: { type: 'timedtext', trackId: 'T', urls: [{ url: 'u' }] } };
    state.self = state;
    Object.defineProperty(state, 'boom', {
      enumerable: true,
      get() {
        throw new Error('no');
      },
    });
    expect(findTimedTextUrls(state).get('T')).toBe('u');
  });
  it('stops at the depth limit', () => {
    let deep = { type: 'timedtext', trackId: 'D', urls: [{ url: 'u' }] };
    for (let i = 0; i < 5; i++) deep = { next: deep };
    expect(findTimedTextUrls(deep, 3).size).toBe(0);
    expect(findTimedTextUrls(deep, 5).get('D')).toBe('u');
    expect(findTimedTextUrls(null).size).toBe(0);
  });
});
