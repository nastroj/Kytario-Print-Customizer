/**
 * Shared normalization for multi-file JSON imports. Kept free of DOM/worker APIs so it
 * can run inside the import worker and as a main-thread fallback.
 */
import type { Song } from '../types';
import type { JsonValue, RawLike } from '../types/rawSongbook';
import { normalizeSingleSong } from './normalizeSong';

export interface NormalizedImportFiles {
  songs: Song[];
  unreadableFiles: string[];
}

export function normalizeImportedFileTexts(
  files: { name: string; text: string }[],
): NormalizedImportFiles {
  const combinedSongs: Song[] = [];
  const unreadableFiles: string[] = [];

  for (const file of files) {
    try {
      const parsed: JsonValue = JSON.parse(file.text);
      if (Array.isArray(parsed)) {
        combinedSongs.push(
          ...parsed.map((s, idx) => normalizeSingleSong(s as RawLike, combinedSongs.length + idx)),
        );
      } else if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        'song' in parsed
      ) {
        const songVal = (parsed as RawLike).song;
        combinedSongs.push(normalizeSingleSong(songVal as RawLike, combinedSongs.length));
      } else if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        ('name' in parsed || 'title' in parsed || 'content' in parsed || 'sections' in parsed)
      ) {
        combinedSongs.push(normalizeSingleSong(parsed as RawLike, combinedSongs.length));
      } else {
        unreadableFiles.push(file.name);
      }
    } catch {
      unreadableFiles.push(file.name);
    }
  }

  return { songs: combinedSongs, unreadableFiles };
}
