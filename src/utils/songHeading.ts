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

export interface SongMetaInfo {
  key: string;
  capo: string;
  parts: string[];
  /** Formatted metadata label, e.g. "Key: F#m · Capo 2". Empty string when neither is present. */
  label: string;
}

/**
 * Formats a song's musical key and capo position into a compact display label.
 * Example: { tonalKey: 'F#m', capo: 2 } -> "Key: F#m · Capo 2".
 */
export function getSongMetaInfo(song: Partial<Song> | null | undefined): SongMetaInfo {
  const rawKey = (song?.tonalKey || song?.key || song?.originalKey || '').trim();
  const key = rawKey.replace(/^\((.*)\)$/, '$1').trim();

  let capo = '';
  const rawCapo = song?.capo;
  if (rawCapo !== undefined && rawCapo !== null && rawCapo !== '') {
    const trimmed = String(rawCapo).trim();
    const numeric = Number(trimmed);
    if (trimmed && (!Number.isFinite(numeric) || numeric > 0)) {
      capo = trimmed;
    }
  }

  const parts: string[] = [];
  if (key) parts.push(`Key: ${key}`);
  if (capo) parts.push(`Capo ${capo}`);

  return {
    key,
    capo,
    parts,
    label: parts.join(' · '),
  };
}

