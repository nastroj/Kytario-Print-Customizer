import { describe, expect, it } from 'vitest';
import { formatSongHeading, getSongHeadingParts } from './songHeading';
import { normalizeSingleSong } from './normalizeSong';
import { normalizeSongbookData } from './normalizeSongbook';

describe('song page heading formatting', () => {
  it('formats Kytario song payload with authorLabel and tonalKey as "Song name - Song author (key)"', () => {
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
    expect(formatSongHeading(song)).toBe('David a Goliáš - Jaroslav Ježek (C)');
    expect(getSongHeadingParts(song)).toEqual({
      title: 'David a Goliáš',
      author: 'Jaroslav Ježek',
      key: 'C',
      inlineSuffix: ' - Jaroslav Ježek (C)',
      wrappedSubtitle: 'Jaroslav Ježek (C)',
      hasSubtitle: true,
    });
  });

  it('omits missing author or key cleanly without stray punctuation', () => {
    expect(formatSongHeading({ title: 'Lidová píseň', tonalKey: 'G' })).toBe('Lidová píseň (G)');
    expect(getSongHeadingParts({ title: 'Lidová píseň', tonalKey: 'G' }).wrappedSubtitle).toBe('(G)');

    expect(formatSongHeading({ title: 'Táborová', artist: 'Neznámý' })).toBe('Táborová - Neznámý');
    expect(formatSongHeading({ title: 'Instrumentální' })).toBe('Instrumentální');
  });

  it('does not double-wrap pre-parenthesized keys or duplicate key suffix', () => {
    expect(formatSongHeading({ title: 'Píseň', author: 'Autor', key: '(Am)' })).toBe(
      'Píseň - Autor (Am)',
    );
    expect(formatSongHeading({ title: 'Píseň', author: 'Autor (Am)', key: 'Am' })).toBe(
      'Píseň - Autor (Am)',
    );
  });

  it('backfills authorLabel and tonalKey onto cached songbooks from preserved songbookSongs', () => {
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
    expect(formatSongHeading(normalized.songs?.[0])).toBe('David a Goliáš - Jaroslav Ježek (C)');
  });
});
