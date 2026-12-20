import React, {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  memo,
  useCallback,
} from 'react';
import { flushSync } from 'react-dom';
import { SongbookData, PrintSettings, Song, ZoomMode, PreviewViewMode } from '../types';
import { SongDisplay } from './SongDisplay';
import { FrontCoverPage } from './FrontCoverPage';
import { BackCoverPage } from './BackCoverPage';
import { SongFitDebugHud } from './SongFitDebugHud';
import {
  getDisplayColor,
  computeSongFitDebug,
  getPageMargins,
  getLogicalPageMetrics,
  buildSheetAssignments,
  computeSheetMarksGeometry,
  MM_TO_PX,
  balanceColumns,
  getBalancedColumnsHeight,
  type LogicalPageMetrics,
  type SheetMarksGeometry,
} from '../utils';
import {
  computeReadingLayoutMetrics,
  type ReadingLayoutMetrics,
  type ReadingViewportMode,
} from '../utils/readingLayout';
import { isDebugHudConfigured } from '../config';
import { FileIcon, BookIcon, BugIcon } from '@primer/octicons-react';
import { Spinner } from '@primer/react';
import { TocBottomSheet } from './TocBottomSheet';

export interface SongNavigationState {
  onPrevSong: () => void;
  onNextSong: () => void;
  canPrevSong: boolean;
  canNextSong: boolean;
  currentSongNumber: number;
  totalSongs: number;
}

interface SongbookPreviewProps {
  data: SongbookData;
  settings: PrintSettings;
  isUpdatingLayout?: boolean;
  /** True while a deferred song-selection update is still catching up with the UI. */
  isDeferringSelection?: boolean;
  onOpenSettings?: () => void;
  onDownloadStatusChange?: (isDownloading: boolean) => void;
  onScrollToTopActionChange?: (action: (() => void) | null) => void;
  onSongNavigationChange?: (nav: SongNavigationState | null) => void;
  zoomMode?: ZoomMode;
  setZoomMode?: (mode: ZoomMode) => void;
  customZoom?: number;
  setCustomZoom?: (zoom: number) => void;
  onScaleChange?: (scale: number) => void;
  isSongNavOpen?: boolean;
  setIsSongNavOpen?: (open: boolean | ((prev: boolean) => boolean)) => void;
  onOpenManageSongs?: () => void;
  onPreviewReady?: () => void;
  viewMode?: PreviewViewMode;
  readingFontSize?: number;
}

export interface TocItem {
  song?: Song;
  originalIndex?: number;
  title: string;
  artist?: string;
  groupLetter?: string;
}

interface TocPage {
  pageIndex: number;
  totalPages: number;
  items: TocItem[];
  columnsData?: TocItem[][];
  isFirstPage: boolean;
  columns: number;
}

const INITIAL_EAGER_PAGES = 4;
const OVERSCAN_BEFORE = 2;
const OVERSCAN_AFTER = 3;
const INITIAL_READING_PAGES = OVERSCAN_BEFORE + 1 + OVERSCAN_AFTER;

// On-Screen Print Margin Guides & Physical Sheet Crop Marks Overlay
const VirtualPage = memo(function VirtualPage({
  children,
  defaultHeight,
  id,
  shouldCenter = true,
}: {
  children: React.ReactNode;
  defaultHeight: string;
  id?: string;
  shouldCenter?: boolean;
}) {
  return (
    <div
      id={id}
      className={`${shouldCenter ? 'mx-auto' : 'ml-0 mr-auto'} mb-6 sm:mb-10 print:mb-0 print:mx-0 shrink-0 song-page-outer-wrapper`}
      style={{
        width: 'var(--preview-scaled-w)',
        height: 'var(--preview-scaled-h)',
        minHeight: 'var(--preview-scaled-h)',
        minWidth: 'var(--preview-scaled-w)',
        position: 'relative',
        overflowAnchor: 'none',
        contentVisibility: 'auto',
        containIntrinsicSize: `0 ${defaultHeight}`,
      }}
    >
      {children}
    </div>
  );
});

// Lightweight placeholder card rendered for off-screen pages until scrolled into view
const PagePlaceholder = memo(function PagePlaceholder({
  cssWidth,
  cssHeight,
  label,
}: {
  cssWidth: string;
  cssHeight: string;
  label: string;
}) {
  return (
    <div
      className="bg-white text-zinc-400 shadow-md print:shadow-none border border-black/5 flex flex-col justify-between p-[10mm] overflow-hidden origin-top-left select-none"
      style={{
        width: cssWidth,
        height: cssHeight,
        minHeight: cssHeight,
        maxHeight: cssHeight,
        boxSizing: 'border-box',
        transform: 'scale(var(--preview-scale, 1))',
        transformOrigin: 'top left',
        position: 'absolute',
        top: 0,
        left: 0,
      }}
    >
      <div className="flex items-center justify-between">
        <div className="h-3.5 w-36 rounded bg-zinc-100" />
        <div className="h-6 w-6 rounded-[5px] bg-zinc-100" />
      </div>
      <div className="space-y-4 my-auto opacity-60">
        <div className="space-y-2">
          <div className="h-2.5 w-3/4 rounded bg-zinc-100" />
          <div className="h-2.5 w-2/3 rounded bg-zinc-100" />
          <div className="h-2.5 w-4/5 rounded bg-zinc-100" />
          <div className="h-2.5 w-1/2 rounded bg-zinc-100" />
        </div>
        <div className="space-y-2">
          <div className="h-2.5 w-2/3 rounded bg-zinc-100" />
          <div className="h-2.5 w-5/6 rounded bg-zinc-100" />
          <div className="h-2.5 w-3/5 rounded bg-zinc-100" />
        </div>
      </div>
      <div className="text-[11px] font-medium text-zinc-400 text-center truncate">{label}</div>
    </div>
  );
});

// Crisp SVG overlay for prepress crop marks, N-up cut guides, center fold ticks & registration targets
const SheetMarksOverlay = memo(function SheetMarksOverlay({
  metrics,
  marks,
}: {
  metrics: LogicalPageMetrics;
  marks: SheetMarksGeometry;
}) {
  if (marks.lines.length === 0 && marks.targets.length === 0) return null;

  return (
    <svg
      className="pointer-events-none absolute inset-0 w-full h-full z-20"
      viewBox={`0 0 ${metrics.sheetWidthMm} ${metrics.sheetHeightMm}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {marks.lines.map((line, idx) => {
        const isCut = line.kind === 'cut';
        const isFold = line.kind === 'fold';
        return (
          <line
            key={idx}
            x1={line.x1}
            y1={line.y1}
            x2={line.x2}
            y2={line.y2}
            stroke={isCut ? '#a1a1aa' : isFold ? '#52525b' : '#27272a'}
            strokeWidth={isCut ? 0.18 : 0.22}
            strokeDasharray={isCut ? '1.8 1.4' : isFold ? '2.2 1.6' : undefined}
          />
        );
      })}
      {marks.targets.map((target, idx) => {
        const arm = target.r * 1.45;
        return (
          <g key={`reg-${idx}`} stroke="#18181b" strokeWidth={0.18} fill="none">
            <circle cx={target.cx} cy={target.cy} r={target.r} />
            <circle cx={target.cx} cy={target.cy} r={target.r * 0.4} />
            <line x1={target.cx - arm} y1={target.cy} x2={target.cx + arm} y2={target.cy} />
            <line x1={target.cx} y1={target.cy - arm} x2={target.cx} y2={target.cy + arm} />
          </g>
        );
      })}
    </svg>
  );
});

// Dedicated Memoized Song Pages List
interface SongPagesListProps {
  url?: string;
  shortUrl?: string;
  slug?: string;
  songs: Song[];
  title: string;
  settings: PrintSettings;
  tocPages: TocPage[];
  metrics: LogicalPageMetrics;
  visibleStart: number;
  visibleEnd: number;
  renderAll: boolean;
  onSlotMapChange?: (idToSlotIndex: Map<string, number>, totalSlots: number) => void;
  onScrollToSong: (id: string) => void;
  isDebugMode?: boolean;
  shouldCenter?: boolean;
}

interface SongPageProps {
  song: Song;
  i: number;
  settings: PrintSettings;
  cssWidth: string;
  cssHeight: string;
  shouldCenter: boolean;
  isDebugMode: boolean;
  pageContainerClass: string;
  tocPagesLength: number;
  isMounted: boolean;
}

const SongPage = memo(function SongPage({
  song,
  i,
  settings,
  cssWidth,
  cssHeight,
  shouldCenter,
  isDebugMode,
  pageContainerClass,
  tocPagesLength,
  isMounted,
}: SongPageProps) {
  if (!isMounted) {
    return (
      <VirtualPage id={`song-${i}`} defaultHeight={cssHeight} shouldCenter={shouldCenter}>
        <PagePlaceholder
          cssWidth={cssWidth}
          cssHeight={cssHeight}
          label={`${i + 1}. ${song.title || song.name || 'Song'}`}
        />
      </VirtualPage>
    );
  }

  const songDocPageIndex =
    (settings.showFrontCover !== false ? 1 : 0) +
    (settings.showTableOfContents !== false ? tocPagesLength : 0) +
    i;
  const m = getPageMargins(settings, songDocPageIndex);

  return (
    <VirtualPage id={`song-${i}`} defaultHeight={cssHeight} shouldCenter={shouldCenter}>
      <div
        className={`${pageContainerClass} print-page-container flex flex-col overflow-hidden origin-top-left`}
        style={{
          width: cssWidth,
          height: cssHeight,
          padding: `${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm`,
          transform: 'scale(var(--preview-scale, 1))',
          transformOrigin: 'top left',
          position: 'absolute',
          top: 0,
          left: 0,
        }}
      >
        <SongDisplay
          song={song}
          index={i}
          docPageIndex={songDocPageIndex}
          settings={settings}
          isDebugMode={isDebugMode}
        />
      </div>
    </VirtualPage>
  );
});

interface ReadingHeightEntry {
  height: number;
  fontSize: number;
  columns: 1 | 2;
}

interface ReadingSongCardProps {
  song: Song;
  index: number;
  settings: PrintSettings;
  isDebugMode: boolean;
  isMounted: boolean;
  placeholderHeight: number;
  readingColumns: 1 | 2;
  viewportMode: ReadingViewportMode;
  targetSpreadHeightPx?: number;
  onRegisterCard: (index: number, el: HTMLElement | null) => void;
}

function getReadingCardPaddingClass(mode: ReadingViewportMode): string {
  switch (mode) {
    case 'mobile-portrait':
      return 'p-3';
    case 'mobile-landscape':
      return 'px-4 py-3';
    case 'tablet-portrait':
      return 'p-5 sm:p-6';
    case 'desktop-landscape':
      return 'px-6 py-5 lg:px-8 lg:py-6';
  }
}

const ReadingSongCard = memo(function ReadingSongCard({
  song,
  index,
  settings,
  isDebugMode,
  isMounted,
  placeholderHeight,
  readingColumns,
  viewportMode,
  targetSpreadHeightPx,
  onRegisterCard,
}: ReadingSongCardProps) {
  const refCallback = useCallback(
    (el: HTMLElement | null) => {
      onRegisterCard(index, el);
    },
    [index, onRegisterCard],
  );
  const paddingClass = getReadingCardPaddingClass(viewportMode);

  if (!isMounted) {
    return (
      <article
        id={`song-${index}`}
        data-reading-song-index={index}
        className={`bg-white text-zinc-900 rounded-none border border-[#d0d7de] shadow-xs ${paddingClass} w-full min-w-0 reading-song-card select-none`}
        style={{
          height: `${placeholderHeight}px`,
          scrollMarginTop: '12px',
          overflowAnchor: 'none',
        }}
      >
        <div className="text-xs font-medium text-zinc-400 truncate">
          #{index + 1} {song.title || song.name || 'Song'}
        </div>
      </article>
    );
  }

  return (
    <article
      ref={refCallback}
      id={`song-${index}`}
      data-reading-song-index={index}
      className={`bg-white text-zinc-900 rounded-none border border-[#d0d7de] shadow-xs ${paddingClass} w-full min-w-0 reading-song-card`}
      style={{
        minHeight: targetSpreadHeightPx ? `${targetSpreadHeightPx}px` : undefined,
        scrollMarginTop: '12px',
        overflowAnchor: 'none',
      }}
    >
      <SongDisplay
        song={song}
        index={index}
        settings={settings}
        readingMode
        readingColumns={readingColumns}
        isDebugMode={isDebugMode}
      />
    </article>
  );
});

interface ReadingSongFeedProps {
  songs: Song[];
  settings: PrintSettings;
  layout: ReadingLayoutMetrics;
  isDebugMode: boolean;
  visibleStart: number;
  visibleEnd: number;
  getEstimatedHeight: (
    index: number,
    fontSize: number,
    columns: 1 | 2,
    minCardHeight?: number,
  ) => number;
  onSongHeightMeasured: (index: number, height: number, fontSize: number, columns: 1 | 2) => void;
}

const ReadingSongFeed = memo(function ReadingSongFeed({
  songs,
  settings,
  layout,
  isDebugMode,
  visibleStart,
  visibleEnd,
  getEstimatedHeight,
  onSongHeightMeasured,
}: ReadingSongFeedProps) {
  const layoutMetricsRef = useRef(layout);
  layoutMetricsRef.current = layout;

  const onSongHeightMeasuredRef = useRef(onSongHeightMeasured);
  onSongHeightMeasuredRef.current = onSongHeightMeasured;

  const cardElementsRef = useRef<Map<number, HTMLElement>>(new Map());
  const elementToIndexRef = useRef<WeakMap<Element, number>>(new WeakMap());
  const resizeObserverRef = useRef<ResizeObserver | null>(null);

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const { lyricsFontSize, columns } = layoutMetricsRef.current;
      for (const entry of entries) {
        const idx = elementToIndexRef.current.get(entry.target);
        if (idx === undefined) continue;
        const boxSize = entry.borderBoxSize?.[0]?.blockSize;
        const height =
          typeof boxSize === 'number' && boxSize > 0
            ? Math.round(boxSize)
            : (entry.target as HTMLElement).offsetHeight;
        if (height > 0) {
          onSongHeightMeasuredRef.current(idx, height, lyricsFontSize, columns);
        }
      }
    });
    resizeObserverRef.current = ro;
    cardElementsRef.current.forEach((el) => {
      ro.observe(el);
    });
    return () => {
      ro.disconnect();
      resizeObserverRef.current = null;
    };
  }, []);

  const handleRegisterCard = useCallback((index: number, el: HTMLElement | null) => {
    const prevEl = cardElementsRef.current.get(index);
    const ro = resizeObserverRef.current;
    if (prevEl && prevEl !== el) {
      ro?.unobserve(prevEl);
      cardElementsRef.current.delete(index);
    }
    if (el) {
      cardElementsRef.current.set(index, el);
      elementToIndexRef.current.set(el, index);
      ro?.observe(el);
      if (el.offsetHeight > 0) {
        onSongHeightMeasuredRef.current(
          index,
          el.offsetHeight,
          layoutMetricsRef.current.lyricsFontSize,
          layoutMetricsRef.current.columns,
        );
      }
    }
  }, []);

  const feedStyle = useMemo(
    () =>
      ({
        maxWidth: layout.cardMaxWidth,
        gap: `${layout.feedGap}px`,
        '--reading-lyrics-size': `${layout.lyricsFontSize}px`,
        '--reading-chords-size': `${layout.chordsFontSize}px`,
        '--reading-title-size': `${layout.titleFontSize}px`,
        '--reading-artist-size': `${layout.artistFontSize}px`,
        '--reading-line-margin': `${layout.lineMargin}px`,
        '--reading-section-gap-var': `${layout.sectionGap}px`,
      }) as React.CSSProperties,
    [layout],
  );

  if (songs.length === 0) {
    return (
      <div className="w-full max-w-2xl mx-auto bg-white border border-[#d0d7de] rounded-none p-6 sm:p-10 text-center shadow-xs">
        <BookIcon className="w-8 h-8 text-[#656d76] mx-auto mb-3" />
        <h3 className="text-lg font-bold text-[#1f2328] mb-1">No Songs Loaded</h3>
        <p className="text-sm text-[#656d76]">
          Import a songbook or select songs to read and play comfortably on your screen.
        </p>
      </div>
    );
  }

  return (
    <div
      id="reading-mode-feed"
      data-reading-mode={layout.mode}
      data-reading-orientation={layout.orientation}
      data-reading-columns={layout.columns}
      style={feedStyle}
      className="w-full mx-auto flex flex-col"
    >
      {songs.map((song, i) => {
        const isMounted = i >= visibleStart && i <= visibleEnd;
        const placeholderHeight = isMounted
          ? 0
          : getEstimatedHeight(
              i,
              layout.lyricsFontSize,
              layout.columns,
              layout.targetSpreadHeightPx,
            );
        return (
          <ReadingSongCard
            key={`reading-song-${song.id ?? 'item'}-${i}`}
            song={song}
            index={i}
            settings={settings}
            isDebugMode={isDebugMode}
            isMounted={isMounted}
            placeholderHeight={placeholderHeight}
            readingColumns={layout.columns}
            viewportMode={layout.mode}
            targetSpreadHeightPx={layout.targetSpreadHeightPx}
            onRegisterCard={handleRegisterCard}
          />
        );
      })}
    </div>
  );
});

const SongPagesList = memo(function SongPagesList({
  url,
  shortUrl,
  slug,
  songs,
  title,
  settings,
  tocPages,
  metrics,
  visibleStart,
  visibleEnd,
  renderAll,
  onSlotMapChange,
  onScrollToSong,
  isDebugMode = false,
  shouldCenter = true,
}: SongPagesListProps) {
  const cssWidth = metrics.logicalCssWidth;
  const cssHeight = metrics.logicalCssHeight;
  const numColWidth = useMemo(() => {
    if (songs.length >= 100) return '2.8em';
    if (songs.length >= 10) return '2.1em';
    return '1.5em';
  }, [songs.length]);

  const hasLetterGrouping =
    settings.indexSortOrder === 'alphabetical' && !!settings.tocAlphabeticalGrouping;
  const showDividers = hasLetterGrouping && settings.tocGroupDividers !== false;
  const letterColWidth = hasLetterGrouping ? '1.85em' : '0em';
  const safeTocSize = Number(settings.tocFontSize) || Number(settings.lyricsFontSize) * 0.95 || 12;
  const safeTitleSize = Number(settings.titleFontSize) || 16;

  // Exact row metrics matching pagination algorithm
  const rowLineHeight = 1.35;
  const rowLineHeightPx = Math.ceil(safeTocSize * rowLineHeight);
  const rowPaddingYPx = 1.5;
  const rowMarginBottomPx = 1;

  const pageContainerClass =
    'bg-white text-zinc-900 shadow-md print:shadow-none border border-black/5';

  const hasFrontCover = settings.showFrontCover !== false && songs.length > 0;
  const hasBackCover = settings.showBackCover !== false && songs.length > 0;

  const renderTocInner = (tocPage: TocPage) => {
    const columnsData = tocPage.columnsData || balanceColumns(tocPage.items, tocPage.columns);
    return (
      <>
        {/* Page Header */}
        <div className="text-center shrink-0" style={{ marginBottom: '10px' }}>
          {tocPage.isFirstPage ? (
            <h1
              className="font-bold uppercase tracking-tight toc-title-header truncate px-2"
              style={{
                color: getDisplayColor(settings.titleColor),
                fontSize: `${Math.round(safeTitleSize * 1.15)}px`,
                lineHeight: 1.2,
              }}
            >
              {title}
            </h1>
          ) : (
            <h2
              className="font-bold uppercase tracking-tight toc-title-header truncate px-2"
              style={{
                color: getDisplayColor(settings.titleColor),
                fontSize: `${Math.round(safeTitleSize * 1.15)}px`,
                lineHeight: 1.2,
              }}
            >
              {title}
            </h2>
          )}
        </div>

        {/* Columns of Song Titles (CSS Grid for balanced, unclipped columns) */}
        <div
          className="flex-1 min-h-0 grid toc-columns-body overflow-hidden"
          style={{
            gridTemplateColumns: `repeat(${tocPage.columns}, minmax(0, 1fr))`,
            columnGap: tocPage.columns >= 3 ? '1.75rem' : '2.25rem',
            color: getDisplayColor(settings.tocColor || settings.lyricsColor),
            alignItems: 'start',
            alignContent: 'start',
          }}
        >
          {columnsData.map((colItems, colIdx) => (
            <div key={colIdx} className="min-w-0 flex flex-col">
              {colItems.map((item, itemIdx) => {
                const fullTitle = `${item.originalIndex! + 1}. ${item.title}${item.artist ? ` - ${item.artist}` : ''}`;
                return (
                  <div
                    key={`toc-col-${colIdx}-item-${item.originalIndex ?? itemIdx}-${itemIdx}`}
                    className="shrink-0 max-w-full"
                    style={{
                      marginBottom: `${rowMarginBottomPx}px`,
                      boxSizing: 'border-box',
                    }}
                  >
                    {showDividers && item.groupLetter && itemIdx > 0 && (
                      <div
                        className="border-t w-full select-none"
                        style={{
                          height: '1px',
                          marginTop: '3px',
                          marginBottom: '3px',
                          borderColor: getDisplayColor(settings.sectionLineColor || '#a1a1aa'),
                          opacity: 0.35,
                          boxSizing: 'border-box',
                        }}
                      />
                    )}
                    <a
                      href={`#song-${item.originalIndex}`}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onScrollToSong(`song-${item.originalIndex}`);
                      }}
                      title={fullTitle}
                      className="flex items-center w-full max-w-full group cursor-pointer transition-colors hover:opacity-85 touch-manipulation active:opacity-60 overflow-hidden"
                      style={{
                        color: 'inherit',
                        textDecoration: 'none',
                        height: `${rowLineHeightPx + rowPaddingYPx * 2}px`,
                        paddingTop: `${rowPaddingYPx}px`,
                        paddingBottom: `${rowPaddingYPx}px`,
                        lineHeight: `${rowLineHeightPx}px`,
                        boxSizing: 'border-box',
                      }}
                    >
                      {hasLetterGrouping && (
                        <span
                          className="shrink-0 font-bold select-none text-left toc-group-letter"
                          style={{
                            width: letterColWidth,
                            minWidth: letterColWidth,
                            color: getDisplayColor(settings.titleColor),
                            opacity: 0.9,
                            fontSize: '1.05em',
                          }}
                        >
                          {item.groupLetter || ''}
                        </span>
                      )}
                      <span
                        className="shrink-0 text-right tabular-nums font-semibold pr-2 select-none toc-song-number"
                        style={{
                          width: numColWidth,
                          color: getDisplayColor(settings.titleColor),
                          opacity: 0.8,
                        }}
                      >
                        {item.originalIndex! + 1}.
                      </span>
                      <span className="truncate flex-1 min-w-0">
                        <span className="font-medium group-hover:underline toc-song-title">
                          {item.title}
                        </span>
                        {item.artist && (
                          <span
                            className="font-normal ml-1.5 toc-song-artist"
                            style={{
                              color: getDisplayColor(
                                settings.tocArtistColor || settings.artistColor || '#52525b',
                              ),
                              opacity: 0.85,
                              fontSize: '0.92em',
                            }}
                          >
                            - {item.artist}
                          </span>
                        )}
                      </span>
                    </a>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </>
    );
  };

  type LogicalDescriptor =
    | { id: string; kind: 'front-cover'; docPageIndex: number }
    | { id: string; kind: 'toc'; tocPage: TocPage; docPageIndex: number }
    | { id: string; kind: 'song'; song: Song; songIndex: number; docPageIndex: number }
    | { id: string; kind: 'back-cover'; docPageIndex: number };

  const composedSheetsData = useMemo(() => {
    if (!metrics.isComposedSheet || songs.length === 0) return null;
    const logicalPages: LogicalDescriptor[] = [];
    if (hasFrontCover) {
      logicalPages.push({
        id: 'front-cover-page',
        kind: 'front-cover',
        docPageIndex: logicalPages.length,
      });
    }
    for (const tocPage of tocPages) {
      logicalPages.push({
        id: tocPage.isFirstPage ? 'toc-page' : `toc-page-${tocPage.pageIndex}`,
        kind: 'toc',
        tocPage,
        docPageIndex: logicalPages.length,
      });
    }
    songs.forEach((song, i) => {
      logicalPages.push({
        id: `song-${i}`,
        kind: 'song',
        song,
        songIndex: i,
        docPageIndex: logicalPages.length,
      });
    });
    if (hasBackCover) {
      logicalPages.push({
        id: 'back-cover-page',
        kind: 'back-cover',
        docPageIndex: logicalPages.length,
      });
    }
    const { sheets } = buildSheetAssignments(logicalPages.length, settings, hasBackCover);
    const marks = computeSheetMarksGeometry(metrics);
    return { logicalPages, sheets, marks };
  }, [metrics, songs, hasFrontCover, hasBackCover, tocPages, settings]);

  // Report ID -> slot index mapping so anchor navigation can mount & scroll to any page on demand
  useEffect(() => {
    if (!onSlotMapChange) return;
    const map = new Map<string, number>();
    if (composedSheetsData && songs.length > 0) {
      composedSheetsData.sheets.forEach((sheet, sheetSlotIdx) => {
        map.set(`sheet-${sheet.sheetIndex}`, sheetSlotIdx);
        for (const cell of sheet.cells) {
          if (cell.logicalPageIndex !== null) {
            const desc = composedSheetsData.logicalPages[cell.logicalPageIndex];
            if (desc) map.set(desc.id, sheetSlotIdx);
          }
        }
      });
      onSlotMapChange(map, composedSheetsData.sheets.length);
      return;
    }

    let slotIdx = 0;
    if (hasFrontCover) {
      map.set('front-cover-page', slotIdx++);
    }
    for (const tocPage of tocPages) {
      map.set(tocPage.isFirstPage ? 'toc-page' : `toc-page-${tocPage.pageIndex}`, slotIdx++);
    }
    for (let i = 0; i < songs.length; i++) {
      map.set(`song-${i}`, slotIdx++);
    }
    if (hasBackCover) {
      map.set('back-cover-page', slotIdx++);
    }
    onSlotMapChange(map, slotIdx);
  }, [composedSheetsData, songs.length, hasFrontCover, hasBackCover, tocPages, onSlotMapChange]);

  const isSlotMounted = (slotIndex: number) =>
    renderAll || (slotIndex >= visibleStart && slotIndex <= visibleEnd);

  if (composedSheetsData && songs.length > 0) {
    const { logicalPages, sheets, marks } = composedSheetsData;
    return (
      <>
        {sheets.map((sheet, sheetSlotIdx) => {
          const mounted = isSlotMounted(sheetSlotIdx);
          return (
            <VirtualPage
              key={`sheet-${sheet.sheetIndex}`}
              id={`sheet-${sheet.sheetIndex}`}
              defaultHeight={metrics.sheetCssHeight}
              shouldCenter={shouldCenter}
            >
              {mounted ? (
                <div
                  className={`${pageContainerClass} print-composed-sheet origin-top-left relative overflow-hidden bg-white`}
                  style={{
                    width: metrics.sheetCssWidth,
                    height: metrics.sheetCssHeight,
                    minHeight: metrics.sheetCssHeight,
                    maxHeight: metrics.sheetCssHeight,
                    boxSizing: 'border-box',
                    transform: 'scale(var(--preview-scale, 1))',
                    transformOrigin: 'top left',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                  }}
                >
                  {sheet.cells.map((cell, cellIdx) => {
                    const descriptor =
                      cell.logicalPageIndex !== null ? logicalPages[cell.logicalPageIndex] : null;
                    if (!descriptor) {
                      return (
                        <div
                          key={`blank-${sheet.sheetIndex}-${cellIdx}`}
                          style={{
                            position: 'absolute',
                            left: `${cell.xMm}mm`,
                            top: `${cell.yMm}mm`,
                            width: `${cell.widthMm}mm`,
                            height: `${cell.heightMm}mm`,
                          }}
                          className="bg-white"
                        />
                      );
                    }
                    const m = getPageMargins(settings, descriptor.docPageIndex);
                    return (
                      <div
                        key={descriptor.id}
                        style={{
                          position: 'absolute',
                          left: `${cell.renderXMm}mm`,
                          top: `${cell.renderYMm}mm`,
                          width: `${cell.renderWidthMm}mm`,
                          height: `${cell.renderHeightMm}mm`,
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          id={descriptor.id}
                          className="print-sheet-cell-page flex flex-col overflow-hidden bg-white origin-top-left relative"
                          style={{
                            width: cssWidth,
                            height: cssHeight,
                            minHeight: cssHeight,
                            maxHeight: cssHeight,
                            boxSizing: 'border-box',
                            padding: `${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm`,
                            transform:
                              metrics.cellFitScale !== 1
                                ? `scale(${metrics.cellFitScale})`
                                : undefined,
                            transformOrigin: 'top left',
                          }}
                        >
                          {descriptor.kind === 'front-cover' && (
                            <FrontCoverPage
                              title={title}
                              url={url}
                              shortUrl={shortUrl}
                              slug={slug}
                              settings={settings}
                            />
                          )}
                          {descriptor.kind === 'toc' && renderTocInner(descriptor.tocPage)}
                          {descriptor.kind === 'song' && (
                            <SongDisplay
                              song={descriptor.song}
                              index={descriptor.songIndex}
                              docPageIndex={descriptor.docPageIndex}
                              settings={settings}
                              isDebugMode={isDebugMode}
                            />
                          )}
                          {descriptor.kind === 'back-cover' && (
                            <BackCoverPage
                              title={title}
                              url={url}
                              shortUrl={shortUrl}
                              slug={slug}
                              settings={settings}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <SheetMarksOverlay metrics={metrics} marks={marks} />
                </div>
              ) : (
                <PagePlaceholder
                  cssWidth={metrics.sheetCssWidth}
                  cssHeight={metrics.sheetCssHeight}
                  label={`Sheet ${sheet.sheetIndex + 1} (${metrics.pagesPerSheet}-up)`}
                />
              )}
            </VirtualPage>
          );
        })}
      </>
    );
  }

  let runningSlotIdx = 0;

  return (
    <>
      {/* FRONT COVER / TITLE PAGE (PAGE 1) */}
      {hasFrontCover &&
        (() => {
          const slotIdx = runningSlotIdx++;
          const mounted = isSlotMounted(slotIdx);
          const m = getPageMargins(settings, 0);
          return (
            <VirtualPage
              key="front-cover-page"
              id="front-cover-page"
              defaultHeight={cssHeight}
              shouldCenter={shouldCenter}
            >
              {mounted ? (
                <div
                  className={`${pageContainerClass} print-cover-container flex flex-col overflow-hidden origin-top-left relative`}
                  style={{
                    width: cssWidth,
                    height: cssHeight,
                    minHeight: cssHeight,
                    maxHeight: cssHeight,
                    boxSizing: 'border-box',
                    padding: `${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm`,
                    transform: 'scale(var(--preview-scale, 1))',
                    transformOrigin: 'top left',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                  }}
                >
                  <FrontCoverPage
                    title={title}
                    url={url}
                    shortUrl={shortUrl}
                    slug={slug}
                    settings={settings}
                  />
                </div>
              ) : (
                <PagePlaceholder cssWidth={cssWidth} cssHeight={cssHeight} label="Front Cover" />
              )}
            </VirtualPage>
          );
        })()}

      {/* INDEX / TABLE OF CONTENTS PAGES (PAGINATED) */}
      {tocPages.map((tocPage) => {
        const slotIdx = runningSlotIdx++;
        const mounted = isSlotMounted(slotIdx);
        const tocDocPageIndex = (hasFrontCover ? 1 : 0) + tocPage.pageIndex - 1;
        const m = getPageMargins(settings, tocDocPageIndex);

        return (
          <VirtualPage
            key={`toc-page-${tocPage.pageIndex}`}
            id={tocPage.isFirstPage ? 'toc-page' : `toc-page-${tocPage.pageIndex}`}
            defaultHeight={cssHeight}
            shouldCenter={shouldCenter}
          >
            {mounted ? (
              <div
                className={`${pageContainerClass} print-index-container flex flex-col overflow-hidden origin-top-left`}
                style={{
                  width: cssWidth,
                  height: cssHeight,
                  minHeight: cssHeight,
                  maxHeight: cssHeight,
                  boxSizing: 'border-box',
                  padding: `${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm`,
                  transform: 'scale(var(--preview-scale, 1))',
                  transformOrigin: 'top left',
                  position: 'absolute',
                  top: 0,
                  left: 0,
                }}
              >
                {renderTocInner(tocPage)}
              </div>
            ) : (
              <PagePlaceholder
                cssWidth={cssWidth}
                cssHeight={cssHeight}
                label={`Table of Contents (${tocPage.pageIndex}/${tocPage.totalPages})`}
              />
            )}
          </VirtualPage>
        );
      })}

      {/* SONG PAGES */}
      {songs.map((song, i) => {
        const slotIdx = runningSlotIdx++;
        return (
          <SongPage
            key={`song-page-${song.id ?? 'item'}-${i}`}
            song={song}
            i={i}
            settings={settings}
            cssWidth={cssWidth}
            cssHeight={cssHeight}
            shouldCenter={shouldCenter}
            isDebugMode={isDebugMode}
            pageContainerClass={pageContainerClass}
            tocPagesLength={tocPages.length}
            isMounted={isSlotMounted(slotIdx)}
          />
        );
      })}

      {/* Back Cover Page */}
      {hasBackCover &&
        (() => {
          const slotIdx = runningSlotIdx++;
          const mounted = isSlotMounted(slotIdx);
          const backCoverDocPageIndex =
            (hasFrontCover ? 1 : 0) +
            (settings.showTableOfContents !== false ? tocPages.length : 0) +
            songs.length;
          const m = getPageMargins(settings, backCoverDocPageIndex);
          return (
            <VirtualPage
              key="back-cover"
              id="back-cover-page"
              defaultHeight={cssHeight}
              shouldCenter={shouldCenter}
            >
              {mounted ? (
                <div
                  className={`${pageContainerClass} print-cover-container flex flex-col overflow-hidden origin-top-left relative shadow-md ring-1 ring-black/5 print:shadow-none print:ring-0`}
                  style={{
                    width: cssWidth,
                    height: cssHeight,
                    minHeight: cssHeight,
                    maxHeight: cssHeight,
                    boxSizing: 'border-box',
                    padding: `${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm`,
                    transform: 'scale(var(--preview-scale, 1))',
                    transformOrigin: 'top left',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                  }}
                >
                  <BackCoverPage
                    title={title}
                    url={url}
                    shortUrl={shortUrl}
                    slug={slug}
                    settings={settings}
                  />
                </div>
              ) : (
                <PagePlaceholder cssWidth={cssWidth} cssHeight={cssHeight} label="Back Cover" />
              )}
            </VirtualPage>
          );
        })()}

      {songs.length === 0 && (
        <div
          className="mx-auto flex justify-center shrink-0 mb-6 sm:mb-10 print:hidden"
          style={{
            width: 'var(--preview-scaled-w)',
            height: 'var(--preview-scaled-h)',
            minHeight: 'var(--preview-scaled-h)',
            position: 'relative',
          }}
        >
          <div
            className="bg-zinc-50 border-2 border-dashed border-black/10 shadow-sm mx-auto px-[5mm] py-[6mm] flex flex-col items-center justify-center overflow-hidden origin-top-left"
            style={{
              width: cssWidth,
              height: cssHeight,
              minHeight: cssHeight,
              transform: 'scale(var(--preview-scale, 1))',
              transformOrigin: 'top left',
              position: 'absolute',
              top: 0,
              left: 0,
            }}
          >
            <div className="flex flex-col items-center max-w-md text-center">
              <div className="w-full max-w-[180px] mb-8 text-zinc-300 mx-auto animate-in fade-in zoom-in-95 duration-700">
                <svg
                  viewBox="0 0 200 160"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-full h-auto drop-shadow-sm"
                >
                  {/* Abstract Background Elements */}
                  <circle cx="100" cy="80" r="60" fill="currentColor" className="opacity-10" />
                  <circle cx="130" cy="60" r="30" fill="currentColor" className="opacity-10" />

                  {/* Book Base */}
                  <path
                    d="M100 130C100 130 80 135 50 120C40 115 35 110 35 100V50C35 45 40 40 50 45C80 60 100 70 100 70"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M100 130C100 130 120 135 150 120C160 115 165 110 165 100V50C165 45 160 40 150 45C120 60 100 70 100 70"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M100 70V130"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Left Page Lines */}
                  <path
                    d="M55 70C70 77 85 82 90 84"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    className="opacity-40"
                  />
                  <path
                    d="M55 85C70 92 85 97 90 99"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    className="opacity-40"
                  />
                  <path
                    d="M55 100C70 107 85 112 90 114"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    className="opacity-40"
                  />

                  {/* Right Page Lines */}
                  <path
                    d="M145 70C130 77 115 82 110 84"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    className="opacity-40"
                  />
                  <path
                    d="M145 85C130 92 115 97 110 99"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    className="opacity-40"
                  />

                  {/* Floating Music Notes */}
                  <path
                    d="M125 40V20C125 18 127 16 129 16.5L145 20.5C147 21 148 23 148 25V42"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="120" cy="40" r="5" fill="currentColor" />
                  <circle cx="143" cy="43" r="5" fill="currentColor" />

                  <path
                    d="M65 30V15C65 13 67 11 69 11.5L80 14"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="opacity-60"
                  />
                  <circle cx="60" cy="30" r="5" fill="currentColor" className="opacity-60" />
                </svg>
              </div>
              <h3 className="text-2xl font-bold text-zinc-700 mb-3">No Songs Loaded</h3>
              <p className="text-zinc-500 mb-10 text-lg max-w-sm">
                Your songbook is currently empty. Open the sidebar to upload a file or add songs to
                generate your printable book.
              </p>

              <div className="grid grid-cols-2 gap-6 w-full px-4">
                <div className="bg-white border border-[#E0E0E0] rounded-lg p-5 flex flex-col items-center text-center shadow-sm">
                  <FileIcon className="w-8 h-8 text-[#0F6CBD] mb-3" />
                  <span className="font-semibold text-zinc-700 mb-1">Auto-formatted</span>
                  <span className="text-sm text-zinc-500">
                    Chords and lyrics automatically aligned
                  </span>
                </div>
                <div className="bg-white border border-black/5 rounded-lg p-5 flex flex-col items-center text-center shadow-sm">
                  <BookIcon className="w-8 h-8 text-blue-500 mb-3" />
                  <span className="font-semibold text-zinc-700 mb-1">Print Ready</span>
                  <span className="text-sm text-zinc-500">Smart columns and index generation</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
});

const FONT_SIZE_FALLBACKS: Partial<Record<keyof PrintSettings, number>> = {
  titleFontSize: 16,
  artistFontSize: 16,
  lyricsFontSize: 12,
  chordsFontSize: 12,
  tocFontSize: 12,
};

// Custom comparator for React.memo to ignore insignificant sub-pixel font fluctuations
export function computeZoomAnchoredScrollTop(params: {
  prevScrollTop: number;
  viewportHeight: number;
  padTop: number;
  prevScaledHeight: number;
  prevMarginPx: number;
  nextScaledHeight: number;
  nextMarginPx: number;
  totalPages: number;
}): number {
  const {
    prevScrollTop,
    viewportHeight,
    padTop,
    prevScaledHeight,
    prevMarginPx,
    nextScaledHeight,
    nextMarginPx,
    totalPages,
  } = params;

  if (totalPages <= 0 || prevScrollTop <= 1) return 0;

  const prevStep = Math.max(1, prevScaledHeight + prevMarginPx);
  const nextStep = Math.max(1, nextScaledHeight + nextMarginPx);
  const anchorY = prevScrollTop + Math.max(0, viewportHeight) * 0.5 - padTop;
  if (anchorY <= 0) return 0;

  const slotIdx = Math.max(0, Math.min(totalPages - 1, Math.floor(anchorY / prevStep)));
  const withinSlot = anchorY - slotIdx * prevStep;

  let nextAnchorY: number;
  if (withinSlot <= prevScaledHeight) {
    const frac = prevScaledHeight > 0 ? withinSlot / prevScaledHeight : 0;
    nextAnchorY = slotIdx * nextStep + frac * nextScaledHeight;
  } else {
    const gapFrac = prevMarginPx > 0 ? (withinSlot - prevScaledHeight) / prevMarginPx : 0;
    nextAnchorY = slotIdx * nextStep + nextScaledHeight + gapFrac * nextMarginPx;
  }

  return Math.max(0, Math.round(nextAnchorY + padTop - Math.max(0, viewportHeight) * 0.5));
}

export function computeReadingWindowFromOffsets(
  offsets: readonly number[],
  scrollTop: number,
  viewportHeight: number,
  totalCount: number,
): { start: number; end: number; firstVisible: number } {
  if (totalCount <= 0) return { start: 0, end: -1, firstVisible: 0 };

  const viewTop = Math.max(0, scrollTop);
  const viewBottom = viewTop + Math.max(240, viewportHeight);

  const lowerBound = (target: number): number => {
    let lo = 0;
    let hi = offsets.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid] >= target) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };

  const firstCardIndex = Math.min(totalCount - 1, Math.max(0, lowerBound(viewTop - 40)));
  const lastCardIndex = Math.min(
    totalCount - 1,
    Math.max(firstCardIndex, lowerBound(viewBottom + 40) - 1),
  );
  const start = Math.max(0, firstCardIndex - OVERSCAN_BEFORE);
  const end = Math.min(
    totalCount - 1,
    Math.max(start + INITIAL_READING_PAGES - 1, lastCardIndex + OVERSCAN_AFTER),
  );
  return { start, end, firstVisible: firstCardIndex };
}

const areSettingsEquivalent = (prev: PrintSettings, next: PrintSettings): boolean => {
  if (prev === next) return true;
  if (!prev || !next) return false;

  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]) as Set<keyof PrintSettings>;

  for (const key of keys) {
    const fontFallback = FONT_SIZE_FALLBACKS[key];
    if (fontFallback !== undefined) {
      const prevVal = Number(prev[key] ?? fontFallback) || fontFallback;
      const nextVal = Number(next[key] ?? fontFallback) || fontFallback;
      if (Math.abs(prevVal - nextVal) >= 0.05) {
        return false;
      }
      continue;
    }
    if (!Object.is(prev[key], next[key])) {
      return false;
    }
  }

  return true;
};

const areSongbookDataEquivalent = (prev: SongbookData, next: SongbookData): boolean => {
  if (prev === next) return true;
  if (!prev || !next) return false;

  const prevTitle = prev.title || prev.name || '';
  const nextTitle = next.title || next.name || '';
  if (prevTitle !== nextTitle) return false;

  const prevSongs = prev.songs || prev.items || prev.songbookSongs?.map((i) => i.song) || [];
  const nextSongs = next.songs || next.items || next.songbookSongs?.map((i) => i.song) || [];

  if (prevSongs.length !== nextSongs.length) return false;

  for (let i = 0; i < prevSongs.length; i++) {
    const p = prevSongs[i];
    const n = nextSongs[i];
    if (
      p.id !== n.id ||
      (p.title || p.name) !== (n.title || n.name) ||
      (p.artist || p.author || p.authorLabel || p.interpreter) !==
        (n.artist || n.author || n.authorLabel || n.interpreter) ||
      (p.tonalKey || p.key || p.originalKey || '') !==
        (n.tonalKey || n.key || n.originalKey || '') ||
      (p.capo ?? '') !== (n.capo ?? '') ||
      (p.text || p.lyrics || p.content) !== (n.text || n.lyrics || n.content) ||
      p.chords !== n.chords
    ) {
      return false;
    }
  }

  return true;
};

const songbookPreviewComparator = (
  prevProps: SongbookPreviewProps,
  nextProps: SongbookPreviewProps,
): boolean => {
  // If update progress state changes, re-render immediately
  if (Boolean(prevProps.isUpdatingLayout) !== Boolean(nextProps.isUpdatingLayout)) {
    return false;
  }
  if (Boolean(prevProps.isDeferringSelection) !== Boolean(nextProps.isDeferringSelection)) {
    return false;
  }

  // If view mode or reading typography changes, re-render immediately
  if (prevProps.viewMode !== nextProps.viewMode) return false;
  if (prevProps.readingFontSize !== nextProps.readingFontSize) return false;

  // If zoom props change, re-render immediately
  if (prevProps.zoomMode !== nextProps.zoomMode) return false;
  if (prevProps.customZoom !== nextProps.customZoom) return false;

  // Compare print settings, ignoring sub-pixel or insignificant fluctuations
  if (!areSettingsEquivalent(prevProps.settings, nextProps.settings)) {
    return false;
  }

  // If navigation state changes, re-render immediately
  if (prevProps.isSongNavOpen !== nextProps.isSongNavOpen) {
    return false;
  }
  if (prevProps.onScrollToTopActionChange !== nextProps.onScrollToTopActionChange) {
    return false;
  }
  if (prevProps.onSongNavigationChange !== nextProps.onSongNavigationChange) {
    return false;
  }

  // Compare songbook data content
  if (!areSongbookDataEquivalent(prevProps.data, nextProps.data)) {
    return false;
  }

  return true;
};

const SongbookPreviewComponent: React.FC<SongbookPreviewProps> = ({
  data,
  settings,
  isUpdatingLayout = false,
  isDeferringSelection = false,
  onDownloadStatusChange,
  onScrollToTopActionChange,
  onSongNavigationChange,
  zoomMode: propsZoomMode,
  setZoomMode: propsSetZoomMode,
  customZoom: propsCustomZoom,
  setCustomZoom: propsSetCustomZoom,
  onScaleChange,
  isSongNavOpen: propsIsSongNavOpen,
  setIsSongNavOpen: propsSetSongNavOpen,
  onPreviewReady,
  viewMode = 'print',
  readingFontSize = 18,
}) => {
  const onPreviewReadyRef = useRef(onPreviewReady);
  useEffect(() => {
    onPreviewReadyRef.current = onPreviewReady;
  }, [onPreviewReady]);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      onPreviewReadyRef.current?.();
    });
    return () => cancelAnimationFrame(rafId);
  }, [data]);
  const songs = useMemo(() => {
    if (!data) return [];
    return data.songs || data.items || data.songbookSongs?.map((i) => i.song) || [];
  }, [data]);
  const title = useMemo(() => {
    if (!data) return 'Untitled Songbook';
    return data.title || data.name || 'Untitled Songbook';
  }, [data]);

  const containerRef = useRef<HTMLDivElement>(null);
  const lastKnownScrollTopRef = useRef(0);
  const lastKnownScrollLeftRef = useRef(0);
  const isZoomSyncingRef = useRef(false);
  const printableRef = useRef<HTMLDivElement>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isPreparingPdf, setIsPreparingPdf] = useState(false);
  const printTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const printSafetyTimerRef = useRef<NodeJS.Timeout | null>(null);
  const originalTitleRef = useRef<string>(typeof document !== 'undefined' ? document.title : '');
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth : 1000,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  });

  const [internalZoomMode, setInternalZoomMode] = useState<ZoomMode>('fit-width');
  const [internalCustomZoom, setInternalCustomZoom] = useState<number>(1.0);

  const zoomMode = propsZoomMode !== undefined ? propsZoomMode : internalZoomMode;
  const setZoomMode = propsSetZoomMode !== undefined ? propsSetZoomMode : setInternalZoomMode;
  const customZoom = propsCustomZoom !== undefined ? propsCustomZoom : internalCustomZoom;
  const setCustomZoom =
    propsSetCustomZoom !== undefined ? propsSetCustomZoom : setInternalCustomZoom;

  const [internalSongNavOpen, setInternalSongNavOpen] = useState(false);
  const isSongNavOpen = propsIsSongNavOpen !== undefined ? propsIsSongNavOpen : internalSongNavOpen;
  const setIsSongNavOpen =
    propsSetSongNavOpen !== undefined ? propsSetSongNavOpen : setInternalSongNavOpen;
  const handleCloseSongNav = useCallback(() => {
    setIsSongNavOpen(false);
  }, [setIsSongNavOpen]);

  const [showScrollTop, setShowScrollTop] = useState(false);

  const isDebugFeatureEnabled = isDebugHudConfigured();
  const [isDebugOpen, setIsDebugOpen] = useState<boolean>(() => {
    if (!isDebugHudConfigured()) return false;
    if (typeof window !== 'undefined') {
      return localStorage.getItem('kytario-debug-view') === 'true';
    }
    return false;
  });
  const isPrintingRef = useRef(false);
  isPrintingRef.current = isPrinting;
  const prePrintScrollTopRef = useRef<number>(0);
  const isTransitioningViewModeRef = useRef(false);
  const isReadingMode = viewMode === 'reading' && !isPrinting;
  const [activeSongIndex, setActiveSongIndex] = useState<number>(0);
  const activeSongIndexRef = useRef<number>(0);
  useEffect(() => {
    activeSongIndexRef.current = activeSongIndex;
  }, [activeSongIndex]);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [visibleRange, setVisibleRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: INITIAL_EAGER_PAGES - 1,
  });
  const [readingVisibleRange, setReadingVisibleRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: INITIAL_READING_PAGES - 1,
  });
  const readingVisibleRangeRef = useRef(readingVisibleRange);
  readingVisibleRangeRef.current = readingVisibleRange;
  const readingLayout = useMemo(
    () => computeReadingLayoutMetrics(containerSize.width, containerSize.height, readingFontSize),
    [containerSize.width, containerSize.height, readingFontSize],
  );
  const readingLayoutRef = useRef(readingLayout);
  readingLayoutRef.current = readingLayout;

  const songLineCounts = useMemo(
    () =>
      songs.map((s) => {
        const txt = s.text || s.content || s.lyrics || '';
        if (!txt) return 8;
        let lines = 1;
        for (let idx = 0; idx < txt.length; idx++) {
          if (txt.charCodeAt(idx) === 10) lines++;
        }
        return lines;
      }),
    [songs],
  );
  const songLineCountsRef = useRef(songLineCounts);
  songLineCountsRef.current = songLineCounts;

  const measuredReadingHeightsRef = useRef<Map<number, ReadingHeightEntry>>(new Map());
  const [readingMeasurementsRevision, setReadingMeasurementsRevision] = useState(0);
  useEffect(() => {
    measuredReadingHeightsRef.current.clear();
    setReadingMeasurementsRevision((revision) => revision + 1);
  }, [songs]);

  const handleReadingSongHeightMeasured = useCallback(
    (index: number, height: number, fontSize: number, columns: 1 | 2) => {
      const next = { height, fontSize, columns };
      const current = measuredReadingHeightsRef.current.get(index);
      if (
        current &&
        current.height === next.height &&
        current.fontSize === next.fontSize &&
        current.columns === next.columns
      ) {
        return;
      }
      measuredReadingHeightsRef.current.set(index, next);
      setReadingMeasurementsRevision((revision) => revision + 1);
    },
    [],
  );

  const getEstimatedReadingHeight = useCallback(
    (index: number, fontSize: number, columns: 1 | 2, minCardHeight?: number) => {
      const measured = measuredReadingHeightsRef.current.get(index);
      if (
        measured &&
        measured.height > 0 &&
        measured.fontSize > 0 &&
        measured.columns === columns
      ) {
        const scaled =
          measured.fontSize === fontSize
            ? measured.height
            : Math.max(160, Math.round(measured.height * (fontSize / measured.fontSize)));
        return minCardHeight ? Math.max(minCardHeight, scaled) : scaled;
      }
      const lines = songLineCountsRef.current[index] ?? 16;
      const effectiveLines = columns === 2 ? Math.ceil(lines / 2) + 1 : lines;
      const estimated = Math.max(180, Math.round(52 + effectiveLines * fontSize * 1.75));
      return minCardHeight ? Math.max(minCardHeight, estimated) : estimated;
    },
    [],
  );

  const readingOffsets = useMemo(() => {
    const topPad = readingLayout.mode === 'mobile-portrait' ? 8 : 18;
    const starts = new Array<number>(songs.length);
    const ends = new Array<number>(songs.length);
    let y = topPad;
    for (let i = 0; i < songs.length; i++) {
      starts[i] = y;
      y += getEstimatedReadingHeight(
        i,
        readingLayout.lyricsFontSize,
        readingLayout.columns,
        readingLayout.targetSpreadHeightPx,
      );
      ends[i] = y;
      y += readingLayout.feedGap;
    }
    return { starts, ends };
  }, [songs.length, readingLayout, readingMeasurementsRevision, getEstimatedReadingHeight]);

  const idToSlotIndexRef = useRef<Map<string, number>>(new Map());
  const totalSlotsRef = useRef<number>(0);
  const handleSlotMapChange = useCallback((map: Map<string, number>, totalSlots: number) => {
    idToSlotIndexRef.current = map;
    totalSlotsRef.current = totalSlots;
  }, []);

  // Throttled ResizeObserver using requestAnimationFrame for immediate frame-synchronized measurement
  useLayoutEffect(() => {
    if (!containerRef.current) return;

    let rafId: number | null = null;

    const measure = () => {
      if (!containerRef.current) return;
      if (isPrintingRef.current) return;
      if (typeof window !== 'undefined' && window.matchMedia?.('print').matches) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      if (w <= 0 || h <= 0) return;
      setContainerSize((prev) =>
        Math.abs(prev.width - w) < 2 && Math.abs(prev.height - h) < 2
          ? prev
          : { width: w, height: h },
      );
    };

    const scheduleMeasure = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        measure();
      });
    };

    measure();
    scheduleMeasure();

    const resizeObserver = new ResizeObserver(() => {
      scheduleMeasure();
    });

    resizeObserver.observe(containerRef.current);
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('orientationchange', scheduleMeasure);
    document.addEventListener('fullscreenchange', scheduleMeasure);
    document.addEventListener('webkitfullscreenchange', scheduleMeasure);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleMeasure);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('orientationchange', scheduleMeasure);
      document.removeEventListener('fullscreenchange', scheduleMeasure);
      document.removeEventListener('webkitfullscreenchange', scheduleMeasure);
      vv?.removeEventListener('resize', scheduleMeasure);
    };
  }, []);

  // Physical sheet & logical cell metrics (shared with layoutEngine & pdfWorker)
  const pageMetrics = useMemo(() => getLogicalPageMetrics(settings), [settings]);
  const cssWidth = pageMetrics.sheetCssWidth;
  const cssHeight = pageMetrics.sheetCssHeight;
  const basePxWidth = pageMetrics.sheetWidthPx;
  const basePxHeight = pageMetrics.sheetHeightPx;

  // Compute adaptive scales
  const isMobile = containerSize.width < 768;
  const paddingX = isMobile ? 24 : 64;
  const paddingY = isMobile ? 40 : 80;

  const availWidth = Math.max(200, containerSize.width - paddingX);
  const availHeight = Math.max(200, containerSize.height - paddingY);

  const fitWidthScale = Math.max(0.25, Math.min(3.0, availWidth / basePxWidth));
  const fitPageScale = Math.max(
    0.25,
    Math.min(3.0, Math.min(availWidth / basePxWidth, availHeight / basePxHeight)),
  );

  let effectiveScale = customZoom;
  if (zoomMode === 'fit-width') {
    effectiveScale = fitWidthScale;
  } else if (zoomMode === 'fit-page') {
    effectiveScale = fitPageScale;
  }

  useEffect(() => {
    if (onScaleChange) {
      onScaleChange(effectiveScale);
    }
  }, [effectiveScale, onScaleChange]);

  // Scaled wrapper dimensions
  const scaledWidth = Math.round(basePxWidth * effectiveScale);
  const scaledHeight = Math.round(basePxHeight * effectiveScale);

  const handleZoomIn = useCallback(
    (e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      const baseScale = Math.round(effectiveScale * 10) / 10;
      const nextScale = Math.min(3.0, baseScale + 0.1);
      setCustomZoom(Math.round(nextScale * 100) / 100);
      setZoomMode('custom');
    },
    [effectiveScale, setCustomZoom, setZoomMode],
  );

  const handleZoomOut = useCallback(
    (e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      const baseScale = Math.round(effectiveScale * 10) / 10;
      const nextScale = Math.max(0.25, baseScale - 0.1);
      setCustomZoom(Math.round(nextScale * 100) / 100);
      setZoomMode('custom');
    },
    [effectiveScale, setCustomZoom, setZoomMode],
  );

  const setPresetZoom = useCallback(
    (mode: ZoomMode, val?: number) => {
      setZoomMode(mode);
      if (val !== undefined) {
        setCustomZoom(val);
      }
    },
    [setZoomMode, setCustomZoom],
  );

  // Mouse wheel zoom inside preview canvas: Ctrl/Cmd + Scroll (Print mode only)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || isReadingMode) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (e.deltaY < 0) {
          handleZoomIn();
        } else if (e.deltaY > 0) {
          handleZoomOut();
        }
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [handleZoomIn, handleZoomOut, isReadingMode]);

  // Stable ref for effectiveScale to prevent Touch/Pinch gesture handler from re-binding mid-gesture
  const effectiveScaleRef = useRef(effectiveScale);
  useEffect(() => {
    effectiveScaleRef.current = effectiveScale;
  }, [effectiveScale]);

  // Touch Pinch-to-Zoom inside preview canvas for mobile/tablet touch devices (Print mode only)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || isReadingMode) return;

    let initialDist = 0;
    let initialScaleVal = effectiveScaleRef.current;
    let pendingScale: number | null = null;
    let frameId = 0;

    const getDistance = (t1: Touch, t2: Touch) => {
      const dx = t1.clientX - t2.clientX;
      const dy = t1.clientY - t2.clientY;
      return Math.sqrt(dx * dx + dy * dy);
    };

    // Coalesce raw touchmove events into one state update per animation frame; pinch
    // gestures can fire well above 60Hz and each write re-renders the preview tree.
    const flushPendingZoom = () => {
      frameId = 0;
      if (pendingScale === null) return;
      setCustomZoom(pendingScale);
      setZoomMode('custom');
      pendingScale = null;
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        // Prevent default native browser viewport scaling
        e.preventDefault();
        initialDist = getDistance(e.touches[0], e.touches[1]);
        initialScaleVal = effectiveScaleRef.current;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && initialDist > 0) {
        e.preventDefault();
        const dist = getDistance(e.touches[0], e.touches[1]);
        const factor = dist / initialDist;
        const targetScale = Math.min(3.0, Math.max(0.25, initialScaleVal * factor));

        pendingScale = Math.round(targetScale * 100) / 100;
        if (!frameId) {
          frameId = requestAnimationFrame(flushPendingZoom);
        }
      }
    };

    const handleTouchEnd = () => {
      initialDist = 0;
      if (frameId) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
      flushPendingZoom();
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: false });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd);
    el.addEventListener('touchcancel', handleTouchEnd);

    return () => {
      if (frameId) cancelAnimationFrame(frameId);
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [setCustomZoom, setZoomMode, isReadingMode]);

  const computeWindowForScroll = useCallback(
    (scrollTop: number, viewportHeight: number, step: number, totalCount: number) => {
      if (totalCount <= 0) return { start: 0, end: -1 };
      const safeStep = Math.max(1, step);
      const firstVisible = Math.min(totalCount - 1, Math.max(0, Math.floor(scrollTop / safeStep)));
      const lastVisible = Math.min(
        totalCount - 1,
        Math.ceil((scrollTop + Math.max(200, viewportHeight)) / safeStep),
      );
      const start = Math.max(0, firstVisible - OVERSCAN_BEFORE);
      const end = Math.min(
        totalCount - 1,
        Math.max(start + INITIAL_EAGER_PAGES - 1, lastVisible + OVERSCAN_AFTER),
      );
      return { start, end };
    },
    [],
  );

  const computeReadingWindowForScroll = useCallback(
    (
      scrollTop: number,
      viewportHeight: number,
      _layout: ReadingLayoutMetrics,
      totalCount: number,
    ) => {
      return computeReadingWindowFromOffsets(
        readingOffsets.ends,
        scrollTop,
        viewportHeight,
        totalCount,
      );
    },
    [readingOffsets],
  );

  const handleScrollTo = useCallback(
    (id: string) => {
      setIsSongNavOpen(false);
      if (isReadingMode && (id === 'toc-page' || id.startsWith('toc-page-'))) {
        return;
      }

      let isLongJump = false;
      if (isReadingMode && id.startsWith('song-')) {
        const idx = parseInt(id.replace('song-', ''), 10);
        if (!isNaN(idx) && songs.length > 0) {
          const clampedIdx = Math.max(0, Math.min(songs.length - 1, idx));
          isLongJump = Math.abs(clampedIdx - activeSongIndexRef.current) > 6;
          const start = Math.max(0, clampedIdx - OVERSCAN_BEFORE);
          const end = Math.min(
            songs.length - 1,
            Math.max(start + INITIAL_READING_PAGES - 1, clampedIdx + OVERSCAN_AFTER),
          );
          setReadingVisibleRange((prev) =>
            prev.start === start && prev.end === end ? prev : { start, end },
          );
        }
      }

      const slotIdx = !isReadingMode ? idToSlotIndexRef.current.get(id) : undefined;
      if (slotIdx !== undefined) {
        const totalSlots = Math.max(totalSlotsRef.current, slotIdx + 1);
        const start = Math.max(0, slotIdx - OVERSCAN_BEFORE);
        const end = Math.min(totalSlots - 1, slotIdx + OVERSCAN_AFTER);
        setVisibleRange((prev) =>
          prev.start === start && prev.end === end ? prev : { start, end },
        );
        setActivePageIndex(slotIdx);
      }

      const scrollTarget = (behaviorOverride?: ScrollBehavior) => {
        const element = document.getElementById(id);
        if (element && containerRef.current) {
          element.scrollIntoView({
            behavior: behaviorOverride ?? (isReadingMode && !isLongJump ? 'smooth' : 'auto'),
            block: 'start',
          });
          lastKnownScrollTopRef.current = containerRef.current.scrollTop;
        } else if (slotIdx !== undefined) {
          const sheetEl = document.getElementById(`sheet-${slotIdx}`);
          if (sheetEl) {
            sheetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
            if (containerRef.current) {
              lastKnownScrollTopRef.current = containerRef.current.scrollTop;
            }
          }
        }
        if (id.startsWith('song-')) {
          const idx = parseInt(id.replace('song-', ''), 10);
          if (!isNaN(idx)) {
            setActiveSongIndex(idx);
          }
        }
      };

      scrollTarget();
      if (
        (isReadingMode || !document.getElementById(id)) &&
        typeof requestAnimationFrame === 'function'
      ) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => scrollTarget('auto'));
        });
      }
    },
    [setIsSongNavOpen, isReadingMode, songs.length],
  );

  // Calculate dynamic pagination for Table of Contents (Memoized for high performance)
  const tocPages = useMemo(() => {
    if (
      settings.showTableOfContents === false ||
      settings.showToc === false ||
      settings.showIndex === false ||
      songs.length === 0
    ) {
      return [];
    }
    const items: Array<{
      song?: Song;
      originalIndex?: number;
      title: string;
      artist?: string;
      groupLetter?: string;
      sortKey?: string;
    }> = songs.map((song, i) => ({
      song,
      originalIndex: i,
      title: song.title || song.name || 'Unknown Title',
      artist: song.artist || song.author || song.authorLabel || song.interpreter || '',
    }));

    if (settings.indexSortOrder === 'alphabetical') {
      const getSortKey = (t: string) => t.trim().replace(/^["'„“\(\[\{]+/, '');
      // The comparator runs repeatedly for each title. Normalize once per song.
      for (const item of items) item.sortKey = getSortKey(item.title);
      items.sort((a, b) => a.sortKey!.localeCompare(b.sortKey!, 'cs'));

      if (settings.tocAlphabeticalGrouping) {
        let currentLetter = '';
        const letterMap: Record<string, string> = {
          Á: 'A',
          É: 'E',
          Í: 'I',
          Ó: 'O',
          Ú: 'U',
          Ý: 'Y',
          Ů: 'U',
          Ä: 'A',
          Ö: 'O',
          Ü: 'U',
          Ë: 'E',
        };
        for (const item of items) {
          const cleanTitle = item.sortKey!;
          const upper = cleanTitle.toUpperCase();
          const isCh = upper.startsWith('CH');
          const firstChar = upper.charAt(0) || '#';
          let letter = isCh ? 'CH' : letterMap[firstChar] || firstChar;
          letter = isCh ? 'CH' : /^[A-Z0-9ČĎŇŘŠŤŽ]$/i.test(letter) ? letter : '#';
          if (letter !== currentLetter) {
            currentLetter = letter;
            item.groupLetter = currentLetter;
          }
        }
      }
    }

    const isLandscape = pageMetrics.logicalOrientation === 'landscape';
    const tocColumns = isLandscape ? 3 : 2;
    const tocMargins = getPageMargins(settings);
    const paddingTotalY = (tocMargins.top + tocMargins.bottom) * MM_TO_PX;

    const safeTocSize =
      Number(settings.tocFontSize) || Number(settings.lyricsFontSize) * 0.95 || 12;
    const safeTitleSize = Number(settings.titleFontSize) || 16;

    // Explicit row metrics in pixels (guaranteed 1:1 match with rendered DOM elements)
    const rowLineHeight = 1.35;
    const rowLineHeightPx = Math.ceil(safeTocSize * rowLineHeight);
    const rowPaddingYPx = 1.5;
    const rowMarginBottomPx = 1;
    const singleItemHeight = rowLineHeightPx + rowPaddingYPx * 2 + rowMarginBottomPx;

    const showDividers =
      settings.indexSortOrder === 'alphabetical' &&
      !!settings.tocAlphabeticalGrouping &&
      settings.tocGroupDividers !== false;
    const dividerTotalHeight = 7; // 1px border + 3px marginTop + 3px marginBottom

    // Unified ToC header exact height across all pages (title + 10px bottom margin)
    const headerHeight = Math.ceil(Math.round(safeTitleSize * 1.15) * 1.2) + 10;

    // Minimal safety buffer (2px) to handle sub-pixel rounding without artificially inflating the margin
    const bottomSafetyBuffer = 2;

    const availableContentHeight = Math.max(
      80,
      pageMetrics.logicalHeightPx - paddingTotalY - headerHeight - bottomSafetyBuffer,
    );

    const pages: TocPage[] = [];
    const totalItems = items.length;
    let offset = 0;
    let pageNum = 1;

    while (offset < totalItems) {
      const isFirst = pageNum === 1;
      const availH = availableContentHeight;
      const remaining = totalItems - offset;

      // Binary search for the largest K that fits in availH without orphan group headers
      const maxPossible = Math.min(remaining, Math.ceil(availH / singleItemHeight) * tocColumns);
      let lo = 1;
      let hi = Math.max(1, maxPossible);
      let K = 1;

      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const maxColH = getBalancedColumnsHeight(
          items,
          offset,
          mid,
          tocColumns,
          showDividers,
          singleItemHeight,
          dividerTotalHeight,
        );

        if (maxColH <= availH) {
          K = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      // Prevent leaving an orphan group header as the very last item of this page if more items follow
      if (K > 1 && offset + K < totalItems && items[offset + K - 1].groupLetter) {
        K--;
      }

      const pageItems = items.slice(offset, offset + K);
      const cols = balanceColumns(pageItems, tocColumns);

      pages.push({
        pageIndex: pageNum,
        totalPages: 1,
        items: pageItems,
        columnsData: cols,
        isFirstPage: isFirst,
        columns: tocColumns,
      });

      offset += K;
      pageNum++;
    }

    const totalPages = pages.length;
    for (let i = 0; i < totalPages; i++) {
      pages[i].totalPages = totalPages;
    }

    return pages;
  }, [songs, settings, pageMetrics]);

  // List of all sheet/page IDs in order of rendering for keyboard navigation
  const allPageIds = useMemo(() => {
    const logicalCount =
      (settings.showFrontCover !== false && songs.length > 0 ? 1 : 0) +
      tocPages.length +
      songs.length +
      (settings.showBackCover !== false && songs.length > 0 ? 1 : 0);

    if (pageMetrics.isComposedSheet && songs.length > 0) {
      const { sheets } = buildSheetAssignments(
        logicalCount,
        settings,
        settings.showBackCover !== false && songs.length > 0,
      );
      return sheets.map((s) => `sheet-${s.sheetIndex}`);
    }

    const ids: string[] = [];
    if (settings.showFrontCover !== false && songs.length > 0) {
      ids.push('front-cover-page');
    }
    tocPages.forEach((p) => {
      ids.push(p.isFirstPage ? 'toc-page' : `toc-page-${p.pageIndex}`);
    });
    songs.forEach((_, i) => {
      ids.push(`song-${i}`);
    });
    if (settings.showBackCover !== false && songs.length > 0) {
      ids.push('back-cover-page');
    }
    return ids;
  }, [settings, songs, tocPages, pageMetrics.isComposedSheet]);

  const activePageIndexRef = useRef(activePageIndex);
  useEffect(() => {
    activePageIndexRef.current = activePageIndex;
  }, [activePageIndex]);

  const allPageIdsRef = useRef(allPageIds);
  useEffect(() => {
    allPageIdsRef.current = allPageIds;
  }, [allPageIds]);

  const shouldCenter = scaledWidth <= containerSize.width;
  // Match Tailwind's viewport-based `mb-6 sm:mb-10` margin classes accurately even when a sidebar narrows the pane.
  const pageMarginPx =
    typeof window !== 'undefined'
      ? window.innerWidth < 640
        ? 24
        : 40
      : containerSize.width < 640
        ? 24
        : 40;
  const pageStep = scaledHeight + pageMarginPx;

  const resolvePrintSlotForSong = useCallback(
    (songIdx: number): { slotIdx: number; totalSlots: number } => {
      const targetId = `song-${songIdx}`;
      const mapped = idToSlotIndexRef.current.get(targetId);
      if (mapped !== undefined && totalSlotsRef.current > 0) {
        return { slotIdx: mapped, totalSlots: totalSlotsRef.current };
      }
      const hasFront = settings.showFrontCover !== false && songs.length > 0 ? 1 : 0;
      const hasBack = settings.showBackCover !== false && songs.length > 0 ? 1 : 0;
      const logicalCount = hasFront + tocPages.length + songs.length + hasBack;
      const logicalIdx = hasFront + tocPages.length + songIdx;
      if (pageMetrics.isComposedSheet && songs.length > 0) {
        const { sheets } = buildSheetAssignments(logicalCount, settings, hasBack > 0);
        const found = sheets.findIndex((sheet) =>
          sheet.cells.some((c) => c.logicalPageIndex === logicalIdx),
        );
        return {
          slotIdx:
            found >= 0
              ? found
              : Math.min(
                  Math.max(0, sheets.length - 1),
                  Math.floor(logicalIdx / Math.max(1, pageMetrics.pagesPerSheet)),
                ),
          totalSlots: sheets.length,
        };
      }
      return {
        slotIdx: logicalIdx,
        totalSlots: logicalCount,
      };
    },
    [
      settings,
      songs.length,
      tocPages.length,
      pageMetrics.isComposedSheet,
      pageMetrics.pagesPerSheet,
    ],
  );

  const getReadingOffsetForSong = useCallback(
    (songIdx: number, _layout: ReadingLayoutMetrics): number => {
      const clamped = Math.max(0, Math.min(songs.length, songIdx));
      return Math.max(0, (readingOffsets.starts[clamped] ?? 0) - 12);
    },
    [songs.length, readingOffsets],
  );

  // Synchronously align the mounted window BEFORE committing when toggling Print <-> Reading
  const [lastSyncedViewMode, setLastSyncedViewMode] = useState<PreviewViewMode>(viewMode);
  if (lastSyncedViewMode !== viewMode) {
    setLastSyncedViewMode(viewMode);
    if (songs.length > 0) {
      const targetIdx = Math.max(0, Math.min(songs.length - 1, activeSongIndex));
      if (viewMode === 'reading') {
        const start = Math.max(0, targetIdx - OVERSCAN_BEFORE);
        const end = Math.min(
          songs.length - 1,
          Math.max(start + INITIAL_READING_PAGES - 1, targetIdx + OVERSCAN_AFTER),
        );
        setReadingVisibleRange({ start, end });
      } else {
        const { slotIdx, totalSlots } = resolvePrintSlotForSong(targetIdx);
        const start = targetIdx === 0 ? 0 : Math.max(0, slotIdx - OVERSCAN_BEFORE);
        const end = Math.min(
          Math.max(0, totalSlots - 1),
          Math.max(start + INITIAL_EAGER_PAGES - 1, slotIdx + OVERSCAN_AFTER),
        );
        setVisibleRange({ start, end });
      }
    }
  }

  // Preserve the currently active song in scroll position BEFORE paint when toggling Print <-> Reading
  // so the window-sync effect never reads the previous mode's stale scrollTop.
  const prevViewModeRef = useRef<PreviewViewMode>(viewMode);
  useLayoutEffect(() => {
    if (prevViewModeRef.current === viewMode) return;
    prevViewModeRef.current = viewMode;
    if (songs.length === 0) return;

    isTransitioningViewModeRef.current = true;
    const targetIdx = Math.max(0, Math.min(songs.length - 1, activeSongIndexRef.current));
    const targetId = `song-${targetIdx}`;
    const resolvedSlot = !isReadingMode ? resolvePrintSlotForSong(targetIdx) : null;

    if (isReadingMode) {
      const start = Math.max(0, targetIdx - OVERSCAN_BEFORE);
      const end = Math.min(
        songs.length - 1,
        Math.max(start + INITIAL_READING_PAGES - 1, targetIdx + OVERSCAN_AFTER),
      );
      setReadingVisibleRange((prev) =>
        prev.start === start && prev.end === end ? prev : { start, end },
      );
      if (containerRef.current) {
        const nextTop = getReadingOffsetForSong(targetIdx, readingLayoutRef.current);
        containerRef.current.scrollTop = nextTop;
        lastKnownScrollTopRef.current = nextTop;
      }
    } else if (resolvedSlot) {
      const start = targetIdx === 0 ? 0 : Math.max(0, resolvedSlot.slotIdx - OVERSCAN_BEFORE);
      const end = Math.min(
        Math.max(0, resolvedSlot.totalSlots - 1),
        Math.max(start + INITIAL_EAGER_PAGES - 1, resolvedSlot.slotIdx + OVERSCAN_AFTER),
      );
      setVisibleRange((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
      const nextPageIdx = targetIdx === 0 ? 0 : resolvedSlot.slotIdx;
      setActivePageIndex((prev) => (prev === nextPageIdx ? prev : nextPageIdx));
      if (containerRef.current) {
        const nextTop = nextPageIdx * pageStep;
        containerRef.current.scrollTop = nextTop;
        lastKnownScrollTopRef.current = nextTop;
      }
    }

    if (targetIdx === 0) {
      if (containerRef.current) {
        containerRef.current.scrollTop = 0;
        lastKnownScrollTopRef.current = 0;
      }
      const rafZero = requestAnimationFrame(() => {
        isTransitioningViewModeRef.current = false;
      });
      return () => cancelAnimationFrame(rafZero);
    }

    let raf2: number | null = null;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'auto', block: 'start' });
        } else if (resolvedSlot) {
          const sheetEl = document.getElementById(`sheet-${resolvedSlot.slotIdx}`);
          sheetEl?.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
        isTransitioningViewModeRef.current = false;
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2 !== null) cancelAnimationFrame(raf2);
      isTransitioningViewModeRef.current = false;
    };
  }, [
    viewMode,
    isReadingMode,
    songs.length,
    pageStep,
    resolvePrintSlotForSong,
    getReadingOffsetForSong,
  ]);

  // Preserve the current page and vertical position BEFORE paint when zoom level or Reading Mode font size changes.
  const prevZoomMetricsRef = useRef<{
    isReadingMode: boolean;
    scaledHeight: number;
    scaledWidth: number;
    pageMarginPx: number;
    padTop: number;
    readingLayout: ReadingLayoutMetrics;
  }>({
    isReadingMode,
    scaledHeight,
    scaledWidth,
    pageMarginPx,
    padTop: typeof window !== 'undefined' && window.innerWidth < 640 ? 12 : 32,
    readingLayout,
  });

  useLayoutEffect(() => {
    const el = containerRef.current;
    const prev = prevZoomMetricsRef.current;

    const computedPadTop =
      el && typeof window !== 'undefined'
        ? parseFloat(window.getComputedStyle(el).paddingTop) || 0
        : prev.padTop;
    const firstPage =
      el && !isReadingMode
        ? (el.querySelector('.song-page-outer-wrapper') as HTMLElement | null)
        : null;
    const actualMarginPx =
      firstPage && typeof window !== 'undefined'
        ? parseFloat(window.getComputedStyle(firstPage).marginBottom) || pageMarginPx
        : pageMarginPx;

    const snapshotNext = () => {
      prevZoomMetricsRef.current = {
        isReadingMode,
        scaledHeight,
        scaledWidth,
        pageMarginPx: actualMarginPx,
        padTop: computedPadTop,
        readingLayout,
      };
    };

    if (!el || isPrintingRef.current || isTransitioningViewModeRef.current) {
      snapshotNext();
      return;
    }

    if (prev.isReadingMode !== isReadingMode) {
      snapshotNext();
      return;
    }

    if (isReadingMode) {
      if (prev.readingLayout.lyricsFontSize !== readingLayout.lyricsFontSize && songs.length > 0) {
        const prevScrollTop = lastKnownScrollTopRef.current;
        if (prevScrollTop > 1) {
          const targetIdx = Math.max(0, Math.min(songs.length - 1, activeSongIndexRef.current));
          const prevSongTop = getReadingOffsetForSong(targetIdx, prev.readingLayout);
          const prevSongH = getEstimatedReadingHeight(
            targetIdx,
            prev.readingLayout.lyricsFontSize,
            prev.readingLayout.columns,
            prev.readingLayout.targetSpreadHeightPx,
          );
          const frac =
            prevSongH > 0 ? Math.max(0, Math.min(1, (prevScrollTop - prevSongTop) / prevSongH)) : 0;
          const nextSongTop = getReadingOffsetForSong(targetIdx, readingLayout);
          const nextSongH = getEstimatedReadingHeight(
            targetIdx,
            readingLayout.lyricsFontSize,
            readingLayout.columns,
            readingLayout.targetSpreadHeightPx,
          );
          const nextScrollTop = Math.max(0, Math.round(nextSongTop + frac * nextSongH));
          isZoomSyncingRef.current = true;
          el.scrollTop = nextScrollTop;
          lastKnownScrollTopRef.current = nextScrollTop;
          isZoomSyncingRef.current = false;

          const nextWin = computeReadingWindowForScroll(
            nextScrollTop,
            el.clientHeight || containerSize.height,
            readingLayout,
            songs.length,
          );
          setReadingVisibleRange((current) =>
            current.start === nextWin.start && current.end === nextWin.end
              ? current
              : { start: nextWin.start, end: nextWin.end },
          );
        }
      }
      snapshotNext();
      return;
    }

    // Print Mode zoom anchoring (vertical page + relative position, plus horizontal centering)
    const sizeChanged =
      prev.scaledHeight > 0 &&
      (prev.scaledHeight !== scaledHeight || prev.pageMarginPx !== actualMarginPx);

    if (sizeChanged && allPageIds.length > 0) {
      const viewportHeight = el.clientHeight || containerSize.height;
      const nextScrollTop = computeZoomAnchoredScrollTop({
        prevScrollTop: lastKnownScrollTopRef.current,
        viewportHeight,
        padTop: prev.padTop,
        prevScaledHeight: prev.scaledHeight,
        prevMarginPx: prev.pageMarginPx,
        nextScaledHeight: scaledHeight,
        nextMarginPx: actualMarginPx,
        totalPages: allPageIds.length,
      });

      isZoomSyncingRef.current = true;
      el.scrollTop = nextScrollTop;
      lastKnownScrollTopRef.current = el.scrollTop;

      if (el.clientWidth > 0 && prev.scaledWidth !== scaledWidth) {
        if (prev.scaledWidth <= el.clientWidth && scaledWidth > el.clientWidth) {
          el.scrollLeft = Math.max(0, Math.round((el.scrollWidth - el.clientWidth) / 2));
        } else if (prev.scaledWidth > el.clientWidth && scaledWidth > el.clientWidth) {
          const prevCenterX = lastKnownScrollLeftRef.current + el.clientWidth * 0.5;
          const ratioX = prev.scaledWidth > 0 ? prevCenterX / prev.scaledWidth : 0.5;
          el.scrollLeft = Math.max(0, Math.round(ratioX * scaledWidth - el.clientWidth * 0.5));
        } else {
          el.scrollLeft = 0;
        }
        lastKnownScrollLeftRef.current = el.scrollLeft;
      }
      isZoomSyncingRef.current = false;

      const nextStep = Math.max(1, scaledHeight + actualMarginPx);
      const nextWin = computeWindowForScroll(
        el.scrollTop,
        viewportHeight,
        nextStep,
        allPageIds.length,
      );
      setVisibleRange((current) =>
        current.start === nextWin.start && current.end === nextWin.end ? current : nextWin,
      );
    }

    snapshotNext();
  }, [
    isReadingMode,
    scaledHeight,
    scaledWidth,
    pageMarginPx,
    readingLayout,
    allPageIds.length,
    songs.length,
    containerSize.height,
    computeWindowForScroll,
    computeReadingWindowForScroll,
    getReadingOffsetForSong,
    getEstimatedReadingHeight,
  ]);

  const handleNavigatePrev = useCallback(() => {
    if (isReadingMode) {
      if (songs.length === 0) return;
      const currentIdx = Math.min(Math.max(0, activeSongIndexRef.current), songs.length - 1);
      if (currentIdx > 0) {
        const prevIdx = currentIdx - 1;
        activeSongIndexRef.current = prevIdx;
        setActiveSongIndex(prevIdx);
        handleScrollTo(`song-${prevIdx}`);
      }
    } else {
      const pageIds = allPageIdsRef.current;
      if (pageIds.length === 0) return;
      const currentIdx = Math.min(Math.max(0, activePageIndexRef.current), pageIds.length - 1);
      if (currentIdx > 0) {
        const prevIdx = currentIdx - 1;
        const prevId = pageIds[prevIdx];
        activePageIndexRef.current = prevIdx;
        setActivePageIndex(prevIdx);
        handleScrollTo(prevId);
      }
    }
  }, [isReadingMode, songs.length, handleScrollTo]);

  const handleNavigateNext = useCallback(() => {
    if (isReadingMode) {
      if (songs.length === 0) return;
      const currentIdx = Math.min(Math.max(0, activeSongIndexRef.current), songs.length - 1);
      if (currentIdx < songs.length - 1) {
        const nextIdx = currentIdx + 1;
        activeSongIndexRef.current = nextIdx;
        setActiveSongIndex(nextIdx);
        handleScrollTo(`song-${nextIdx}`);
      }
    } else {
      const pageIds = allPageIdsRef.current;
      if (pageIds.length === 0) return;
      const currentIdx = Math.min(Math.max(0, activePageIndexRef.current), pageIds.length - 1);
      if (currentIdx < pageIds.length - 1) {
        const nextIdx = currentIdx + 1;
        const nextId = pageIds[nextIdx];
        activePageIndexRef.current = nextIdx;
        setActivePageIndex(nextIdx);
        handleScrollTo(nextId);
      }
    }
  }, [isReadingMode, songs.length, handleScrollTo]);

  // Keyboard shortcuts: Ctrl/Cmd + Plus, Ctrl/Cmd + Minus, Ctrl/Cmd + 0
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') {
        return;
      }

      if (!isReadingMode && (e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        handleZoomIn();
      } else if (!isReadingMode && (e.ctrlKey || e.metaKey) && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        handleZoomOut();
      } else if (!isReadingMode && (e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        setPresetZoom('custom', 1.0);
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        if (!isDebugFeatureEnabled) return;
        e.preventDefault();
        setIsDebugOpen((prev) => {
          const next = !prev;
          try {
            localStorage.setItem('kytario-debug-view', String(next));
          } catch {}
          return next;
        });
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        handleNavigatePrev();
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        handleNavigateNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleZoomIn,
    handleZoomOut,
    setPresetZoom,
    isDebugFeatureEnabled,
    isReadingMode,
    handleNavigatePrev,
    handleNavigateNext,
  ]);

  const scrollToTop = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    try {
      el.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    } catch {
      el.scrollTop = 0;
    }
  }, []);

  useEffect(() => {
    onScrollToTopActionChange?.(scrollToTop);
    return () => onScrollToTopActionChange?.(null);
  }, [onScrollToTopActionChange, scrollToTop]);

  useEffect(() => {
    if (!onSongNavigationChange) return;
    if (isReadingMode) {
      if (songs.length === 0) {
        onSongNavigationChange(null);
        return;
      }
      const clampedSongIdx = Math.min(Math.max(0, activeSongIndex), songs.length - 1);
      onSongNavigationChange({
        onPrevSong: handleNavigatePrev,
        onNextSong: handleNavigateNext,
        canPrevSong: clampedSongIdx > 0,
        canNextSong: clampedSongIdx < songs.length - 1,
        currentSongNumber: clampedSongIdx + 1,
        totalSongs: songs.length,
      });
    } else {
      if (allPageIds.length === 0) {
        onSongNavigationChange(null);
        return;
      }
      const clampedPageIdx = Math.min(Math.max(0, activePageIndex), allPageIds.length - 1);
      onSongNavigationChange({
        onPrevSong: handleNavigatePrev,
        onNextSong: handleNavigateNext,
        canPrevSong: clampedPageIdx > 0,
        canNextSong: clampedPageIdx < allPageIds.length - 1,
        currentSongNumber: clampedPageIdx + 1,
        totalSongs: allPageIds.length,
      });
    }
    return () => onSongNavigationChange(null);
  }, [
    onSongNavigationChange,
    isReadingMode,
    songs.length,
    activeSongIndex,
    allPageIds.length,
    activePageIndex,
    handleNavigatePrev,
    handleNavigateNext,
  ]);

  // Keep visible window synchronized when page count, zoom, or viewport height changes
  useEffect(() => {
    if (isPrintingRef.current || isTransitioningViewModeRef.current) return;
    const el = containerRef.current;
    const scrollTop = el ? el.scrollTop : 0;
    if (isReadingMode) {
      const next = computeReadingWindowForScroll(
        scrollTop,
        containerSize.height,
        readingLayoutRef.current,
        songs.length,
      );
      setReadingVisibleRange((prev) =>
        prev.start === next.start && prev.end === next.end
          ? prev
          : { start: next.start, end: next.end },
      );
      return;
    }
    const next = computeWindowForScroll(
      scrollTop,
      containerSize.height,
      pageStep,
      allPageIds.length,
    );
    setVisibleRange((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
  }, [
    isReadingMode,
    computeWindowForScroll,
    computeReadingWindowForScroll,
    containerSize.height,
    readingLayout,
    pageStep,
    allPageIds.length,
    songs.length,
  ]);

  // Track scroll position for "Back to Top" button, windowed page mounting, and active song index
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let ticking = false;
    const handleScroll = () => {
      // Capture scroll offset synchronously before any zoom-induced layout clamping runs.
      if (
        !isPrintingRef.current &&
        !isTransitioningViewModeRef.current &&
        !isZoomSyncingRef.current
      ) {
        lastKnownScrollTopRef.current = el.scrollTop;
        lastKnownScrollLeftRef.current = el.scrollLeft;
      }
      if (!ticking) {
        requestAnimationFrame(() => {
          if (el && !isPrintingRef.current && !isTransitioningViewModeRef.current) {
            const nextShowScrollTop = el.scrollTop > 400;
            setShowScrollTop((prev) => (prev === nextShowScrollTop ? prev : nextShowScrollTop));

            if (isReadingMode) {
              if (songs.length > 0) {
                const nextWindow = computeReadingWindowForScroll(
                  el.scrollTop,
                  containerSize.height,
                  readingLayoutRef.current,
                  songs.length,
                );
                setReadingVisibleRange((prev) =>
                  prev.start === nextWindow.start && prev.end === nextWindow.end
                    ? prev
                    : { start: nextWindow.start, end: nextWindow.end },
                );

                if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
                  const lastIdx = songs.length - 1;
                  setActiveSongIndex((prev) => (prev !== lastIdx ? lastIdx : prev));
                } else {
                  const containerRect = el.getBoundingClientRect();
                  const anchorY = containerRect.top + Math.min(180, containerRect.height * 0.28);
                  const winStart = Math.max(0, readingVisibleRangeRef.current.start);
                  const winEnd = Math.min(songs.length - 1, readingVisibleRangeRef.current.end);
                  let matchedIdx: number | null = null;
                  for (let idx = winStart; idx <= winEnd; idx++) {
                    const card = document.getElementById(`song-${idx}`);
                    if (!card) continue;
                    const rect = card.getBoundingClientRect();
                    if (rect.top <= anchorY) {
                      matchedIdx = idx;
                    } else {
                      break;
                    }
                  }
                  const finalIdx = matchedIdx !== null ? matchedIdx : nextWindow.firstVisible;
                  setActiveSongIndex((prev) => (prev !== finalIdx ? finalIdx : prev));
                }
              }
            } else {
              const nextWindow = computeWindowForScroll(
                el.scrollTop,
                containerSize.height,
                pageStep,
                allPageIds.length,
              );
              setVisibleRange((prev) =>
                prev.start === nextWindow.start && prev.end === nextWindow.end ? prev : nextWindow,
              );

              if (allPageIds.length > 0) {
                const computedPageIndex = Math.min(
                  allPageIds.length - 1,
                  Math.max(0, Math.floor((el.scrollTop + pageStep * 0.45) / pageStep)),
                );
                setActivePageIndex((prev) =>
                  prev === computedPageIndex ? prev : computedPageIndex,
                );
              }

              // Determine currently active song in viewport with high-performance O(1) page step math
              if (songs.length > 0) {
                if (pageMetrics.pagesPerSheet > 1) {
                  const currentSheetIdx = Math.max(
                    0,
                    Math.floor((el.scrollTop + pageStep * 0.45) / pageStep),
                  );
                  const leadingLogicalPages =
                    (settings.showFrontCover !== false ? 1 : 0) + (tocPages.length || 0);
                  const approxLogicalIdx = currentSheetIdx * pageMetrics.pagesPerSheet;
                  const computedIndex = Math.min(
                    songs.length - 1,
                    Math.max(0, approxLogicalIdx - leadingLogicalPages),
                  );
                  setActiveSongIndex((prev) => (prev !== computedIndex ? computedIndex : prev));
                } else {
                  const leadingHeight =
                    ((settings.showFrontCover !== false ? 1 : 0) + (tocPages.length || 0)) *
                    pageStep;
                  const scrollFromSongs = Math.max(
                    0,
                    el.scrollTop - leadingHeight + pageStep * 0.3,
                  );
                  const computedIndex = Math.min(
                    songs.length - 1,
                    Math.max(0, Math.floor(scrollFromSongs / pageStep)),
                  );
                  setActiveSongIndex((prev) => (prev !== computedIndex ? computedIndex : prev));
                }
              }
            }
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, [
    isReadingMode,
    songs.length,
    pageStep,
    containerSize.height,
    computeWindowForScroll,
    computeReadingWindowForScroll,
    tocPages.length,
    allPageIds.length,
    pageMetrics.pagesPerSheet,
    settings.showFrontCover,
  ]);

  const documentTitle = useMemo(() => {
    const raw = title || 'Kytario_Songbook';
    return raw
      .trim()
      .replace(/[/\\?%*:|"<>]/g, '-')
      .replace(/\s+/g, '_');
  }, [title]);

  const syncHeadPrintPageSetup = useCallback(
    (metrics: LogicalPageMetrics, currentSettings: PrintSettings) => {
      if (typeof document === 'undefined') return;
      let styleEl = document.getElementById('kytario-print-page-setup') as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'kytario-print-page-setup';
        document.head.appendChild(styleEl);
      }

      const width = metrics.sheetCssWidth;
      const height = metrics.sheetCssHeight;
      const orientation = metrics.sheetOrientation;
      const sizeDecl = metrics.sheetCssPageKeyword
        ? `size: ${metrics.sheetCssPageKeyword} ${orientation};\n        size: ${width} ${height};`
        : `size: ${width} ${height};`;

      // For single-page double-sided book printing, @page :left/:right carry binding margins.
      // For composed N-up / crop-marked sheets, margins & imposition are already baked into each sheet!
      const applyPageBookMargins = Boolean(currentSettings.bookMode && !metrics.isComposedSheet);
      const inner = currentSettings.pageMarginInner ?? 5;
      const outer = currentSettings.pageMarginOuter ?? 5;

      styleEl.textContent = `
      @page {
        ${sizeDecl}
        margin: 0mm !important;
        bleed: 0mm;
        marks: none;
      }
      @page :first {
        ${sizeDecl}
        margin: 0mm !important;
      }
      @page :left {
        ${sizeDecl}
        ${
          applyPageBookMargins
            ? `
          margin-left: ${outer}mm !important;
          margin-right: ${inner}mm !important;
        `
            : 'margin: 0mm !important;'
        }
      }
      @page :right {
        ${sizeDecl}
        ${
          applyPageBookMargins
            ? `
          margin-left: ${inner}mm !important;
          margin-right: ${outer}mm !important;
        `
            : 'margin: 0mm !important;'
        }
      }
      @media print {
        * {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color-adjust: exact !important;
        }
        .song-page-outer-wrapper,
        .print-page-container,
        .print-index-container,
        .print-cover-container,
        .print-composed-sheet {
          width: ${width} !important;
          min-width: ${width} !important;
          height: ${height} !important;
          min-height: ${height} !important;
          max-height: ${height} !important;
        }
        ${
          applyPageBookMargins
            ? `.print-page-container, .print-index-container, .print-cover-container {
          padding-left: 0 !important;
          padding-right: 0 !important;
        }`
            : ''
        }
      }
    `;
    },
    [],
  );

  // Keep document head @page print rules in exact sync with current format, orientation & imposition
  useEffect(() => {
    syncHeadPrintPageSetup(pageMetrics, settings);
  }, [pageMetrics, settings, syncHeadPrintPageSetup]);

  const pageMetricsRef = useRef(pageMetrics);
  pageMetricsRef.current = pageMetrics;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const documentTitleRef = useRef(documentTitle);
  documentTitleRef.current = documentTitle;

  const cleanupPrint = useCallback(() => {
    if (printTimeoutRef.current) {
      clearTimeout(printTimeoutRef.current);
      printTimeoutRef.current = null;
    }
    if (printSafetyTimerRef.current) {
      clearTimeout(printSafetyTimerRef.current);
      printSafetyTimerRef.current = null;
    }
    isPrintingRef.current = false;
    setIsPrinting(false);
    setIsPreparingPdf(false);
    if (onDownloadStatusChange) {
      onDownloadStatusChange(false);
    }
    if (originalTitleRef.current) {
      try {
        document.title = originalTitleRef.current;
      } catch {}
    }
    const savedScrollTop = prePrintScrollTopRef.current;
    if (savedScrollTop > 0 && typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (containerRef.current) {
          containerRef.current.scrollTop = savedScrollTop;
        }
      });
    }
  }, [onDownloadStatusChange]);

  // Global browser print event listeners (handles Direct Print, Ctrl+P, matchMedia print, and mobile print)
  // flushSync guarantees every virtualized page mounts into the DOM before the browser snapshots for print.
  useEffect(() => {
    const handleBeforePrint = () => {
      if (isPrintingRef.current) return;
      prePrintScrollTopRef.current = containerRef.current?.scrollTop ?? 0;
      isPrintingRef.current = true;
      flushSync(() => {
        syncHeadPrintPageSetup(pageMetricsRef.current, settingsRef.current);
        setIsPreparingPdf(true);
        setIsPrinting(true);
      });
      try {
        originalTitleRef.current = document.title;
        document.title = documentTitleRef.current;
      } catch {}
    };
    const handleAfterPrint = () => {
      cleanupPrint();
    };
    const printMql =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('print')
        : null;
    const handlePrintMediaChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        handleBeforePrint();
      } else {
        cleanupPrint();
      }
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    printMql?.addEventListener?.('change', handlePrintMediaChange);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      printMql?.removeEventListener?.('change', handlePrintMediaChange);
    };
  }, [cleanupPrint, syncHeadPrintPageSetup]);

  // Cleanup timers on component unmount
  useEffect(() => {
    return () => {
      if (printTimeoutRef.current) clearTimeout(printTimeoutRef.current);
      if (printSafetyTimerRef.current) clearTimeout(printSafetyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (onDownloadStatusChange) {
      onDownloadStatusChange(isPreparingPdf || isPrinting);
    }
  }, [isPreparingPdf, isPrinting, onDownloadStatusChange]);

  const activeSong = songs[activeSongIndex] || songs[0] || null;

  const activeDebugInfo = useMemo(() => {
    if (!isDebugFeatureEnabled || !activeSong) return null;
    return computeSongFitDebug(activeSong, activeSongIndex, settings);
  }, [activeSong, activeSongIndex, settings, isDebugFeatureEnabled]);

  // Console log active song metrics for developer inspection - only if debug is enabled and not in production
  useEffect(() => {
    if (!isDebugFeatureEnabled || !isDebugOpen || !activeDebugInfo) return;
    if (typeof import.meta !== 'undefined' && import.meta.env?.PROD) return;
    console.log(
      `%c[Song Fit Debug]%c #${activeDebugInfo.songIndex + 1} "${activeDebugInfo.title}" | ` +
        `Calculated Total Lines: ${activeDebugInfo.totalLines} (raw: ${activeDebugInfo.rawLinesCount}, section: ${activeDebugInfo.sectionLinesCount}, visual: ${activeDebugInfo.visualLinesAtScale}) | ` +
        `Chosen Font Size: ${activeDebugInfo.chosenLyricsFontSize}px (Scale: ${activeDebugInfo.computedScale}x, Base: ${activeDebugInfo.baseLyricsFontSize}px) | ` +
        `Height: ${activeDebugInfo.calculatedHeight}px / ${activeDebugInfo.availColHeight}px (${activeDebugInfo.heightUtilization}%)`,
      'background: #1e293b; color: #38bdf8; font-weight: bold; padding: 2px 6px; border-radius: 4px;',
      'color: inherit;',
    );
  }, [activeDebugInfo, isDebugFeatureEnabled, isDebugOpen]);

  // Global helper on window for developer inspection (only enabled in dev when debug feature is on)
  useEffect(() => {
    type DebugWindow = Window & {
      __KYTARIO_DEBUG__?: {
        getActiveSong: () => ReturnType<typeof computeSongFitDebug> | null;
        getAllSongs: () => ReturnType<typeof computeSongFitDebug>[];
        toggleDebugView: () => void;
      };
    };
    const win = typeof window !== 'undefined' ? (window as DebugWindow) : undefined;
    if (!isDebugFeatureEnabled || (typeof import.meta !== 'undefined' && import.meta.env?.PROD)) {
      if (win?.__KYTARIO_DEBUG__) {
        delete win.__KYTARIO_DEBUG__;
      }
      return;
    }
    if (win) {
      win.__KYTARIO_DEBUG__ = {
        getActiveSong: () => activeDebugInfo,
        getAllSongs: () => songs.map((s, i) => computeSongFitDebug(s, i, settings)),
        toggleDebugView: () => {
          setIsDebugOpen((prev) => {
            const next = !prev;
            try {
              localStorage.setItem('kytario-debug-view', String(next));
            } catch {}
            return next;
          });
        },
      };
    }
  }, [activeDebugInfo, songs, settings, isDebugFeatureEnabled]);

  return (
    <div className="print-app-shell flex-1 flex flex-col h-full overflow-hidden relative print:h-auto print:min-h-0 print:overflow-visible print:block print:static">
      {/* Lightweight indicator while deferred song-selection changes settle.
          Avoids the expensive full-screen backdrop blur for a non-blocking update. */}
      {isDeferringSelection && !isUpdatingLayout && (
        <div
          className="pointer-events-none fixed top-3 left-1/2 -translate-x-1/2 z-[140] print:hidden flex items-center gap-2 rounded-full border border-[#d0d7de] bg-white/95 px-3 py-1.5 text-xs font-medium text-[#1f2328] shadow-md"
          role="status"
          aria-live="polite"
        >
          <Spinner size="small" />
          <span>Updating preview…</span>
        </div>
      )}

      {/* Blurred & Locked Centered Overlay when Preview Layout is Updating (above all toasts/toolbars) */}
      {isUpdatingLayout && (
        <div
          id="preview-updating-overlay"
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="fixed inset-0 z-[150] bg-black/35 backdrop-blur-xs flex items-center justify-center p-4 print:hidden select-none pointer-events-auto animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-xl shadow-2xl border border-[#E0E0E0] px-6 py-4 flex items-center gap-3.5">
            <Spinner size="medium" />
            <div className="flex flex-col text-left">
              <span className="text-sm font-semibold text-[#242424] leading-tight">
                Updating preview...
              </span>
              <span className="text-xs text-[#616161] mt-0.5 leading-tight">
                Recalculating page layouts
              </span>
            </div>
          </div>
        </div>
      )}

      {/* SCROLLABLE PREVIEW CANVAS */}
      <div
        ref={containerRef}
        style={{ overflowAnchor: 'none' }}
        className={`relative flex-1 overflow-y-auto bg-[#F5F5F5] pb-28 sm:pb-36 print:p-0 print:m-0 print:bg-white print:h-auto print:min-h-0 print:overflow-visible print:block print:static print-scroll-container ${
          isReadingMode
            ? readingLayout.mode === 'mobile-portrait'
              ? 'overflow-x-hidden px-1.5 py-2'
              : readingLayout.mode === 'mobile-landscape'
                ? 'overflow-x-hidden px-2 py-2'
                : 'overflow-x-hidden px-4 py-4 sm:px-6 sm:py-5'
            : 'overflow-x-auto p-3 sm:p-8'
        }`}
      >
        {(isPreparingPdf || isPrinting) && (
          <div
            id="preview-downloading-pdf-pill"
            className="fixed top-14 left-1/2 -translate-x-1/2 z-50 print:hidden flex items-center gap-2.5 bg-white text-[#1f2328] px-4 py-2 rounded-md shadow-xl border border-[#d0d7de] animate-in fade-in slide-in-from-top-3 text-xs font-semibold select-none pointer-events-none"
          >
            <Spinner size="small" />
            <span>
              Preparing {settings.pageFormat}{' '}
              {settings.orientation === 'landscape' ? 'Landscape' : 'Portrait'} PDF...
            </span>
          </div>
        )}

        {/* SONG PAGES LIST (ISOLATED & MEMOIZED PRINTABLE ROOT) */}
        <div
          ref={printableRef}
          id="songbook-printable-area"
          style={
            isReadingMode
              ? undefined
              : ({
                  '--preview-scale': String(effectiveScale),
                  '--preview-scaled-w': `${scaledWidth}px`,
                  '--preview-scaled-h': `${scaledHeight}px`,
                } as React.CSSProperties)
          }
          className={
            isReadingMode
              ? 'w-full flex flex-col items-center'
              : `songbook-print-root ${isPrinting ? 'is-printing-mode' : ''} animate-in fade-in duration-200 min-w-fit flex flex-col ${shouldCenter ? 'items-center' : 'items-start pl-4 sm:pl-8'} print:block print:h-auto print:min-h-0 print:w-full print:static print:overflow-visible print:m-0 print:p-0`
          }
        >
          {isReadingMode ? (
            <ReadingSongFeed
              songs={songs}
              settings={settings}
              layout={readingLayout}
              isDebugMode={isDebugFeatureEnabled && isDebugOpen}
              visibleStart={readingVisibleRange.start}
              visibleEnd={readingVisibleRange.end}
              getEstimatedHeight={getEstimatedReadingHeight}
              onSongHeightMeasured={handleReadingSongHeightMeasured}
            />
          ) : (
            <SongPagesList
              songs={songs}
              title={title}
              url={data.url}
              shortUrl={data.shortUrl}
              slug={data.slug}
              settings={settings}
              tocPages={tocPages}
              metrics={pageMetrics}
              visibleStart={visibleRange.start}
              visibleEnd={visibleRange.end}
              renderAll={isPrinting}
              onSlotMapChange={handleSlotMapChange}
              onScrollToSong={handleScrollTo}
              isDebugMode={isDebugFeatureEnabled && isDebugOpen}
              shouldCenter={shouldCenter}
            />
          )}
        </div>

        {/* Spacer so bottom floating toolbar does not cover bottom of last page */}
        <div className="h-28 sm:h-24 print:hidden" />
      </div>

      {/* Unified Material 3 Table of Contents & Jump Bottom Sheet */}
      <TocBottomSheet
        songs={songs}
        settings={settings}
        isOpen={isSongNavOpen}
        isReadingMode={isReadingMode}
        onScrollTo={handleScrollTo}
        onClose={handleCloseSongNav}
      />

      {/* Toggle Hidden Song Fit Debug View - ONLY rendered if ENABLE_DEBUG_HUD is true in src/config.ts */}
      {isDebugFeatureEnabled && (
        <button
          id="toggle-debug-view-btn"
          onClick={(e) => {
            e.stopPropagation();
            setIsDebugOpen((prev) => {
              const next = !prev;
              try {
                localStorage.setItem('kytario-debug-view', String(next));
              } catch {}
              return next;
            });
          }}
          className={`fixed bottom-[185px] sm:bottom-[130px] right-3 sm:right-6 z-40 w-10 h-10 bg-white/95 rounded-lg shadow-lg border flex items-center justify-center transition-colors cursor-pointer print:hidden ${
            isDebugOpen
              ? 'bg-[#EBF3FC] border-[#0F6CBD] text-[#0F6CBD] font-bold hover:bg-[#DCEAF9]'
              : 'border-[#E0E0E0] text-[#616161] hover:bg-[#F5F5F5] hover:text-[#242424]'
          }`}
          title="Toggle Song Fit Debug View"
          aria-label="Toggle Debug View"
        >
          <BugIcon className="w-5 h-5" />
        </button>
      )}

      {/* Floating Song Fit Debug HUD - ONLY rendered if ENABLE_DEBUG_HUD is true in src/config.ts */}
      {isDebugFeatureEnabled && isDebugOpen && (
        <SongFitDebugHud
          debugInfo={activeDebugInfo}
          totalSongs={songs.length}
          onPrevSong={() => {
            if (activeSongIndex > 0) {
              const nextIdx = activeSongIndex - 1;
              setActiveSongIndex(nextIdx);
              handleScrollTo(`song-${nextIdx}`);
            }
          }}
          onNextSong={() => {
            if (activeSongIndex < songs.length - 1) {
              const nextIdx = activeSongIndex + 1;
              setActiveSongIndex(nextIdx);
              handleScrollTo(`song-${nextIdx}`);
            }
          }}
          onClose={() => {
            setIsDebugOpen(false);
            try {
              localStorage.setItem('kytario-debug-view', 'false');
            } catch {}
          }}
          onScrollToActive={() => handleScrollTo(`song-${activeSongIndex}`)}
        />
      )}
    </div>
  );
};

export const SongbookPreview = memo(SongbookPreviewComponent, songbookPreviewComparator);
