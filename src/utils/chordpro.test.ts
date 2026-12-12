import { describe, expect, it } from 'vitest';
import { convertKytarioSectionsToChordpro } from './chordpro';

describe('convertKytarioSectionsToChordpro', () => {
  it('returns an empty string for empty or invalid input', () => {
    expect(convertKytarioSectionsToChordpro([])).toBe('');
    expect(convertKytarioSectionsToChordpro(null as unknown as readonly unknown[])).toBe('');
  });

  it('converts a representative token stream exactly as before the chunked rewrite', () => {
    const sections = [
      {
        title: 'Verse 1',
        tokens: [
          { type: 1, content: 'C', occupySpace: true },
          { type: 0, content: 'Hello' },
          { type: 6 },
          { type: 0, content: 'world' },
          { type: 3, content: 2 },
          { type: 2, content: 'G' },
          { type: 4 },
          { type: 0, content: 'la' },
          { type: 5, content: '3' },
          { type: 1, content: 'Am', occupySpace: true },
        ],
      },
      { title: '', content: 'plain content' },
      { title: 'No tokens', text: 'fallback text' },
    ];

    expect(convertKytarioSectionsToChordpro(sections)).toBe(
      '- Verse 1\n[C] Hello\nworld  [G]|: la :| (3x)[Am]\n\n-\nplain content\n\n- No tokens\nfallback text',
    );
  });

  it('preserves output for large token streams', () => {
    const tokens = [];
    for (let i = 0; i < 5000; i++) {
      tokens.push({ type: 0, content: `line ${i} ` });
      tokens.push({ type: 6 });
    }
    const result = convertKytarioSectionsToChordpro([{ title: 'Long', tokens }]);
    expect(result.startsWith('- Long\nline 0 \nline 1 ')).toBe(true);
    expect(result.endsWith('line 4999')).toBe(true);
  });
});
