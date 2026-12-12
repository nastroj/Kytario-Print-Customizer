/**
 * Identity-based cache for the encoded songbook payload sent to the PDF worker.
 *
 * The songbook is treated immutably by the app, so the same object identity always
 * represents the same content. Encoding once per version avoids re-running
 * JSON.stringify + TextEncoder.encode on the main thread for every settings-only rebuild.
 */
export interface EncodedSongbookCache {
  songbook: unknown;
  encoded: Uint8Array;
}

export function encodeSongbook(songbook: unknown): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(songbook));
}

export function getEncodedSongbook(
  cache: EncodedSongbookCache | null | undefined,
  songbook: unknown,
  encode: (value: unknown) => Uint8Array = encodeSongbook,
): { encoded: Uint8Array; cache: EncodedSongbookCache } {
  if (cache && cache.songbook === songbook) {
    return { encoded: cache.encoded, cache };
  }
  const encoded = encode(songbook);
  return { encoded, cache: { songbook, encoded } };
}
