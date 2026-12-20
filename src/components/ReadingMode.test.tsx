import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@primer/react', () => ({
  Button: ({ children, ...props }: any) => React.createElement('button', props, children),
  IconButton: ({ children, ...props }: any) => React.createElement('button', props, children),
  TextInput: Object.assign((props: any) => React.createElement('input', props), {
    Action: (props: any) => React.createElement('button', props),
  }),
  Spinner: () => React.createElement('span', null, 'spinner'),
}));

vi.mock('@primer/octicons-react', () => {
  const Icon = (props: any) => React.createElement('span', props);
  return {
    __esModule: true,
    FileIcon: Icon,
    BookIcon: Icon,
    BugIcon: Icon,
    ChevronRightIcon: Icon,
    SearchIcon: Icon,
    XCircleFillIcon: Icon,
    XIcon: Icon,
  };
});

import { DEFAULT_PRINT_SETTINGS } from '../config/constants';
import type { PrintSettings, SongbookData } from '../types';
import { computeReadingLayoutMetrics } from '../utils/readingLayout';
import { SongDisplay } from './SongDisplay';
import {
  SongbookPreview,
  computeReadingWindowFromOffsets,
  computeZoomAnchoredScrollTop,
} from './SongbookPreview';

const sampleSongs = [
  {
    id: 1,
    title: 'Táborový oheň',
    artist: 'Neznámý',
    key: 'Am',
    capo: 2,
    content:
      '[1] [Am]Hoří oheň [G]plamenem\n[C]zpíváme pod [E]hvězdami\n\n[R] [Am]Zpívej [G]dál\n[C]noc je [E]mladá\n\n[2] [Am]Kytara zní [G]potichu\n[C]večer jde už [E]spát',
  },
  {
    id: 2,
    title: 'Druhá píseň',
    artist: 'Kapela',
    content: '[1] [C]Krátká sloka [G]pro radost\n[Am]jedna dvě tři [F]čtyři',
  },
];

const sampleData: SongbookData = {
  title: 'Můj zpěvník',
  songs: sampleSongs,
};

describe('Reading Mode rendering', () => {
  it('uses offset prefixes to calculate the reading window', () => {
    const offsets = [218, 418, 618];
    expect(computeReadingWindowFromOffsets(offsets, 220, 240, 3)).toEqual({
      start: 0,
      end: 2,
      firstVisible: 0,
    });
    expect(computeReadingWindowFromOffsets(offsets, 500, 240, 3)).toEqual({
      start: 0,
      end: 2,
      firstVisible: 2,
    });
  });

  it('renders SongDisplay in single column with compact single-line header without key or divider', () => {
    const printSettings: PrintSettings = {
      ...DEFAULT_PRINT_SETTINGS,
      columns: 2,
      lyricsFontSize: 10,
      smartFit: true,
    };

    const html = renderToStaticMarkup(
      <SongDisplay
        song={sampleSongs[0]}
        index={0}
        settings={printSettings}
        readingMode
        readingFontSize={22}
      />,
    );

    const colMatches = html.match(/song-column"/g) ?? [];
    expect(colMatches).toHaveLength(1);
    expect(html).toContain('--lyrics-size:22px');
    expect(html).toContain('--chords-size:20px');
    expect(html).toContain('--title-size:22px');
    expect(html).toContain('--artist-size:22px');
    expect(html).toContain('--song-scale:1');

    const headerMatch = html.match(/<header[^>]*>[\s\S]*?<\/header>/);
    expect(headerMatch).not.toBeNull();
    const headerHtml = headerMatch![0];
    expect(headerHtml).not.toContain('border-b');
    expect(headerHtml).not.toContain('#1');
    expect(headerHtml).toContain('Táborový oheň');
    expect(headerHtml).toContain('Neznámý');
    expect(headerHtml).toContain('(capo 2, Am)');
    expect(headerHtml).toContain('song-page-number-badge');
    expect(headerHtml).toContain('rounded-[5px]');
    expect(headerHtml).toContain('bg-zinc-800');
    expect(headerHtml).toContain('>1<');
    // Badge appears after the song heading on the right side of the header
    expect(headerHtml.indexOf('Táborový oheň')).toBeLessThan(
      headerHtml.indexOf('song-page-number-badge'),
    );

    const hiddenNumberHtml = renderToStaticMarkup(
      <SongDisplay
        song={sampleSongs[0]}
        index={0}
        settings={{ ...printSettings, pageNumberPosition: 'none' }}
        readingMode
        readingFontSize={22}
      />,
    );
    expect(hiddenNumberHtml).not.toContain('song-page-number-badge');
  });

  it('renders capo and key inline in Print mode heading unless hidden', () => {
    const html = renderToStaticMarkup(
      <SongDisplay song={sampleSongs[0]} index={0} settings={DEFAULT_PRINT_SETTINGS} />,
    );

    expect(html).toContain('Táborový oheň');
    expect(html).toContain(' - Neznámý');
    const h2Match = html.match(/<h2[^>]*>[\s\S]*?<\/h2>/);
    expect(h2Match).not.toBeNull();
    expect(h2Match![0]).toContain('song-meta-text');
    expect(h2Match![0]).toContain('(capo 2, Am)');
    expect(html).not.toContain('<p class="font-medium leading-tight mt-1');

    const hiddenHtml = renderToStaticMarkup(
      <SongDisplay
        song={sampleSongs[0]}
        index={0}
        settings={{ ...DEFAULT_PRINT_SETTINGS, showSongMeta: false }}
      />,
    );
    expect(hiddenHtml).not.toContain('song-meta-text');
    expect(hiddenHtml).not.toContain('(capo 2, Am)');

    const hiddenReadingHtml = renderToStaticMarkup(
      <SongDisplay
        song={sampleSongs[0]}
        index={0}
        settings={{ ...DEFAULT_PRINT_SETTINGS, showSongMeta: false }}
        readingMode
        readingFontSize={22}
      />,
    );
    expect(hiddenReadingHtml).not.toContain('reading-song-meta');
    expect(hiddenReadingHtml).not.toContain('capo 2');
  });

  it('aligns unchorded words and section markers on Row 1 baseline in Reading Mode', () => {
    const mixedSong = {
      id: 99,
      title: 'Sloky bez akordů',
      artist: 'Autor',
      content:
        '[1] První řádek bez akordů má více slov\nDruhý řádek [Am]má jen jeden akord\n\n[R] [Am]Zpívej [G]dál',
    };

    const html = renderToStaticMarkup(
      <SongDisplay
        song={mixedSong}
        index={0}
        settings={DEFAULT_PRINT_SETTINGS}
        readingMode
        readingFontSize={18}
      />,
    );

    expect(html).not.toContain('leading-[1.35]');
    expect(html).not.toContain('line-height:1.35');
    expect(html).toContain('padding-left:var(--marker-width)');
    expect(html).toContain('w-0 shrink-0 overflow-visible flex items-baseline justify-end');
    // Marker strut uses zero-width space without overflow-hidden so CSS baseline stays true
    expect(html).toContain('leading-none song-lyric w-0 opacity-0 pointer-events-none select-none');
    expect(html).not.toContain('song-lyric w-0 overflow-hidden');
    // Unchorded multi-word line is split word-by-word rather than rendered as one unbreakable chunk
    expect(html).toContain('>První </div>');
    expect(html).toContain('>řádek </div>');
  });

  it('renders SongDisplay in two balanced columns when readingColumns={2} is provided', () => {
    const html = renderToStaticMarkup(
      <SongDisplay
        song={sampleSongs[0]}
        index={0}
        settings={DEFAULT_PRINT_SETTINGS}
        readingMode
        readingFontSize={18}
        readingColumns={2}
      />,
    );

    const colMatches = html.match(/song-column"/g) ?? [];
    expect(colMatches).toHaveLength(2);
    expect(html).toContain('data-reading-columns="2"');
  });

  it('renders SongbookPreview in Reading Mode with responsive layout vars, sharp corners, and songs only', () => {
    const expectedMetrics = computeReadingLayoutMetrics(1000, 900, 20);
    const html = renderToStaticMarkup(
      <SongbookPreview
        data={sampleData}
        settings={DEFAULT_PRINT_SETTINGS}
        viewMode="reading"
        readingFontSize={20}
      />,
    );

    expect(html).toContain('id="reading-mode-feed"');
    expect(html).toContain(`data-reading-mode="${expectedMetrics.mode}"`);
    expect(html).toContain(`data-reading-orientation="${expectedMetrics.orientation}"`);
    expect(html).toContain(`data-reading-columns="${expectedMetrics.columns}"`);
    expect(html).toContain('id="song-0"');
    expect(html).toContain('id="song-1"');
    expect(html).toContain(`--reading-lyrics-size:${expectedMetrics.lyricsFontSize}px`);
    expect(html).toContain('--lyrics-size:var(--reading-lyrics-size, 12px)');
    expect(html).toContain('rounded-none');
    expect(html).not.toContain('rounded-xl');
    expect(html).not.toContain('id="front-cover-page"');
    expect(html).not.toContain('id="toc-page"');
    expect(html).not.toContain('id="back-cover-page"');
  });

  it('windows large songbooks in Reading Mode so only the active slice mounts full SongDisplay trees', () => {
    const largeSongs = Array.from({ length: 30 }, (_, idx) => ({
      id: idx + 1,
      title: `Píseň ${idx + 1}`,
      artist: 'Autor',
      key: 'C',
      content: `[1] [C]Řádek písně ${idx + 1}`,
    }));

    const html = renderToStaticMarkup(
      <SongbookPreview
        data={{ title: 'Velký zpěvník', songs: largeSongs }}
        settings={DEFAULT_PRINT_SETTINGS}
        viewMode="reading"
        readingFontSize={18}
      />,
    );

    const articleMatches = html.match(/data-reading-song-index="/g) ?? [];
    const mountedSongDisplays = html.match(/song-display-root/g) ?? [];
    expect(articleMatches).toHaveLength(30);
    expect(mountedSongDisplays).toHaveLength(6);
  });

  it('keeps Print Mode cover, ToC, and fixed sheet pages intact when viewMode="print"', () => {
    const html = renderToStaticMarkup(
      <SongbookPreview
        data={sampleData}
        settings={DEFAULT_PRINT_SETTINGS}
        viewMode="print"
        readingFontSize={20}
      />,
    );

    expect(html).not.toContain('id="reading-mode-feed"');
    expect(html).toContain('id="front-cover-page"');
    expect(html).toContain('id="toc-page"');
    expect(html).toContain('id="back-cover-page"');
  });

  it('renders composed N-up sheets cleanly in Print Mode when pagesPerSheet > 1', () => {
    const html = renderToStaticMarkup(
      <SongbookPreview
        data={sampleData}
        settings={{ ...DEFAULT_PRINT_SETTINGS, pagesPerSheet: 2 }}
        viewMode="print"
      />,
    );

    expect(html).not.toContain('id="reading-mode-feed"');
    expect(html).toContain('print-composed-sheet');
    expect(html).toContain('id="sheet-0"');
    expect(html).toContain('id="front-cover-page"');
  });

  it('mounts initial Print Mode pages cleanly for large songbooks', () => {
    const largeSongs = Array.from({ length: 30 }, (_, idx) => ({
      id: idx + 1,
      title: `Píseň ${idx + 1}`,
      artist: 'Autor',
      content: `[1] [C]Řádek písně ${idx + 1}`,
    }));

    const html = renderToStaticMarkup(
      <SongbookPreview
        data={{ title: 'Velký zpěvník', songs: largeSongs }}
        settings={DEFAULT_PRINT_SETTINGS}
        viewMode="print"
      />,
    );

    const wrappers = html.match(/song-page-outer-wrapper/g) ?? [];
    const mountedSongsOrPages =
      html.match(/print-cover-container|print-index-container|print-page-container/g) ?? [];
    expect(wrappers.length).toBeGreaterThan(30);
    expect(mountedSongsOrPages.length).toBeGreaterThanOrEqual(4);
  });

  it('isolates fullscreen viewport rules from @media print and resets app-shell height for print', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    const screenStart = css.indexOf('@media screen');
    const printStart = css.indexOf('@media print');
    expect(screenStart).toBeGreaterThan(-1);
    expect(printStart).toBeGreaterThan(screenStart);

    const beforePrint = css.slice(0, printStart);
    const inScreen = beforePrint.slice(screenStart);
    expect(inScreen).toContain('html:fullscreen');

    const printCss = css.slice(printStart);
    expect(printCss).toContain('html:fullscreen');
    expect(printCss).toContain('.print-app-shell');
    expect(printCss).toContain("[data-component='BaseStyles']");
  });

  it('keeps the same page centered when zooming in and out in Print Mode', () => {
    const viewportHeight = 800;
    const padTop = 32;
    const margin = 40;
    const totalPages = 25;

    // On page 10 (0-indexed) at scaledHeight 720 -> step 760
    const startScrollTop = padTop + 10 * 760;
    const zoomedInScrollTop = computeZoomAnchoredScrollTop({
      prevScrollTop: startScrollTop,
      viewportHeight,
      padTop,
      prevScaledHeight: 720,
      prevMarginPx: margin,
      nextScaledHeight: 1440,
      nextMarginPx: margin,
      totalPages,
    });

    // Page 10 now spans [32 + 10*1480, 32 + 10*1480 + 1440] = [14832, 16272]
    const zoomedInCenter = zoomedInScrollTop + viewportHeight * 0.5;
    expect(zoomedInCenter).toBeGreaterThanOrEqual(14832);
    expect(zoomedInCenter).toBeLessThanOrEqual(16272);

    // Zooming back out returns to page 10 cleanly with minimal rounding drift
    const zoomedBackOutScrollTop = computeZoomAnchoredScrollTop({
      prevScrollTop: zoomedInScrollTop,
      viewportHeight,
      padTop,
      prevScaledHeight: 1440,
      prevMarginPx: margin,
      nextScaledHeight: 720,
      nextMarginPx: margin,
      totalPages,
    });
    expect(Math.abs(zoomedBackOutScrollTop - startScrollTop)).toBeLessThanOrEqual(2);

    // Stays pinned at top when already at the first page
    expect(
      computeZoomAnchoredScrollTop({
        prevScrollTop: 0,
        viewportHeight,
        padTop,
        prevScaledHeight: 720,
        prevMarginPx: margin,
        nextScaledHeight: 1440,
        nextMarginPx: margin,
        totalPages,
      }),
    ).toBe(0);
  });
});
