import type { SongbookData, PrintSettings, Song } from '../types';
import { parseSongContent } from './songParser';
import { getSongHeadingParts, getSongMetaInfo } from './songHeading';
import { getFontFamilyStack } from '../fonts';
import { getPageMargins, getLogicalPageMetrics } from './pageGeometry';

function escapeHtml(str: string | null | undefined): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildStandaloneHtmlSongbook(
  data: SongbookData,
  settings: PrintSettings,
): string {
  const title = (data.title || 'Songbook').trim();
  const escapedTitle = escapeHtml(title);
  const songs = (data.songs || []).filter((s): s is Song => Boolean(s));
  const metrics = getLogicalPageMetrics(settings);
  const margins = getPageMargins(settings);
  const fontStack = getFontFamilyStack(settings.fontFamily);

  const baseLyricsSize = Number(settings.lyricsFontSize) || 12;
  const baseChordsSize = Number(settings.chordsFontSize) || 12;
  const baseTitleSize = Number(settings.titleFontSize) || 16;
  const baseArtistSize = Number(settings.artistFontSize) || 16;

  const titleColor = settings.titleColor || '#18181b';
  const artistColor = settings.artistColor || '#52525b';
  const lyricsColor = settings.lyricsColor || '#18181b';
  const chordsColor = settings.chordsColor || '#0969da';
  const markerColor = settings.markerColor || '#0969da';
  const sectionLineColor = settings.sectionLineColor || '#a1a1aa';
  const refrainLineColor = settings.refrainLineColor || chordsColor;

  const pageSizeKeyword = metrics.sheetCssPageKeyword || 'A4';
  const orientation = metrics.logicalOrientation || 'portrait';

  // Build Table of Contents items
  const tocItemsHtml = songs
    .map((song, i) => {
      const heading = getSongHeadingParts(song, `Song #${i + 1}`);
      const artist = heading.inlineSuffix ? ` <span class="toc-artist">${escapeHtml(heading.inlineSuffix)}</span>` : '';
      return `<li class="toc-row">
        <a href="#song-${i}" class="toc-link">
          <span class="toc-num">${i + 1}.</span>
          <span class="toc-title">${escapeHtml(heading.title)}</span>
          ${artist}
        </a>
      </li>`;
    })
    .join('\n');

  // Build Songs HTML
  const songsHtml = songs
    .map((song, i) => {
      const heading = getSongHeadingParts(song, `Song #${i + 1}`);
      const text = song.text || song.content || song.lyrics || '';
      const sections = parseSongContent(text);

      const sectionsHtml = sections
        .map((sec, secIdx) => {
          const isRefrain = sec.isRefrain;
          const markerText = sec.marker ? sec.marker.replace(/^\[(.*)\]$/, '$1') : '';
          const markerHtml = markerText
            ? `<span class="song-marker">${escapeHtml(markerText)}</span>`
            : '';

          const linesHtml = (sec.parsedLines || [])
            .map((line) => {
              if (line.isEmpty) {
                return '<div class="song-empty-line"></div>';
              }
              const isRep = line.isRepetitionLine;
              const chunksHtml = (line.chunks || [])
                .map((chunk) => {
                  const chordHtml = chunk.chord
                    ? `<span class="song-chord">${escapeHtml(chunk.chord)}</span>`
                    : '';
                  const lyricText = chunk.text ? escapeHtml(chunk.text).replace(/ /g, '&nbsp;') : '';
                  const lyricHtml = lyricText
                    ? `<span class="song-lyric">${lyricText}</span>`
                    : '<span class="song-lyric song-lyric-empty">&nbsp;</span>';

                  return `<span class="chord-chunk">${chordHtml}${lyricHtml}</span>`;
                })
                .join('');

              return `<div class="song-line${isRep ? ' song-repetition' : ''}">${chunksHtml}</div>`;
            })
            .join('\n');

          return `<section class="song-section${isRefrain ? ' refrain' : ''}" data-section="${secIdx}">
            ${markerHtml}
            <div class="song-section-body">
              ${linesHtml}
            </div>
          </section>`;
        })
        .join('\n');

      const songMeta = settings.showSongMeta !== false ? getSongMetaInfo(song) : null;

      return `<article id="song-${i}" class="song-page">
        <header class="song-header">
          <span class="song-badge">${i + 1}</span>
          <h2 class="song-title">${escapeHtml(heading.title)}${heading.inlineSuffix ? `<span class="song-artist">${escapeHtml(heading.inlineSuffix)}</span>` : ''}${songMeta?.label ? ` <span class="song-capo">${escapeHtml(songMeta.label)}</span>` : ''}</h2>
        </header>
        <div class="song-columns">
          ${sectionsHtml}
        </div>
      </article>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="cs">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapedTitle}</title>
  <style>
    :root {
      --title-color: ${titleColor};
      --artist-color: ${artistColor};
      --lyrics-color: ${lyricsColor};
      --chords-color: ${chordsColor};
      --marker-color: ${markerColor};
      --section-line-color: ${sectionLineColor};
      --refrain-line-color: ${refrainLineColor};
      --font-family: ${fontStack};
      --lyrics-size: ${baseLyricsSize}px;
      --chords-size: ${baseChordsSize}px;
      --title-size: ${baseTitleSize}px;
      --artist-size: ${baseArtistSize}px;
    }

    @page {
      size: ${pageSizeKeyword} ${orientation};
      margin: ${margins.top}mm ${margins.right}mm ${margins.bottom}mm ${margins.left}mm;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    body {
      margin: 0;
      padding: 1.5rem;
      background: #f4f4f5;
      color: var(--lyrics-color);
      font-family: var(--font-family);
      line-height: 1.35;
      -webkit-font-smoothing: antialiased;
    }

    .songbook-container {
      max-width: 900px;
      margin: 0 auto;
    }

    /* Floating navigation bar for screen reading */
    .screen-nav {
      position: sticky;
      top: 1rem;
      z-index: 100;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: rgba(255, 255, 255, 0.95);
      border: 1px solid #e4e4e7;
      border-radius: 8px;
      padding: 0.5rem 1rem;
      margin-bottom: 1.5rem;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
      backdrop-filter: blur(8px);
    }

    .screen-nav h1 {
      margin: 0;
      font-size: 1rem;
      font-weight: 700;
      color: var(--title-color);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .screen-nav-actions {
      display: flex;
      gap: 0.5rem;
    }

    .btn {
      padding: 0.35rem 0.75rem;
      font-size: 0.85rem;
      font-weight: 600;
      border-radius: 6px;
      text-decoration: none;
      cursor: pointer;
      border: 1px solid #d4d4d8;
      background: #ffffff;
      color: #18181b;
      transition: background 0.15s;
    }

    .btn:hover {
      background: #f4f4f5;
    }

    .btn-primary {
      background: #0969da;
      color: #ffffff;
      border-color: #0969da;
    }

    .btn-primary:hover {
      background: #0858b7;
    }

    /* Page cards */
    .songbook-cover,
    .toc-card,
    .song-page {
      background: #ffffff;
      border-radius: 6px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
      padding: 2.5rem;
      margin-bottom: 2rem;
    }

    /* Front Cover */
    .songbook-cover {
      text-align: center;
      padding: 4rem 2rem;
    }

    .songbook-cover h1 {
      font-size: calc(var(--title-size) * 1.8);
      font-weight: 900;
      color: var(--title-color);
      margin: 0 0 1rem 0;
      text-transform: uppercase;
      letter-spacing: -0.02em;
    }

    .songbook-cover p {
      color: var(--artist-color);
      font-size: calc(var(--lyrics-size) * 1.1);
      margin: 0.5rem 0 0 0;
    }

    /* Table of Contents */
    .toc-card h2 {
      font-size: calc(var(--title-size) * 1.25);
      font-weight: 800;
      color: var(--title-color);
      margin: 0 0 1.5rem 0;
      text-transform: uppercase;
      border-bottom: 1px solid #e4e4e7;
      padding-bottom: 0.75rem;
    }

    .toc-list {
      list-style: none;
      padding: 0;
      margin: 0;
      columns: 2;
      column-gap: 2rem;
    }

    .toc-row {
      break-inside: avoid;
      page-break-inside: avoid;
      margin-bottom: 0.4rem;
    }

    .toc-link {
      display: flex;
      align-items: baseline;
      text-decoration: none;
      color: var(--lyrics-color);
      font-size: calc(var(--lyrics-size) * 0.95);
      gap: 0.4rem;
    }

    .toc-link:hover .toc-title {
      text-decoration: underline;
      color: var(--chords-color);
    }

    .toc-num {
      font-weight: 700;
      color: var(--title-color);
      min-width: 1.8em;
      text-align: right;
    }

    .toc-title {
      font-weight: 600;
    }

    .toc-artist {
      color: var(--artist-color);
      font-size: 0.9em;
      opacity: 0.85;
    }

    /* Song Page */
    .song-page {
      position: relative;
    }

    .song-header {
      position: relative;
      text-align: center;
      margin-bottom: 1.5rem;
      border-bottom: 1px solid #f4f4f5;
      padding-bottom: 0.75rem;
    }

    .song-badge {
      position: absolute;
      top: 0;
      left: 0;
      background: #27272a;
      color: #ffffff;
      font-weight: 700;
      font-size: 0.8rem;
      padding: 0.2rem 0.5rem;
      border-radius: 4px;
    }

    .song-title {
      font-size: var(--title-size);
      font-weight: 800;
      color: var(--title-color);
      margin: 0;
    }

    .song-artist {
      font-size: var(--artist-size);
      font-weight: 700;
      color: var(--artist-color);
    }

    .song-capo {
      font-size: calc(var(--artist-size) * 0.72);
      color: var(--artist-color);
      font-weight: 500;
      margin-left: 0.5rem;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .song-columns {
      column-fill: balance;
      columns: 2;
      column-gap: 2rem;
    }

    .song-section {
      break-inside: avoid;
      page-break-inside: avoid;
      margin-bottom: 1rem;
      position: relative;
      padding-left: 0.5rem;
      border-left: 0.22em solid var(--section-line-color);
    }

    .song-section.refrain {
      border-left-color: var(--refrain-line-color);
    }

    .song-marker {
      display: inline-block;
      font-size: calc(var(--lyrics-size) * 0.85);
      font-weight: 700;
      color: var(--marker-color);
      margin-bottom: 0.25rem;
    }

    .song-line {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      margin-bottom: 0.35rem;
      font-size: var(--lyrics-size);
    }

    .chord-chunk {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-start;
      margin-right: 0.25em;
    }

    .song-chord {
      color: var(--chords-color);
      font-size: var(--chords-size);
      font-weight: 700;
      line-height: 1;
      margin-bottom: 0.30em;
    }

    .song-lyric {
      color: var(--lyrics-color);
      font-size: var(--lyrics-size);
      line-height: 1;
    }

    .song-lyric-empty {
      visibility: hidden;
    }

    .song-empty-line {
      height: 0.75rem;
    }

    /* Print media rules */
    @media print {
      body {
        background: #ffffff !important;
        padding: 0 !important;
      }

      .no-print {
        display: none !important;
      }

      .songbook-cover,
      .toc-card,
      .song-page {
        box-shadow: none !important;
        border-radius: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        page-break-after: always !important;
        break-after: page !important;
        background: transparent !important;
      }

      .song-page:last-child {
        page-break-after: auto !important;
        break-after: auto !important;
      }
    }
  </style>
</head>
<body>
  <div class="songbook-container">
    <div class="screen-nav no-print">
      <h1>${escapedTitle}</h1>
      <div class="screen-nav-actions">
        <a href="#toc" class="btn">Table of Contents</a>
        <button onclick="window.print()" class="btn btn-primary">Print / PDF</button>
      </div>
    </div>

    <header class="songbook-cover">
      <h1>${escapedTitle}</h1>
      <p>Generated with Kytario Print Customizer</p>
      <p>${songs.length} song${songs.length === 1 ? '' : 's'}</p>
    </header>

    <section id="toc" class="toc-card">
      <h2>Table of Contents</h2>
      <ul class="toc-list">
        ${tocItemsHtml}
      </ul>
    </section>

    <main class="songs-list">
      ${songsHtml}
    </main>
  </div>
</body>
</html>`;
}

export function downloadStandaloneHtmlSongbook(
  data: SongbookData,
  settings: PrintSettings,
  customFilename?: string,
): void {
  const htmlContent = buildStandaloneHtmlSongbook(data, settings);
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  const cleanTitle = (data.title || 'Kytario_Songbook')
    .trim()
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, '_');
  const filename = customFilename || `${cleanTitle}.html`;

  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 1000);
}
