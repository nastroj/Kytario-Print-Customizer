/**
 * Unified Song Layout Solver
 *
 * Paper-first, fixed-font layout solver:
 * 1. Reads logical paper dimensions and subtracts desired page margins and heading height.
 * 2. Keeps user-configured font sizes strictly unchanged (scale = 1.0).
 * 3. Measures exact word-group line wrapping via `FontMetricsProvider`.
 * 4. Partitions sections cleanly across columns (1 column when it fits, balanced multi-column when needed).
 * 5. Increases space between lines (`lineMargin`, plus proportional `sectionGap`) to fill available height.
 *
 * Shared by on-screen Preview (SongDisplay / SongbookPreview), the background
 * PDF worker (pdfWorker.ts), and unit tests via the pluggable `FontMetricsProvider`.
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
  MIN_READABLE_LYRICS_FONT_SIZE,
  markerBracketsRegex,
} from './layoutConstants';
import { parseSongContent, getLyricsTextLength } from './songParser';
import { groupWordChordChunks } from './wordChordGroups';
import { getSongHeadingParts, getSongMetaInfo } from './songHeading';
import {
  type FontMetricsProvider,
  INTER_FONT_METRICS,
  getFontMetricsProvider,
} from './fontMetrics';

export { MIN_READABLE_LYRICS_FONT_SIZE, MIN_READABLE_CHORDS_FONT_SIZE } from './layoutConstants';

/** Technical floor so extreme songs still fit on one page without crashing to 0px. */
export const MIN_TECHNICAL_LYRICS_FONT_SIZE = 5.0;
/** Safety cushion on printable height (98.5% of column height inside configured margins). */
export const SAFE_PAGE_FILL_RATIO = 0.985;
/** Fixed chord token right padding in Print Mode (`pr-1.5` = 6px). */
const PRINT_CHORD_GAP_PX = 6;
/** Fixed gap between items on chords-only / repetition lines (`gap-x-2` = 8px). */
const REP_LINE_ITEM_GAP_PX = 8;
/** Vertical padding (`py-0.5` = 2px top + 2px bottom) on repetition lines. */
const REP_LINE_PAD_Y_PX = 4;
/** Fixed empty line spacer height (`h-3` = 12px). */
const EMPTY_LINE_HEIGHT_PX = 12;
/** Column gap (`1.5rem` = 24px) in multi-column layouts. */
export const PRINT_COLUMN_GAP_PX = 24;
/** Horizontal padding on the song heading block (`px-8` = 32px each side). */
const HEADING_PAD_X_PX = 64;
/** Bottom margin under the song heading block (`sm:mb-6` = 24px). */
const HEADING_MARGIN_BOTTOM_PX = 24;
/** Left padding inside a section when section lines are visible (`0.20rem` = 3.2px). */
const SECTION_LINE_PADDING_LEFT_PX = 3.2;

export interface LayoutSettingsInput {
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
  showSongMeta?: boolean;
  smartFit?: boolean;
  smartSectionFilling?: boolean;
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
  lineHeight?: number;
  sectionMargin?: number;
  sectionMarginCap?: number;
  showSectionLines?: boolean;
  fontFamily?: string;
  lyricsItalic?: boolean;
  chordsItalic?: boolean;
}

export interface SongHeadingMetricsInput {
  title?: string;
  inlineSuffix?: string;
  metaLabel?: string;
  hasTitle?: boolean;
  hasArtist?: boolean;
}

export interface SolveSongLayoutOptions {
  heading?: SongHeadingMetricsInput;
  metrics?: FontMetricsProvider;
  /** Override exact available column height in CSS px (e.g. from PDF worker after header render). */
  availColHeightOverridePx?: number;
  /** Override doc page index for facing-page margins. */
  docPageIndex?: number;
}

export interface ColumnFillingInfo {
  columnIndex: number;
  sectionCount: number;
  lineCount: number;
  marginLineSlots: number;
  estimatedHeight: number;
  extraLineSpacing: number;
  lineMargin: number;
  extraSectionGap: number;
  sectionGap: number;
  extraWhitespacePerGap: number;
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

export interface SolvedColumnDetail {
  columnIndex: number;
  startIndex: number;
  sections: SongSection[];
  baseHeight: number;
  finalHeight: number;
  sectionGap: number;
  lineMargin: number;
  visualLines: number;
}

export interface SolvedSongLayout {
  scale: number;
  chosenLyricsFontSize: number;
  chosenChordsFontSize: number;
  baseLyricsFontSize: number;
  baseChordsFontSize: number;
  headingHeightPx: number;
  headingLines: number;
  availColH: number;
  safeAvailColH: number;
  colCount: number;
  colWidthPx: number;
  markerColEm: number;
  markerColWidthPx: number;
  contentWidthPx: number;
  baseLineMargin: number;
  baseSectionGap: number;
  lineMargin: number;
  fits: boolean;
  wasDownscaled: boolean;
  wasUpscaled: boolean;
  belowReadableTarget: boolean;
  maxColHeight: number;
  maxWrapLines: number;
  totalVisualLines: number;
  heightUtilization: number;
  columnPlan: ColumnBalancePlan;
  columns: { columnSections: SongSection[]; startIndex: number }[];
  columnDetails: SolvedColumnDetail[];
  sectionFillingPlan: SmartSectionFillingPlan;
  sectionHeightsPx: number[];
  lineWrapCounts: number[][];
}

/** True when a line's chunks carry no actual lyric text (chords/section refs only). */
function isChunksOnlyChords(chunks: ChordChunk[] | undefined): boolean {
  return !chunks || !chunks.some((c) => c.text && c.text.trim().length > 0 && !c.isSectionRef);
}

/**
 * Resolves the FontMetricsProvider for a settings snapshot.
 * Defaults to the exact bundled Inter metric table so SSR, worker, and tests match.
 */
function resolveMetrics(
  settings: LayoutSettingsInput,
  override?: FontMetricsProvider,
): FontMetricsProvider {
  if (override) return override;
  return getFontMetricsProvider(settings.fontFamily);
}

/**
 * Splits plain text into word tokens while keeping trailing whitespace attached,
 * mimicking CSS `flex-wrap` wrapping at word boundaries.
 */
function splitWordsForWrap(text: string): string[] {
  if (!text) return [];
  const tokens = text.match(/\S+\s*|\s+/g);
  return tokens && tokens.length > 0 ? tokens : [text];
}

/**
 * Measures the exact rendered width of a multi-line or single-line song heading
 * including title, inline artist suffix, and non-breaking `(capo, key)` metadata.
 */
export function measureHeadingBlock(
  settings: LayoutSettingsInput,
  usableWidthPx: number,
  heading: SongHeadingMetricsInput | undefined,
  metrics: FontMetricsProvider,
): { heightPx: number; lines: number } {
  const titleSize = Number(settings.titleFontSize) || 16;
  const artistSize = Number(settings.artistFontSize) || 16;
  const lineBaseHeight = Math.max(
    heading?.hasTitle === false ? 0 : titleSize,
    heading?.hasArtist === false && !heading?.inlineSuffix ? 0 : artistSize,
    titleSize,
  );
  const singleLineH = lineBaseHeight * 1.25;

  const title = heading?.title?.trim() || '';
  const inlineSuffix = heading?.inlineSuffix || '';
  const metaLabel = heading?.metaLabel?.trim() || '';

  if (!title && !inlineSuffix && !metaLabel) {
    return { heightPx: singleLineH + HEADING_MARGIN_BOTTOM_PX, lines: 1 };
  }

  const maxLineW = Math.max(80, usableWidthPx - HEADING_PAD_X_PX);
  const tokens: { text: string; width: number; isSpace: boolean }[] = [];

  if (title) {
    for (const part of splitWordsForWrap(title)) {
      tokens.push({
        text: part,
        width: metrics.measureText(part, titleSize, { bold: true }),
        isSpace: /^\s+$/.test(part),
      });
    }
  }
  if (inlineSuffix) {
    for (const part of splitWordsForWrap(inlineSuffix)) {
      tokens.push({
        text: part,
        width: metrics.measureText(part, artistSize, { bold: true }),
        isSpace: /^\s+$/.test(part),
      });
    }
  }
  if (metaLabel) {
    // Match `ml-2` (8px) + `whitespace-nowrap` at 72% of artist font size
    const metaW = 8 + metrics.measureText(metaLabel, artistSize * 0.72, { bold: false });
    tokens.push({ text: metaLabel, width: metaW, isSpace: false });
  }

  let lines = 1;
  let lineW = 0;
  for (const tok of tokens) {
    const trimmedTokW = tok.isSpace ? tok.width : tok.width;
    if (lineW === 0) {
      lineW = trimmedTokW;
      continue;
    }
    if (lineW + trimmedTokW > maxLineW + 0.5) {
      lines++;
      lineW = tok.isSpace ? 0 : trimmedTokW;
    } else {
      lineW += trimmedTokW;
    }
  }

  return {
    heightPx: Math.ceil(lines * singleLineH + HEADING_MARGIN_BOTTOM_PX),
    lines,
  };
}

/**
 * Computes optimal column count for a song given page orientation and line lengths.
 */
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

  // Keep 2 columns as default; let dense landscape songs spread into 3 columns.
  const canUseThreeColumns =
    isLandscape && nonEmptyLineCount >= 45 && averageLineLen <= 32 && maxLineLen <= 66;

  if (maxLineLen > 66) {
    return 2;
  }
  return canUseThreeColumns ? 3 : baseCols;
}

/**
 * Computes the marker column width in `em` (matching SongDisplay CSS) and pixels
 * guaranteed to accommodate the widest marker measured with exact font metrics.
 */
function computeMarkerColumnWidth(
  sections: SongSection[],
  lSize: number,
  metrics: FontMetricsProvider,
): { hasMarkers: boolean; markerColEm: number; markerColWidthPx: number } {
  let maxMarkerLen = 0;
  let maxMeasuredW = 0;
  let hasMarkers = false;
  const markerFontSize = lSize * 0.833;

  for (const s of sections) {
    if (s.marker && s.marker.trim()) {
      hasMarkers = true;
      const clean = s.marker.replace(markerBracketsRegex, '').trim();
      maxMarkerLen = Math.max(maxMarkerLen, clean.length);
      const measured = metrics.measureText(clean, markerFontSize, { bold: true });
      if (measured > maxMeasuredW) maxMeasuredW = measured;
    }
  }

  if (!hasMarkers) {
    return { hasMarkers: false, markerColEm: 0, markerColWidthPx: 0 };
  }

  const markerColEm =
    maxMarkerLen <= 2 ? 1.85 : maxMarkerLen <= 4 ? 2.2 : Math.max(2.2, maxMarkerLen * 0.6 + 0.4);
  const markerColWidthPx = Math.max(lSize * markerColEm, maxMeasuredW + 4);
  return { hasMarkers: true, markerColEm, markerColWidthPx };
}

/**
 * Simulates exact CSS `flex-wrap` wrapping of a single parsed song line using
 * exact word-chord group box widths measured via `FontMetricsProvider`.
 */
function measureLineWrapAndBox(
  lineData: ParsedLine,
  lSize: number,
  cSize: number,
  contentWidthPx: number,
  showChords: boolean,
  metrics: FontMetricsProvider,
  lyricStyle: { bold?: boolean; italic?: boolean },
  chordStyle: { bold?: boolean; italic?: boolean },
): { visualRows: number; maxBoxWidth: number; isChordsOnly: boolean } {
  if (lineData.isEmpty) {
    return { visualRows: 1, maxBoxWidth: 0, isChordsOnly: false };
  }

  const isRep = lineData.isRepetitionLine === true || isChunksOnlyChords(lineData.chunks);
  const safeContentW = Math.max(24, contentWidthPx);

  if (isRep) {
    const items: number[] = [];
    const chunks = lineData.chunks || [];
    for (let j = 0; j < chunks.length; j++) {
      const c = chunks[j];
      const isLast = j === chunks.length - 1;
      if (c.chord && showChords) {
        items.push(
          metrics.measureText(c.chord, cSize, chordStyle) + (isLast ? 0 : PRINT_CHORD_GAP_PX),
        );
      }
      if (c.text && c.text.trim()) {
        if (c.isSectionRef) {
          const clean = c.text.replace(markerBracketsRegex, '').trim();
          items.push(metrics.measureText(`[${clean}]`, lSize * 0.85, { bold: true }) + 8);
        } else {
          items.push(metrics.measureText(c.text, lSize, { bold: true, italic: lyricStyle.italic }));
        }
      }
    }

    let rows = 1;
    let curW = 0;
    let maxBoxWidth = 0;
    for (const w of items) {
      if (w > maxBoxWidth) maxBoxWidth = w;
      if (curW === 0) {
        curW = w;
      } else if (curW + REP_LINE_ITEM_GAP_PX + w > safeContentW + 0.5) {
        rows++;
        curW = w;
      } else {
        curW += REP_LINE_ITEM_GAP_PX + w;
      }
    }
    return { visualRows: rows, maxBoxWidth, isChordsOnly: true };
  }

  const wordGroups = groupWordChordChunks(lineData.chunks || []);
  let rows = 1;
  let curW = 0;
  let maxBoxWidth = 0;

  const pushBox = (boxW: number, canWrapInsideWords?: string[]) => {
    if (boxW <= 0) return;
    if (canWrapInsideWords && boxW > safeContentW && canWrapInsideWords.length > 1) {
      for (const word of canWrapInsideWords) {
        const w = metrics.measureText(word, lSize, lyricStyle);
        const trimW = word.trimEnd() === word ? w : metrics.measureText(word.trimEnd(), lSize, lyricStyle);
        if (trimW > maxBoxWidth) maxBoxWidth = trimW;
        if (curW === 0) {
          curW = w;
        } else if (curW + trimW > safeContentW + 0.5) {
          rows++;
          curW = w;
        } else {
          curW += w;
        }
      }
      return;
    }

    if (boxW > maxBoxWidth) maxBoxWidth = boxW;
    if (curW === 0) {
      curW = boxW;
    } else if (curW + boxW > safeContentW + 0.5) {
      rows++;
      curW = boxW;
    } else {
      curW += boxW;
    }
  };

  for (let gIdx = 0; gIdx < wordGroups.length; gIdx++) {
    const group = wordGroups[gIdx];
    const isLastGroup = gIdx === wordGroups.length - 1;

    if (group.chunks.length === 1) {
      const c = group.chunks[0];
      if (c.isSectionRef) {
        const clean = c.text.replace(markerBracketsRegex, '').trim();
        const refW = metrics.measureText(`[${clean}]`, lSize * 0.85, { bold: true }) + 8;
        pushBox(refW);
        continue;
      }

      const hasChord = Boolean(c.chord && showChords);
      const text = c.text || '';
      const lyricW = text ? metrics.measureText(text, lSize, lyricStyle) : 0;
      const chordW = hasChord
        ? metrics.measureText(c.chord!, cSize, chordStyle) + (isLastGroup ? 0 : PRINT_CHORD_GAP_PX)
        : 0;
      const boxW = Math.max(lyricW, chordW);

      if (text && /\s/.test(text) && boxW > safeContentW) {
        const tokens = splitWordsForWrap(text);
        if (tokens.length > 1) {
          for (let tIdx = 0; tIdx < tokens.length; tIdx++) {
            const word = tokens[tIdx];
            const wLyric = metrics.measureText(word, lSize, lyricStyle);
            const wTrim =
              word.trimEnd() === word
                ? wLyric
                : metrics.measureText(word.trimEnd(), lSize, lyricStyle);
            const wChord = tIdx === 0 && hasChord ? chordW : 0;
            const tokBoxW = Math.max(wLyric, wChord);
            const tokFitW = Math.max(wTrim, wChord);
            if (tokFitW > maxBoxWidth) maxBoxWidth = tokFitW;
            if (curW === 0) {
              curW = tokBoxW;
            } else if (curW + tokFitW > safeContentW + 0.5) {
              rows++;
              curW = tokBoxW;
            } else {
              curW += tokBoxW;
            }
          }
          continue;
        }
      }

      pushBox(boxW);
      continue;
    }

    // Multi-chord unbroken word group (exact match to WordChordGroupView alignment)
    let textCursor = 0;
    let chordCursor = 0;
    let lastChordChunkIdx = -1;
    for (let i = 0; i < group.chunks.length; i++) {
      if (group.chunks[i].chord && showChords) lastChordChunkIdx = i;
    }

    for (let i = 0; i < group.chunks.length; i++) {
      const c = group.chunks[i];
      const segW = c.text ? metrics.measureText(c.text, lSize, lyricStyle) : 0;
      if (c.chord && showChords) {
        const pad = isLastGroup && i === lastChordChunkIdx ? 0 : PRINT_CHORD_GAP_PX;
        const cW = metrics.measureText(c.chord, cSize, chordStyle) + pad;
        const chordStart = Math.max(textCursor, chordCursor);
        chordCursor = chordStart + cW;
      }
      textCursor += segW;
    }

    pushBox(Math.max(textCursor, chordCursor));
  }

  return { visualRows: Math.max(1, rows), maxBoxWidth, isChordsOnly: false };
}

/**
 * Computes exact rendered height of a single song line given its visual row count.
 * Matches SongDisplay.tsx & index.css rules:
 * - `.song-chord`: `min-height: cSize; margin-bottom: 0.30em; line-height: 1` => `1.30 * cSize`
 * - `.song-lyric`: `min-height: lSize; line-height: 1` => `lSize`
 * - `.song-repetition-line .song-chord`: `margin-bottom: 0; min-height: auto`
 */
function exactLineHeightPx(
  lineData: ParsedLine,
  visualRows: number,
  isChordsOnly: boolean,
  lSize: number,
  cSize: number,
  showChords: boolean,
  lineMargin: number,
  includeBottomMargin: boolean,
): number {
  if (lineData.isEmpty) {
    return EMPTY_LINE_HEIGHT_PX;
  }

  const margin = includeBottomMargin && !isChordsOnly ? lineMargin : 0;

  if (isChordsOnly) {
    const minH = cSize + 4;
    const rowH = Math.max(cSize, lSize) * 1.05;
    return Math.max(minH, visualRows * rowH + REP_LINE_PAD_Y_PX);
  }

  if (lineData.hasChords && showChords) {
    const minH = cSize + lSize + 4;
    const rowH = cSize * 1.3 + lSize * 1.04;
    return Math.max(minH, visualRows * rowH) + margin;
  }

  const minH = lSize + 4;
  const rowH = lSize * 1.08;
  return Math.max(minH, visualRows * rowH) + margin;
}

/**
 * Computes base line margin and base section gap directly from user typography settings.
 */
function computeEffectiveBaseSpacing(
  settings: LayoutSettingsInput,
  baseLyricsSize: number,
  scale: number = 1,
): { baseLineMargin: number; baseSectionGap: number } {
  const lHeightMult = typeof settings.lineHeight === 'number' ? settings.lineHeight : 1.3;
  const lSize = baseLyricsSize * scale;
  const rawLineMargin = lSize * Math.max(0, lHeightMult - 1);
  const baseLineMargin = Math.max(2, Math.round(rawLineMargin * 10) / 10);

  const userSectionMargin =
    typeof settings.sectionMargin === 'number'
      ? settings.sectionMargin
      : Math.max(12, Math.round(lSize * 1.0));
  const baseSectionGap = Math.max(6, Math.round(userSectionMargin * 10) / 10);

  return { baseLineMargin, baseSectionGap };
}

interface LayoutEvaluation {
  scale: number;
  lSize: number;
  cSize: number;
  colCount: number;
  colWidthPx: number;
  markerColEm: number;
  markerColWidthPx: number;
  contentWidthPx: number;
  baseLineMargin: number;
  baseSectionGap: number;
  sectionHeights: number[];
  sectionFixedHeights: number[];
  sectionMarginSlots: number[];
  lineWrapCounts: number[][];
  cuts: number[];
  columns: { columnSections: SongSection[]; startIndex: number }[];
  colHeights: number[];
  colFixedHeights: number[];
  colMarginSlots: number[];
  colLineCounts: number[];
  colVisualLines: number[];
  maxColHeight: number;
  minColHeight: number;
  maxWrapLines: number;
  totalVisualLines: number;
  hasHorizontalOverflow: boolean;
  fits: boolean;
}

/**
 * Evaluates full-page layout at exact user font sizes (`scale = 1` or supplied `s`)
 * for a specific column count, supporting either greedy fill-left-first or balanced
 * multi-column partitioning.
 */
function evaluateLayoutAtScale(
  sections: SongSection[],
  settings: LayoutSettingsInput,
  metrics: FontMetricsProvider,
  usableW: number,
  availColH: number,
  safeAvailColH: number,
  colCount: number,
  s: number,
  partitionMode: 'greedy' | 'balanced' = 'greedy',
): LayoutEvaluation {
  const baseLyricsSize = Number(settings.lyricsFontSize) || 12;
  const baseChordsSize = Number(settings.chordsFontSize) || 12;
  const lSize = baseLyricsSize * s;
  const cSize = baseChordsSize * s;
  const showChords = settings.showChords ?? true;
  const lyricStyle = { italic: Boolean(settings.lyricsItalic) };
  const chordStyle = { bold: true, italic: Boolean(settings.chordsItalic) };

  const colGap = colCount > 1 ? PRINT_COLUMN_GAP_PX : 0;
  const colWidthPx = (usableW - colGap * (colCount - 1)) / colCount;
  const { markerColEm, markerColWidthPx } = computeMarkerColumnWidth(sections, lSize, metrics);
  const showSectionLines = settings.showSectionLines !== false;
  const sectionChromePx = showSectionLines ? lSize * 0.22 + SECTION_LINE_PADDING_LEFT_PX : 0;
  const contentWidthPx = Math.max(36, colWidthPx - markerColWidthPx - sectionChromePx);

  const { baseLineMargin, baseSectionGap } = computeEffectiveBaseSpacing(settings, baseLyricsSize, s);

  let maxWrapLines = 1;
  let totalVisualLines = 0;
  let hasHorizontalOverflow = false;
  const lineWrapCounts: number[][] = [];
  const sectionLineCounts: number[] = [];
  const sectionFixedHeights: number[] = [];
  const sectionMarginSlots: number[] = [];

  const sectionHeights = sections.map((sec) => {
    const pLines = sec.parsedLines || [];
    const wraps: number[] = [];
    const nonEmptyIndices: number[] = [];
    for (let i = 0; i < pLines.length; i++) {
      if (!pLines[i].isEmpty) nonEmptyIndices.push(i);
    }
    const lastNonEmptyIdx =
      nonEmptyIndices.length > 0 ? nonEmptyIndices[nonEmptyIndices.length - 1] : -1;

    let secH = 0;
    let secFixedH = 0;
    let secSlots = 0;
    if (sec.marker && nonEmptyIndices.length === 0) {
      const markerH = Math.max(lSize + 4, Math.round(lSize + 6));
      secH += markerH;
      secFixedH += markerH;
    }

    for (let i = 0; i < pLines.length; i++) {
      const line = pLines[i];
      if (line.isEmpty) {
        wraps.push(1);
        totalVisualLines += 1;
        secH += EMPTY_LINE_HEIGHT_PX;
        secFixedH += EMPTY_LINE_HEIGHT_PX;
        continue;
      }

      const measured = measureLineWrapAndBox(
        line,
        lSize,
        cSize,
        contentWidthPx,
        showChords,
        metrics,
        lyricStyle,
        chordStyle,
      );
      wraps.push(measured.visualRows);
      totalVisualLines += measured.visualRows;
      if (measured.visualRows > maxWrapLines) maxWrapLines = measured.visualRows;
      if (measured.maxBoxWidth > contentWidthPx + 0.5) hasHorizontalOverflow = true;

      const isLastInSection = i === lastNonEmptyIdx;
      const carriesMargin = !isLastInSection && !measured.isChordsOnly;
      if (carriesMargin) secSlots++;

      const lineFixedH = exactLineHeightPx(
        line,
        measured.visualRows,
        measured.isChordsOnly,
        lSize,
        cSize,
        showChords,
        0,
        false,
      );
      secFixedH += lineFixedH;
      secH += lineFixedH + (carriesMargin ? baseLineMargin : 0);
    }

    lineWrapCounts.push(wraps);
    sectionLineCounts.push(Math.max(1, nonEmptyIndices.length));
    sectionFixedHeights.push(secFixedH);
    sectionMarginSlots.push(secSlots);
    return secH;
  });

  const cuts: number[] = [];
  let columns: { columnSections: SongSection[]; startIndex: number }[];
  const colHeights: number[] = [];
  const colFixedHeights: number[] = [];
  const colMarginSlots: number[] = [];
  const colLineCounts: number[] = [];
  const colVisualLines: number[] = [];

  if (sections.length === 1 && colCount > 1 && sectionHeights[0] > safeAvailColH) {
    // Unmarked single-section song that must split across columns
    const source = sections[0];
    const chunkSize = Math.ceil(source.parsedLines.length / colCount);
    columns = [];
    for (let c = 0; c < colCount; c++) {
      const start = c * chunkSize;
      const sliced = source.parsedLines.slice(start, start + chunkSize);
      if (sliced.length === 0) break;
      const slicedWraps = lineWrapCounts[0].slice(start, start + chunkSize);
      const nonEmpties = sliced.filter((l) => !l.isEmpty);
      const lastNonEmpty = sliced.reduce((acc, l, idx) => (!l.isEmpty ? idx : acc), -1);
      let h = 0;
      let fixedH = 0;
      let slots = 0;
      let vLines = 0;
      for (let idx = 0; idx < sliced.length; idx++) {
        const line = sliced[idx];
        const wRows = slicedWraps[idx] || 1;
        vLines += wRows;
        const isChordsOnly = line.isRepetitionLine === true || isChunksOnlyChords(line.chunks);
        const carriesMargin = !line.isEmpty && !isChordsOnly && idx !== lastNonEmpty;
        if (carriesMargin) slots++;
        const lfH = exactLineHeightPx(
          line,
          wRows,
          isChordsOnly,
          lSize,
          cSize,
          showChords,
          0,
          false,
        );
        fixedH += lfH;
        h += lfH + (carriesMargin ? baseLineMargin : 0);
      }
      columns.push({
        columnSections: [
          {
            ...source,
            marker: c === 0 ? source.marker : '',
            lines: sliced.map((l) => l.raw),
            parsedLines: sliced,
          },
        ],
        startIndex: 0,
      });
      colHeights.push(h);
      colFixedHeights.push(fixedH);
      colMarginSlots.push(slots);
      colLineCounts.push(Math.max(1, nonEmpties.length));
      colVisualLines.push(vLines);
    }
  } else if (colCount <= 1 || sections.length <= 1) {
    let colH = 0;
    let colFixedH = 0;
    let colSlots = 0;
    let colLines = 0;
    let colVLines = 0;
    for (let i = 0; i < sections.length; i++) {
      const secH = sectionHeights[i];
      colH += i === 0 ? secH : baseSectionGap + secH;
      colFixedH += sectionFixedHeights[i];
      colSlots += sectionMarginSlots[i];
      colLines += sectionLineCounts[i];
      colVLines += lineWrapCounts[i].reduce((sum, w) => sum + w, 0);
    }
    columns = [{ columnSections: sections, startIndex: 0 }];
    colHeights.push(colH);
    colFixedHeights.push(colFixedH);
    colMarginSlots.push(colSlots);
    colLineCounts.push(colLines);
    colVisualLines.push(colVLines);
  } else if (partitionMode === 'greedy') {
    let currentCol = 0;
    let colStart = 0;
    let colH = 0;
    let colFixedH = 0;
    let colSlots = 0;
    let colLines = 0;
    let colVLines = 0;
    let hasSectionInCol = false;
    const tmpCuts: number[] = [];
    const tmpCols: { columnSections: SongSection[]; startIndex: number }[] = [];
    const tmpHeights: number[] = [];
    const tmpFixedHeights: number[] = [];
    const tmpSlots: number[] = [];
    const tmpLines: number[] = [];
    const tmpVLines: number[] = [];

    for (let i = 0; i < sections.length; i++) {
      const secH = sectionHeights[i];
      const addedH = hasSectionInCol ? baseSectionGap + secH : secH;
      const secVLines = lineWrapCounts[i].reduce((sum, w) => sum + w, 0);

      if (hasSectionInCol && currentCol < colCount - 1 && colH + addedH > safeAvailColH) {
        tmpCols.push({ columnSections: sections.slice(colStart, i), startIndex: colStart });
        tmpHeights.push(colH);
        tmpFixedHeights.push(colFixedH);
        tmpSlots.push(colSlots);
        tmpLines.push(colLines);
        tmpVLines.push(colVLines);

        tmpCuts.push(i);
        currentCol++;
        colStart = i;
        colH = secH;
        colFixedH = sectionFixedHeights[i];
        colSlots = sectionMarginSlots[i];
        colLines = sectionLineCounts[i];
        colVLines = secVLines;
        hasSectionInCol = true;
      } else {
        colH += addedH;
        colFixedH += sectionFixedHeights[i];
        colSlots += sectionMarginSlots[i];
        colLines += sectionLineCounts[i];
        colVLines += secVLines;
        hasSectionInCol = true;
      }
    }

    if (colStart < sections.length) {
      tmpCols.push({ columnSections: sections.slice(colStart), startIndex: colStart });
      tmpHeights.push(colH);
      tmpFixedHeights.push(colFixedH);
      tmpSlots.push(colSlots);
      tmpLines.push(colLines);
      tmpVLines.push(colVLines);
    }

    if (tmpHeights.every((h) => h <= safeAvailColH)) {
      cuts.push(...tmpCuts);
      columns = tmpCols;
      colHeights.push(...tmpHeights);
      colFixedHeights.push(...tmpFixedHeights);
      colMarginSlots.push(...tmpSlots);
      colLineCounts.push(...tmpLines);
      colVisualLines.push(...tmpVLines);
    } else {
      // Fall through to balanced partitioning below when greedy overflows column 0
      const balanced = findBalancedColumnPartition(
        sections,
        sectionHeights,
        sectionFixedHeights,
        sectionMarginSlots,
        sectionLineCounts,
        lineWrapCounts,
        baseSectionGap,
        colCount,
      );
      cuts.push(...balanced.cuts);
      columns = balanced.columns;
      colHeights.push(...balanced.colHeights);
      colFixedHeights.push(...balanced.colFixedHeights);
      colMarginSlots.push(...balanced.colMarginSlots);
      colLineCounts.push(...balanced.colLineCounts);
      colVisualLines.push(...balanced.colVisualLines);
    }
  } else {
    const balanced = findBalancedColumnPartition(
      sections,
      sectionHeights,
      sectionFixedHeights,
      sectionMarginSlots,
      sectionLineCounts,
      lineWrapCounts,
      baseSectionGap,
      colCount,
    );
    cuts.push(...balanced.cuts);
    columns = balanced.columns;
    colHeights.push(...balanced.colHeights);
    colFixedHeights.push(...balanced.colFixedHeights);
    colMarginSlots.push(...balanced.colMarginSlots);
    colLineCounts.push(...balanced.colLineCounts);
    colVisualLines.push(...balanced.colVisualLines);
  }

  const maxColHeight = colHeights.length > 0 ? Math.max(...colHeights) : 0;
  const minColHeight = colHeights.length > 0 ? Math.min(...colHeights) : 0;
  const fits = maxColHeight <= safeAvailColH && !hasHorizontalOverflow;

  return {
    scale: s,
    lSize,
    cSize,
    colCount: columns.length,
    colWidthPx,
    markerColEm,
    markerColWidthPx,
    contentWidthPx,
    baseLineMargin,
    baseSectionGap,
    sectionHeights,
    sectionFixedHeights,
    sectionMarginSlots,
    lineWrapCounts,
    cuts,
    columns,
    colHeights,
    colFixedHeights,
    colMarginSlots,
    colLineCounts,
    colVisualLines,
    maxColHeight,
    minColHeight,
    maxWrapLines,
    totalVisualLines,
    hasHorizontalOverflow,
    fits,
  };
}

function findBalancedColumnPartition(
  sections: SongSection[],
  sectionHeights: number[],
  sectionFixedHeights: number[],
  sectionMarginSlots: number[],
  sectionLineCounts: number[],
  lineWrapCounts: number[][],
  baseSectionGap: number,
  colCount: number,
): {
  cuts: number[];
  columns: { columnSections: SongSection[]; startIndex: number }[];
  colHeights: number[];
  colFixedHeights: number[];
  colMarginSlots: number[];
  colLineCounts: number[];
  colVisualLines: number[];
} {
  const totalSections = sections.length;
  const effectiveCols = Math.min(colCount, totalSections);

  const buildFromCuts = (testCuts: number[]) => {
    const parts: { columnSections: SongSection[]; startIndex: number }[] = [];
    const heights: number[] = [];
    const fixedHeights: number[] = [];
    const slots: number[] = [];
    const lines: number[] = [];
    const vLines: number[] = [];
    let prev = 0;

    for (let k = 0; k <= testCuts.length; k++) {
      const cut = k < testCuts.length ? testCuts[k] : totalSections;
      if (cut <= prev || cut > totalSections) return null;
      const slice = sections.slice(prev, cut);
      let h = 0;
      let fixedH = 0;
      let sSlots = 0;
      let lCount = 0;
      let vCount = 0;
      for (let sIdx = 0; sIdx < slice.length; sIdx++) {
        const globalIdx = prev + sIdx;
        const secH = sectionHeights[globalIdx];
        h += sIdx === 0 ? secH : baseSectionGap + secH;
        fixedH += sectionFixedHeights[globalIdx];
        sSlots += sectionMarginSlots[globalIdx];
        lCount += sectionLineCounts[globalIdx];
        vCount += lineWrapCounts[globalIdx].reduce((sum, w) => sum + w, 0);
      }
      parts.push({ columnSections: slice, startIndex: prev });
      heights.push(h);
      fixedHeights.push(fixedH);
      slots.push(sSlots);
      lines.push(lCount);
      vLines.push(vCount);
      prev = cut;
    }
    return { cuts: testCuts, columns: parts, colHeights: heights, colFixedHeights: fixedHeights, colMarginSlots: slots, colLineCounts: lines, colVisualLines: vLines };
  };

  let bestScore = Infinity;
  let bestResult: ReturnType<typeof buildFromCuts> = null;

  const evaluateCandidate = (testCuts: number[]) => {
    const res = buildFromCuts(testCuts);
    if (!res) return;
    const maxH = Math.max(...res.colHeights);
    const minH = Math.min(...res.colHeights);
    // Minimize tallest column height first, then spread, with slight preference for fuller left column
    const leftBias = res.colHeights[0] < res.colHeights[res.colHeights.length - 1] ? 0.5 : 0;
    const score = maxH * 1000 + (maxH - minH) + leftBias;
    if (score < bestScore) {
      bestScore = score;
      bestResult = res;
    }
  };

  if (effectiveCols <= 1) {
    return buildFromCuts([])!;
  }

  if (effectiveCols === 2 || totalSections > 22) {
    if (effectiveCols === 2) {
      for (let c = 1; c < totalSections; c++) {
        evaluateCandidate([c]);
      }
    } else {
      // Greedy balanced cut for very large 3+ column songs
      const totalH = sectionHeights.reduce((a, b) => a + b, 0) + baseSectionGap * (totalSections - 1);
      const target = totalH / effectiveCols;
      const greedyCuts: number[] = [];
      let curH = 0;
      for (let i = 0; i < totalSections - 1; i++) {
        curH += curH === 0 ? sectionHeights[i] : baseSectionGap + sectionHeights[i];
        const remainingCols = effectiveCols - greedyCuts.length - 1;
        if (remainingCols > 0 && curH >= target && totalSections - (i + 1) >= remainingCols) {
          greedyCuts.push(i + 1);
          curH = 0;
        }
      }
      if (greedyCuts.length === effectiveCols - 1) {
        evaluateCandidate(greedyCuts);
      }
    }
  } else {
    const getCutsCombos = (startIdx: number, remainingCols: number, currentCuts: number[]) => {
      if (remainingCols === 1) {
        if (startIdx < totalSections) {
          evaluateCandidate(currentCuts);
        }
        return;
      }
      const maxCut = totalSections - (remainingCols - 1);
      for (let c = startIdx + 1; c <= maxCut; c++) {
        getCutsCombos(c, remainingCols - 1, [...currentCuts, c]);
      }
    };
    getCutsCombos(0, effectiveCols, []);
  }

  return bestResult ?? buildFromCuts([])!;
}

/**
 * Builds the ColumnBalancePlan metadata matching an evaluated greedy split.
 */
function buildColumnBalancePlan(
  sections: SongSection[],
  evaluation: LayoutEvaluation,
  availColH: number,
): ColumnBalancePlan {
  const plan: ColumnBalancePlan = {
    colCount: evaluation.colCount > 1 ? evaluation.colCount : 1,
    isMultiColumn: evaluation.colCount > 1,
    cuts: evaluation.cuts,
    orphanPrevented: true,
    strategy: evaluation.colCount > 1 ? 'inter-section-clean' : 'single-column',
    sections: sections.map((sec, idx) => {
      const secH = evaluation.sectionHeights[idx] || 0;
      const nonEmpty = sec.parsedLines
        .map((l, i) => ({ l, i }))
        .filter((x) => !x.l.isEmpty);
      const mustSplit = secH > availColH * 1.05 && nonEmpty.length >= 4;

      return {
        sectionIndex: idx,
        breakBeforeColumn: evaluation.cuts.includes(idx),
        avoidBreakInside: !mustSplit,
        orphanProtection: mustSplit
          ? {
              hasHeadGroup: true,
              headGroupCount: 2,
              hasTailGroup: true,
              tailGroupStartIndex: nonEmpty[nonEmpty.length - 2].i,
            }
          : {
              hasHeadGroup: false,
              headGroupCount: 0,
              hasTailGroup: false,
              tailGroupStartIndex: -1,
            },
      };
    }),
  };

  return plan;
}

/**
 * Priority-ordered extra space distribution:
 * Runs strictly AFTER font scale is finalized and ONLY when Smart Auto-scale &
 * smartSectionFilling are enabled and every column fits inside safeAvailColH.
 *
 * Priority: section gaps (up to `sectionMarginCap`) → line spacing (up to `maxLineHeight`).
 */
function buildSectionFillingPlanFromEval(
  evaluation: LayoutEvaluation,
  settings: LayoutSettingsInput,
  availColH: number,
  safeAvailColH: number,
): SmartSectionFillingPlan {
  const { baseLineMargin, baseSectionGap, lSize, maxColHeight, minColHeight } = evaluation;
  const heightUtilization = Math.round((maxColHeight / Math.max(1, availColH)) * 100);
  const wholeSongFitsWithRoom = maxColHeight < safeAvailColH - 0.5;
  const isEnabled =
    Boolean(settings.smartFit) && settings.smartSectionFilling !== false && wholeSongFitsWithRoom;

  const isSongShort =
    wholeSongFitsWithRoom && (heightUtilization < 90 || safeAvailColH - maxColHeight > 24);
  const hasUnevenColumns = evaluation.columns.length > 1 && maxColHeight - minColHeight > 15;

  const maxLineHeightMult =
    typeof settings.maxLineHeight === 'number' ? settings.maxLineHeight : 1.6;
  const sectionMarginCap =
    typeof settings.sectionMarginCap === 'number' ? settings.sectionMarginCap : 28;
  const maxLineMargin = Math.max(
    baseLineMargin,
    Math.round(lSize * Math.max(0, maxLineHeightMult - 1) * 10) / 10,
  );
  const maxExtraLine = Math.max(0, maxLineMargin - baseLineMargin);
  const maxExtraSectionGap = Math.max(0, sectionMarginCap - baseSectionGap);

  const columns: ColumnFillingInfo[] = evaluation.columns.map((col, idx) => {
    const colH = evaluation.colHeights[idx] || 0;
    const sectionCount = col.columnSections.length;
    const lineCount = evaluation.colLineCounts[idx] || 0;
    // Count only lines that actually carry bottom margin (non-last, non-chords-only lines per section)
    let marginLineSlots = 0;
    for (const sec of col.columnSections) {
      const pLines = sec.parsedLines || [];
      let nonEmptyCount = 0;
      for (const l of pLines) {
        if (!l.isEmpty && !(l.isRepetitionLine || isChunksOnlyChords(l.chunks))) {
          nonEmptyCount++;
        }
      }
      if (nonEmptyCount > 1) marginLineSlots += nonEmptyCount - 1;
    }

    if (!isEnabled) {
      return {
        columnIndex: idx,
        sectionCount,
        lineCount,
        marginLineSlots,
        estimatedHeight: Math.round(colH),
        extraLineSpacing: 0,
        lineMargin: baseLineMargin,
        extraSectionGap: 0,
        sectionGap: baseSectionGap,
        extraWhitespacePerGap: 0,
        showDecorativeSpacer: false,
      };
    }

    const budget = Math.max(0, safeAvailColH - colH);
    let extraSectionGap = 0;
    let extraLineSpacing = 0;

    // Step 1: Grow section gaps first up to sectionMarginCap within remaining column budget
    if (sectionCount > 1 && maxExtraSectionGap > 0 && budget > 1) {
      const gapCount = sectionCount - 1;
      const maxFitPerGap = Math.floor((budget / gapCount) * 10) / 10;
      extraSectionGap = Math.max(0, Math.min(maxExtraSectionGap, maxFitPerGap));
    }

    // Step 2: Spend any remaining budget on line spacing up to maxLineHeight
    const usedByGaps = extraSectionGap * Math.max(0, sectionCount - 1);
    const remainingBudget = Math.max(0, budget - usedByGaps);
    if (marginLineSlots > 0 && maxExtraLine > 0 && remainingBudget > 1) {
      const maxFitPerLine = Math.floor((remainingBudget / marginLineSlots) * 10) / 10;
      extraLineSpacing = Math.max(0, Math.min(maxExtraLine, maxFitPerLine));
    }

    const effectiveSectionGap = Math.min(
      Math.max(baseSectionGap, sectionMarginCap),
      Math.round((baseSectionGap + extraSectionGap) * 10) / 10,
    );
    const effectiveLineMargin = Math.min(
      maxLineMargin,
      Math.round((baseLineMargin + extraLineSpacing) * 10) / 10,
    );

    return {
      columnIndex: idx,
      sectionCount,
      lineCount,
      marginLineSlots,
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
    maxColHeight: Math.round(maxColHeight),
    minColHeight: Math.round(minColHeight),
    targetColHeight: Math.round(safeAvailColH),
    availColH: Math.round(availColH),
    heightUtilization,
    baseSectionGap,
    columns,
  };
}

/**
 * Solves uniform line-margin (and proportional section-gap) auto-fit for a chosen
 * fixed-font layout evaluation without ever changing font sizes (`scale = 1.0`).
 *
 * 1. When the song fits within `safeAvailColH` with room to spare, increases `lineMargin`
 *    (and keeps `sectionGap >= lineMargin * 1.4 + 3` so sections stay clearly grouped)
 *    to fill the available height inside page margins.
 * 2. When the song slightly overflows at `baseLineMargin`, tightens `lineMargin` down
 *    toward 0px (still keeping user font sizes fixed!) to avoid unnecessary overflow.
 */
function solveLineMarginFillingPlan(
  evaluation: LayoutEvaluation,
  settings: LayoutSettingsInput,
  availColH: number,
  safeAvailColH: number,
): {
  plan: SmartSectionFillingPlan;
  chosenLineMargin: number;
  chosenSectionGap: number;
  finalColHeights: number[];
  finalMaxColHeight: number;
  finalMinColHeight: number;
  fits: boolean;
} {
  const {
    baseLineMargin,
    baseSectionGap,
    lSize,
    columns,
    colFixedHeights,
    colMarginSlots,
    colLineCounts,
  } = evaluation;

  const evalHeights = (lm: number, sg: number): number[] =>
    columns.map((col, idx) => {
      const fixedH = colFixedHeights[idx] || 0;
      const slots = colMarginSlots[idx] || 0;
      const gaps = Math.max(0, col.columnSections.length - 1);
      return fixedH + slots * lm + gaps * sg;
    });

  const maxHAt = (lm: number, sg: number): number => {
    const hs = evalHeights(lm, sg);
    return hs.length > 0 ? Math.max(...hs) : 0;
  };

  let chosenLineMargin = baseLineMargin;
  let chosenSectionGap = baseSectionGap;

  const smartFitEnabled = settings.smartFit !== false;
  const expandSectionGaps = settings.smartSectionFilling !== false;

  if (smartFitEnabled && columns.length > 0) {
    const totalSlots = colMarginSlots.reduce((a, b) => a + b, 0);
    const totalGaps = columns.reduce((a, col) => a + Math.max(0, col.columnSections.length - 1), 0);
    const baseMaxH = maxHAt(baseLineMargin, baseSectionGap);

    const defaultMaxLineMargin = Math.max(18, Math.round(lSize * 2.0 * 10) / 10);
    const userMaxLineMargin =
      typeof settings.maxLineHeight === 'number' && settings.maxLineHeight > 1.6
        ? Math.round(lSize * (settings.maxLineHeight - 1) * 10) / 10
        : 0;
    const maxLineMargin = Math.max(
      baseLineMargin,
      userMaxLineMargin > 0 ? userMaxLineMargin : defaultMaxLineMargin,
    );
    const defaultMaxSectionGap = Math.max(
      baseSectionGap,
      Math.round(maxLineMargin * 1.6 * 10) / 10,
    );
    const userMaxSectionGap =
      typeof settings.sectionMarginCap === 'number' && settings.sectionMarginCap > 28
        ? settings.sectionMarginCap
        : 0;
    const maxSectionGap = Math.max(
      baseSectionGap,
      userMaxSectionGap > 0 ? userMaxSectionGap : defaultMaxSectionGap,
    );

    const sectionGapFor = (lm: number): number => {
      if (!expandSectionGaps) return baseSectionGap;
      return Math.min(
        maxSectionGap,
        Math.max(baseSectionGap, Math.round((lm * 1.4 + 3) * 10) / 10),
      );
    };

    if (baseMaxH <= safeAvailColH) {
      if (totalSlots > 0) {
        const cappedSectionGap = sectionGapFor(maxLineMargin);
        if (maxHAt(maxLineMargin, cappedSectionGap) <= safeAvailColH) {
          chosenLineMargin = maxLineMargin;
          chosenSectionGap = cappedSectionGap;
        } else {
          let lo = baseLineMargin;
          let hi = maxLineMargin;
          let bestLm = baseLineMargin;
          for (let i = 0; i < 24; i++) {
            const mid = (lo + hi) / 2;
            const sg = sectionGapFor(mid);
            if (maxHAt(mid, sg) <= safeAvailColH) {
              bestLm = mid;
              lo = mid;
            } else {
              hi = mid;
            }
          }
          chosenLineMargin = Math.max(baseLineMargin, Math.floor(bestLm * 10) / 10);
          chosenSectionGap = sectionGapFor(chosenLineMargin);
          while (
            chosenLineMargin > baseLineMargin &&
            maxHAt(chosenLineMargin, chosenSectionGap) > safeAvailColH
          ) {
            chosenLineMargin = Math.round((chosenLineMargin - 0.1) * 10) / 10;
            chosenSectionGap = sectionGapFor(chosenLineMargin);
          }
        }
      } else if (expandSectionGaps && totalGaps > 0) {
        let lo = baseSectionGap;
        let hi = maxSectionGap;
        let bestSg = baseSectionGap;
        for (let i = 0; i < 20; i++) {
          const mid = (lo + hi) / 2;
          if (maxHAt(baseLineMargin, mid) <= safeAvailColH) {
            bestSg = mid;
            lo = mid;
          } else {
            hi = mid;
          }
        }
        chosenSectionGap = Math.max(baseSectionGap, Math.floor(bestSg * 10) / 10);
      }
    } else {
      // Slightly over: tighten line margins toward 0 (still keeping font sizes strictly untouched)
      const minLineMargin = 0;
      const minSectionGap = Math.min(baseSectionGap, Math.max(4, Math.round(lSize * 0.4)));
      if (maxHAt(minLineMargin, minSectionGap) <= safeAvailColH) {
        let lo = 0;
        let hi = 1;
        let bestT = 0;
        for (let i = 0; i < 24; i++) {
          const mid = (lo + hi) / 2;
          const lm = minLineMargin + mid * (baseLineMargin - minLineMargin);
          const sg = minSectionGap + mid * (baseSectionGap - minSectionGap);
          if (maxHAt(lm, sg) <= safeAvailColH) {
            bestT = mid;
            lo = mid;
          } else {
            hi = mid;
          }
        }
        chosenLineMargin =
          Math.floor((minLineMargin + bestT * (baseLineMargin - minLineMargin)) * 10) / 10;
        chosenSectionGap =
          Math.floor((minSectionGap + bestT * (baseSectionGap - minSectionGap)) * 10) / 10;
      } else {
        chosenLineMargin = minLineMargin;
        chosenSectionGap = minSectionGap;
      }
    }
  }

  const finalColHeights = evalHeights(chosenLineMargin, chosenSectionGap);
  const finalMaxColHeight = finalColHeights.length > 0 ? Math.max(...finalColHeights) : 0;
  const finalMinColHeight = finalColHeights.length > 0 ? Math.min(...finalColHeights) : 0;
  const fits = finalMaxColHeight <= safeAvailColH && !evaluation.hasHorizontalOverflow;
  const heightUtilization = Math.round((finalMaxColHeight / Math.max(1, availColH)) * 100);
  const isSongShort =
    evaluation.maxColHeight < safeAvailColH - 0.5 &&
    (Math.round((evaluation.maxColHeight / Math.max(1, availColH)) * 100) < 90 ||
      safeAvailColH - evaluation.maxColHeight > 24);
  const hasUnevenColumns = columns.length > 1 && finalMaxColHeight - finalMinColHeight > 15;

  const extraLineSpacing = Math.round((chosenLineMargin - baseLineMargin) * 10) / 10;
  const extraSectionGap = Math.round((chosenSectionGap - baseSectionGap) * 10) / 10;

  const planColumns: ColumnFillingInfo[] = columns.map((col, idx) => ({
    columnIndex: idx,
    sectionCount: col.columnSections.length,
    lineCount: colLineCounts[idx] || 0,
    marginLineSlots: colMarginSlots[idx] || 0,
    estimatedHeight: Math.round(finalColHeights[idx] || 0),
    extraLineSpacing,
    lineMargin: chosenLineMargin,
    extraSectionGap,
    sectionGap: chosenSectionGap,
    extraWhitespacePerGap: extraSectionGap,
    showDecorativeSpacer: false,
  }));

  return {
    plan: {
      isSongShort,
      hasUnevenColumns,
      maxColHeight: Math.round(finalMaxColHeight),
      minColHeight: Math.round(finalMinColHeight),
      targetColHeight: Math.round(safeAvailColH),
      availColH: Math.round(availColH),
      heightUtilization,
      baseSectionGap,
      columns: planColumns,
    },
    chosenLineMargin,
    chosenSectionGap,
    finalColHeights,
    finalMaxColHeight,
    finalMinColHeight,
    fits,
  };
}

/**
 * Decides whether splitting a song that technically fits in 1 column into 2 balanced
 * columns gives users a meaningfully better layout (more space between lines and sections,
 * better page balance, and clean unbroken lines).
 */
function shouldPreferTwoColumnsOverOne(
  sections: SongSection[],
  singleEval: LayoutEvaluation,
  singleFilling: ReturnType<typeof solveLineMarginFillingPlan>,
  twoEval: LayoutEvaluation,
  twoFilling: ReturnType<typeof solveLineMarginFillingPlan>,
  isLandscape: boolean,
  safeAvailColH: number,
): boolean {
  if (sections.length < 2 || twoEval.columns.length !== 2 || !twoFilling.fits) {
    return false;
  }

  const totalNonEmptyLines = singleEval.colLineCounts.reduce((a, b) => a + b, 0);
  const minSectionsForSplit = isLandscape ? 2 : 3;
  const minLinesForSplit = isLandscape ? 10 : 12;
  if (sections.length < minSectionsForSplit || totalNonEmptyLines < minLinesForSplit) {
    return false;
  }

  // Avoid extreme lopsided splits (e.g., one tiny outro stranded in column 2)
  const colBalanceRatio = twoEval.minColHeight / Math.max(1, twoEval.maxColHeight);
  if (colBalanceRatio < 0.35) {
    return false;
  }

  const lSize = singleEval.lSize;
  const lineMarginGain = twoFilling.chosenLineMargin - singleFilling.chosenLineMargin;
  const sectionGapGain = twoFilling.chosenSectionGap - singleFilling.chosenSectionGap;

  // Must meaningfully increase spacing between lines and sections
  if (lineMarginGain < 3 && sectionGapGain < 5) {
    return false;
  }

  // Keep lines unbroken unless 1 column is genuinely cramped and 2 columns adds minimal wrap
  const extraVisualLines = twoEval.totalVisualLines - singleEval.totalVisualLines;
  const allowsMinimalWrap =
    singleFilling.chosenLineMargin < Math.max(10, lSize * 0.85) &&
    twoEval.maxWrapLines <= 2 &&
    extraVisualLines <= Math.max(1, Math.floor(singleEval.totalVisualLines * 0.08)) &&
    lineMarginGain >= 6;
  if (extraVisualLines > 0 && !allowsMinimalWrap) {
    return false;
  }

  // 1) Moderate or tight 1-column spacing: splitting into 2 columns noticeably improves readability
  const singleBaseFillRatio = singleEval.maxColHeight / Math.max(1, safeAvailColH);
  const singleIsCrowded =
    singleFilling.chosenLineMargin < Math.max(24, lSize * 2.0) || singleBaseFillRatio >= 0.62;
  if (singleIsCrowded && lineMarginGain >= 4) {
    return true;
  }

  // 2) Landscape pages with multiple sections: use both halves instead of leaving the right blank
  if (
    isLandscape &&
    (sections.length >= 3 || totalNonEmptyLines >= 12) &&
    (singleFilling.chosenLineMargin < Math.max(36, lSize * 3.0) || singleBaseFillRatio >= 0.55) &&
    lineMarginGain >= 4
  ) {
    return true;
  }

  return false;
}

/**
 * Computes the complete, verified single-page layout for a song using fixed user font sizes:
 * 1. Computes printable dimensions by subtracting page margins and heading height from paper size.
 * 2. Keeps font sizes strictly as configured (`scale = 1.0`).
 * 3. Uses 1 column for short/airy songs, or splits sections into 2 balanced columns when 1 column
 *    overflows or when 2 columns yields noticeably better line & section spacing without bad wrapping
 *    (and 3 balanced columns on landscape when 2 columns still overflow).
 * 4. When Smart Auto-scale is ON, increases space between lines (`lineMargin` and proportional
 *    `sectionGap`) to fit/fill the available page height.
 */
export function solveSongLayout(
  sections: SongSection[],
  settings: LayoutSettingsInput,
  options: SolveSongLayoutOptions = {},
): SolvedSongLayout {
  const baseLyricsSize = Number(settings.lyricsFontSize) || 12;
  const baseChordsSize = Number(settings.chordsFontSize) || 12;
  const metrics = resolveMetrics(settings, options.metrics);

  const pageMetrics = getLogicalPageMetrics(settings);
  const margins = getPageMargins(settings, options.docPageIndex);
  const usableW = Math.max(
    200,
    pageMetrics.logicalWidthPx - (margins.left + margins.right) * MM_TO_PX - 2,
  );
  const usableH = Math.max(
    200,
    pageMetrics.logicalHeightPx - (margins.top + margins.bottom) * MM_TO_PX - 2,
  );

  const headingMeasure = measureHeadingBlock(settings, usableW, options.heading, metrics);
  const availColH = Math.max(
    80,
    typeof options.availColHeightOverridePx === 'number' && options.availColHeightOverridePx > 0
      ? options.availColHeightOverridePx
      : usableH - headingMeasure.heightPx,
  );
  const safeAvailColH = availColH * SAFE_PAGE_FILL_RATIO;
  const optColCount = getOptimalColumnCount(sections, settings);

  if (!sections?.length) {
    const { baseLineMargin, baseSectionGap } = computeEffectiveBaseSpacing(
      settings,
      baseLyricsSize,
      1,
    );
    const emptyFilling: SmartSectionFillingPlan = {
      isSongShort: true,
      hasUnevenColumns: false,
      maxColHeight: 0,
      minColHeight: 0,
      targetColHeight: Math.round(safeAvailColH),
      availColH: Math.round(availColH),
      heightUtilization: 0,
      baseSectionGap,
      columns: [],
    };
    return {
      scale: 1,
      chosenLyricsFontSize: baseLyricsSize,
      chosenChordsFontSize: baseChordsSize,
      baseLyricsFontSize: baseLyricsSize,
      baseChordsFontSize: baseChordsSize,
      headingHeightPx: headingMeasure.heightPx,
      headingLines: headingMeasure.lines,
      availColH,
      safeAvailColH,
      colCount: optColCount,
      colWidthPx: usableW,
      markerColEm: 0,
      markerColWidthPx: 0,
      contentWidthPx: usableW,
      baseLineMargin,
      baseSectionGap,
      lineMargin: baseLineMargin,
      fits: true,
      wasDownscaled: false,
      wasUpscaled: false,
      belowReadableTarget: false,
      maxColHeight: 0,
      maxWrapLines: 1,
      totalVisualLines: 0,
      heightUtilization: 0,
      columnPlan: {
        colCount: 1,
        isMultiColumn: false,
        cuts: [],
        orphanPrevented: true,
        strategy: 'single-column',
        sections: [],
      },
      columns: [],
      columnDetails: [],
      sectionFillingPlan: emptyFilling,
      sectionHeightsPx: [],
      lineWrapCounts: [],
    };
  }

  const evalCols = (cols: number, mode: 'greedy' | 'balanced') =>
    evaluateLayoutAtScale(
      sections,
      settings,
      metrics,
      usableW,
      availColH,
      safeAvailColH,
      cols,
      1.0,
      mode,
    );

  // Step 1: Evaluate 1-column layout at user's fixed font size and base spacing
  const singleColEval = evalCols(1, 'greedy');
  let chosenEval = singleColEval;
  let precomputedFilling: ReturnType<typeof solveLineMarginFillingPlan> | null = null;
  const isLandscape = pageMetrics.logicalOrientation === 'landscape';

  // Step 2: If 1 column overflows (or has horizontal constraints), partition cleanly across columns
  if (!singleColEval.fits) {
    const multiColCount = Math.max(2, optColCount);
    let candidate = evalCols(multiColCount, 'balanced');

    // On wide landscape pages, allow 3 balanced columns if 2 columns still overflow
    if (
      !candidate.fits &&
      multiColCount === 2 &&
      isLandscape &&
      sections.length >= 3
    ) {
      const threeColCandidate = evalCols(3, 'balanced');
      if (
        threeColCandidate.fits ||
        (threeColCandidate.maxColHeight < candidate.maxColHeight &&
          !threeColCandidate.hasHorizontalOverflow)
      ) {
        candidate = threeColCandidate;
      }
    }

    if (
      candidate.fits ||
      candidate.maxColHeight < singleColEval.maxColHeight
    ) {
      chosenEval = candidate;
    }
  } else if (settings.smartFit !== false && sections.length >= 2) {
    // Even when 1 column fits, prefer 2 balanced columns if it noticeably improves
    // line & section spacing without introducing awkward line wrapping.
    const singleFilling = solveLineMarginFillingPlan(
      singleColEval,
      settings,
      availColH,
      safeAvailColH,
    );
    const twoColEval = evalCols(2, 'balanced');
    const twoFilling = solveLineMarginFillingPlan(
      twoColEval,
      settings,
      availColH,
      safeAvailColH,
    );

    if (
      shouldPreferTwoColumnsOverOne(
        sections,
        singleColEval,
        singleFilling,
        twoColEval,
        twoFilling,
        isLandscape,
        safeAvailColH,
      )
    ) {
      chosenEval = twoColEval;
      precomputedFilling = twoFilling;
    } else {
      precomputedFilling = singleFilling;
    }
  }

  // Step 3: Solve line margins (and proportional section gaps) to fill/fit available height
  const fillingResult =
    precomputedFilling ??
    solveLineMarginFillingPlan(chosenEval, settings, availColH, safeAvailColH);
  const sectionFillingPlan = fillingResult.plan;
  const columnPlan = buildColumnBalancePlan(sections, chosenEval, availColH);

  const columnDetails: SolvedColumnDetail[] = chosenEval.columns.map((col, idx) => {
    const fill = sectionFillingPlan.columns[idx];
    const finalH = fillingResult.finalColHeights[idx] ?? chosenEval.colHeights[idx] ?? 0;
    return {
      columnIndex: idx,
      startIndex: col.startIndex,
      sections: col.columnSections,
      baseHeight: Math.round(chosenEval.colHeights[idx] || 0),
      finalHeight: Math.round(finalH),
      sectionGap: fill?.sectionGap ?? fillingResult.chosenSectionGap,
      lineMargin: fill?.lineMargin ?? fillingResult.chosenLineMargin,
      visualLines: chosenEval.colVisualLines[idx] || 0,
    };
  });

  return {
    scale: 1,
    chosenLyricsFontSize: baseLyricsSize,
    chosenChordsFontSize: baseChordsSize,
    baseLyricsFontSize: baseLyricsSize,
    baseChordsFontSize: baseChordsSize,
    headingHeightPx: headingMeasure.heightPx,
    headingLines: headingMeasure.lines,
    availColH,
    safeAvailColH,
    colCount: chosenEval.colCount,
    colWidthPx: chosenEval.colWidthPx,
    markerColEm: chosenEval.markerColEm,
    markerColWidthPx: chosenEval.markerColWidthPx,
    contentWidthPx: chosenEval.contentWidthPx,
    baseLineMargin: chosenEval.baseLineMargin,
    baseSectionGap: chosenEval.baseSectionGap,
    lineMargin: fillingResult.chosenLineMargin,
    fits: fillingResult.fits,
    wasDownscaled: false,
    wasUpscaled: false,
    belowReadableTarget: baseLyricsSize < MIN_READABLE_LYRICS_FONT_SIZE,
    maxColHeight: Math.round(fillingResult.finalMaxColHeight),
    maxWrapLines: chosenEval.maxWrapLines,
    totalVisualLines: chosenEval.totalVisualLines,
    heightUtilization: sectionFillingPlan.heightUtilization,
    columnPlan,
    columns: chosenEval.columns,
    columnDetails,
    sectionFillingPlan,
    sectionHeightsPx: chosenEval.sectionHeights,
    lineWrapCounts: chosenEval.lineWrapCounts,
  };
}

/** Backwards-compatible wrapper delegating to `solveSongLayout`. */
export function computeSmartFitScale(
  sections: SongSection[],
  settings: LayoutSettingsInput,
  hasTitle: boolean = true,
  hasArtist: boolean = false,
): number {
  return solveSongLayout(sections, settings, {
    heading: { hasTitle, hasArtist },
    metrics: INTER_FONT_METRICS,
  }).scale;
}

/** Backwards-compatible greedy column balancer using exact font-metric line wrapping. */
export function computeSmartColumnBalance(
  sections: SongSection[],
  settings: LayoutSettingsInput,
  availColH: number,
  scale: number,
  metrics?: FontMetricsProvider,
): ColumnBalancePlan {
  if (!sections?.length) {
    return {
      colCount: 1,
      isMultiColumn: false,
      cuts: [],
      orphanPrevented: true,
      strategy: 'single-column',
      sections: [],
    };
  }
  const colCount = getOptimalColumnCount(sections, settings);
  if (colCount <= 1) {
    return {
      colCount: 1,
      isMultiColumn: false,
      cuts: [],
      orphanPrevented: true,
      strategy: 'single-column',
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
    };
  }

  const pageMetrics = getLogicalPageMetrics(settings);
  const margins = getPageMargins(settings);
  const usableW = Math.max(200, pageMetrics.logicalWidthPx - (margins.left + margins.right) * MM_TO_PX);
  const resolvedMetrics = resolveMetrics(settings, metrics);
  const evaluation = evaluateLayoutAtScale(
    sections,
    settings,
    resolvedMetrics,
    usableW,
    availColH,
    availColH,
    colCount,
    scale,
  );
  return buildColumnBalancePlan(sections, evaluation, availColH);
}

/** Splits sections into columns honoring the solver's cuts (including empty cuts = 1 col). */
export function partitionSectionsIntoColumns(
  sections: SongSection[],
  plan?: ColumnBalancePlan,
  colCount: number = 1,
): { columnSections: SongSection[]; startIndex: number }[] {
  if (!sections || sections.length === 0) return [];
  if (
    plan &&
    plan.strategy === 'single-column' &&
    plan.colCount <= 1 &&
    (!plan.cuts || plan.cuts.length === 0)
  ) {
    return [{ columnSections: sections, startIndex: 0 }];
  }
  const count = Math.max(1, colCount);
  if (count <= 1) {
    return [{ columnSections: sections, startIndex: 0 }];
  }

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

/**
 * Computes extra section gaps & line spacing strictly when the whole song fits
 * inside `availColH * SAFE_PAGE_FILL_RATIO`. Uses exact font-metric line wrapping.
 */
export function computeSmartSectionFilling(
  columns: { columnSections: SongSection[]; startIndex: number }[],
  settings: LayoutSettingsInput,
  availColH: number,
  scale: number,
  metrics?: FontMetricsProvider,
): SmartSectionFillingPlan {
  const baseLyricsSize = Number(settings.lyricsFontSize) || 12;
  const baseChordsSize = Number(settings.chordsFontSize) || 12;
  const lSize = baseLyricsSize * scale;
  const cSize = baseChordsSize * scale;
  const { baseLineMargin, baseSectionGap } = computeEffectiveBaseSpacing(settings, baseLyricsSize, scale);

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

  const showChords = settings.showChords ?? true;
  const resolvedMetrics = resolveMetrics(settings, metrics);
  const lyricStyle = { italic: Boolean(settings.lyricsItalic) };
  const chordStyle = { bold: true, italic: Boolean(settings.chordsItalic) };

  // Compute exact column content width using the same rules as `solveSongLayout`
  const allSections = columns.flatMap((c) => c.columnSections);
  const hasPageSpec = Boolean(settings.pageFormat || settings.orientation || settings.pagesPerSheet);
  let contentWidthPx = Infinity;
  if (hasPageSpec) {
    const pageMetrics = getLogicalPageMetrics(settings);
    const margins = getPageMargins(settings);
    const usableW = Math.max(200, pageMetrics.logicalWidthPx - (margins.left + margins.right) * MM_TO_PX);
    const colGap = columns.length > 1 ? PRINT_COLUMN_GAP_PX : 0;
    const colWidthPx = (usableW - colGap * (columns.length - 1)) / Math.max(1, columns.length);
    const { markerColWidthPx } = computeMarkerColumnWidth(allSections, lSize, resolvedMetrics);
    const showSectionLines = settings.showSectionLines !== false;
    const sectionChromePx = showSectionLines ? lSize * 0.22 + SECTION_LINE_PADDING_LEFT_PX : 0;
    contentWidthPx = Math.max(36, colWidthPx - markerColWidthPx - sectionChromePx);
  }

  const colLineCounts: number[] = [];
  const colHeights: number[] = [];
  const colVisualLines: number[] = [];

  for (const col of columns) {
    let colH = 0;
    let colLines = 0;
    let colVLines = 0;

    col.columnSections.forEach((sec, sIdx) => {
      const pLines = sec.parsedLines || [];
      const nonEmptyIndices: number[] = [];
      for (let i = 0; i < pLines.length; i++) {
        if (!pLines[i].isEmpty) nonEmptyIndices.push(i);
      }
      const lastNonEmptyIdx =
        nonEmptyIndices.length > 0 ? nonEmptyIndices[nonEmptyIndices.length - 1] : -1;

      let secH = 0;
      if (sec.marker && nonEmptyIndices.length === 0) {
        secH += Math.max(lSize + 4, Math.round(lSize + 6));
      }

      for (let i = 0; i < pLines.length; i++) {
        const line = pLines[i];
        if (line.isEmpty) {
          secH += EMPTY_LINE_HEIGHT_PX;
          colVLines += 1;
          continue;
        }
        const measured = Number.isFinite(contentWidthPx)
          ? measureLineWrapAndBox(
              line,
              lSize,
              cSize,
              contentWidthPx,
              showChords,
              resolvedMetrics,
              lyricStyle,
              chordStyle,
            )
          : {
              visualRows: 1,
              maxBoxWidth: 0,
              isChordsOnly: line.isRepetitionLine === true || isChunksOnlyChords(line.chunks),
            };
        colVLines += measured.visualRows;
        secH += exactLineHeightPx(
          line,
          measured.visualRows,
          measured.isChordsOnly,
          lSize,
          cSize,
          showChords,
          baseLineMargin,
          i !== lastNonEmptyIdx,
        );
      }

      colH += secH;
      colLines += Math.max(1, nonEmptyIndices.length);
      if (sIdx < col.columnSections.length - 1) {
        colH += baseSectionGap;
      }
    });

    colHeights.push(colH);
    colLineCounts.push(colLines);
    colVisualLines.push(colVLines);
  }

  const maxColHeight = colHeights.length > 0 ? Math.max(...colHeights) : 0;
  const minColHeight = colHeights.length > 0 ? Math.min(...colHeights) : 0;
  const safeAvailColH = availColH * SAFE_PAGE_FILL_RATIO;

  const syntheticEval: LayoutEvaluation = {
    scale,
    lSize,
    cSize,
    colCount: columns.length,
    colWidthPx: 0,
    markerColEm: 0,
    markerColWidthPx: 0,
    contentWidthPx,
    baseLineMargin,
    baseSectionGap,
    sectionHeights: [],
    sectionFixedHeights: [],
    sectionMarginSlots: [],
    lineWrapCounts: [],
    cuts: [],
    columns,
    colHeights,
    colFixedHeights: [],
    colMarginSlots: [],
    colLineCounts,
    colVisualLines,
    maxColHeight,
    minColHeight,
    maxWrapLines: 1,
    totalVisualLines: colVisualLines.reduce((a, b) => a + b, 0),
    hasHorizontalOverflow: false,
    fits: maxColHeight <= safeAvailColH,
  };

  // Honor explicit `smartSectionFilling` even when callers invoke this helper directly
  // without passing `smartFit: true` (e.g. unit tests / standalone inspection).
  const settingsWithFit =
    settings.smartFit === undefined ? { ...settings, smartFit: true } : settings;
  return buildSectionFillingPlanFromEval(syntheticEval, settingsWithFit, availColH, safeAvailColH);
}

/**
 * Debug HUD snapshot powered by the exact same `solveSongLayout` solver.
 */
export function computeSongFitDebug(
  song: Song,
  index: number,
  settings: PrintSettings,
): SongFitDebugInfo {
  const { title, inlineSuffix, hasSubtitle } = getSongHeadingParts(song, `Song #${index + 1}`);
  const songMeta =
    settings.showSongMeta !== false
      ? getSongMetaInfo(song)
      : { key: '', capo: '', parts: [] as string[], label: '' };
  const text = song.text || song.content || song.lyrics || '';
  const sections = parseSongContent(text);
  const rawLines = text ? text.split('\n') : [];
  const rawLinesCount = rawLines.length;
  const nonEmptyLinesCount = rawLines.filter((l) => l.trim().length > 0).length;
  const sectionLinesCount = sections.reduce((acc, s) => acc + s.lines.length, 0);

  const solved = solveSongLayout(sections, settings, {
    heading: {
      title,
      inlineSuffix,
      metaLabel: songMeta.label,
      hasTitle: Boolean(title),
      hasArtist: hasSubtitle,
    },
  });

  const sectionsDetail = sections.map((sec, i) => ({
    marker: sec.marker || `[Part ${i + 1}]`,
    lineCount: sec.lines.length,
    estimatedHeight: Math.round(solved.sectionHeightsPx[i] || 0),
  }));

  return {
    songIndex: index,
    title,
    artist: song.artist || song.author || song.authorLabel || song.interpreter || '',
    totalLines: nonEmptyLinesCount,
    rawLinesCount,
    nonEmptyLinesCount,
    sectionLinesCount,
    sectionsCount: sections.length,
    visualLinesAtScale: solved.totalVisualLines,
    baseLyricsFontSize: solved.baseLyricsFontSize,
    baseChordsFontSize: solved.baseChordsFontSize,
    baseTitleFontSize: Number(settings.titleFontSize) || 16,
    computedScale: solved.scale,
    chosenLyricsFontSize: solved.chosenLyricsFontSize,
    chosenChordsFontSize: solved.chosenChordsFontSize,
    minFontSizeConstraint: MIN_READABLE_LYRICS_FONT_SIZE,
    isMinConstraintActive: solved.belowReadableTarget,
    calculatedHeight: solved.maxColHeight,
    availColHeight: Math.round(solved.availColH),
    heightUtilization: solved.heightUtilization,
    columns: solved.colCount,
    maxWrapLines: solved.maxWrapLines,
    pageFormat: settings.pageFormat,
    orientation: settings.orientation,
    smartFitEnabled: Boolean(settings.smartFit),
    smartSectionFilling: {
      isSongShort: solved.sectionFillingPlan.isSongShort,
      hasUnevenColumns: solved.sectionFillingPlan.hasUnevenColumns,
      heightUtilization: solved.sectionFillingPlan.heightUtilization,
      extraLineSpacing: solved.sectionFillingPlan.columns[0]?.extraLineSpacing || 0,
      extraSectionGap: solved.sectionFillingPlan.columns[0]?.extraSectionGap || 0,
      extraWhitespacePerGap: solved.sectionFillingPlan.columns[0]?.extraSectionGap || 0,
    },
    sectionsDetail,
    columnBalancing: {
      isBalanced: solved.fits,
      orphanPrevented: solved.columnPlan.orphanPrevented,
      strategy: solved.columnPlan.strategy,
      sections: solved.columnPlan.sections,
    },
  };
}

/** Returns original color (dark mode support removed). */
export function getDisplayColor(colorHex: string): string {
  return colorHex;
}

/**
 * Returns the solved base line margin at scale `s`.
 * Kept for backwards compatibility; callers should prefer `solveSongLayout`.
 */
export function computeSmartFitLineMargin(
  _sections: SongSection[],
  settings: LayoutSettingsInput,
  _hasTitle: boolean = true,
  _hasArtist: boolean = false,
  scale: number = 1.0,
): number {
  const baseLyricsSize = Number(settings.lyricsFontSize) || 12;
  return computeEffectiveBaseSpacing(settings, baseLyricsSize, scale).baseLineMargin;
}
