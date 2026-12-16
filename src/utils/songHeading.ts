import type { Song } from '../types';

export interface SongHeadingParts {
  title: string;
  author: string;
  key: string;
  /** Suffix rendered inline after the title, e.g. " - Jaroslav Ježek". */
  inlineSuffix: string;
  /** Subtitle rendered on a wrapped second line without a leading dash, e.g. "Jaroslav Ježek". */
  wrappedSubtitle: string;
  /** True when an author is present. */
  hasSubtitle: boolean;
}

/**
 * Formats the song page heading in the standard format:
 *   Song name - Song author
 * Gracefully omits missing author without stray punctuation.
 */
export function getSongHeadingParts(
  song: Partial<Song> | null | undefined,
  fallbackTitle = 'Unknown Title',
): SongHeadingParts {
  const title = (song?.title || song?.name || fallbackTitle).trim() || fallbackTitle;
  const author = (
    song?.artist ||
    song?.author ||
    song?.authorLabel ||
    song?.interpreter ||
    ''
  ).trim();
  const rawKey = (song?.tonalKey || song?.key || song?.originalKey || '').trim();
  const key = rawKey.replace(/^\((.*)\)$/, '$1').trim();

  const inlineSuffix = author ? ` - ${author}` : '';
  const wrappedSubtitle = author;

  return {
    title,
    author,
    key,
    inlineSuffix,
    wrappedSubtitle,
    hasSubtitle: Boolean(inlineSuffix),
  };
}

export function formatSongHeading(
  song: Partial<Song> | null | undefined,
  fallbackTitle = 'Unknown Title',
): string {
  const { title, inlineSuffix } = getSongHeadingParts(song, fallbackTitle);
  return `${title}${inlineSuffix}`;
}
