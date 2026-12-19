/**
 * Layout engine for song rendering: smart-fit scale search, column balancing
 * and filling, and the fit-debug snapshot used by the debug HUD. Pure
 * functions shared by the on-screen preview (SongDisplay/SongbookPreview) and
 * the background PDF worker so both produce identical layouts.
 */
import type {
  Song,
  PrintSettings,
  SongFitDebugInfo,
  ColumnBalancePlan,
  PageFormat,
  PagesPerSheet,
  ImpositionMode,
} from '../types';
import { getPageMargins, getLogicalPageMetrics, MM_TO_PX } from './pageGeometry';
import {
  type SongSection,
  type ParsedLine,
  type ChordChunk,
  AVG_CHAR_WIDTH_FACTOR,
  BALANCE_CHAR_WIDTH_FACTOR,
  MIN_SCALE_FLOOR,
  MIN_READABLE_LYRICS_FONT_SIZE,
  MIN_READABLE_CHORDS_FONT_SIZE,
  markerBracketsRegex,
  wrappedMarkerRegex,
} from './layoutConstants';
import { parseSongContent, getLyricsTextLength } from './songParser';

export { MIN_READABLE_LYRICS_FONT_SIZE, MIN_READABLE_CHORDS_FONT_SIZE } from './layoutConstants';
/**
 * Internal helper to calculate the estimated height of a single song line.
 * All width aggregates (textLen / chordsWidth / renderedWidth) are precomputed
 * at parse time, so this stays arithmetic-only even inside binary-search loops.
 */
function estimateLineHeight(
  lineData: ParsedLine,
  s: number,
  lSize: number,
  cSize: number,
  charsPerCol: number,
  showChords: boolean,
): number {
  if (lineData.isEmpty) {
    return Math.max(10, Math.round(12 * Math.min(1.4, s)));
  }

  const isRep = lineData.isRepetitionLine === true || isChunksOnlyChords(lineData.chunks);
  const hasChords = lineData.hasChords && showChords;
  const visualLines = estimateVisualLineCount(lineData, charsPerCol, showChords);

  if (isRep) return Math.round((cSize + 4) * 1.05) * visualLines;
  if (hasChords) return Math.round((cSize + lSize + 4) * 1.05 + 5) * visualLines;
  return Math.round((lSize + 4) * 1.05 + 5) * visualLines;
}

/** True when a line's chunks carry no actual lyric text (chords/section refs only). */
function isChunksOnlyChords(chunks: ChordChunk[] | undefined): boolean {
  return !chunks || !chunks.some((c) => c.text && c.text.trim().length > 0 && !c.isSectionRef);
}

/** Estimates rows from per-line width aggregates precomputed during parsing. */
function estimateVisualLineCount(
  lineData: ParsedLine,
  charsPerCol: number,
  showChords: boolean,
): number {
  const { textLen, chordsWidth, renderedWidth } = lineData;
  const effectiveChordsLen = showChords ? chordsWidth : 0;
  const width = Math.max(renderedWidth, textLen, effectiveChordsLen);
  return Math.max(1, Math.ceil(width / charsPerCol));
}

export function getOptimalColumnCount(
  sections: SongSection[],
  settings: {
    pageFormat?: PageFormat;
    orientation?: 'portrait' | 'landscape';
    pagesPerSheet?: PagesPerSheet;
    impositionMode?: ImpositionMode;
    sheetGapMm?: number;
    showCropMarks?: boolean;
    showRegistrationMarks?: boolean;
    cropMarkMarginMm?: number;
  },
): number {
  const isLandscape =
    settings.pageFormat || settings.pagesPerSheet
      ? getLogicalPageMetrics(settings).logicalOrientation === 'landscape'
      : settings.orientation === 'landscape';
  const baseCols = 2;

  let maxLineLen = 0;
  let totalLineLen = 0;
  let nonEmptyLineCount = 0;
  for (const s of sections) {
    if (s.parsedLines) {
      for (const pl of s.parsedLines) {
        if (pl.raw && !pl.isEmpty) {
          // Measure visible lyric text, not chord markup such as [C] or {G}.
          const visibleLength = getLyricsTextLength(pl);
          maxLineLen = Math.max(maxLineLen, visibleLength);
          totalLineLen += visibleLength;
          nonEmptyLineCount++;
        }
      }
    }
    if (s.marker) {
      maxLineLen = Math.max(maxLineLen, s.marker.length);
    }
  }

  const averageLineLen = nonEmptyLineCount > 0 ? totalLineLen / nonEmptyLineCount : 0;

  // We keep 2 columns as the default, but for dense landscape songs with
  // moderate line lengths it is better to let the content spread into 3 columns.
  const canUseThreeColumns =
    isLandscape && nonEmptyLineCount >= 45 && averageLineLen <= 32 && maxLineLen <= 66;

  if (maxLineLen > 66) {
    return 2;
  }
  return canUseThreeColumns ? 3 : baseCols;
}

/**
 * Fast, analytical, O(1) font size scaling calculation for songs.
 * Computes the optimal scale ratio directly from layout geometry and song metrics,
 * calculating vertical height of sections including chords and empty line buffers.
 * Specifically ensures songs with fewer lines are rendered with a larger font size to fill the page,
 * while enforcing a strict minimum font size constraint to maintain readability.
 */
export function computeSmartFitScale(
  sections: SongSection[],
  settings: {
    pageFormat?: PageFormat;
    orientation?: 'portrait' | 'landscape';
    pagesPerSheet?: PagesPerSheet;
    impositionMode?: ImpositionMode;
    sheetGapMm?: number;
    showCropMarks?: boolean;
    showRegistrationMarks?: boolean;
    cropMarkMarginMm?: number;
    columns?: number;
    titleFontSize?: number;
    artistFontSize?: number;
    lyricsFontSize?: number;
    chordsFontSize?: number;
    showChords?: boolean;
    smartFit?: boolean;
    pageMargin?: number;
    pageMarginTopBottom?: number;
    pageMarginLeftRight?: number;
    pageMarginTop?: number;
    pageMarginBottom?: number;
    pageMarginLeft?: number;
    pageMarginRight?: number;
    pageMarginInner?: number;
    pageMarginOuter?: number;
    bookMode?: boolean;
    maxFontSizePx?: number;
    maxLineHeight?: number;
    sectionMarginCap?: number;
    showSectionLines?: boolean;
  },
  hasTitle: boolean = true,
  hasArtist: boolean = false,
): number {
  if (!sections?.length) return 1.0;

  const metrics = getLogicalPageMetrics(settings);
  const totalPxWidth = metrics.logicalWidthPx;
  const totalPxHeight = metrics.logicalHeightPx;

  const margins = getPageMargins(settings);
  const paddingY = (margins.top + margins.bottom) * MM_TO_PX;
  const paddingX = (margins.left + margins.right) * MM_TO_PX;

  const usableW = Math.max(200, totalPxWidth - paddingX);
  const usableH = Math.max(200, totalPxHeight - paddingY);

  const baseLyricsSize = Number(settings.lyricsFontSize) || 12;
  const baseChordsSize = Number(settings.chordsFontSize) || 12;

  const titleSize = Number(settings.titleFontSize) || 16;
  const artistSize = Number(settings.artistFontSize) || 16;
  const titleBlockH =
    Math.max(hasTitle ? titleSize * 1.25 : 0, hasArtist ? artistSize * 1.25 : 0) + 22;
  const availColH = Math.max(100, usableH - titleBlockH);

  const colCount = getOptimalColumnCount(sections, settings);
  const colGap = colCount > 1 ? 24 : 0;
  const colWidth = (usableW - colGap * (colCount - 1)) / colCount;

  const hasMarkers = sections.some((s) => !!s.marker?.trim());
  let maxMarkerLen = 0;
  if (hasMarkers) {
    sections.forEach((s) => {
      if (s.marker)
        maxMarkerLen = Math.max(maxMarkerLen, s.marker.replace(markerBracketsRegex, '').trim().length);
    });
  }

  const markerColEm =
    maxMarkerLen <= 2 ? 1.85 : maxMarkerLen <= 4 ? 2.2 : Math.max(2.2, maxMarkerLen * 0.6 + 0.4);
  const sectionLineIndentEm = settings.showSectionLines !== false ? 0.6 : 0;
  const effectiveColW = Math.max(
    80,
    colWidth - baseLyricsSize * ((hasMarkers ? markerColEm : 0) + sectionLineIndentEm),
  );
  const showChords = settings.showChords ?? true;

  // Measure the maximum rendered width in character units across all non-empty
  // lines. All per-line aggregates were precomputed at parse time, so this is a
  // single O(lines) pass with no regex or chunk re-scanning.
  let maxRenderedWidth = 0;
  for (const sec of sections) {
    for (const line of sec.parsedLines ?? []) {
      if (line.isEmpty) continue;
      const width = Math.max(
        line.renderedWidth,
        line.textLen,
        showChords && line.hasChords ? line.chordsWidth : 0,
      );
      if (width > maxRenderedWidth) maxRenderedWidth = width;
    }
  }

  const calcHeightAtScale = (s: number): { height: number; maxWrapLines: number } => {
    const lSize = baseLyricsSize * s;
    const cSize = baseChordsSize * s;
    const charsPerCol = Math.max(16, Math.floor(effectiveColW / (lSize * AVG_CHAR_WIDTH_FACTOR)));
    const sectionGap = Math.max(12, Math.round(baseLyricsSize * s * 1.0));

    let maxWrapLines = 1;
    const sectionRawHeights = sections.map((sec) => {
      let secH = 0;

      if (sec.marker && (!sec.parsedLines?.length || sec.parsedLines.every((l) => l.isEmpty))) {
        secH += Math.round(lSize + 6);
      }
      sec.parsedLines.forEach((line) => {
        if (!line.isEmpty) {
          const vLines = estimateVisualLineCount(line, charsPerCol, showChords);
          if (vLines > maxWrapLines) {
            maxWrapLines = vLines;
          }
        }
        secH += estimateLineHeight(line, s, lSize, cSize, charsPerCol, showChords);
      });
      return secH;
    });

    const cols = partitionSectionsIntoColumns(sections, undefined, colCount);
    let maxColH = 0;
    cols.forEach((col) => {
      let colH = 0;
      col.columnSections.forEach((sec, sIdxInCol) => {
        const globalIdx = col.startIndex + sIdxInCol;
        colH += sectionRawHeights[globalIdx];
        if (sIdxInCol < col.columnSections.length - 1) {
          colH += sectionGap;
        }
      });
      maxColH = Math.max(maxColH, colH);
    });

    return { height: maxColH, maxWrapLines };
  };

  const linesPerCol =
    sections.reduce((acc, sec) => acc + sec.parsedLines.filter((l) => !l.isEmpty).length, 0) /
    colCount;

  const minReadableSize = MIN_READABLE_LYRICS_FONT_SIZE;
  const minScale = Math.max(MIN_SCALE_FLOOR, minReadableSize / baseLyricsSize);

  // Maximum scale where long lines fit horizontally within the column without excessive wrapping
  const maxScaleWithoutWrap =
    maxRenderedWidth > 0
      ? effectiveColW / (maxRenderedWidth * baseLyricsSize * AVG_CHAR_WIDTH_FACTOR)
      : 3.5;

  const { height: baseHeight } = calcHeightAtScale(1.0);

  // 1. Check vertical overflow downscale
  let verticalScale = 1.0;
  if (baseHeight > availColH) {
    const targetUtil = 0.98;
    verticalScale = Math.max(minScale, Math.min(0.98, (availColH * targetUtil) / baseHeight));
  }

  // 2. Check horizontal long line wrapping downscale:
  // If long lines wrap at 1.0, scale down to fit them cleanly without splitting
  let horizontalFitScale = 1.0;
  if (maxScaleWithoutWrap < 1.0) {
    horizontalFitScale = Math.max(
      minScale,
      Math.min(1.0, Math.floor(maxScaleWithoutWrap * 100) / 100),
    );
  }

  // If the song needs downscaling either vertically or horizontally:
  if (verticalScale < 1.0 || horizontalFitScale < 1.0) {
    const downScale = Math.min(verticalScale, horizontalFitScale);
    return Math.round(Math.max(minScale, downScale) * 100) / 100;
  }

  if (!settings.smartFit) return 1.0;

  const maxPx = settings.maxFontSizePx || 16;
  const upscaleLimit = Math.max(1.0, Math.min(3.5, maxPx / baseLyricsSize));
  if (upscaleLimit <= 1.0) return 1.0;

  const targetMaxH = availColH * 0.98;
  const allowedWrapLines = linesPerCol <= 16 ? 2 : 1;
  let bestScale = 1.0,
    low = 1.0,
    high = upscaleLimit;

  for (let i = 0; i < 10; i++) {
    const mid = (low + high) / 2;
    const { height, maxWrapLines } = calcHeightAtScale(mid);
    if (height <= targetMaxH && maxWrapLines <= allowedWrapLines) {
      bestScale = mid;
      low = mid;
    } else {
      high = mid;
    }
  }

  return Math.round(bestScale * 100) / 100;
}

/**
 * Smart Column Balancing Algorithm
 *
 * Prevents lone lines / orphans at the top of a new column and lone lines / widows
 * at the bottom of a preceding column when songs are rendered in multi-column layouts.
 *
 * Key rules & features:
 * 1. Evaluates total visual height per section and per line at the active scale.
 * 2. Checks for clean inter-section break points between stanzas that balance column heights
 *    without breaking any stanza.
 * 3. When a long section must span across columns, enforces strict orphan & widow prevention:
 *    - Never allows a break that leaves only 1 lone line at the top of the next column.
 *    - Never allows a break that leaves only 1 lone line at the bottom of the previous column.
 *    - Groups the first 2 lines (+ marker) and the last 2 lines into atomic unbreakable sub-blocks
 *      (`break-inside: avoid`), ensuring at least 2 lines always carry over together.
 * 4. Stanzas with <= 3 lines are always kept intact (`avoidBreakInside: true`).
 */
export function computeSmartColumnBalance(
  sections: SongSection[],
  settings: {
    pageFormat?: PageFormat;
    orientation?: 'portrait' | 'landscape';
    pagesPerSheet?: PagesPerSheet;
    impositionMode?: ImpositionMode;
    sheetGapMm?: number;
    showCropMarks?: boolean;
    showRegistrationMarks?: boolean;
    cropMarkMarginMm?: number;
    columns?: number;
    titleFontSize?: number;
    artistFontSize?: number;
    lyricsFontSize?: number;
    chordsFontSize?: number;
    showChords?: boolean;
    pageMargin?: number;
    pageMarginTopBottom?: number;
    pageMarginLeftRight?: number;
    pageMarginTop?: number;
    pageMarginBottom?: number;
    pageMarginLeft?: number;
    pageMarginRight?: number;
    pageMarginInner?: number;
    pageMarginOuter?: number;
    bookMode?: boolean;
  },
  availColH: number,
  scale: number,
): ColumnBalancePlan {
  const colCount = getOptimalColumnCount(sections, settings);
  const showChords = settings.showChords ?? true;
  const lSize = (Number(settings.lyricsFontSize) || 12) * scale;
  const cSize = (Number(settings.chordsFontSize) || 12) * scale;

  const metrics = getLogicalPageMetrics(settings);
  const totalPxWidth = metrics.logicalWidthPx;
  const margins = getPageMargins(settings);
  const usableWidth = Math.max(200, totalPxWidth - (margins.left + margins.right) * MM_TO_PX);
  const colGap = colCount > 1 ? 24 : 0;
  const colWidth = (usableWidth - colGap * (colCount - 1)) / colCount;
  const maxMarkerLen = sections.reduce((max, section) => {
    const markerLength = section.marker?.replace(markerBracketsRegex, '').trim().length || 0;
    return Math.max(max, markerLength);
  }, 0);
  const markerColEm =
    maxMarkerLen <= 2 ? 1.85 : maxMarkerLen <= 4 ? 2.2 : Math.max(2.2, maxMarkerLen * 0.6 + 0.4);
  const effectiveColWidth = Math.max(80, colWidth - lSize * (maxMarkerLen > 0 ? markerColEm : 0.6));
  const charsPerCol = Math.max(16, Math.floor(effectiveColWidth / (lSize * BALANCE_CHAR_WIDTH_FACTOR)));

  const defaultPlan = (
    strategy: ColumnBalancePlan['strategy'] = 'single-column',
  ): ColumnBalancePlan => ({
    colCount: colCount > 1 ? colCount : 1,
    isMultiColumn: colCount > 1,
    cuts: [],
    orphanPrevented: true,
    strategy,
    sections: sections.map((sec, idx) => ({
      sectionIndex: idx,
      breakBeforeColumn: false,
      avoidBreakInside: sec.parsedLines.filter((l) => !l.isEmpty).length <= 3,
      orphanProtection: {
        hasHeadGroup: false,
        headGroupCount: 0,
        hasTailGroup: false,
        tailGroupStartIndex: -1,
      },
    })),
  });

  if (colCount <= 1 || !sections?.length) return defaultPlan();

  // 1. Calculate raw section heights (no trailing gap on the last section of a column)
  const baseSectionGap =
    typeof (settings as { sectionMargin?: number }).sectionMargin === 'number'
      ? (settings as { sectionMargin?: number }).sectionMargin!
      : Math.max(12, Math.round(lSize * 1.0));
  const sectionRawHeights = sections.map((sec) => {
    let secH = 0;
    if (sec.marker && (!sec.parsedLines?.length || sec.parsedLines.every((l) => l.isEmpty))) {
      secH += Math.round(lSize + 6);
    }
    sec.parsedLines.forEach((line) => {
      secH += estimateLineHeight(line, scale, lSize, cSize, charsPerCol, showChords);
    });
    return secH;
  });

  // 2. Greedy fill-left-first column partitioning:
  // Pack as many consecutive complete sections into the current (leftmost) column
  // as fit inside availColH before advancing to the next column.
  // Only add baseSectionGap BETWEEN sections (never after the last section in a column).
  const cuts: number[] = [];
  if (sections.length >= 2 && colCount >= 2) {
    let currentCol = 0;
    let colHeight = 0;
    let hasSectionInCol = false;

    for (let i = 0; i < sections.length; i++) {
      const secH = sectionRawHeights[i];
      const addedH = hasSectionInCol ? baseSectionGap + secH : secH;

      if (hasSectionInCol && currentCol < colCount - 1 && colHeight + addedH > availColH) {
        cuts.push(i);
        currentCol++;
        colHeight = secH;
        hasSectionInCol = true;
      } else {
        colHeight += addedH;
        hasSectionInCol = true;
      }
    }
  }

  const plan = defaultPlan('inter-section-clean');
  plan.cuts = cuts;
  cuts.forEach((cutIdx) => {
    if (cutIdx >= 1 && cutIdx < plan.sections.length) {
      plan.sections[cutIdx].breakBeforeColumn = true;
    }
  });

  plan.sections.forEach((s, idx) => {
    const secH = sectionRawHeights[idx];
    if (secH > availColH * 1.05) {
      // Very tall section that must span columns
      const nonEmpty = sections[idx].parsedLines
        .map((l, i) => ({ l, i }))
        .filter((x) => !x.l.isEmpty);
      if (nonEmpty.length >= 4) {
        s.avoidBreakInside = false;
        s.orphanProtection = {
          hasHeadGroup: true,
          headGroupCount: 2,
          hasTailGroup: true,
          tailGroupStartIndex: nonEmpty[nonEmpty.length - 2].i,
        };
      }
    } else {
      // Fits in column - keep intact
      s.avoidBreakInside = true;
    }
  });

  return plan;
}

export function partitionSectionsIntoColumns(
  sections: SongSection[],
  plan?: ColumnBalancePlan,
  colCount: number = 1,
): { columnSections: SongSection[]; startIndex: number }[] {
  if (!sections || sections.length === 0) return [];
  const count = Math.max(1, colCount);
  if (count <= 1) {
    return [{ columnSections: sections, startIndex: 0 }];
  }

  // A song without explicit section markers is parsed as one section. Split
  // that section across columns so a long unmarked song cannot overflow one
  // page column regardless of its selected column count.
  if (sections.length === 1 && sections[0].parsedLines.length > count) {
    const source = sections[0];
    const chunkSize = Math.ceil(source.parsedLines.length / count);
    const splitColumns: { columnSections: SongSection[]; startIndex: number }[] = [];
    for (let offset = 0; offset < source.parsedLines.length; offset += chunkSize) {
      const parsedLines = source.parsedLines.slice(offset, offset + chunkSize);
      splitColumns.push({
        columnSections: [
          {
            ...source,
            marker: offset === 0 ? source.marker : '',
            lines: parsedLines.map((line) => line.raw),
            parsedLines,
          },
        ],
        startIndex: 0,
      });
    }
    return splitColumns;
  }

  const cuts =
    plan?.cuts && (plan.cuts.length > 0 || plan.strategy === 'inter-section-clean')
      ? plan.cuts
      : (() => {
          const derived: number[] = [];
          plan?.sections?.forEach((s, idx) => {
            if (idx > 0 && s.breakBeforeColumn) {
              derived.push(idx);
            }
          });
          if (derived.length > 0) return derived;
          const perCol = Math.ceil(sections.length / count);
          const res: number[] = [];
          for (let c = 1; c < count; c++) {
            const idx = Math.min(sections.length - (count - c), c * perCol);
            if (idx > 0 && !res.includes(idx)) res.push(idx);
          }
          return res;
        })();

  const result: { columnSections: SongSection[]; startIndex: number }[] = [];
  let prev = 0;
  for (let i = 0; i < cuts.length; i++) {
    const cut = cuts[i];
    if (cut > prev && cut <= sections.length) {
      result.push({
        columnSections: sections.slice(prev, cut),
        startIndex: prev,
      });
      prev = cut;
    }
  }
  if (prev < sections.length) {
    result.push({
      columnSections: sections.slice(prev),
      startIndex: prev,
    });
  }

  return result.length > 0 ? result : [{ columnSections: sections, startIndex: 0 }];
}

export interface ColumnFillingInfo {
  columnIndex: number;
  sectionCount: number;
  lineCount: number;
  estimatedHeight: number;
  extraLineSpacing: number; // in px between lines of lyrics
  lineMargin: number; // total effective line margin in px for this column
  extraSectionGap: number; // in px added between sections
  sectionGap: number; // total effective section gap in px for this column
  extraWhitespacePerGap: number; // backward compatibility
  showDecorativeSpacer: boolean;
}

export interface SmartSectionFillingPlan {
  isSongShort: boolean;
  hasUnevenColumns: boolean;
  maxColHeight: number;
  minColHeight: number;
  targetColHeight: number;
  availColH: number;
  heightUtilization: number;
  baseSectionGap: number;
  columns: ColumnFillingInfo[];
}

/**
 * Smart Section Filling Algorithm

 * Keeps space between sections strictly capped at a clean, uniform value (preventing sections from drifting far apart),
 * completely removes dividers between sections, and allocates extra height to spacing between lines of lyrics.
 */
export function computeSmartSectionFilling(
  columns: { columnSections: SongSection[]; startIndex: number }[],
  settings: {
    pageFormat?: PageFormat;
    orientation?: 'portrait' | 'landscape';
    pagesPerSheet?: PagesPerSheet;
    impositionMode?: ImpositionMode;
    sheetGapMm?: number;
    showCropMarks?: boolean;
    showRegistrationMarks?: boolean;
    cropMarkMarginMm?: number;
    pageMargin?: number;
    pageMarginTopBottom?: number;
    pageMarginLeftRight?: number;
    pageMarginTop?: number;
    pageMarginBottom?: number;
    pageMarginLeft?: number;
    pageMarginRight?: number;
    pageMarginInner?: number;
    pageMarginOuter?: number;
    bookMode?: boolean;
    showSectionLines?: boolean;
    smartSectionFilling?: boolean;
    maxLineHeight?: number;
    sectionMarginCap?: number;
    maxFontSizePx?: number;
    lineHeight?: number;
    sectionMargin?: number;
    lyricsFontSize?: number;
    chordsFontSize?: number;
    showChords?: boolean;
  },
  availColH: number,
  scale: number,
): SmartSectionFillingPlan {
  const baseLyricsSize = (Number(settings.lyricsFontSize) || 12) * scale;
  const lHeightMult = settings.lineHeight ?? 1.3;
  const baseLineMargin = Math.max(3, Math.round(baseLyricsSize * (lHeightMult - 1) * 10) / 10);
  const baseSectionGap = settings.sectionMargin ?? Math.max(12, Math.round(baseLyricsSize * 1.0));

  if (!columns || columns.length === 0) {
    return {
      isSongShort: false,
      hasUnevenColumns: false,
      maxColHeight: 0,
      minColHeight: 0,
      targetColHeight: 0,
      availColH,
      heightUtilization: 0,
      baseSectionGap,
      columns: [],
    };
  }

  const isEnabled = settings.smartSectionFilling !== false;
  const baseChordsSize = (Number(settings.chordsFontSize) || 12) * scale;
  const showChords = settings.showChords ?? true;

  // Caps for smart auto-scaling
  const maxLineHeightMult =
    typeof settings.maxLineHeight === 'number' ? settings.maxLineHeight : 1.6;
  const sectionMarginCap =
    typeof settings.sectionMarginCap === 'number' ? settings.sectionMarginCap : 28;

  // Maximum allowed line margin derived from maxLineHeight cap
  const maxLineMargin = Math.max(
    baseLineMargin,
    Math.round(baseLyricsSize * (maxLineHeightMult - 1) * 10) / 10,
  );
  const maxExtraLine = Math.max(0, maxLineMargin - baseLineMargin);

  // Maximum allowed extra section gap derived from sectionMarginCap
  const maxExtraSectionGap = Math.max(0, sectionMarginCap - baseSectionGap);

  // Estimate column text capacity matching computeSmartFitScale so wrapped lines
  // are counted accurately before deciding whether extra spacing fits on the page.
  let charsPerCol = Infinity;
  if (settings.pageFormat || settings.orientation || settings.pagesPerSheet) {
    const metrics = getLogicalPageMetrics(settings);
    const margins = getPageMargins(settings);
    const paddingX = (margins.left + margins.right) * MM_TO_PX;
    const usableW = Math.max(200, metrics.logicalWidthPx - paddingX);
    const colGap = columns.length > 1 ? 24 : 0;
    const colWidth = (usableW - colGap * (columns.length - 1)) / Math.max(1, columns.length);

    let maxMarkerLen = 0;
    let hasMarkers = false;
    for (const col of columns) {
      for (const s of col.columnSections) {
        if (s.marker && s.marker.trim()) {
          hasMarkers = true;
          maxMarkerLen = Math.max(
            maxMarkerLen,
            s.marker.replace(markerBracketsRegex, '').trim().length,
          );
        }
      }
    }
    const markerColEm =
      maxMarkerLen <= 2 ? 1.85 : maxMarkerLen <= 4 ? 2.2 : Math.max(2.2, maxMarkerLen * 0.6 + 0.4);
    const sectionLineIndentEm = settings.showSectionLines !== false ? 0.6 : 0;
    const effectiveColW = Math.max(
      80,
      colWidth - (Number(settings.lyricsFontSize) || 12) * ((hasMarkers ? markerColEm : 0) + sectionLineIndentEm),
    );
    charsPerCol = Math.max(16, Math.floor(effectiveColW / (baseLyricsSize * AVG_CHAR_WIDTH_FACTOR)));
  }

  // Print Mode removes bottom margin from .song-section and relies solely on .song-section-gap
  // between non-last sections (zero margin under the last section in each column).
  const colLineCounts = columns.map((col) => {
    return col.columnSections.reduce((acc, sec) => {
      const nonEmpties = sec.parsedLines ? sec.parsedLines.filter((l) => !l.isEmpty).length : 0;
      return acc + (nonEmpties > 0 ? nonEmpties : 1);
    }, 0);
  });

  const colHeights = columns.map((col) => {
    let colH = 0;
    col.columnSections.forEach((sec, sIdx) => {
      let secH = 0;
      if (sec.marker && (!sec.parsedLines?.length || sec.parsedLines.every((l) => l.isEmpty))) {
        secH += Math.round(baseLyricsSize + 6);
      }
      sec.parsedLines.forEach((line) => {
        if (line.isEmpty) {
          secH += Math.max(10, Math.round(12 * Math.min(1.4, scale)));
        } else {
          const visualLines = Number.isFinite(charsPerCol)
            ? estimateVisualLineCount(line, charsPerCol, showChords)
            : 1;
          const isRep = line.isRepetitionLine === true || isChunksOnlyChords(line.chunks);
          if (isRep) {
            secH += Math.round((baseChordsSize + 4) * 1.05) * visualLines;
          } else if (line.hasChords && showChords) {
            secH += Math.round((baseChordsSize + 2 + baseLyricsSize + 2) * 1.05 + baseLineMargin) * visualLines;
          } else {
            secH += Math.round((baseLyricsSize + 2) * 1.05 + baseLineMargin) * visualLines;
          }
        }
      });
      colH += secH;
      if (sIdx < col.columnSections.length - 1) {
        colH += baseSectionGap;
      }
    });
    return colH;
  });

  const maxColH = Math.max(...colHeights, 1);
  const minColH = Math.min(...colHeights, 1);
  const heightUtilization = Math.round((maxColH / Math.max(1, availColH)) * 100);

  // Use the full printable page height (minus configured margins), keeping only a tiny 2%
  // safety cushion so minor font-metric differences never push content past the bottom margin.
  const safeAvailH = availColH * 0.98;
  const wholeSongFitsWithRoom = maxColH < safeAvailH;

  // Detect if song has remaining vertical space (from Max Font Cap or naturally short song)
  const isSongShort = wholeSongFitsWithRoom && (heightUtilization < 90 || safeAvailH - maxColH > 24);
  // Detect if columns have uneven heights (difference > 15px in multi-column layout)
  const hasUnevenColumns = columns.length > 1 && maxColH - minColH > 15;

  // If disabled or the whole song cannot comfortably fit with spare vertical space,
  // never expand section margins or line spacing.
  if (!isEnabled || !wholeSongFitsWithRoom) {
    return {
      isSongShort,
      hasUnevenColumns,
      maxColHeight: Math.round(maxColH),
      minColHeight: Math.round(minColH),
      targetColHeight: Math.round(maxColH),
      availColH: Math.round(availColH),
      heightUtilization,
      baseSectionGap,
      columns: columns.map((col, idx) => ({
        columnIndex: idx,
        sectionCount: col.columnSections.length,
        lineCount: colLineCounts[idx],
        estimatedHeight: Math.round(colHeights[idx]),
        extraLineSpacing: 0,
        lineMargin: baseLineMargin,
        extraSectionGap: 0,
        sectionGap: baseSectionGap,
        extraWhitespacePerGap: 0,
        showDecorativeSpacer: false,
      })),
    };
  }

  // Determine target fill height using the full printable area minus configured margins
  const targetColHeight = safeAvailH;

  // Allocate extra height intelligently:
  // When font size is capped and the whole song fits, distribute spare space across
  // section margins (capped by sectionMarginCap) and line height (capped by maxLineHeight),
  // strictly guaranteeing no column exceeds safeAvailH.
  const columnInfos: ColumnFillingInfo[] = columns.map((col, idx) => {
    const colH = colHeights[idx];
    const lineCount = colLineCounts[idx];
    const sectionCount = col.columnSections.length;
    const maxAllowedExtraForCol = Math.max(0, safeAvailH - colH);
    const deficit = Math.min(maxAllowedExtraForCol, Math.max(0, targetColHeight - colH));

    let extraLineSpacing = 0;
    let extraSectionGap = 0;

    if (deficit > 2) {
      if (sectionCount > 1) {
        // Multi-section: allocate to section padding up to sectionMarginCap,
        // never exceeding the column's remaining safe height budget.
        const gapCount = sectionCount - 1;
        const maxFitExtraPerGap = Math.floor((maxAllowedExtraForCol / gapCount) * 10) / 10;
        const desiredExtraPerGap = Math.round(((deficit * 0.65) / gapCount) * 10) / 10;
        extraSectionGap = Math.min(maxExtraSectionGap, maxFitExtraPerGap, desiredExtraPerGap);

        const usedByGaps = extraSectionGap * gapCount;
        const remainingDeficit = Math.max(0, deficit - usedByGaps);
        const remainingSafeBudget = Math.max(0, maxAllowedExtraForCol - usedByGaps);
        if (lineCount > 1 && remainingDeficit > 0) {
          const lineGaps = Math.max(1, lineCount - 1);
          const maxFitExtraPerLine = Math.floor((remainingSafeBudget / lineGaps) * 10) / 10;
          const desiredExtraPerLine = Math.round((remainingDeficit / lineGaps) * 10) / 10;
          extraLineSpacing = Math.min(maxExtraLine, maxFitExtraPerLine, desiredExtraPerLine);
        }
      } else if (lineCount > 1) {
        // Single section: allocate to line height up to maxLineHeight within safe budget
        const lineGaps = Math.max(1, lineCount - 1);
        const maxFitExtraPerLine = Math.floor((maxAllowedExtraForCol / lineGaps) * 10) / 10;
        const desiredExtraPerLine = Math.round((deficit / lineGaps) * 10) / 10;
        extraLineSpacing = Math.min(maxExtraLine, maxFitExtraPerLine, desiredExtraPerLine);
      }
    }

    const effectiveLineMargin = Math.min(
      maxLineMargin,
      Math.round((baseLineMargin + extraLineSpacing) * 10) / 10,
    );
    const effectiveSectionGap = Math.min(
      sectionMarginCap,
      Math.round((baseSectionGap + extraSectionGap) * 10) / 10,
    );

    return {
      columnIndex: idx,
      sectionCount,
      lineCount,
      estimatedHeight: Math.round(colH),
      extraLineSpacing,
      lineMargin: effectiveLineMargin,
      extraSectionGap,
      sectionGap: effectiveSectionGap,
      extraWhitespacePerGap: extraSectionGap,
      showDecorativeSpacer: false,
    };
  });

  return {
    isSongShort,
    hasUnevenColumns,
    maxColHeight: Math.round(maxColH),
    minColHeight: Math.round(minColH),
    targetColHeight: Math.round(targetColHeight),
    availColH: Math.round(availColH),
    heightUtilization,
    baseSectionGap,
    columns: columnInfos,
  };
}

export function computeSongFitDebug(
  song: Song,
  index: number,
  settings: PrintSettings,
): SongFitDebugInfo {
  const title = song.title || song.name || `Song #${index + 1}`;
  const artist = song.artist || song.author || song.authorLabel || song.interpreter || '';
  const hasSubtitle = Boolean(artist);
  const text = song.text || song.content || song.lyrics || '';
  const sections = parseSongContent(text);
  const rawLines = text ? text.split('\n') : [];
  const rawLinesCount = rawLines.length;
  const nonEmptyLinesCount = rawLines.filter((l) => l.trim().length > 0).length;
  const sectionLinesCount = sections.reduce((acc, s) => acc + s.lines.length, 0);

  const metrics = getLogicalPageMetrics(settings);
  const totalPxWidth = metrics.logicalWidthPx;
  const totalPxHeight = metrics.logicalHeightPx;

  const margins = getPageMargins(settings);
  const paddingY = (margins.top + margins.bottom) * MM_TO_PX;
  const paddingX = (margins.left + margins.right) * MM_TO_PX;

  const usableW = Math.max(200, totalPxWidth - paddingX);
  const usableH = Math.max(200, totalPxHeight - paddingY);

  const titleSize = Number(settings.titleFontSize) || 16;
  const artistSize = Number(settings.artistFontSize) || 16;
  const baseLyricsSize = Number(settings.lyricsFontSize) || 12;
  const baseChordsSize = Number(settings.chordsFontSize) || 12;

  const titleBlockH = (title ? titleSize * 1.25 : 0) + (hasSubtitle ? artistSize * 1.25 : 0) + 18;
  const availColH = Math.max(100, usableH - titleBlockH - 24);

  const colCount = getOptimalColumnCount(sections, settings);
  const colGap = colCount > 1 ? 24 : 0;
  const colWidth = (usableW - (colCount - 1) * colGap) / colCount;

  const hasMarkers = sections.some((s) => Boolean(s.marker && s.marker.trim()));
  let maxMarkerLen = 0;
  if (hasMarkers) {
    for (const s of sections) {
      if (s.marker) {
        const cleanMarker = s.marker.replace(wrappedMarkerRegex, '$1').trim();
        maxMarkerLen = Math.max(maxMarkerLen, cleanMarker.length);
      }
    }
  }
  const markerColEm =
    maxMarkerLen <= 2 ? 1.85 : maxMarkerLen <= 4 ? 2.2 : Math.max(2.2, maxMarkerLen * 0.6 + 0.4);
  const effectiveColW = hasMarkers
    ? Math.max(80, colWidth - baseLyricsSize * markerColEm)
    : colWidth;
  const showChords = settings.showChords ?? true;

  // Strict minimum readable font constraint (9.0px)
  const minLyricsScale = MIN_READABLE_LYRICS_FONT_SIZE / baseLyricsSize;
  const minChordsScale = MIN_READABLE_CHORDS_FONT_SIZE / baseChordsSize;
  const minScaleFloor = Math.max(0.55, Math.min(minLyricsScale, minChordsScale));

  const calcHeightAtScale = (s: number) => {
    const lSize = baseLyricsSize * s;
    const cSize = baseChordsSize * s;
    const avgCharW = lSize * BALANCE_CHAR_WIDTH_FACTOR;
    const charsPerCol = Math.max(16, Math.floor(effectiveColW / avgCharW));
    const sectionGap = Math.max(14, Math.round(16 * Math.min(1.3, s)));

    let maxWrapLines = 1;
    let totalVisualLines = 0;
    const secDetails: Array<{ marker: string; lineCount: number; estimatedHeight: number }> = [];

    const sectionRawHeights = sections.map((sec, i) => {
      let secH = 0;
      const pLines = sec.parsedLines;
      const hasLines = pLines && pLines.length > 0;

      if (sec.marker && (!hasLines || pLines.every((l) => l.isEmpty))) {
        secH += Math.round(lSize + 6);
      }

      for (let j = 0; j < pLines.length; j++) {
        const lineData = pLines[j];
        if (lineData.isEmpty) {
          const emptyBufferH = Math.max(10, Math.round(12 * Math.min(1.4, s)));
          secH += emptyBufferH;
          totalVisualLines += 1;
          continue;
        }

        const isChordsOnly = lineData.isRepetitionLine === true || isChunksOnlyChords(lineData.chunks);
        const hasChords = lineData.hasChords && showChords;
        const visualLines = estimateVisualLineCount(lineData, charsPerCol, showChords);
        maxWrapLines = Math.max(maxWrapLines, visualLines);
        totalVisualLines += visualLines;

        if (isChordsOnly) {
          const lineH = Math.round((cSize + 4) * 1.05 + 2);
          secH += lineH * visualLines;
        } else if (hasChords) {
          const chordLyricLineH = Math.round((cSize + lSize + 4) * 1.05 + 2);
          secH += chordLyricLineH * visualLines;
        } else {
          const lyricLineH = Math.round((lSize + 4) * 1.05 + 2);
          secH += lyricLineH * visualLines;
        }
      }
      secDetails.push({
        marker: sec.marker || `[Part ${i + 1}]`,
        lineCount: sec.lines.length,
        estimatedHeight: Math.round(secH),
      });
      return secH;
    });

    const cols = partitionSectionsIntoColumns(sections, colPlan, colCount);
    let maxColH = 0;
    cols.forEach((col) => {
      let colH = 0;
      col.columnSections.forEach((sec, sIdxInCol) => {
        const globalIdx = col.startIndex + sIdxInCol;
        colH += sectionRawHeights[globalIdx];
        if (sIdxInCol < col.columnSections.length - 1) {
          colH += sectionGap;
        }
      });
      maxColH = Math.max(maxColH, colH);
    });

    return { height: maxColH, maxWrapLines, totalVisualLines, secDetails };
  };

  const computedScale = computeSmartFitScale(sections, settings, Boolean(title), hasSubtitle);
  const resultAtScale = calcHeightAtScale(computedScale);
  const chosenLyricsFontSize = Math.round(baseLyricsSize * computedScale * 10) / 10;
  const chosenChordsFontSize = Math.round(baseChordsSize * computedScale * 10) / 10;
  const heightUtilization = Math.round((resultAtScale.height / availColH) * 100);

  // Check if minimum readability constraint was active
  const baseEval = calcHeightAtScale(1.0);
  const isMinConstraintActive =
    baseEval.height > availColH && computedScale <= minScaleFloor + 0.01;
  const colPlan = computeSmartColumnBalance(sections, settings, availColH, computedScale);
  const colsData = partitionSectionsIntoColumns(sections, colPlan, colCount);
  const fillingPlan = computeSmartSectionFilling(colsData, settings, availColH, computedScale);

  return {
    songIndex: index,
    title,
    artist,
    totalLines: nonEmptyLinesCount,
    rawLinesCount,
    nonEmptyLinesCount,
    sectionLinesCount,
    sectionsCount: sections.length,
    visualLinesAtScale: resultAtScale.totalVisualLines,
    baseLyricsFontSize: baseLyricsSize,
    baseChordsFontSize: baseChordsSize,
    baseTitleFontSize: titleSize,
    computedScale,
    chosenLyricsFontSize,
    chosenChordsFontSize,
    minFontSizeConstraint: MIN_READABLE_LYRICS_FONT_SIZE,
    isMinConstraintActive,
    calculatedHeight: Math.round(resultAtScale.height),
    availColHeight: Math.round(availColH),
    heightUtilization,
    columns: colCount,
    maxWrapLines: resultAtScale.maxWrapLines,
    pageFormat: settings.pageFormat,
    orientation: settings.orientation,
    smartFitEnabled: Boolean(settings.smartFit),
    smartSectionFilling: {
      isSongShort: fillingPlan.isSongShort,
      hasUnevenColumns: fillingPlan.hasUnevenColumns,
      heightUtilization: fillingPlan.heightUtilization,
      extraLineSpacing: fillingPlan.columns[0]?.extraLineSpacing || 0,
      extraSectionGap: fillingPlan.columns[0]?.extraSectionGap || 0,
      extraWhitespacePerGap: fillingPlan.columns[0]?.extraSectionGap || 0,
    },
    sectionsDetail: resultAtScale.secDetails,
    columnBalancing: {
      isBalanced: true,
      orphanPrevented: colPlan.orphanPrevented,
      strategy: colPlan.strategy,
      sections: colPlan.sections,
    },
  };
}

/**
 * Returns original color (dark mode support removed).
 */
export function getDisplayColor(colorHex: string): string {
  return colorHex;
}

/**

 * Computes enhanced line margin / vertical spacing when smartFit auto-scale is enabled
 * and the song easily fits on the page (leaving spare vertical space).
 */
export function computeSmartFitLineMargin(
  sections: SongSection[],
  settings: {
    pageFormat?: PageFormat;
    orientation?: 'portrait' | 'landscape';
    pagesPerSheet?: PagesPerSheet;
    impositionMode?: ImpositionMode;
    sheetGapMm?: number;
    showCropMarks?: boolean;
    showRegistrationMarks?: boolean;
    cropMarkMarginMm?: number;
    columns?: number;
    titleFontSize?: number;
    artistFontSize?: number;
    lyricsFontSize?: number;
    chordsFontSize?: number;
    showChords?: boolean;
    smartFit?: boolean;
    pageMargin?: number;
    pageMarginTopBottom?: number;
    pageMarginLeftRight?: number;
    pageMarginTop?: number;
    pageMarginBottom?: number;
    pageMarginLeft?: number;
    pageMarginRight?: number;
    pageMarginInner?: number;
    pageMarginOuter?: number;
    bookMode?: boolean;
    maxFontSizePx?: number;
    maxLineHeight?: number;
    sectionMarginCap?: number;
    showSectionLines?: boolean;
  },
  hasTitle: boolean = true,
  hasArtist: boolean = false,
  scale: number = 1.0,
): number {
  if (!settings.smartFit || !sections?.length) return 5;

  const metrics = getLogicalPageMetrics(settings);
  const totalPxWidth = metrics.logicalWidthPx;
  const totalPxHeight = metrics.logicalHeightPx;

  const margins = getPageMargins(settings);
  const paddingY = (margins.top + margins.bottom) * MM_TO_PX;
  const paddingX = (margins.left + margins.right) * MM_TO_PX;

  const usableW = Math.max(200, totalPxWidth - paddingX);
  const usableH = Math.max(200, totalPxHeight - paddingY);

  const baseLyricsSize = Number(settings.lyricsFontSize) || 12;
  const baseChordsSize = Number(settings.chordsFontSize) || 12;

  const titleBlockH =
    (hasTitle ? (Number(settings.titleFontSize) || 16) * 1.25 : 0) +
    (hasArtist ? (Number(settings.artistFontSize) || 16) * 1.25 : 0) +
    18;
  const availColH = Math.max(100, usableH - titleBlockH - 24);

  const colCount = getOptimalColumnCount(sections, settings);
  const colGap = colCount > 1 ? 24 : 0;
  const colWidth = (usableW - colGap * (colCount - 1)) / colCount;

  const hasMarkers = sections.some((s) => !!s.marker?.trim());
  let maxMarkerLen = 0;
  if (hasMarkers) {
    sections.forEach((s) => {
      if (s.marker)
        maxMarkerLen = Math.max(maxMarkerLen, s.marker.replace(markerBracketsRegex, '').trim().length);
    });
  }

  const markerColEm =
    maxMarkerLen <= 2 ? 1.85 : maxMarkerLen <= 4 ? 2.2 : Math.max(2.2, maxMarkerLen * 0.6 + 0.4);
  const sectionLineIndentEm = settings.showSectionLines !== false ? 0.6 : 0;
  const effectiveColW = Math.max(
    80,
    colWidth - baseLyricsSize * ((hasMarkers ? markerColEm : 0) + sectionLineIndentEm),
  );
  const showChords = settings.showChords ?? true;

  const lSize = baseLyricsSize * scale;
  const cSize = baseChordsSize * scale;
  const charsPerCol = Math.max(16, Math.floor(effectiveColW / (lSize * BALANCE_CHAR_WIDTH_FACTOR)));

  const sectionRawHeights = sections.map((sec) => {
    let secH = 0;
    if (sec.marker && (!sec.parsedLines?.length || sec.parsedLines.every((l) => l.isEmpty))) {
      secH += Math.round(lSize + 6);
    }
    sec.parsedLines.forEach((line) => {
      secH += estimateLineHeight(line, scale, lSize, cSize, charsPerCol, showChords);
    });
    return secH;
  });

  const cols = partitionSectionsIntoColumns(sections, undefined, colCount);
  let maxColH = 0;
  const sectionGap = Math.max(14, Math.round(16 * Math.min(1.3, scale)));
  cols.forEach((col) => {
    let colH = 0;
    col.columnSections.forEach((sec, sIdxInCol) => {
      const globalIdx = col.startIndex + sIdxInCol;
      colH += sectionRawHeights[globalIdx];
      if (sIdxInCol < col.columnSections.length - 1) {
        colH += sectionGap;
      }
    });
    maxColH = Math.max(maxColH, colH);
  });
  const total = maxColH;
  const spareRatio = Math.max(0, (availColH - total) / availColH);

  if (spareRatio > 0.04) {
    const bonus = Math.min(10, Math.round(spareRatio * 18));
    return 5 + bonus;
  }
  return 5;
}
