import axios from 'axios';
import type { Express } from 'express';

export function registerKytarioProxy(app: Express) {
  const MAX_PROXY_RESPONSE_BYTES = 25 * 1024 * 1024;

  function sanitizeKytarioUrl(input: string): string | null {
    if (!input || typeof input !== 'string') return null;
    try {
      const parsed = new URL(input.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      if (parsed.username || parsed.password || parsed.port) return null;
      const host = parsed.hostname.toLowerCase();
      if (host !== 'kytario.com' && host !== 'www.kytario.com') return null;
      return `${parsed.origin}${parsed.pathname}${parsed.search}`;
    } catch {
      return null;
    }
  }

  function cleanKytarioUrl(input: string): string {
    if (!input) return '';
    let str = input.trim();
    // Strip trailing /index-1 or /index-\d+ or /index at the end of the URL/path before query/hash or end
    str = str.replace(/\/index(?:-\d+)?\/?(?=[?#]|$)/i, '');
    return str;
  }

  function extractPlaylistToken(input: string): string | null {
    if (!input) return null;
    const match = input.match(/[?&]playlist=([^&#]+)/i);
    if (match && match[1]) {
      return decodeURIComponent(match[1]).trim();
    }
    const plPathMatch = input.match(/\/playlists\/([^\/\?#]+)/i);
    if (plPathMatch && plPathMatch[1]) {
      return decodeURIComponent(plPathMatch[1]).trim();
    }
    return null;
  }

  function extractPlaylistsFromHtml(html: string): any[] {
    if (!html || typeof html !== 'string') return [];

    let idx = html.indexOf('"playlists":[');
    let isEscaped = false;
    if (idx === -1) {
      idx = html.indexOf('\\"playlists\\":[');
      isEscaped = true;
    }
    if (idx === -1) return [];

    const prefix = isEscaped ? '\\"playlists\\":' : '"playlists":';
    let pos = idx + prefix.length;
    let depth = 0;
    let inString = false;
    let escapeNext = false;
    const startPos = pos;

    while (pos < html.length) {
      const ch = html[pos];
      if (escapeNext) {
        escapeNext = false;
      } else if (ch === '\\') {
        escapeNext = true;
      } else if (ch === '"') {
        inString = !inString;
      } else if (!inString) {
        if (ch === '[') depth++;
        else if (ch === ']') {
          depth--;
          if (depth === 0) {
            pos++;
            break;
          }
        }
      }
      pos++;
    }

    let slice = html.slice(startPos, pos);
    if (isEscaped) {
      slice = slice.replace(/\\\\\"/g, '"').replace(/\\\"/g, '"').replace(/\\\\/g, '\\');
    }

    try {
      const parsed = JSON.parse(slice);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function extractKytarioSlug(input: string): string {
    if (!input) return '';
    let str = cleanKytarioUrl(input);
    str = str.split('#')[0].split('?')[0].trim();
    str = str.replace(/\/+$/, '');

    const noProto = str.replace(/^https?:\/\//i, '').replace(/^www\./i, '');

    let segments: string[] = [];
    if (noProto.includes('kytario.com')) {
      const afterDomain = noProto.split('kytario.com')[1] || '';
      segments = afterDomain.split('/').filter(Boolean);
    } else {
      segments = noProto.split('/').filter(Boolean);
    }

    if (segments.length === 0) return '';

    const localeSegments = new Set(['cs', 'sk', 'en', 'de', 'pl', 'fr', 'sv', 'bg']);

    const strictNonSongbookSlugs = new Set([
      'api',
      'v1',
      'v2',
      '_next',
      'static',
      'assets',
      'images',
      'img',
      'fonts',
      'icons',
      'favicon',
      'favicon.ico',
      'manifest',
      'site.webmanifest',
      'robots',
      'robots.txt',
      'sitemap',
      'sitemap.xml',
      '404',
      'error',
      'cs',
      'sk',
      'en',
      'de',
      'pl',
      'fr',
      'sv',
      'bg',
      'login',
      'sign-in',
      'sign-up',
      'terms',
      'privacy',
      'podminky',
      'report-content',
      'about-kytario',
      'o-kytariu',
      'ueber-kytario',
      'a-propos-de-kytario',
      'om-kytario',
      'za-kytario',
    ]);

    const directoryRootSegments = new Set([
      'projects',
      'projekty',
      'projekte',
      'projets',
      'proekti',
      'projekt',
      'playlists',
      'playlisty',
      'spellistor',
      'pleylisti',
      'songbooks',
      'zpevniky',
      'liederbuecher',
      'spiewniki',
      'spevniky',
      'recueils',
      'sangbocker',
      'pesnarki',
      'my-songbooks',
      'moje-zpevniky',
      'kategorie',
      'categories',
      'songs',
      'skladby',
      'lieder',
      'piosenki',
      'chansons',
      'sanger',
      'pesni',
      'authors',
      'autori',
      'autoren',
      'autorzy',
      'auteurs',
      'forfattare',
      'avtori',
    ]);

    const prefixSegments = new Set([
      'songbooks',
      'zpevniky',
      'projects',
      'projekty',
      'songs',
      'skladby',
      'spevniky',
      'liederbuecher',
      'spiewniki',
      'recueils',
      'sangbocker',
      'pesnarki',
      'lieder',
      'piosenki',
      'chansons',
      'sanger',
      'pesni',
      'projekte',
      'projets',
      'projekt',
      'proekti',
      'playlists',
      'playlisty',
      'spellistor',
      'pleylisti',
    ]);

    const actionSuffixSegments = new Set([
      'sections',
      'export',
      'print',
      'edit',
      'view',
      'share',
      'settings',
      'details',
      'info',
      'embed',
      'preview',
      'layout',
      'customizer',
      'pdf',
    ]);

    while (segments.length > 0 && /^index(?:-\d+)?$/i.test(segments[segments.length - 1])) {
      segments.pop();
    }
    if (segments.length > 0 && localeSegments.has(segments[0].toLowerCase())) {
      segments.shift();
    }
    while (segments.length > 0 && /^index(?:-\d+)?$/i.test(segments[segments.length - 1])) {
      segments.pop();
    }
    if (segments.length === 0) return '';

    if (segments[0].toLowerCase() === 'api') {
      const songbooksIdx = segments.findIndex((s) => s.toLowerCase() === 'songbooks');
      if (songbooksIdx >= 0 && songbooksIdx + 1 < segments.length) {
        const candidate = segments[songbooksIdx + 1];
        if (
          candidate &&
          !strictNonSongbookSlugs.has(candidate.toLowerCase()) &&
          !/^index(?:-\d+)?$/i.test(candidate)
        ) {
          return candidate;
        }
      }
      return '';
    }

    if (['playlists', 'playlisty'].includes(segments[0].toLowerCase())) {
      return '';
    }

    if (segments.length > 1 && strictNonSongbookSlugs.has(segments[0].toLowerCase())) {
      return '';
    }

    if (segments.length === 1 && directoryRootSegments.has(segments[0].toLowerCase())) {
      return '';
    }

    while (
      segments.length > 1 &&
      (actionSuffixSegments.has(segments[segments.length - 1].toLowerCase()) ||
        /^index(?:-\d+)?$/i.test(segments[segments.length - 1]))
    ) {
      segments.pop();
    }

    if (segments.length >= 2) {
      if (prefixSegments.has(segments[0].toLowerCase())) {
        const next = segments[1];
        if (
          next &&
          !strictNonSongbookSlugs.has(next.toLowerCase()) &&
          !/^index(?:-\d+)?$/i.test(next)
        ) {
          return next;
        }
      }
      for (let i = segments.length - 1; i >= 0; i--) {
        const seg = segments[i].toLowerCase();
        if (/^index(?:-\d+)?$/i.test(seg)) continue;
        if (!strictNonSongbookSlugs.has(seg) && !actionSuffixSegments.has(seg)) {
          return segments[i];
        }
      }
      return '';
    }

    const single = segments[0];
    if (strictNonSongbookSlugs.has(single.toLowerCase())) return '';
    return single;
  }

  function decodeHtmlEntities(str: string): string {
    if (!str) return '';
    return str
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
      .trim();
  }

  function cleanSongbookTitle(rawTitle: string): string {
    if (!rawTitle || typeof rawTitle !== 'string') return '';
    let text = rawTitle.trim();

    // Strip trailing site brand identifiers
    text = text.replace(/\s*(?:\||-|–|—)\s*Kytario.*$/i, '').trim();
    text = text.replace(/\s*(?:\||-|–|—)\s*(?:Digitální zpěvník|Digital Songbook).*$/i, '').trim();

    // Strip parenthesized or bracketed terms
    text = text
      .replace(
        /\s*[\(\[](?:Songbook|Zpěvník|Zpevnik|Digitální zpěvník|Digital Songbook)[\)\]]/i,
        '',
      )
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

  function sanitizeExtractedTitle(rawTitle: string, _token?: string): string | null {
    if (!rawTitle) return null;
    let text = decodeHtmlEntities(rawTitle).trim();

    text = cleanSongbookTitle(text);

    if (!text) return null;

    // Ignore generic fallback titles
    const lower = text.toLowerCase();
    if (
      lower === 'kytario' ||
      lower === 'songbook' ||
      lower === 'zpěvník' ||
      lower === 'zpevnik' ||
      lower === 'digital songbook' ||
      lower === 'digitální zpěvník'
    ) {
      return null;
    }

    return text;
  }

  function sanitizeExtractedHeading(rawHeading: string, token?: string): string | null {
    if (!rawHeading) return null;
    const text = decodeHtmlEntities(rawHeading)
      .replace(/\s*(?:\||-|–|—)\s*Kytario.*$/i, '')
      .trim();
    const lower = text.toLowerCase();
    if (
      !text ||
      lower === 'kytario' ||
      lower === 'songbook' ||
      lower === 'zpěvník' ||
      lower === 'zpevnik' ||
      lower === 'digital songbook' ||
      lower === 'digitální zpěvník' ||
      (token && lower === token.trim().toLowerCase())
    ) {
      return null;
    }
    return text;
  }

  function extractTitleFromHtml(html: string, token?: string): string | null {
    if (typeof html !== 'string') return null;

    // 1. Page Heading <h1> (Authoritative source for Kytario songbook titles per user requirements)
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match && h1Match[1]) {
      const stripped = h1Match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const clean = sanitizeExtractedHeading(stripped, token);
      if (clean) return clean;
    }

    // 2. OpenGraph / Twitter / Standard Meta Tags
    const metaRegex =
      /<meta\s+[^>]*?(?:property|name)=["'](?:og:title|twitter:title|title)["']\s+content=["']([^"']+)["']/gi;
    let metaMatch;
    while ((metaMatch = metaRegex.exec(html)) !== null) {
      if (metaMatch[1]) {
        const clean = sanitizeExtractedTitle(metaMatch[1], token);
        if (clean) return clean;
      }
    }

    const metaRevRegex =
      /<meta\s+[^>]*?content=["']([^"']+)["']\s+(?:property|name)=["'](?:og:title|twitter:title|title)["']/gi;
    while ((metaMatch = metaRevRegex.exec(html)) !== null) {
      if (metaMatch[1]) {
        const clean = sanitizeExtractedTitle(metaMatch[1], token);
        if (clean) return clean;
      }
    }

    // 3. <title> Tag
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch && titleMatch[1]) {
      const clean = sanitizeExtractedTitle(titleMatch[1], token);
      if (clean) return clean;
    }

    const strongMatch = html.match(/<strong>\s*([^<]+?)\s*<\/strong>/i);
    if (strongMatch && strongMatch[1]) {
      const clean = sanitizeExtractedTitle(strongMatch[1], token);
      if (clean) return clean;
    }

    // 4. JSON-LD Structured Data (Fallback - ignore if obj.name equals author name)
    const ldMatches = html.matchAll(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
    );
    for (const match of ldMatches) {
      try {
        const parsed = JSON.parse(match[1]);
        const obj = Array.isArray(parsed) ? parsed[0] : parsed;
        if (obj) {
          const authorName = obj.author?.name || obj.byArtist?.name;
          const candidate =
            obj.songbookName || obj.headline || (obj.name !== authorName ? obj.name : null);
          if (candidate && typeof candidate === 'string') {
            const clean = sanitizeExtractedTitle(candidate, token);
            if (clean) return clean;
          }
        }
      } catch {
        // Continue
      }
    }

    return null;
  }

  function hasSongsPayload(data: any): boolean {
    if (!data) return false;
    if (Array.isArray(data.songbookSongs) && data.songbookSongs.length > 0) return true;
    if (Array.isArray(data.songs) && data.songs.length > 0) return true;
    if (Array.isArray(data.sections) && data.sections.length > 0) return true;
    if (
      Array.isArray(data) &&
      data.length > 0 &&
      data.some((s: any) => s && (s.content || s.lyrics || s.sections || s.text || s.song))
    )
      return true;
    return false;
  }

  function extractEmbeddedJsonFromHtml(html: string): any | null {
    if (typeof html !== 'string') return null;

    // 1. Next.js __NEXT_DATA__
    const nextDataMatch = html.match(
      /<script\s+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i,
    );
    if (nextDataMatch && nextDataMatch[1]) {
      try {
        const parsed = JSON.parse(nextDataMatch[1]);
        const pageProps = parsed?.props?.pageProps;
        if (pageProps) {
          // Handle Playlist if present in pageProps
          const playlistData =
            pageProps.playlist || pageProps.playlistData || pageProps.activePlaylist;
          const songbookData =
            pageProps.songbook ||
            pageProps.sections ||
            pageProps.data ||
            pageProps.project ||
            pageProps;

          if (playlistData) {
            const plSongs =
              playlistData.songs ||
              playlistData.items ||
              playlistData.playlistSongs ||
              playlistData.tracks;
            if (Array.isArray(plSongs) && plSongs.length > 0) {
              const allSongs =
                songbookData?.songs ||
                songbookData?.sections ||
                songbookData?.songbookSongs?.map((i: any) => i.song) ||
                songbookData ||
                [];

              const resolvedSongs = plSongs
                .map((item: any) => {
                  if (item && (item.content || item.lyrics || item.sections || item.text)) {
                    return item;
                  }
                  const songId = item.id || item.songId || item.slug || item.urlToken;
                  const found = Array.isArray(allSongs)
                    ? allSongs.find(
                        (s: any) =>
                          s.id === songId ||
                          s.slug === songId ||
                          s.urlToken === songId ||
                          s.title === item.title,
                      )
                    : null;
                  return found || item;
                })
                .filter(
                  (s: any) => s && (s.content || s.lyrics || s.sections || s.text || s.title),
                );

              if (resolvedSongs.length > 0) {
                const playlistTitle = playlistData.name || playlistData.title;
                const baseTitle = songbookData.title || songbookData.name || 'Songbook';
                const combinedTitle = playlistTitle ? `${baseTitle} - ${playlistTitle}` : baseTitle;
                return {
                  ...songbookData,
                  title: combinedTitle,
                  name: combinedTitle,
                  songbookTitle: combinedTitle,
                  songs: resolvedSongs,
                  sections: undefined,
                  songbookSongs: undefined,
                };
              }
            }
          }

          const candidate =
            pageProps.songbook || pageProps.sections || pageProps.data || pageProps.project;
          if (candidate && hasSongsPayload(candidate)) {
            return candidate;
          }
          if (hasSongsPayload(pageProps)) {
            return pageProps;
          }
        }
      } catch {
        // Continue
      }
    }

    // 2. JSON-LD structured data script tags (includes single song MusicComposition)
    const ldMatches = html.matchAll(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
    );
    for (const m of ldMatches) {
      try {
        const parsed = JSON.parse(m[1]);
        const items = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.['@graph'])
            ? parsed['@graph']
            : [parsed];

        for (const item of items) {
          if (!item) continue;
          if (item['@type'] === 'MusicComposition' || item['@type'] === 'MusicRecording') {
            const songName = item.name || item.headline || 'Song';
            const lyricsText = item.lyrics?.text || item.text || '';
            const artistName =
              item.composer?.name || item.byArtist?.name || item.author?.name || '';
            if (lyricsText) {
              return {
                title: songName,
                name: songName,
                songs: [
                  {
                    title: songName,
                    name: songName,
                    content: lyricsText,
                    lyrics: lyricsText,
                    artist: artistName,
                    key: item.musicalKey,
                    tonalKey: item.musicalKey,
                    genre: item.genre,
                  },
                ],
              };
            }
          }
          if (hasSongsPayload(item)) {
            return item;
          }
        }
      } catch {
        // Continue
      }
    }

    // 3. Next.js App Router RSC Stream search for song or songbook JSON
    const rscSongRegex =
      /"song"\s*:\s*(\{(?:(?!<script)[\s\S])*?"sections"\s*:\s*\[[\s\S]*?\]\s*\})/g;
    let rscMatch;
    while ((rscMatch = rscSongRegex.exec(html)) !== null) {
      try {
        const songData = JSON.parse(rscMatch[1]);
        if (songData && (songData.name || songData.title)) {
          return {
            title: songData.name || songData.title,
            name: songData.name || songData.title,
            songs: [songData],
          };
        }
      } catch {}
    }

    // 4. Any application/json script tag containing songs or sections
    const jsonScriptMatches = html.matchAll(
      /<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi,
    );
    for (const m of jsonScriptMatches) {
      try {
        const parsed = JSON.parse(m[1]);
        if (hasSongsPayload(parsed)) return parsed;
      } catch {
        // Continue
      }
    }

    return null;
  }

  const NON_SONGBOOK_ROUTE_SEGMENTS = new Set([
    'cs',
    'sk',
    'en',
    'de',
    'pl',
    'fr',
    'sv',
    'bg',
    'api',
    '_next',
    'static',
    'assets',
    'images',
    'img',
    'fonts',
    'icons',
    'favicon',
    'manifest',
    'robots',
    'sitemap',
    '404',
    'error',
    'songbooks',
    'zpevniky',
    'songs',
    'skladby',
    'projects',
    'projekty',
    'playlists',
    'playlisty',
    'authors',
    'autori',
    'liederbuecher',
    'lieder',
    'projekte',
    'autoren',
    'spiewniki',
    'piosenki',
    'autorzy',
    'spevniky',
    'recueils',
    'chansons',
    'projets',
    'auteurs',
    'sangbocker',
    'sanger',
    'projekt',
    'forfattare',
    'spellistor',
    'pesnarki',
    'pesni',
    'proekti',
    'avtori',
    'pleylisti',
    'sign-in',
    'sign-up',
    'about-kytario',
    'terms',
    'privacy',
    'podminky',
    'report-content',
    'news',
    'docs',
    'novinky',
    'dokumentace',
    'o-kytariu',
    'dokumentacia',
    'neuigkeiten',
    'anleitung',
    'ueber-kytario',
    'aktualnosci',
    'dokumentacja',
    'o-kytario',
    'actualites',
    'documentation',
    'a-propos-de-kytario',
    'nyheter',
    'dokumentation',
    'om-kytario',
    'novini',
    'dokumentatsiya',
    'za-kytario',
    'feedback',
    'support',
    'podpora',
    'features',
    'funkce',
    'changelog',
    'novinky',
    'tutorial',
    'guide',
    'navod',
    'kategorie',
    'categories',
    'explore',
    'prozkoumat',
    'discover',
    'objevit',
    'library',
    'knihovna',
    'my-songbooks',
    'moje-zpevniky',
    'home',
    'domu',
  ]);

  const EXPLICIT_SONGBOOK_PATH_PREFIXES = new Set([
    'songbooks',
    'zpevniky',
  ]);

  const GENERIC_LINK_LABELS = new Set([
    'open',
    'view',
    'detail',
    'details',
    'more',
    'otevrit',
    'otevřít',
    'zobrazit',
    'vice',
    'více',
    'songbook',
    'zpěvník',
    'zpevnik',
  ]);

  function extractLinkDisplayName(attrs: string, innerHtml: string): string {
    const headingMatch = innerHtml.match(
      /<(?:h[1-6]|strong)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|strong)>/i,
    );
    const rawInner = (headingMatch ? headingMatch[1] : innerHtml)
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    let text = decodeHtmlEntities(rawInner);
    if (!text) {
      const attrMatch = attrs.match(/(?:aria-label|title)=["']([^"']+)["']/i);
      if (attrMatch?.[1]) text = decodeHtmlEntities(attrMatch[1]).replace(/\s+/g, ' ').trim();
    }
    if (!text || text.length > 140 || GENERIC_LINK_LABELS.has(text.toLowerCase())) {
      return '';
    }
    return text;
  }

  function extractSongbookTokensFromProjectHtml(
    html: string,
    projectSlug = '',
  ): { token: string; name: string; url: string }[] {
    if (typeof html !== 'string') return [];

    const byToken = new Map<string, { token: string; name: string; url: string }>();
    const upsert = (token: string, name: string, url: string) => {
      const cleanTok = String(token || '').trim();
      if (!cleanTok || !/^[a-zA-Z0-9_-]{2,}$/.test(cleanTok)) return;
      if (projectSlug && cleanTok.toLowerCase() === projectSlug.trim().toLowerCase()) return;
      const key = cleanTok.toLowerCase();
      const cleanName = String(name || '').trim();
      const canonicalUrl = url || `https://kytario.com/${encodeURIComponent(cleanTok)}`;
      const existing = byToken.get(key);
      if (!existing) {
        byToken.set(key, { token: cleanTok, name: cleanName, url: canonicalUrl });
      } else if (!existing.name && cleanName) {
        byToken.set(key, {
          token: existing.token,
          name: cleanName,
          url: existing.url || canonicalUrl,
        });
      }
    };

    let idx = html.indexOf('"songbooks":[');
    let isEscaped = false;
    if (idx === -1) {
      idx = html.indexOf('\\"songbooks\\":[');
      isEscaped = true;
    }

    if (idx !== -1) {
      let depth = 1;
      let pos = idx + (isEscaped ? '\\"songbooks\\":['.length : '"songbooks":['.length);
      while (pos < html.length && depth > 0) {
        if (html[pos] === '[') depth++;
        else if (html[pos] === ']') depth--;
        pos++;
      }
      let slice = html.slice(
        idx + (isEscaped ? '\\"songbooks\\":'.length : '"songbooks":'.length),
        pos,
      );
      if (isEscaped) {
        slice = slice.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      }
      try {
        const arr = JSON.parse(slice);
        if (Array.isArray(arr)) {
          for (const item of arr) {
            if (item && item.urlToken) {
              const tok = String(item.urlToken);
              upsert(
                tok,
                String(item.name || item.title || ''),
                `https://kytario.com/${encodeURIComponent(tok)}`,
              );
            }
          }
        }
      } catch {
        const matches = slice.matchAll(/"urlToken"\s*:\s*"([^"]+)"/g);
        for (const m of matches) {
          if (m[1]) {
            upsert(m[1], '', `https://kytario.com/${encodeURIComponent(m[1])}`);
          }
        }
      }
    }

    // Parse <a href="..."> songbook links inside project body content (ignoring header/nav/footer chrome)
    const contentHtml = html.replace(
      /<(script|style|header|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,
      ' ',
    );

    for (const match of contentHtml.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const attrs = match[1] || '';
      const innerHtml = match[2] || '';
      const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const href = (hrefMatch?.[1] || hrefMatch?.[2] || '').trim();
      if (!href || href.startsWith('#') || /^(?:mailto:|tel:|javascript:)/i.test(href)) {
        continue;
      }

      let parsed: URL;
      try {
        parsed = new URL(href, 'https://kytario.com');
      } catch {
        continue;
      }

      const host = parsed.hostname.toLowerCase();
      if (host !== 'kytario.com' && host !== 'www.kytario.com') continue;
      if (/\.[a-z0-9]{2,5}$/i.test(parsed.pathname)) continue;

      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length > 0 && /^index(?:-\d+)?$/i.test(segments[segments.length - 1])) {
        segments.pop();
      }
      if (
        segments.length > 0 &&
        ['cs', 'sk', 'en', 'de', 'pl', 'fr', 'sv', 'bg'].includes(segments[0].toLowerCase())
      ) {
        segments.shift();
      }

      let candidateToken = '';
      if (
        segments.length === 2 &&
        EXPLICIT_SONGBOOK_PATH_PREFIXES.has(segments[0].toLowerCase())
      ) {
        candidateToken = segments[1];
      } else if (
        segments.length === 1 &&
        !NON_SONGBOOK_ROUTE_SEGMENTS.has(segments[0].toLowerCase())
      ) {
        candidateToken = segments[0];
      }

      if (!candidateToken || NON_SONGBOOK_ROUTE_SEGMENTS.has(candidateToken.toLowerCase())) {
        continue;
      }

      const displayName = extractLinkDisplayName(attrs, innerHtml);
      upsert(candidateToken, displayName, `https://kytario.com${parsed.pathname}${parsed.search}`);
    }

    return Array.from(byToken.values()).map((entry) => ({
      ...entry,
      name: entry.name || entry.token,
    }));
  }

  async function fetchProjectSongbooksList(
    projectSlug: string,
    explicitUrl: string | undefined,
    parentSignal: AbortSignal,
  ): Promise<{
    songbooks: { token: string; name: string; url: string }[];
    projectTitle: string;
    projectUrl: string;
  } | null> {
    if (!projectSlug || parentSignal.aborted) return null;
    const projCtrl = new AbortController();
    const onParentAbort = () => projCtrl.abort();
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
    try {
      const safeExplicitUrl = explicitUrl ? sanitizeKytarioUrl(explicitUrl) : null;
      const projectWebpages = Array.from(
        new Set([
          ...(safeExplicitUrl ? [safeExplicitUrl] : []),
          `https://kytario.com/projects/${encodeURIComponent(projectSlug)}`,
          `https://kytario.com/cs/projekty/${encodeURIComponent(projectSlug)}`,
          `https://kytario.com/sk/projekty/${encodeURIComponent(projectSlug)}`,
          `https://kytario.com/en/projects/${encodeURIComponent(projectSlug)}`,
        ]),
      );
      return await Promise.any(
        projectWebpages.map(async (pUrl) => {
          const pres = await axios.get(pUrl, {
            timeout: 4500,
            maxContentLength: MAX_PROXY_RESPONSE_BYTES,
            maxBodyLength: MAX_PROXY_RESPONSE_BYTES,
            signal: projCtrl.signal,
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            },
          });
          if (typeof pres.data !== 'string') throw new Error('Non-HTML');
          const projectSongbooks = extractSongbookTokensFromProjectHtml(pres.data, projectSlug);
          if (projectSongbooks.length === 0) throw new Error('No songbooks');
          const projectTitle = extractTitleFromHtml(pres.data, projectSlug) || projectSlug;
          projCtrl.abort();
          const finalProjectUrl = sanitizeKytarioUrl(pres.request?.res?.responseUrl || '') || pUrl;
          return {
            songbooks: projectSongbooks,
            projectTitle,
            projectUrl: finalProjectUrl,
          };
        }),
      );
    } catch {
      return null;
    } finally {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }

  async function fetchFirstTitle(
    urls: string[],
    resolvedToken: string,
    parentSignal?: AbortSignal,
    timeoutMs = 3000,
  ): Promise<string | null> {
    if (urls.length === 0 || parentSignal?.aborted) return null;
    const ctrl = new AbortController();
    const onParentAbort = () => ctrl.abort();
    parentSignal?.addEventListener('abort', onParentAbort, { once: true });
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);

    try {
      return await Promise.any(
        urls.map(async (pageUrl) => {
          const response = await axios.get(pageUrl, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            },
            timeout: timeoutMs,
            signal: ctrl.signal,
            validateStatus: (status) => status >= 200 && status < 500,
          });
          if (response.status !== 200 || typeof response.data !== 'string') {
            throw new Error('No title HTML');
          }
          const title = extractTitleFromHtml(response.data, resolvedToken);
          if (!title) throw new Error('Title not found');
          ctrl.abort();
          return title;
        }),
      );
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', onParentAbort);
    }
  }

  async function fetchKytarioWebpageTitle(
    token: string,
    rawUrl?: string,
    parentSignal?: AbortSignal,
  ): Promise<string | null> {
    if ((!token && !rawUrl) || parentSignal?.aborted) return null;

    const resolvedToken = token.trim();
    const candidateTokens = resolvedToken
      ? Array.from(new Set([resolvedToken, resolvedToken.toLowerCase(), resolvedToken.toUpperCase()]))
      : [];

    if (candidateTokens.length > 0) {
      const headCtrl = new AbortController();
      const onParentAbort = () => headCtrl.abort();
      parentSignal?.addEventListener('abort', onParentAbort, { once: true });
      const headTimer = setTimeout(() => headCtrl.abort(), 2500);
      try {
        const pdfTitle = await Promise.any(
          candidateTokens.map(async (tok) => {
            const headRes = await axios.head(
              `https://kytario.com/api/songbooks/${encodeURIComponent(tok)}/pdf`,
              {
                timeout: 2500,
                signal: headCtrl.signal,
                validateStatus: (status) => status >= 200 && status < 500,
              },
            );
            if (headRes.status !== 200) throw new Error(`Status ${headRes.status}`);
            const disposition = headRes.headers['content-disposition'];
            const match =
              disposition?.match(/filename\*=UTF-8''([^;]+)/i) ||
              disposition?.match(/filename="([^"]+)"/i);
            if (!match?.[1]) throw new Error('No filename header');
            const title = sanitizeExtractedHeading(
              decodeURIComponent(match[1]).replace(/\.pdf$/i, ''),
              tok,
            );
            if (!title) throw new Error('Generic title');
            headCtrl.abort();
            return title;
          }),
        );
        if (pdfTitle) return pdfTitle;
      } catch {
        // Ignore network/timeout errors and fall back to webpage scraping
      } finally {
        clearTimeout(headTimer);
        parentSignal?.removeEventListener('abort', onParentAbort);
      }
    }

    const safeRawUrl = rawUrl ? sanitizeKytarioUrl(rawUrl) : null;
    const tokenPageUrls =
      candidateTokens.length > 0
        ? Array.from(
            new Set(
              candidateTokens
                .slice(0, 2)
                .flatMap((tok) => [
                  `https://kytario.com/${encodeURIComponent(tok)}`,
                  `https://kytario.com/${encodeURIComponent(tok)}/index-1`,
                ]),
            ),
          )
        : safeRawUrl
          ? [safeRawUrl]
          : [];

    return fetchFirstTitle(tokenPageUrls, resolvedToken, parentSignal, 3000);
  }

  function hasValidSongsPayload(data: any): boolean {
    if (!data) return false;
    return (
      (Array.isArray(data.songbookSongs) && data.songbookSongs.length > 0) ||
      (Array.isArray(data) &&
        data.length > 0 &&
        data.some((s: any) => s && (s.content || s.lyrics || s.sections || s.text || s.song))) ||
      (Array.isArray(data.songs) && data.songs.length > 0) ||
      (Array.isArray(data.sections) && data.sections.length > 0)
    );
  }

  function parseCandidatePayload(raw: any): any | null {
    if (!raw) return null;
    let data = raw;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch {
        const embedded = extractEmbeddedJsonFromHtml(data);
        if (!embedded) return null;
        data = embedded;
      }
    }
    return hasValidSongsPayload(data) ? data : null;
  }

  async function raceSongbookEndpoints(
    urls: string[],
    parentSignal: AbortSignal,
    timeoutMs: number,
  ): Promise<{
    data: any;
    targetUrl: string;
    sawNetworkError: boolean;
    timedOut: boolean;
    lastError: any;
  } | null> {
    if (urls.length === 0 || parentSignal.aborted) return null;
    const ctrl = new AbortController();
    let timedOut = false;
    const onParentAbort = () => ctrl.abort();
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, timeoutMs);

    let sawNetworkError = false;
    let lastError: any = null;

    try {
      const winner = await Promise.any(
        urls.map(async (targetUrl) => {
          try {
            const safeUrl = sanitizeKytarioUrl(targetUrl);
            if (!safeUrl) throw new Error('Invalid upstream host');
            const response = await axios.get(safeUrl, {
              headers: {
                Accept: 'application/json, text/html, text/plain, */*',
                'User-Agent':
                  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              },
              timeout: timeoutMs,
              signal: ctrl.signal,
              maxContentLength: MAX_PROXY_RESPONSE_BYTES,
              maxBodyLength: MAX_PROXY_RESPONSE_BYTES,
              validateStatus: (status) => status === 200,
            });
            const data = parseCandidatePayload(response.data);
            if (!data) throw new Error('Empty or invalid songbook payload');
            ctrl.abort();
            return { data, targetUrl, sawNetworkError: false, timedOut: false, lastError: null };
          } catch (err: any) {
            if (!err?.response) {
              sawNetworkError = true;
            }
            if (err?.code !== 'ERR_CANCELED') {
              lastError = err;
            }
            throw err;
          }
        }),
      );
      return winner;
    } catch {
      return { data: null, targetUrl: '', sawNetworkError, timedOut, lastError };
    } finally {
      clearTimeout(timer);
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }

  // Kytario API Proxy with parallel endpoint racing & strict request deadline
  app.all(['/api/proxy/kytario', '/api/proxy/kytario/:token(*)'], async (req, res) => {
    const routeController = new AbortController();
    const routeDeadline = setTimeout(() => routeController.abort(), 12000);
    const onClientClose = () => {
      if (!res.writableEnded) routeController.abort();
    };
    res.on('close', onClientClose);

    try {
      let rawInput =
        (req.query.url as string) ||
        (req.query.token as string) ||
        (req.params as Record<string, string | undefined>).token ||
        (req.params as Record<string, string | undefined>)[0] ||
        '';
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//i.test(rawInput.trim()) && !sanitizeKytarioUrl(rawInput)) {
        return res.status(400).json({
          error: 'Only kytario.com URLs or Kytario songbook codes are supported.',
        });
      }
      let playlistToken =
        (req.query.playlist as string) ||
        extractPlaylistToken(rawInput) ||
        '';
      const originalInput = rawInput;
      rawInput = cleanKytarioUrl(rawInput);
      let token = extractKytarioSlug(rawInput);
      console.log(
        `[Proxy] Fetching songbook for input: "${rawInput}", resolved token: "${token}", playlist: "${playlistToken}"`,
      );

      // If this is a playlist request, execute the dedicated playlist extraction & merging pipeline
      if (playlistToken) {
        console.log(`[Proxy] Processing playlist request: token="${token}", playlist="${playlistToken}"`);
        if (!token || token.toLowerCase() === 'playlists') {
          try {
            const plRes = await axios.get('https://kytario.com/playlists', {
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              },
              timeout: 4500,
              signal: routeController.signal,
            });
            if (plRes.data && typeof plRes.data === 'string') {
              const regex = /href="\/([^\/\?"]+)(?:\/index(?:-\d+)?)?\?playlist=([^"&]+)"/gi;
              let m;
              while ((m = regex.exec(plRes.data)) !== null) {
                if (m[2].toLowerCase() === playlistToken.toLowerCase()) {
                  token = m[1];
                  playlistToken = m[2];
                  console.log(`[Proxy] Resolved playlist "${playlistToken}" to songbook "${token}"`);
                  break;
                }
              }
            }
          } catch (e: any) {
            console.log('[Proxy] Playlist listing lookup skipped:', e?.message || 'Timeout');
          }
        }

        if (token && token.toLowerCase() !== 'playlists' && !routeController.signal.aborted) {
          const safeOriginalPlaylistUrl = sanitizeKytarioUrl(originalInput);
          const encodedTok = encodeURIComponent(token);
          const encodedPlaylistTok = encodeURIComponent(playlistToken);
          const playlistWebUrls = Array.from(
            new Set(
              [
                safeOriginalPlaylistUrl || '',
                `https://kytario.com/${encodedTok}/index-1?playlist=${encodedPlaylistTok}`,
                `https://kytario.com/cs/${encodedTok}/index-1?playlist=${encodedPlaylistTok}`,
                `https://kytario.com/${encodedTok}?playlist=${encodedPlaylistTok}`,
              ].filter(Boolean),
            ),
          );
          const sectionTokens = Array.from(
            new Set([token, token.toLowerCase(), token.toUpperCase()].filter(Boolean)),
          );

          const plCtrl = new AbortController();
          const secCtrl = new AbortController();
          const onRouteAbort = () => {
            plCtrl.abort();
            secCtrl.abort();
          };
          routeController.signal.addEventListener('abort', onRouteAbort, { once: true });

          const [playlistResult, sectionsData] = await Promise.all([
            Promise.any(
              playlistWebUrls.map(async (pUrl) => {
                const pageRes = await axios.get(pUrl, {
                  headers: {
                    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'User-Agent':
                      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                  },
                  timeout: 6000,
                  signal: plCtrl.signal,
                });
                if (typeof pageRes.data !== 'string') throw new Error('Non-HTML');
                const pls = extractPlaylistsFromHtml(pageRes.data);
                if (pls.length === 0) throw new Error('No playlists in HTML');
                plCtrl.abort();
                return { playlists: pls, pageHtml: pageRes.data };
              }),
            ).catch(() => ({ playlists: [] as any[], pageHtml: '' })),
            Promise.any(
              sectionTokens.map(async (sTok) => {
                const secRes = await axios.get(
                  `https://kytario.com/api/songbooks/${encodeURIComponent(sTok)}/sections`,
                  {
                    headers: {
                      Accept: 'application/json, text/plain, */*',
                      'User-Agent':
                        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    },
                    timeout: 6000,
                    signal: secCtrl.signal,
                  },
                );
                if (!secRes.data || !Array.isArray(secRes.data.songbookSongs)) {
                  throw new Error('No sections payload');
                }
                secCtrl.abort();
                return secRes.data;
              }),
            ).catch(() => null),
          ]);

          routeController.signal.removeEventListener('abort', onRouteAbort);

          const playlists = playlistResult.playlists;
          const pageHtml = playlistResult.pageHtml;
          const matchedPlaylist =
            playlists.find(
              (p: any) =>
                (p.urlToken && p.urlToken.toLowerCase() === playlistToken.toLowerCase()) ||
                String(p.id) === playlistToken ||
                (p.name && p.name.toLowerCase() === playlistToken.toLowerCase()),
            ) || (playlists.length > 0 ? playlists[0] : null);

          if (matchedPlaylist && sectionsData) {
            const allSongbookSongs = sectionsData.songbookSongs || sectionsData.songs || [];
            const songMap = new Map<string, any>();
            for (const item of allSongbookSongs) {
              const s = item.song || item;
              if (s) {
                if (s.id !== undefined && s.id !== null) songMap.set(String(s.id), s);
                if (s.urlToken) songMap.set(String(s.urlToken), s);
                if (s.name) songMap.set(String(s.name).toLowerCase(), s);
                if (s.title) songMap.set(String(s.title).toLowerCase(), s);
              }
            }

            const plSongs = [...(matchedPlaylist.songs || [])].sort(
              (a: any, b: any) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0),
            );

            const resolvedSongs = plSongs.map((plItem: any, idx: number) => {
              const plSong = plItem.song || plItem;
              const songId = String(plSong.id || plSong.songId || plSong.urlToken || '');
              const fullSong =
                songMap.get(songId) ||
                (plSong.urlToken ? songMap.get(String(plSong.urlToken)) : null) ||
                (plSong.name ? songMap.get(String(plSong.name).toLowerCase()) : null) ||
                plSong;

              const transposition =
                plItem.transposition !== undefined
                  ? plItem.transposition
                  : fullSong.transposition !== undefined
                    ? fullSong.transposition
                    : plSong.transposition;

              return {
                ...fullSong,
                id: fullSong.id || plSong.id || `pl-song-${idx + 1}`,
                name: fullSong.name || plSong.name,
                title: fullSong.title || plSong.name || fullSong.name,
                author: fullSong.author || plSong.author,
                interpreter: fullSong.interpreter || plSong.interpreter,
                capo:
                  plItem.capo !== undefined
                    ? plItem.capo
                    : fullSong.capo !== undefined
                      ? fullSong.capo
                      : plSong.capo,
                transposition,
                orderIndex: plItem.orderIndex !== undefined ? plItem.orderIndex : idx,
              };
            });

            let webTitle = extractTitleFromHtml(pageHtml, token);
            if (!webTitle && !routeController.signal.aborted) {
              try {
                webTitle = await fetchKytarioWebpageTitle(
                  token,
                  originalInput,
                  routeController.signal,
                );
              } catch {}
            }
            const rawBaseTitle = webTitle || sectionsData.title || sectionsData.name || 'Songbook';
            const baseTitle = cleanSongbookTitle(rawBaseTitle);
            const plName = matchedPlaylist.name || matchedPlaylist.title || playlistToken;
            const combinedTitle =
              plName && !baseTitle.toLowerCase().includes(plName.toLowerCase())
                ? `${baseTitle} - ${plName}`
                : plName || baseTitle;

            console.log(
              `[Proxy] Successfully extracted playlist "${combinedTitle}" with ${resolvedSongs.length} songs`,
            );

            const songbookUrl =
              sanitizeKytarioUrl(originalInput) ||
              `https://kytario.com/${encodeURIComponent(token)}/index-1?playlist=${encodeURIComponent(playlistToken)}`;

            return res.json({
              id: matchedPlaylist.id || sectionsData.id,
              title: combinedTitle,
              name: combinedTitle,
              songbookTitle: combinedTitle,
              playlistName: plName,
              urlToken: token,
              playlistUrlToken: matchedPlaylist.urlToken || playlistToken,
              url: songbookUrl,
              shortUrl: songbookUrl.replace(/^https?:\/\//i, '').replace(/^www\./i, ''),
              slug: token,
              songs: resolvedSongs,
            });
          }
        }
      }

      // 1. Resolve project to its songbooks if it is an explicit project page route
      const isProjectUrl = /(?:^|\/)(?:cs|en|sk|de|pl)?\/?(?:projekty|projects)\/([^\/\?#]+)/i.test(
        rawInput,
      );
      let projectSongbookName: string | null = null;
      if (isProjectUrl && token && !routeController.signal.aborted) {
        console.log(`[Proxy] Resolving project token/URL "${token}" to find songbooks...`);
        const projectInfo = await fetchProjectSongbooksList(
          token,
          rawInput,
          routeController.signal,
        );
        if (projectInfo) {
          if (projectInfo.songbooks.length > 1) {
            if (!res.headersSent) {
              return res.json({
                requiresSelection: true,
                projectSlug: token,
                projectTitle: projectInfo.projectTitle,
                projectUrl: projectInfo.projectUrl,
                songbooks: projectInfo.songbooks,
              });
            }
            return;
          }
          const only = projectInfo.songbooks[0];
          console.log(
            `[Proxy] Successfully resolved project "${token}" to songbook "${only.token}" (${only.name})`,
          );
          token = only.token;
          projectSongbookName = only.name || null;
        }
      }

      const candidateTokens = Array.from(
        new Set([token, token.toLowerCase(), token.toUpperCase()].filter(Boolean)),
      );

      const primaryUrls: string[] = [];
      const safePrimaryUrl = /^https?:\/\//i.test(rawInput.trim())
        ? sanitizeKytarioUrl(rawInput)
        : null;
      if (safePrimaryUrl) {
        if (token || !/(?:\/|^)(?:cs|en|sk|de|api|songbooks?|zpevniky?)\/?$/i.test(safePrimaryUrl)) {
          if (safePrimaryUrl.includes('/sections') || safePrimaryUrl.includes('/api/')) {
            primaryUrls.push(safePrimaryUrl);
          }
        }
      }
      for (const tok of candidateTokens) {
        primaryUrls.push(`https://kytario.com/api/songbooks/${encodeURIComponent(tok)}/sections`);
      }

      const primaryEndpoints = Array.from(new Set(primaryUrls));
      if (!token && primaryEndpoints.length === 0) {
        console.warn(`[Proxy] Invalid or empty songbook token requested: "${rawInput}"`);
        return res.status(400).json({
          error:
            'Invalid Kytario songbook link or code. Please enter a valid songbook name (e.g. "https://kytario.com/your-songbook").',
        });
      }

      // Start title enrichment concurrently with the primary JSON API race so there is zero serial overhead
      const titlePromise =
        token || rawInput
          ? fetchKytarioWebpageTitle(
              token,
              originalInput || rawInput,
              routeController.signal,
            ).catch(() => null)
          : Promise.resolve(null);

      let result = await raceSongbookEndpoints(primaryEndpoints, routeController.signal, 4500);

      // Only probe secondary HTML / legacy endpoints if upstream responded (e.g. 404) rather than timing out / unreachable
      if (!result?.data && !result?.sawNetworkError && !routeController.signal.aborted && token) {
        const encodedTok = encodeURIComponent(token);
        const secondaryEndpoints = Array.from(
          new Set([
            `https://kytario.com/api/v1/songbooks/${encodedTok}/sections`,
            `https://kytario.com/${encodedTok}`,
            `https://kytario.com/cs/${encodedTok}`,
            `https://kytario.com/api/songbooks/${encodedTok}`,
          ]),
        );
        const secondaryResult = await raceSongbookEndpoints(
          secondaryEndpoints,
          routeController.signal,
          3500,
        );
        if (secondaryResult?.data) {
          result = secondaryResult;
        } else if (secondaryResult?.lastError) {
          result = secondaryResult;
        }
      }

      // If kytario.com/<token> does not exist, try kytario.com/projects/<token>
      if (!result?.data && !isProjectUrl && !playlistToken && token && !routeController.signal.aborted) {
        const fallbackProject = await fetchProjectSongbooksList(
          token,
          undefined,
          routeController.signal,
        );
        if (fallbackProject) {
          if (fallbackProject.songbooks.length > 1) {
            if (!res.headersSent) {
              return res.json({
                requiresSelection: true,
                projectSlug: token,
                projectTitle: fallbackProject.projectTitle,
                projectUrl: fallbackProject.projectUrl,
                songbooks: fallbackProject.songbooks,
              });
            }
            return;
          }
          const only = fallbackProject.songbooks[0];
          token = only.token;
          projectSongbookName = only.name || null;
          const [resolvedPayload, resolvedWebTitle] = await Promise.all([
            raceSongbookEndpoints(
              [`https://kytario.com/api/songbooks/${encodeURIComponent(only.token)}/sections`],
              routeController.signal,
              4500,
            ),
            fetchKytarioWebpageTitle(only.token, only.url, routeController.signal).catch(() => null),
          ]);
          if (resolvedPayload?.data) {
            result = resolvedPayload;
            if (resolvedWebTitle) {
              result.data.title = resolvedWebTitle;
              result.data.name = resolvedWebTitle;
              result.data.songbookTitle = resolvedWebTitle;
            }
          }
        }
      }

      if (result?.data) {
        const data = result.data;
        console.log(`[Proxy] Successfully retrieved songbook payload from: ${result.targetUrl}`);

        const webTitle = await Promise.race([
          titlePromise,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
        ]);
        if (webTitle) {
          console.log(`[Proxy] Enriched songbook title from Kytario page: "${webTitle}"`);
          data.title = webTitle;
          data.name = webTitle;
          data.songbookTitle = webTitle;
        } else if (projectSongbookName && projectSongbookName !== 'Songbook') {
          console.log(`[Proxy] Enriched songbook title from project page: "${projectSongbookName}"`);
          data.title = projectSongbookName;
          data.name = projectSongbookName;
          data.songbookTitle = projectSongbookName;
        }

        const rawTrimmed = (originalInput || rawInput || '').trim();
        const safeRawUrl = /^https?:\/\//i.test(rawTrimmed)
          ? sanitizeKytarioUrl(rawTrimmed)
          : /^[a-zA-Z0-9-]+\.[a-zA-Z]{2,}/i.test(rawTrimmed)
            ? sanitizeKytarioUrl(`https://${rawTrimmed}`)
            : null;
        let songbookUrl = '';
        if (safeRawUrl) {
          songbookUrl = cleanKytarioUrl(safeRawUrl);
        } else if (token) {
          songbookUrl = `https://kytario.com/${encodeURIComponent(token)}`;
        } else {
          songbookUrl = 'https://kytario.com';
        }

        data.urlToken = token || data.urlToken;
        data.slug = token || data.slug;
        data.url = songbookUrl;
        data.shortUrl = songbookUrl.replace(/^https?:\/\//i, '').replace(/^www\./i, '');

        if (!res.headersSent) {
          return res.json(data);
        }
        return;
      }

      const lastError = result?.lastError;
      const isTimeout = Boolean(result?.timedOut || routeController.signal.aborted);
      const status =
        lastError?.response?.status || (isTimeout || result?.sawNetworkError ? 504 : 404);
      const detailMessage = isTimeout
        ? 'Upstream request timed out'
        : lastError?.message || (status === 504 ? 'Upstream unreachable' : 'Not found');
      if (status === 404) {
        console.log(`[Proxy] Songbook not found (404) for input "${rawInput}" (token "${token}")`);
      } else {
        console.log(
          `[Proxy] Upstream unavailable (${status}) for input "${rawInput}" (token "${token}"): ${detailMessage}`,
        );
      }
      if (!res.headersSent) {
        res.status(status).json({
          error:
            status === 404
              ? `Songbook "${token || rawInput}" was not found on Kytario. Please check the URL or code.`
              : 'Kytario upstream did not respond in time from the server proxy.',
          details: detailMessage,
        });
      }
    } finally {
      clearTimeout(routeDeadline);
      res.off('close', onClientClose);
    }
  });
}
