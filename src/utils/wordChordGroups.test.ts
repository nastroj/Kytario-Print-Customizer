import { describe, expect, it } from 'vitest';
import {
  computeLineWidthAggregates,
  convertKytarioSectionsToChordpro,
  groupWordChordChunks,
  parseChordLine,
} from '../utils';

describe('word-level chord grouping (avoiding mid-word splits)', () => {
  it('keeps a word with multiple close chords in one unbroken group', () => {
    const chunks = parseChordLine('{Emadd9}pus{A}to');
    const groups = groupWordChordChunks(chunks);

    expect(groups).toHaveLength(1);
    expect(groups[0].isMultiChunkWord).toBe(true);
    expect(groups[0].chunks).toEqual([
      { chord: 'Emadd9', text: 'pus' },
      { chord: 'A', text: 'to' },
    ]);
  });

  it('splits trailing words after a multi-chord word so space is added after the whole word', () => {
    const chunks = parseChordLine('{Emadd9}pus{A}to na stole');
    const groups = groupWordChordChunks(chunks);

    expect(groups).toHaveLength(2);
    expect(groups[0].chunks).toEqual([
      { chord: 'Emadd9', text: 'pus' },
      { chord: 'A', text: 'to ' },
    ]);
    expect(groups[1].chunks).toEqual([{ chord: null, text: 'na stole' }]);
  });

  it('peels off surrounding phrase words cleanly when a multi-chord word sits mid-line', () => {
    const chunks = parseChordLine('{D}v srdci pus{Emadd9}tý{A}ch dnů');
    const groups = groupWordChordChunks(chunks);

    expect(groups).toHaveLength(3);
    expect(groups[0].chunks).toEqual([{ chord: 'D', text: 'v srdci ' }]);
    expect(groups[1].chunks).toEqual([
      { chord: null, text: 'pus' },
      { chord: 'Emadd9', text: 'tý' },
      { chord: 'A', text: 'ch ' },
    ]);
    expect(groups[2].chunks).toEqual([{ chord: null, text: 'dnů' }]);
  });

  it('handles two multi-chord words on the same line separated by plain words', () => {
    const chunks = parseChordLine('{C}slo{Am}vo a slo{D}vo');
    const groups = groupWordChordChunks(chunks);

    expect(groups).toHaveLength(3);
    expect(groups[0].chunks.map((c) => c.text).join('')).toBe('slovo ');
    expect(groups[1].chunks.map((c) => c.text).join('')).toBe('a ');
    expect(groups[2].chunks.map((c) => c.text).join('')).toBe('slovo');
  });

  it('keeps stacked chords at the start of a word attached to that word', () => {
    const chunks = parseChordLine('{C}{Am}slovo {D}dál');
    const groups = groupWordChordChunks(chunks);

    expect(groups).toHaveLength(2);
    expect(groups[0].chunks).toEqual([
      { chord: 'C', text: '' },
      { chord: 'Am', text: 'slovo ' },
    ]);
    expect(groups[1].chunks).toEqual([{ chord: 'D', text: 'dál' }]);
  });

  it('keeps space-separated chords and Kytario hyphenated words separated', () => {
    const spaced = groupWordChordChunks(
      parseChordLine('{E}Zdá se {F#m}mi, {G#m} je to {F#m}moc let,'),
    );
    // {G#m} followed by space stays on its own whitespace chunk rather than merging with "je"
    expect(spaced.some((g) => g.chunks.some((c) => c.chord === 'G#m' && c.text === ' '))).toBe(
      true,
    );
    expect(spaced.some((g) => g.isMultiChunkWord)).toBe(false);

    const hyphenated = groupWordChordChunks(parseChordLine('{Em}Má - {G}á - {D}á'));
    expect(hyphenated.every((g) => g.chunks.length === 1)).toBe(true);
  });

  it('restores trailing spaces from Kytario occupySpace chord tokens', () => {
    const chordpro = convertKytarioSectionsToChordpro([
      {
        title: '1.',
        tokens: [
          { type: 0, content: 'Tereza,' },
          { type: 0, content: ' ' },
          { type: 1, content: 'Hm', occupySpace: true },
          { type: 0, content: 'jedině' },
          { type: 6 },
          { type: 0, content: 'vat.' },
          { type: 0, content: ' ' },
          { type: 1, content: 'D7', occupySpace: true },
          { type: 1, content: 'G', occupySpace: false },
        ],
      },
    ]);

    expect(chordpro).toBe('- 1.\nTereza, [Hm] jedině\nvat. [D7] [G]');
  });

  it('computes renderedWidth cleanly using grouped word-level chord spans', () => {
    const chunks = parseChordLine('{Emadd9}pus{A}to na');
    const { renderedWidth } = computeLineWidthAggregates(chunks, false);
    // Group 0: "Emadd9" (8) + "A" (3) = 11 over "pusto " (6) -> 11; Group 1: "na" (2) => 13
    expect(renderedWidth).toBe(13);
  });
});
