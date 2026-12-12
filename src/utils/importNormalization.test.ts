import { describe, expect, it } from 'vitest';
import { normalizeImportedFileTexts } from './importNormalization';

describe('normalizeImportedFileTexts', () => {
  it('normalizes arrays, single-song wrappers and songbook objects', () => {
    const files = [
      {
        name: 'array.json',
        text: JSON.stringify([
          { title: 'First', content: 'lyrics one' },
          { title: 'Second', content: 'lyrics two' },
        ]),
      },
      {
        name: 'wrapper.json',
        text: JSON.stringify({ song: { title: 'Wrapped', content: 'wrapped lyrics' } }),
      },
      {
        name: 'book.json',
        text: JSON.stringify({ name: 'Solo', content: 'solo lyrics' }),
      },
    ];

    const { songs, unreadableFiles } = normalizeImportedFileTexts(files);

    expect(unreadableFiles).toEqual([]);
    expect(songs).toHaveLength(4);
    expect(songs.map((song) => song.title)).toEqual(['First', 'Second', 'Wrapped', 'Solo']);
    expect(songs.map((song) => song.content)).toEqual([
      'lyrics one',
      'lyrics two',
      'wrapped lyrics',
      'solo lyrics',
    ]);
  });

  it('reports unreadable files without aborting the whole import', () => {
    const files = [
      { name: 'broken.json', text: '{ not valid json' },
      { name: 'unknown.json', text: JSON.stringify({ unrelated: true }) },
      { name: 'good.json', text: JSON.stringify({ title: 'Good', content: 'ok' }) },
    ];

    const { songs, unreadableFiles } = normalizeImportedFileTexts(files);

    expect(songs.map((song) => song.title)).toEqual(['Good']);
    expect(unreadableFiles).toEqual(['broken.json', 'unknown.json']);
  });
});
