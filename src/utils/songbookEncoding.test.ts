import { describe, expect, it, vi } from 'vitest';
import { encodeSongbook, getEncodedSongbook } from './songbookEncoding';

describe('getEncodedSongbook', () => {
  it('encodes once per songbook identity and reuses the cached bytes', () => {
    const songbook = { title: 'Book', songs: [{ id: 1 }] };
    const encoder = vi.fn((value: unknown) => new TextEncoder().encode(JSON.stringify(value)));

    const first = getEncodedSongbook(null, songbook, encoder);
    expect(encoder).toHaveBeenCalledTimes(1);
    expect(JSON.parse(new TextDecoder().decode(first.encoded))).toEqual(songbook);

    const second = getEncodedSongbook(first.cache, songbook, encoder);
    expect(encoder).toHaveBeenCalledTimes(1);
    expect(second.encoded).toBe(first.encoded);
  });

  it('re-encodes when the songbook object identity changes', () => {
    const encoder = vi.fn((value: unknown) => new TextEncoder().encode(JSON.stringify(value)));
    const first = getEncodedSongbook(null, { title: 'A' }, encoder);
    const second = getEncodedSongbook(first.cache, { title: 'B' }, encoder);

    expect(encoder).toHaveBeenCalledTimes(2);
    expect(JSON.parse(new TextDecoder().decode(second.encoded))).toEqual({ title: 'B' });
  });

  it('defaults to a JSON round-trippable UTF-8 encoder', () => {
    const songbook = { title: 'Zpěvník', songs: [] };
    const encoded = encodeSongbook(songbook);
    expect(JSON.parse(new TextDecoder().decode(encoded))).toEqual(songbook);
  });
});
