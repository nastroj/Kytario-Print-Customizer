import { describe, expect, it } from 'vitest';
import { formatSongHeading, getSongHeadingParts, getSongMetaInfo } from './songHeading';
import { normalizeSingleSong } from './normalizeSong';
import { normalizeSongbookData } from './normalizeSongbook';

describe('song page heading formatting', () => {
  it('formats Kytario song payload with authorLabel as "Song name - Song author" without tonal key', () => {
    const song = normalizeSingleSong({
      id: 3955,
      name: 'David a Goliáš',
      author: null,
      authorLabel: 'Jaroslav Ježek',
      interpreter: null,
      tonalKey: 'C',
      originalKey: null,
      content: '[C]Lidi na lidi',
    });

    expect(song.author).toBe('Jaroslav Ježek');
    expect(song.artist).toBe('Jaroslav Ježek');
    expect(song.tonalKey).toBe('C');
    expect(formatSongHeading(song)).toBe('David a Goliáš - Jaroslav Ježek');
    expect(getSongHeadingParts(song)).toEqual({
      title: 'David a Goliáš',
      author: 'Jaroslav Ježek',
      key: 'C',
      inlineSuffix: ' - Jaroslav Ježek',
      wrappedSubtitle: 'Jaroslav Ježek',
      hasSubtitle: true,
    });
  });

  it('omits tonal key and missing author cleanly without stray punctuation', () => {
    expect(formatSongHeading({ title: 'Lidová píseň', tonalKey: 'G' })).toBe('Lidová píseň');
    expect(getSongHeadingParts({ title: 'Lidová píseň', tonalKey: 'G' }).wrappedSubtitle).toBe('');
    expect(getSongHeadingParts({ title: 'Lidová píseň', tonalKey: 'G' }).hasSubtitle).toBe(false);

    expect(formatSongHeading({ title: 'Táborová', artist: 'Neznámý' })).toBe('Táborová - Neznámý');
    expect(formatSongHeading({ title: 'Instrumentální' })).toBe('Instrumentální');
  });

  it('backfills authorLabel onto cached songbooks from preserved songbookSongs', () => {
    const cachedWithMissingMeta = {
      title: 'PRO RADOST',
      songs: [
        {
          id: 3955,
          title: 'David a Goliáš',
          name: 'David a Goliáš',
          author: '',
          artist: '',
          content: '[C]Lidi na lidi',
        },
      ],
      songbookSongs: [
        {
          orderIndex: 0,
          song: {
            id: 3955,
            name: 'David a Goliáš',
            author: null,
            authorLabel: 'Jaroslav Ježek',
            interpreter: null,
            tonalKey: 'C',
            content: '[C]Lidi na lidi',
          },
        },
      ],
    };

    const normalized = normalizeSongbookData(cachedWithMissingMeta);
    expect(normalized.songs).toHaveLength(1);
    expect(formatSongHeading(normalized.songs?.[0])).toBe('David a Goliáš - Jaroslav Ježek');
  });

  it('backfills originalKey and capo onto cached songbooks from songbookSongs', () => {
    const cached = {
      title: 'Wonderwall Book',
      songs: [
        {
          id: 13785,
          title: 'Wonderwall',
          name: 'Wonderwall',
          artist: 'Oasis',
          content: '[Em7]Today',
        },
      ],
      songbookSongs: [
        {
          orderIndex: 0,
          song: {
            id: 13785,
            name: 'Wonderwall',
            authorLabel: 'Oasis',
            tonalKey: 'F#m',
            originalKey: 'F#m',
            capo: 2,
            content: '[Em7]Today',
          },
        },
      ],
    };

    const normalized = normalizeSongbookData(cached);
    expect(normalized.songs?.[0]?.tonalKey).toBe('F#m');
    expect(normalized.songs?.[0]?.originalKey).toBe('F#m');
    expect(normalized.songs?.[0]?.capo).toBe(2);
    expect(getSongMetaInfo(normalized.songs?.[0]).label).toBe('Key: F#m · Capo 2');
  });
});

describe('getSongMetaInfo', () => {
  it('formats both key and capo for songs like Wonderwall', () => {
    expect(getSongMetaInfo({ tonalKey: 'F#m', capo: 2 })).toEqual({
      key: 'F#m',
      capo: '2',
      parts: ['Key: F#m', 'Capo 2'],
      label: 'Key: F#m · Capo 2',
    });
  });

  it('handles key-only, capo-only, capo 0, wrapped parens, and empty inputs', () => {
    expect(getSongMetaInfo({ tonalKey: 'C' }).label).toBe('Key: C');
    expect(getSongMetaInfo({ key: '(Am)' }).label).toBe('Key: Am');
    expect(getSongMetaInfo({ originalKey: 'G' }).label).toBe('Key: G');
    expect(getSongMetaInfo({ capo: 3 }).label).toBe('Capo 3');
    expect(getSongMetaInfo({ tonalKey: 'D', capo: 0 }).label).toBe('Key: D');
    expect(getSongMetaInfo({ capo: 0 }).label).toBe('');
    expect(getSongMetaInfo({}).label).toBe('');
    expect(getSongMetaInfo(null).label).toBe('');
  });
});

