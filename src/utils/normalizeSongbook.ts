/**
 * Normalizes various songbook JSON structures into a unified SongbookData shape.
 */
import type { SongbookData } from '../types';
import {
  asRecord,
  firstRawString,
  isRecord,
  type JsonValue,
  type RawSongbookLike,
} from '../types/rawSongbook';
import { extractSongsFromAny } from './normalizeSong';
import { extractSongbookUrlAndSlug, formatCoverDisplayUrl } from './urlSlug';

export function cleanSongbookTitle(rawTitle: string): string {
  if (!rawTitle || typeof rawTitle !== 'string') return '';
  let text = rawTitle.trim();

  // Strip trailing site brand identifiers
  text = text.replace(/\s*(?:\||-|–|—)\s*Kytario.*$/i, '').trim();
  text = text.replace(/\s*(?:\||-|–|—)\s*(?:Digitální zpěvník|Digital Songbook).*$/i, '').trim();

  // Strip parenthesized or bracketed terms like "(Songbook)" or "[Zpěvník]"
  text = text
    .replace(/\s*[\(\[](?:Songbook|Zpěvník|Zpevnik|Digitální zpěvník|Digital Songbook)[\)\]]/i, '')
    .trim();

  // Strip leading prefixes like "Songbook Písničky", "Songbook: Písničky", "Songbook - Písničky", "Zpěvník Písničky"
  const strippedLeading = text
    .replace(/^(?:Songbook|Zpěvník|Zpevnik|Digitální zpěvník|Digital Songbook)[\s:\-–—]+/i, '')
    .trim();
  if (strippedLeading) {
    text = strippedLeading;
  }

  return text || rawTitle.trim();
}

/** Reads a nested raw record chain, e.g. `rawPath(o, 'songbook', 'title')`. */
function rawPath(obj: RawSongbookLike | undefined, ...keys: string[]): JsonValue | undefined {
  let cur: JsonValue | undefined = obj;
  for (const key of keys) {
    // Support array indexing via numeric path segments (e.g. 'songbookSongs', '0', 'song').
    if (/^\d+$/.test(key) && Array.isArray(cur)) {
      cur = cur[Number(key)];
      continue;
    }
    const rec = asRecord(cur);
    if (!rec) return undefined;
    cur = rec[key];
  }
  return cur;
}

/** Reads the first non-empty string from a list of (possibly nested) paths. */
function firstRawPath(obj: RawSongbookLike | undefined, paths: readonly string[][]): string {
  for (const path of paths) {
    const v = rawPath(obj, ...path);
    if (typeof v === 'string' && v.length > 0) return v;
    if (typeof v === 'number') return String(v);
  }
  return '';
}

/**
 * Normalizes various songbook JSON structures into a unified SongbookData
 * Input is untrusted JSON; all field access goes through typed helpers.
 */
export function normalizeSongbookData(raw: RawSongbookLike, rawJsonText?: string): SongbookData {
  if (!raw) return { title: 'Untitled Songbook', songs: [] };

  const rawRec = isRecord(raw) ? raw : null;
  const existingUrl = rawRec && typeof rawRec.url === 'string' && rawRec.url.trim() ? rawRec.url.trim() : '';
  const existingShortUrl = rawRec && typeof rawRec.shortUrl === 'string' && rawRec.shortUrl.trim() ? rawRec.shortUrl.trim() : '';
  const existingSlug = rawRec && typeof rawRec.slug === 'string' && rawRec.slug.trim() ? rawRec.slug.trim() : '';
  const existingUrlToken = rawRec && typeof rawRec.urlToken === 'string' && rawRec.urlToken.trim() ? rawRec.urlToken.trim() : '';

  // Normalized songbooks retain some original API fields for metadata. If
  // `songs` is already present, it is the canonical list; traversing the raw
  // aliases as well (for example `songbookSongs`) would duplicate entries.
  const songs =
    rawRec && Array.isArray(rawRec.songs) && rawRec.songs.length > 0
      ? extractSongsFromAny(rawRec.songs)
      : extractSongsFromAny(raw);

  if (
    rawRec &&
    Array.isArray(rawRec.songs) &&
    rawRec.songs.length > 0 &&
    Array.isArray(rawRec.songbookSongs) &&
    rawRec.songbookSongs.length > 0
  ) {
    const rawMetaById = new Map<string, ReturnType<typeof extractSongsFromAny>[number]>();
    const rawMetaByTitle = new Map<string, ReturnType<typeof extractSongsFromAny>[number]>();
    for (const rawMetaSong of extractSongsFromAny(rawRec.songbookSongs)) {
      if (rawMetaSong.id !== undefined && rawMetaSong.id !== null) {
        rawMetaById.set(String(rawMetaSong.id), rawMetaSong);
      }
      const titleKey = (rawMetaSong.title || rawMetaSong.name || '').trim().toLowerCase();
      if (titleKey && !rawMetaByTitle.has(titleKey)) {
        rawMetaByTitle.set(titleKey, rawMetaSong);
      }
    }
    for (const song of songs) {
      const match =
        (song.id !== undefined && song.id !== null ? rawMetaById.get(String(song.id)) : undefined) ||
        rawMetaByTitle.get((song.title || song.name || '').trim().toLowerCase());
      if (!match) continue;
      if (!song.artist && match.artist) song.artist = match.artist;
      if (!song.author && match.author) song.author = match.author;
      if (!song.authorLabel && match.authorLabel) song.authorLabel = match.authorLabel;
      if (!song.tonalKey && match.tonalKey) song.tonalKey = match.tonalKey;
      if (!song.key && match.key) song.key = match.key;
      if (!song.originalKey && match.originalKey) song.originalKey = match.originalKey;
      if ((song.capo === undefined || song.capo === null || song.capo === '') && match.capo !== undefined && match.capo !== null && match.capo !== '') {
        song.capo = match.capo;
      }
    }
  }
  const urlInfo = extractSongbookUrlAndSlug(raw, rawJsonText);
  const urlToken =
    existingUrlToken ||
    existingSlug ||
    (rawRec
      ? firstRawString(rawRec, [
          'urlToken',
          'url_token',
          'slugToken',
          'slug_token',
          'slug',
        ]) || urlInfo.slug
      : urlInfo.slug);

  const finalUrl = existingUrl || urlInfo.url;
  const finalShortUrl = existingShortUrl || (finalUrl ? formatCoverDisplayUrl(finalUrl) : urlInfo.shortUrl);
  const finalSlug = existingSlug || existingUrlToken || urlToken || urlInfo.slug;

  let title = '';
  if (rawRec) {
    const candidates = [
      firstRawPath(rawRec, [['title']]),
      firstRawPath(rawRec, [['songbookTitle']]),
      firstRawPath(rawRec, [['songbook', 'title']]),
      firstRawPath(rawRec, [['data', 'title']]),
      firstRawPath(rawRec, [['payload', 'title']]),
      firstRawPath(rawRec, [['name']]),
      firstRawPath(rawRec, [['songbook_name']]),
      firstRawPath(rawRec, [['songbook', 'name']]),
      firstRawPath(rawRec, [['data', 'songbook', 'name']]),
      firstRawPath(rawRec, [['data', 'name']]),
      firstRawPath(rawRec, [['payload', 'name']]),
    ].filter(Boolean);

    for (const cand of candidates) {
      const cleaned = cleanSongbookTitle(cand);
      if (cleaned) {
        const lower = cleaned.toLowerCase();
        // Ignore generic placeholder titles
        if (
          lower === 'kytario' ||
          lower === 'songbook' ||
          lower === 'zpěvník' ||
          lower === 'zpevnik' ||
          lower === 'digital songbook' ||
          lower === 'digitální zpěvník'
        ) {
          continue;
        }
        title = cleaned;
        break;
      }
    }
  }

  if (!title) {
    title = 'Songbook';
  }

  return {
    ...(rawRec || {}),
    title,
    name: title,
    urlToken: finalSlug,
    url: finalUrl,
    shortUrl: finalShortUrl,
    slug: finalSlug,
    songs,
  } as SongbookData;
}
