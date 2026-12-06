import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  memo,
  useState,
} from 'react';
import { Song, PrintSettings, ColumnBalancePlan } from '../types';
import {
  parseSongContent,
  computeSmartFitScale,
  computeSmartColumnBalance,
  computeSmartSectionFilling,
  partitionSectionsIntoColumns,
  computeSmartFitLineMargin,
  MIN_READABLE_LYRICS_FONT_SIZE,
  SongSection,
  ParsedLine,
  ChordChunk,
  getPageMargins,
  getOptimalColumnCount,
  getSongHeadingParts,
  groupWordChordChunks,
} from '../utils';
import { getFontFamilyStack } from '../fonts';

interface UseSmartFitParams {
  sections: SongSection[];
  settings: PrintSettings;
  hasTitle: boolean;
  hasArtist: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

export interface UseSmartFitResult {
  scale: number;
  chosenLyricsFontSize: number;
  chosenChordsFontSize: number;
  minFontSizeConstraint: number;
  columnPlan: ColumnBalancePlan;
  availColH: number;
}

/**
 * Custom song rendering hook for smartFit auto-scaling and smart column balancing.
 * - Calculates vertical height by summing line heights, chords, and empty line buffers.
 * - Ensures shorter songs are rendered with larger font sizes to fill the page.
 * - Strictly adheres to a minimum readability font size constraint (>= 9.0px).
 * - Implements 'smart column balancing' algorithm that prevents lone lines from orphans
 *   at the top of a new column, ensuring a professional print aesthetic.
 */
export function useSmartFit({
  sections,
  settings,
  hasTitle,
  hasArtist,
  containerRef,
}: UseSmartFitParams): UseSmartFitResult {
  // Compute analytical scale by summing line heights, chords, empty line buffers, and section margins
  const scale = useMemo(() => {
    return computeSmartFitScale(sections, settings, hasTitle, hasArtist);
  }, [
    sections,
    settings.smartFit,
    settings.pageFormat,
    settings.orientation,
    settings.columns,
    settings.titleFontSize,
    settings.artistFontSize,
    settings.lyricsFontSize,
    settings.chordsFontSize,
    settings.showChords,
    settings.pageMargin,
    settings.pageMarginTopBottom,
    settings.pageMarginLeftRight,
    settings.pageMarginTop,
    settings.pageMarginBottom,
    settings.pageMarginLeft,
    settings.pageMarginRight,
    settings.pageMarginInner,
    settings.pageMarginOuter,
    settings.bookMode,
    settings.maxFontSizePx,
    settings.maxLineHeight,
    settings.sectionMarginCap,
    hasTitle,
    hasArtist,
  ]);

  // Compute available column height for smart balancing
  const availColH = useMemo(() => {
    const isLand = settings.orientation === 'landscape';
    const mmToPx = 3.779528;
    let totalPxHeight = 297 * mmToPx;
    switch (settings.pageFormat) {
      case 'A4':
        totalPxHeight = (isLand ? 210 : 297) * mmToPx;
        break;
      case 'A5':
        totalPxHeight = (isLand ? 148 : 210) * mmToPx;
        break;
      case 'Letter':
        totalPxHeight = (isLand ? 8.5 : 11) * 96;
        break;
    }
    const margins = getPageMargins(settings);
    const paddingY = (margins.top + margins.bottom) * mmToPx;
    const titleSize = Number(settings.titleFontSize) || 16;
    const artistSize = Number(settings.artistFontSize) || 16;
    const titleBlockH =
      (hasTitle ? titleSize * 1.25 : 0) + (hasArtist ? artistSize * 1.25 : 0) + 18;
    return Math.max(100, totalPxHeight - paddingY - titleBlockH - 24);
  }, [
    settings.orientation,
    settings.pageFormat,
    settings.pageMargin,
    settings.pageMarginTopBottom,
    settings.pageMarginLeftRight,
    settings.pageMarginTop,
    settings.pageMarginBottom,
    settings.pageMarginLeft,
    settings.pageMarginRight,
    settings.pageMarginInner,
    settings.pageMarginOuter,
    settings.bookMode,
    settings.titleFontSize,
    settings.artistFontSize,
    hasTitle,
    hasArtist,
  ]);
  // Smart Column Balancing: prevents lone lines / orphans at top of new column
  const columnPlan = useMemo(() => {
    return computeSmartColumnBalance(sections, settings, availColH, scale);
  }, [sections, settings, availColH, scale]);

  const baseLyricsSize = Number(settings.lyricsFontSize) || 12;
  const baseChordsSize = Number(settings.chordsFontSize) || 12;
  const chosenLyricsFontSize = Math.round(baseLyricsSize * scale * 10) / 10;
  const chosenChordsFontSize = Math.round(baseChordsSize * scale * 10) / 10;

  return {
    scale,
    chosenLyricsFontSize,
    chosenChordsFontSize,
    minFontSizeConstraint: MIN_READABLE_LYRICS_FONT_SIZE,
    columnPlan,
    availColH,
  };
}

interface WordChordGroupViewProps {
  chunks: ChordChunk[];
  isLastInLine: boolean;
  showChords: boolean;
  computedScale: number;
  lyricsFontSize: number;
  chordsFontSize: number;
  fontFamily?: string;
  lyricsItalic?: boolean;
  chordsItalic?: boolean;
}

/**
 * Renders a word (or contiguous non-whitespace run) carrying multiple chords
 * without ever splitting the word mid-syllable. Chords that would overlap are
 * pushed right cleanly above/past the word, reserving any extra width AFTER
 * the whole word (matching kytario.com behavior).
 */
const WordChordGroupView = memo(function WordChordGroupView({
  chunks,
  isLastInLine,
  showChords,
  computedScale,
  lyricsFontSize,
  chordsFontSize,
  fontFamily,
  lyricsItalic,
  chordsItalic,
}: WordChordGroupViewProps) {
  const chordRowRef = useRef<HTMLDivElement | null>(null);
  const textSpanRef = useRef<HTMLSpanElement | null>(null);
  const [margins, setMargins] = useState<number[]>([]);
  const [fontReadyTick, setFontReadyTick] = useState(0);

  const chordItems = useMemo(() => {
    const items: Array<{ chord: string; chunkIndex: number }> = [];
    if (!showChords) return items;
    chunks.forEach((c, idx) => {
      if (c.chord) {
        items.push({ chord: c.chord, chunkIndex: idx });
      }
    });
    return items;
  }, [chunks, showChords]);

  const chordOrderByChunkIndex = useMemo(() => {
    const map = new Map<number, number>();
    chordItems.forEach((item, orderIdx) => {
      map.set(item.chunkIndex, orderIdx);
    });
    return map;
  }, [chordItems]);

  const combinedText = useMemo(
    () => chunks.map((c) => c.text || '').join(''),
    [chunks],
  );
  const isWhitespaceOnly = combinedText.length > 0 && combinedText.trim().length === 0;
  const needsStrut = combinedText.length === 0 || isWhitespaceOnly;

  const measureAndAlign = useCallback(() => {
    if (chordItems.length === 0) {
      setMargins((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const textEl = textSpanRef.current;
    const chordRowEl = chordRowRef.current;
    if (!textEl || !chordRowEl) return;
    if (textEl.offsetWidth === 0 && combinedText.length > 0) return;

    const chordEls = chordRowEl.querySelectorAll<HTMLSpanElement>(':scope > [data-chord-item]');
    const placerEls = textEl.querySelectorAll<HTMLSpanElement>(':scope > [data-chord-placer]');

    let r = 0;
    const nextMargins: number[] = [];
    for (let k = 0; k < chordItems.length; k++) {
      const placerEl = placerEls[k];
      const chordEl = chordEls[k];
      if (!placerEl || !chordEl) {
        nextMargins.push(0);
        continue;
      }
      const targetLeft = placerEl.offsetLeft;
      const marginLeft = targetLeft > r ? targetLeft - r : 0;
      nextMargins.push(marginLeft);
      r += marginLeft + chordEl.offsetWidth;
    }

    setMargins((prev) => {
      if (
        prev.length === nextMargins.length &&
        prev.every((val, idx) => Math.abs(val - nextMargins[idx]) < 0.25)
      ) {
        return prev;
      }
      return nextMargins;
    });
  }, [chordItems.length, combinedText]);

  useLayoutEffect(() => {
    measureAndAlign();
  }, [
    measureAndAlign,
    chunks,
    showChords,
    isLastInLine,
    computedScale,
    lyricsFontSize,
    chordsFontSize,
    fontFamily,
    lyricsItalic,
    chordsItalic,
    fontReadyTick,
  ]);

  useEffect(() => {
    if (chordItems.length === 0 || typeof ResizeObserver === 'undefined') return;
    const textEl = textSpanRef.current;
    const chordRowEl = chordRowRef.current;
    if (!textEl || !chordRowEl) return;
    const observer = new ResizeObserver(() => {
      measureAndAlign();
    });
    observer.observe(textEl);
    observer.observe(chordRowEl);
    return () => observer.disconnect();
  }, [measureAndAlign, chordItems.length]);

  useEffect(() => {
    if (chordItems.length === 0 || typeof document === 'undefined' || !document.fonts?.ready) {
      return;
    }
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (!cancelled) setFontReadyTick((t) => t + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [chordItems.length, fontFamily]);

  return (
    <div className="inline-flex flex-col shrink-0 items-start">
      {chordItems.length > 0 && (
        <div
          ref={chordRowRef}
          className="flex items-baseline justify-start whitespace-nowrap leading-none"
        >
          {chordItems.map((item, k) => {
            const isVeryLastChord = isLastInLine && k === chordItems.length - 1;
            return (
              <span
                key={k}
                data-chord-item={k}
                className={`font-bold leading-none song-chord select-text inline-block whitespace-nowrap ${
                  isVeryLastChord ? 'pr-0' : 'pr-1.5'
                }`}
                style={{
                  color: 'var(--chords-color)',
                  fontSize: 'calc(var(--song-scale, 1) * var(--chords-size))',
                  fontStyle: 'var(--chords-font-style)',
                  lineHeight: 1,
                  minHeight: 'calc(var(--song-scale, 1) * var(--chords-size))',
                  marginLeft: margins[k] ? `${margins[k]}px` : undefined,
                }}
              >
                {item.chord}
              </span>
            );
          })}
        </div>
      )}
      <div
        className="select-text leading-none song-lyric whitespace-pre"
        style={{
          fontStyle: 'var(--lyrics-font-style)',
          minHeight: 'calc(var(--song-scale, 1) * var(--lyrics-size))',
          lineHeight: 1,
        }}
      >
        <span ref={textSpanRef} className="relative inline-block whitespace-pre">
          {chunks.map((c, idx) => {
            const chordOrderIdx = chordOrderByChunkIndex.get(idx);
            const segText = isWhitespaceOnly
              ? (c.text || '').replace(/ /g, '\u00A0')
              : c.text || '';
            return (
              <React.Fragment key={idx}>
                {chordOrderIdx !== undefined && (
                  <span
                    data-chord-placer={chordOrderIdx}
                    className="inline-block overflow-hidden align-baseline select-none"
                    style={{ width: 0, height: 0 }}
                    aria-hidden="true"
                  />
                )}
                {segText}
              </React.Fragment>
            );
          })}
          {needsStrut && (
            <span
              className="invisible select-none inline-block overflow-hidden"
              style={{ width: 0, height: 0 }}
              aria-hidden="true"
            >
              Ág
            </span>
          )}
        </span>
      </div>
    </div>
  );
});

interface SongDisplayProps {
  key?: React.Key;
  song: Song;
  index: number;
  docPageIndex?: number;
  settings: PrintSettings;
  isDebugMode?: boolean;
}

export const SongDisplay = memo(function SongDisplay({
  song,
  index,
  docPageIndex,
  settings,
  isDebugMode = false,
}: SongDisplayProps) {
  const {
    title,
    inlineSuffix,
    hasSubtitle,
  } = getSongHeadingParts(song, 'Unknown Title');
  const text = song.text || song.content || song.lyrics || '';

  const [highlightedSectionIndex, setHighlightedSectionIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleRefClick = useCallback((targetIndex: number) => {
    setHighlightedSectionIndex(targetIndex);

    const element = containerRef.current?.querySelector(`[data-section-index="${targetIndex}"]`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    setTimeout(() => {
      setHighlightedSectionIndex(null);
    }, 2000);
  }, []);

  const sections = useMemo(() => parseSongContent(text), [text]);

  // Hook handles vertical height calculation, line/chord/buffer summing, upscale for short songs,
  // min readability constraint, & smart column balancing with orphan prevention
  const {
    scale: computedScale,
    chosenLyricsFontSize,
    columnPlan,
    availColH,
  } = useSmartFit({
    sections,
    settings,
    hasTitle: Boolean(title),
    hasArtist: hasSubtitle,
    containerRef,
  });

  const debugStats = useMemo(() => {
    if (!isDebugMode) return null;
    const rawLines = text ? text.split('\n') : [];
    const nonEmpty = rawLines.filter((l) => l.trim().length > 0).length;
    return {
      totalLines: nonEmpty,
      rawLines: rawLines.length,
      chosenSize: chosenLyricsFontSize,
      scale: computedScale,
    };
  }, [isDebugMode, text, chosenLyricsFontSize, computedScale]);

  const colCount = useMemo(() => {
    return getOptimalColumnCount(sections, settings);
  }, [sections, settings]);

  const columns = useMemo(() => {
    return partitionSectionsIntoColumns(sections, columnPlan, colCount);
  }, [sections, columnPlan, colCount]);

  const sectionFillingPlan = useMemo(() => {
    return computeSmartSectionFilling(columns, settings, availColH, computedScale);
  }, [columns, settings, availColH, computedScale]);

  const hasAnyMarkers = useMemo(() => {
    return sections.some((s) => Boolean(s.marker && s.marker.trim()));
  }, [sections]);

  const markerColWidth = useMemo(() => {
    if (!hasAnyMarkers) return '0em';
    let maxLen = 0;
    for (const s of sections) {
      if (s.marker) {
        const cleanMarker = s.marker.replace(/^\[(.*)\]$/, '$1').trim();
        maxLen = Math.max(maxLen, cleanMarker.length);
      }
    }
    if (maxLen <= 2) return '1.85em';
    if (maxLen <= 4) return '2.2em';
    return `${Math.max(2.2, maxLen * 0.6 + 0.4)}em`;
  }, [sections, hasAnyMarkers]);

  const defaultLineCol = '#a1a1aa';
  const defaultRefrainLineCol = '#2563eb';

  const lineMargin = useMemo(() => {
    return computeSmartFitLineMargin(
      sections,
      settings,
      Boolean(title),
      hasSubtitle,
      computedScale,
    );
  }, [sections, settings, computedScale, title, hasSubtitle]);

  const dynamicStyles = {
    '--title-color': settings.titleColor,
    '--artist-color': settings.artistColor,
    '--lyrics-color': settings.lyricsColor,
    '--chords-color': settings.chordsColor,
    '--marker-color': settings.markerColor,
    '--section-line-color': settings.sectionLineColor || defaultLineCol,
    '--refrain-line-color':
      settings.refrainLineColor || settings.chordsColor || defaultRefrainLineCol,
    '--songbook-font-family': getFontFamilyStack(settings.fontFamily),
    '--title-size': `${settings.titleFontSize}px`,
    '--artist-size': `${settings.artistFontSize}px`,
    '--lyrics-size': `${settings.lyricsFontSize}px`,
    '--chords-size': `${settings.chordsFontSize}px`,
    '--lyrics-font-style': settings.lyricsItalic ? 'italic' : 'normal',
    '--chords-font-style': settings.chordsItalic ? 'italic' : 'normal',
    '--song-scale': computedScale.toString(),
    '--marker-width': markerColWidth,
    '--line-margin': `${lineMargin}px`,
    '--section-padding-left': '0.20rem',
    '--section-separator-color':
      settings.sectionSeparatorColor || settings.separatorLineColor || '#e4e4e7',
    fontFamily: 'var(--songbook-font-family)',
  } as React.CSSProperties;

  const renderSongLine = useCallback(
    (lineData: ParsedLine, i: number, firstNonEmptyIndex: number, secMarker: string) => {
      if (lineData.isEmpty) return <div key={i} className="h-3"></div>;

      const isFirstNonEmpty = i === firstNonEmptyIndex;
      const { chunks, hasChords } = lineData;
      const isRep = lineData.isRepetitionLine;
      const isChordsOnly =
        isRep ||
        !chunks ||
        !chunks.some((c: any) => c.text && c.text.trim().length > 0 && !c.isSectionRef);

      const lineStyle = {
        gridTemplateColumns: hasAnyMarkers ? 'var(--marker-width) 1fr' : '1fr',
        fontSize: 'calc(var(--song-scale, 1) * var(--lyrics-size))',
        minHeight: isRep
          ? 'calc(var(--song-scale, 1) * (var(--chords-size) + 4px))'
          : hasChords && settings.showChords
            ? 'calc(var(--song-scale, 1) * (var(--chords-size) + var(--lyrics-size) + 4px))'
            : 'calc(var(--song-scale, 1) * (var(--lyrics-size) + 4px))',
      } as React.CSSProperties;

      const wordGroups = isRep ? null : groupWordChordChunks(chunks);

      return (
        <div
          key={i}
          className={`relative song-line grid items-end ${isChordsOnly ? 'mb-0' : 'mb-[var(--line-margin)]'}`}
          style={lineStyle}
        >
          <div className="flex items-baseline justify-end pr-1">
            {isFirstNonEmpty && secMarker && (
              <>
                <div className="leading-none song-marker select-none">
                  {secMarker.replace(/^\[(.*)\]$/, '$1')}
                </div>
                <div className="leading-none song-lyric w-0 overflow-hidden opacity-0 select-none">
                  X
                </div>
              </>
            )}
          </div>

          <div
            className={`flex flex-wrap ${isRep ? 'items-baseline gap-x-2 py-0.5' : 'items-end'}`}
          >
            {isRep
              ? chunks.map((chunk, j) => {
                  const isSectionRef = chunk.isSectionRef;
                  const hasChord = Boolean(chunk.chord && settings.showChords);
                  const isLast = j === chunks.length - 1;
                  const hasText = Boolean(chunk.text && chunk.text.trim());
                  const shouldRenderLyric = hasText;
                  const hasActualText = Boolean(chunk.text && chunk.text.length > 0);
                  const isWhitespaceOnly = hasActualText && chunk.text.trim().length === 0;

                  return (
                    <div key={j} className="contents">
                      {hasChord && (
                        <div
                          className={`font-bold leading-none song-chord select-text ${isLast ? 'pr-0' : 'pr-1.5'}`}
                          style={{
                            color: 'var(--chords-color)',
                            fontSize: 'calc(var(--song-scale, 1) * var(--chords-size))',
                            fontStyle: 'var(--chords-font-style)',
                            lineHeight: 1,
                          }}
                        >
                          {chunk.chord}
                        </div>
                      )}
                      {shouldRenderLyric && (
                        <div
                          className={`select-text ${isSectionRef ? 'song-marker font-semibold' : 'leading-none song-lyric font-semibold'}`}
                          style={{
                            color: isSectionRef ? 'var(--marker-color)' : undefined,
                            fontStyle: 'normal',
                            lineHeight: 1,
                          }}
                        >
                          {isSectionRef ? (
                            <span
                              className={`inline-block px-1 rounded-sm transition-all duration-300 ${chunk.targetSectionIndex !== undefined ? 'cursor-pointer hover:bg-blue-100 text-blue-600 font-bold' : 'opacity-80'}`}
                              onClick={(e) => {
                                if (chunk.targetSectionIndex !== undefined) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleRefClick(chunk.targetSectionIndex);
                                }
                              }}
                              title={
                                chunk.targetSectionIndex !== undefined
                                  ? `Jump to section ${chunk.text.replace(/^\[(.*)\]$/, '$1')}`
                                  : undefined
                              }
                            >
                              {`[${chunk.text.replace(/^\[(.*)\]$/, '$1').trim()}]`}
                            </span>
                          ) : hasActualText && !isWhitespaceOnly ? (
                            chunk.text
                          ) : (
                            chunk.text.replace(/ /g, '\u00A0')
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              : wordGroups!.map((group, gIdx) => {
                  const isLastGroup = gIdx === wordGroups!.length - 1;
                  if (group.chunks.length > 1) {
                    return (
                      <WordChordGroupView
                        key={gIdx}
                        chunks={group.chunks}
                        isLastInLine={isLastGroup}
                        showChords={settings.showChords}
                        computedScale={computedScale}
                        lyricsFontSize={settings.lyricsFontSize}
                        chordsFontSize={settings.chordsFontSize}
                        fontFamily={settings.fontFamily}
                        lyricsItalic={settings.lyricsItalic}
                        chordsItalic={settings.chordsItalic}
                      />
                    );
                  }

                  const chunk = group.chunks[0];
                  const isSectionRef = chunk.isSectionRef;
                  const hasChord = Boolean(chunk.chord && settings.showChords);
                  const hasText = Boolean(chunk.text);
                  // In chorded lines, if a chunk has a chord, it MUST have a lyric slot so the chord aligns on the top track
                  const shouldRenderLyric = hasText || hasChord || isSectionRef;

                  const hasActualText = Boolean(chunk.text && chunk.text.length > 0);
                  const isWhitespaceOnly = hasActualText && chunk.text.trim().length === 0;

                  return (
                    <div
                      key={gIdx}
                      className={`inline-flex flex-col ${hasChord || isSectionRef ? 'shrink-0' : 'min-w-0 max-w-full'}`}
                    >
                      {hasChord && (
                        <div
                          className={`font-bold leading-none song-chord select-text mb-0 ${isLastGroup ? 'pr-0' : 'pr-1.5'}`}
                          style={{
                            color: 'var(--chords-color)',
                            fontSize: 'calc(var(--song-scale, 1) * var(--chords-size))',
                            fontStyle: 'var(--chords-font-style)',
                            lineHeight: 1,
                            minHeight: 'calc(var(--song-scale, 1) * var(--chords-size))',
                          }}
                        >
                          {chunk.chord}
                        </div>
                      )}
                      {shouldRenderLyric && (
                        <div
                          className={`select-text ${isSectionRef ? 'song-marker font-semibold' : 'leading-none song-lyric'}`}
                          style={{
                            color: isSectionRef ? 'var(--marker-color)' : undefined,
                            fontStyle: !isSectionRef ? 'var(--lyrics-font-style)' : 'normal',
                            minHeight: 'calc(var(--song-scale, 1) * var(--lyrics-size))',
                            lineHeight: 1,
                          }}
                        >
                          {isSectionRef ? (
                            <span
                              className={`inline-block px-1 rounded-sm transition-all duration-300 ${chunk.targetSectionIndex !== undefined ? 'cursor-pointer hover:bg-blue-100 text-blue-600 font-bold' : 'opacity-80'}`}
                              onClick={(e) => {
                                if (chunk.targetSectionIndex !== undefined) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleRefClick(chunk.targetSectionIndex);
                                }
                              }}
                              title={
                                chunk.targetSectionIndex !== undefined
                                  ? `Jump to section ${chunk.text.replace(/^\[(.*)\]$/, '$1')}`
                                  : undefined
                              }
                            >
                              {`[${chunk.text.replace(/^\[(.*)\]$/, '$1').trim()}]`}
                            </span>
                          ) : hasActualText && !isWhitespaceOnly ? (
                            chunk.text
                          ) : isWhitespaceOnly ? (
                            <>
                              {chunk.text.replace(/ /g, '\u00A0')}
                              <span
                                className="invisible select-none inline-block overflow-hidden"
                                style={{ width: 0, height: 0 }}
                                aria-hidden="true"
                              >
                                Ág
                              </span>
                            </>
                          ) : (
                            // Empty lyric under chord (e.g. chord at the end of a line) with strut for exact baseline/line-height in Firefox
                            <span
                              className="invisible select-none inline-block overflow-hidden"
                              style={{ width: 0, height: 0 }}
                              aria-hidden="true"
                            >
                              Ág
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
          </div>
        </div>
      );
    },
    [settings, computedScale, hasAnyMarkers, markerColWidth, lineMargin],
  );

  // Determine physical page index in document to accurately position outer page numbers on facing pages
  const effectiveDocPageIndex =
    docPageIndex !== undefined
      ? docPageIndex
      : (settings.showFrontCover !== false ? 1 : 0) +
        (settings.showTableOfContents !== false ? 1 : 0) +
        index;
  // Page 1 (index 0, odd / recto) is Right; Page 2 (index 1, even / verso) is Left; Page 3 is Right
  const isRightSpread = effectiveDocPageIndex % 2 === 0;
  const isOuterRight = settings.bookMode ? isRightSpread : true;

  const badgePositionClass =
    settings.pageNumberPosition === 'left'
      ? 'left-0 print:!left-0 print:!right-auto'
      : settings.pageNumberPosition === 'right'
        ? 'right-0 print:!right-0 print:!left-auto'
        : isOuterRight
          ? 'right-0 print:!right-0 print:!left-auto'
          : 'left-0 print:!left-0 print:!right-auto';

  return (
    <div
      ref={containerRef}
      style={dynamicStyles}
      className="relative flex-1 flex flex-col h-full song-display-root"
    >
      {/* Page / Song Number Badge on top */}
      {settings.pageNumberPosition !== 'none' && (
        <div
          className={`song-page-number-badge absolute top-0 ${badgePositionClass} bg-zinc-800 text-white font-bold rounded-[5px] flex items-center justify-center select-none z-10 print:border print:border-black`}
          style={{ width: '26px', height: '26px', fontSize: '12px' }}
        >
          {/* Solid SVG background ensuring the dark badge is 100% rendered on generated PDFs even if browser strips CSS background-color */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none rounded-[5px]"
            viewBox="0 0 26 26"
            aria-hidden="true"
          >
            <rect width="26" height="26" rx="5" fill="#27272a" />
          </svg>
          <span className="relative z-10 text-white font-bold text-xs leading-none select-none">
            {index + 1}
          </span>
        </div>
      )}

      {isDebugMode && debugStats && (
        <div
          className="absolute bottom-0 right-0 bg-amber-500/10 text-amber-700 border border-amber-500/30 rounded px-2 py-0.5 text-[11px] font-mono select-none print:hidden flex items-center gap-1.5 z-10"
          title={`Total Lines: ${debugStats.totalLines} (raw: ${debugStats.rawLines}), Font: ${debugStats.chosenSize}px (Scale: ${debugStats.scale}x)`}
        >
          <span className="font-bold">{debugStats.totalLines} lines</span>
          <span className="text-amber-400">•</span>
          <span className="font-bold">{debugStats.chosenSize}px</span>
          <span className="text-[10px] opacity-75">({debugStats.scale}×)</span>
        </div>
      )}

      <div className="text-center mb-5 sm:mb-6 px-8 shrink-0 song-title-block">
        <h2
          className="font-bold leading-tight song-title-text"
          style={{ color: 'var(--title-color)', fontSize: 'var(--title-size)' }}
        >
          {title}
          {inlineSuffix && (
            <span
              className="font-bold song-artist-text"
              style={{ color: 'var(--artist-color)', fontSize: 'var(--artist-size)' }}
            >
              {inlineSuffix}
            </span>
          )}
        </h2>
      </div>

      <div
        className="whitespace-pre-wrap flex-1 min-h-0 flex song-columns-container"
        style={{
          fontFamily: 'var(--songbook-font-family)',
          gap: colCount > 1 ? '1.5rem' : '0',
        }}
      >
        {columns.map((col, colIdx) => {
          const colFill = sectionFillingPlan?.columns?.[colIdx];
          const colLineMargin = colFill?.lineMargin ?? lineMargin;
          const colSectionGap =
            colFill?.sectionGap ??
            Math.max(12, Math.round(Number(settings.lyricsFontSize || 12) * computedScale));

          return (
            <div
              key={colIdx}
              className="flex-1 min-w-0 flex flex-col song-column"
              style={
                {
                  '--line-margin': `${colLineMargin}px`,
                } as React.CSSProperties
              }
            >
              {col.columnSections.map((sec, sIdxInCol) => {
                const globalSecIndex = col.startIndex + sIdxInCol;
                const isFirstInColumn = sIdxInCol === 0;
                const plan = columnPlan?.sections?.[globalSecIndex];
                const firstNonEmptyIndex = sec.parsedLines.findIndex((l) => !l.isEmpty);

                const orphanProtection = plan?.orphanProtection;
                const hasOrphanGuards = Boolean(
                  orphanProtection &&
                  orphanProtection.hasHeadGroup &&
                  orphanProtection.hasTailGroup &&
                  orphanProtection.tailGroupStartIndex > 0,
                );

                const headLines: { line: ParsedLine; index: number }[] = [];
                const middleLines: { line: ParsedLine; index: number }[] = [];
                const tailLines: { line: ParsedLine; index: number }[] = [];

                if (hasOrphanGuards && orphanProtection) {
                  const nonEmptyIndices = sec.parsedLines
                    .map((l, idx) => ({ isEmpty: l.isEmpty, idx }))
                    .filter((l) => !l.isEmpty);

                  const headEndIdx = nonEmptyIndices.length >= 2 ? nonEmptyIndices[1].idx : 0;
                  const tailStartIdx = orphanProtection.tailGroupStartIndex;

                  if (headEndIdx < tailStartIdx) {
                    sec.parsedLines.forEach((line, idx) => {
                      if (idx <= headEndIdx) {
                        headLines.push({ line, index: idx });
                      } else if (idx < tailStartIdx) {
                        middleLines.push({ line, index: idx });
                      } else {
                        tailLines.push({ line, index: idx });
                      }
                    });
                  }
                }

                const showSectionLines = settings.showSectionLines !== false;
                const currentLineColor = sec.isRefrain
                  ? settings.refrainLineColor || settings.chordsColor || defaultRefrainLineCol
                  : settings.sectionLineColor || defaultLineCol;

                return (
                  <div
                    key={`col-${colIdx}-sec-${sIdxInCol}-${globalSecIndex}`}
                    className="song-section-block"
                  >
                    {!isFirstInColumn && (
                      <div
                        className="song-section-gap w-full select-none pointer-events-none"
                        style={{ height: `${colSectionGap}px` }}
                      />
                    )}
                    <div
                      className={`relative mb-1.5 sm:mb-2 song-section ${showSectionLines ? 'song-section-with-line' : ''} ${showSectionLines && sec.isRefrain ? 'song-section-refrain' : ''} transition-all duration-500 ${highlightedSectionIndex === globalSecIndex ? 'ring-2 ring-blue-500 ring-offset-2 ring-opacity-100 bg-blue-500/10 rounded-sm' : ''}`}
                      data-section-index={globalSecIndex}
                      style={{
                        ...(showSectionLines
                          ? {
                              borderLeft: `0.22em solid ${currentLineColor}`,
                              paddingLeft: 'var(--section-padding-left)',
                              WebkitBoxDecorationBreak: 'clone' as any,
                              boxDecorationBreak: 'clone' as any,
                            }
                          : {}),
                      }}
                    >
                      {sec.marker && firstNonEmptyIndex === -1 && (
                        <div
                          className="relative song-line grid items-end mb-[5px]"
                          style={{
                            gridTemplateColumns: hasAnyMarkers ? `${markerColWidth} 1fr` : '1fr',
                            fontSize: 'calc(var(--song-scale, 1) * var(--lyrics-size))',
                            minHeight: 'calc(var(--song-scale, 1) * (var(--lyrics-size) + 4px))',
                          }}
                        >
                          <div className="flex items-baseline justify-end pr-1">
                            <div className="leading-none song-marker select-none">
                              {sec.marker.replace(/^\[(.*)\]$/, '$1')}
                            </div>
                            {/* Typographic strut to align baseline perfectly with lyrics */}
                            <div className="leading-none song-lyric w-0 overflow-hidden opacity-0 select-none">
                              X
                            </div>
                          </div>
                          <div />
                        </div>
                      )}

                      {hasOrphanGuards && headLines.length > 0 && tailLines.length > 0 ? (
                        <>
                          <div className="song-orphan-guard-head">
                            {headLines.map(({ line, index }) =>
                              renderSongLine(line, index, firstNonEmptyIndex, sec.marker),
                            )}
                          </div>
                          {middleLines.map(({ line, index }) =>
                            renderSongLine(line, index, firstNonEmptyIndex, sec.marker),
                          )}
                          <div className="song-orphan-guard-tail">
                            {tailLines.map(({ line, index }) =>
                              renderSongLine(line, index, firstNonEmptyIndex, sec.marker),
                            )}
                          </div>
                        </>
                      ) : (
                        sec.parsedLines.map((lineData, i) =>
                          renderSongLine(lineData, i, firstNonEmptyIndex, sec.marker),
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
});
