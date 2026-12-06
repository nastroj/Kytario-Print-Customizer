import type { Song } from '../types';

export interface SongHeadingParts {
  title: string;
  author: string;
  key: string;
  /** Suffix rendered inline after the title, e.g. " - Jaroslav Ježek (C)", " - Jaroslav Ježek", or " (C)". */
  inlineSuffix: string;
  /** Subtitle rendered on a wrapped second line without a leading dash, e.g. "Jaroslav Ježek (C)" or "(C)". */
  wrappedSubtitle: string;
  /** True when either an author or a musical key is present. */
  hasSubtitle: boolean;
}

/**
 * Formats the song page heading in the standard format:
 *   Song name - Song author (key)
 * Gracefully omits missing author or key segments without stray punctuation.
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

  const alreadyHasKeySuffix = Boolean(key && author && author.endsWith(`(${key})`));

  let inlineSuffix = '';
  let wrappedSubtitle = '';

  if (author && key) {
    inlineSuffix = alreadyHasKeySuffix ? ` - ${author}` : ` - ${author} (${key})`;
    wrappedSubtitle = alreadyHasKeySuffix ? author : `${author} (${key})`;
  } else if (author) {
    inlineSuffix = ` - ${author}`;
    wrappedSubtitle = author;
  } else if (key) {
    inlineSuffix = ` (${key})`;
    wrappedSubtitle = `(${key})`;
  }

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
