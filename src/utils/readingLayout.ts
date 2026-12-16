import type { SongSection } from './layoutConstants';

export type ReadingOrientation = 'portrait' | 'landscape';
export type ReadingViewportMode =
  | 'mobile-portrait'
  | 'mobile-landscape'
  | 'tablet-portrait'
  | 'desktop-landscape';

export interface ReadingLayoutMetrics {
  orientation: ReadingOrientation;
  mode: ReadingViewportMode;
  columns: 1 | 2;
  lyricsFontSize: number;
  chordsFontSize: number;
  titleFontSize: number;
  artistFontSize: number;
  lineMargin: number;
  sectionGap: number;
  feedGap: number;
  cardMaxWidth: string;
  targetSpreadHeightPx?: number;
}

const DEFAULT_USER_FONT_SIZE = 18;

function clamp(min: number, val: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function roundOneDecimal(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Computes responsive typography, orientation, and 1- vs 2-column reading layout
 * tailored to the current viewport width, height, and orientation (inspired by kytario.com).
 *
 * - Mobile / Tablet Portrait: 1 full-width/centered column, fluid width-scaled font
 * - Mobile Landscape (short wide screen): 2 side-by-side columns, width-scaled font
 * - Desktop / Tablet Landscape: 2-column sheet spread fitted to both width and height
 */
export function computeReadingLayoutMetrics(
  viewportWidth: number,
  viewportHeight: number,
  userFontSize: number = DEFAULT_USER_FONT_SIZE,
): ReadingLayoutMetrics {
  const w = Math.max(240, Number(viewportWidth) || 1000);
  const h = Math.max(240, Number(viewportHeight) || 900);
  const userBase = clamp(12, Number(userFontSize) || DEFAULT_USER_FONT_SIZE, 32);
  const zoomFactor = userBase / DEFAULT_USER_FONT_SIZE;

  const orientation: ReadingOrientation = w > h ? 'landscape' : 'portrait';

  let mode: ReadingViewportMode;
  let columns: 1 | 2;
  let autoBase: number;
  let feedGap: number;
  let cardMaxWidth: string;
  let availH = Math.max(360, h - 108);

  if (orientation === 'portrait' && w < 640) {
    mode = 'mobile-portrait';
    columns = 1;
    const availW = Math.max(240, w - 16);
    autoBase = clamp(12.5, availW / 26, 16.5);
    feedGap = 10;
    cardMaxWidth = '100%';
  } else if (orientation === 'landscape' && w >= 560 && h < 540) {
    mode = 'mobile-landscape';
    columns = 2;
    const availW = Math.max(480, w - 24);
    autoBase = clamp(12.5, availW / 56, 16);
    feedGap = 12;
    cardMaxWidth = '100%';
  } else if ((orientation === 'landscape' && w >= 760 && h >= 540) || w >= 1080) {
    mode = 'desktop-landscape';
    columns = 2;
    const availW = Math.max(600, w - 48);
    availH = Math.max(380, h - 108);
    autoBase = clamp(13.5, Math.min(availW / 60, availH / 44), 20.5);
    feedGap = 20;
    cardMaxWidth = 'min(100%, 72em)';
  } else {
    mode = 'tablet-portrait';
    columns = 1;
    const availW = Math.max(280, Math.min(w - 32, 768));
    autoBase = w < 640 ? clamp(12.5, availW / 30, 15.5) : clamp(16, availW / 40, 19.5);
    feedGap = 16;
    cardMaxWidth = w < 640 ? '100%' : '48rem';
  }

  const lyricsFontSize = roundOneDecimal(clamp(11, autoBase * zoomFactor, 32));
  const chordsFontSize = Math.max(10, roundOneDecimal(lyricsFontSize * 0.9));
  const titleFontSize = Math.round(lyricsFontSize * 1.35);
  const artistFontSize = Math.round(lyricsFontSize * 0.95);
  const lineMargin = Math.max(5, Math.round(lyricsFontSize * 0.35));
  const sectionGap = Math.max(12, Math.round(lyricsFontSize * 0.95));

  const targetSpreadHeightPx =
    mode === 'desktop-landscape'
      ? Math.round(Math.min(lyricsFontSize * 28, Math.max(320, availH * 0.65)))
      : undefined;

  return {
    orientation,
    mode,
    columns,
    lyricsFontSize,
    chordsFontSize,
    titleFontSize,
    artistFontSize,
    lineMargin,
    sectionGap,
    feedGap,
    cardMaxWidth,
    targetSpreadHeightPx,
  };
}

function estimateReadingSectionUnits(sec: SongSection, showChords: boolean): number {
  let units = 1.4;
  for (const line of sec.parsedLines) {
    if (line.isEmpty) {
      units += 0.6;
    } else if (
      line.isRepetitionLine ||
      !line.chunks?.some((c) => c.text && c.text.trim().length > 0 && !c.isSectionRef)
    ) {
      units += 1.1;
    } else if (line.hasChords && showChords) {
      units += 1.75;
    } else {
      units += 1.05;
    }
  }
  return units;
}

/**
 * Balances song sections across 1 or 2 columns for Reading Mode without cropping
 * or splitting chords mid-section unless the song has a single unmarked block.
 */
export function partitionReadingSectionsIntoColumns(
  sections: SongSection[],
  targetColumns: 1 | 2,
  showChords: boolean = true,
): { columnSections: SongSection[]; startIndex: number }[] {
  if (!sections || sections.length === 0) {
    return [{ startIndex: 0, columnSections: [] }];
  }
  if (targetColumns <= 1) {
    return [{ startIndex: 0, columnSections: sections }];
  }

  if (sections.length === 1) {
    const source = sections[0];
    const nonEmptyCount = source.parsedLines.filter((l) => !l.isEmpty).length;
    if (nonEmptyCount <= 5) {
      return [{ startIndex: 0, columnSections: sections }];
    }

    const totalLines = source.parsedLines.length;
    const idealMid = Math.ceil(totalLines / 2);
    // Prefer splitting cleanly on an empty line near the midpoint if one exists
    let splitIdx = idealMid;
    let bestEmptyDist = Infinity;
    for (let i = 2; i < totalLines - 2; i++) {
      if (source.parsedLines[i].isEmpty) {
        const dist = Math.abs(i - idealMid);
        if (dist < bestEmptyDist && dist <= Math.max(2, Math.floor(totalLines * 0.25))) {
          bestEmptyDist = dist;
          splitIdx = i + 1;
        }
      }
    }

    const firstLines = source.parsedLines.slice(0, splitIdx);
    const secondLines = source.parsedLines.slice(splitIdx);
    if (secondLines.every((l) => l.isEmpty)) {
      return [{ startIndex: 0, columnSections: sections }];
    }

    return [
      {
        startIndex: 0,
        columnSections: [
          {
            ...source,
            lines: firstLines.map((l) => l.raw),
            parsedLines: firstLines,
          },
        ],
      },
      {
        startIndex: 0,
        columnSections: [
          {
            ...source,
            marker: '',
            lines: secondLines.map((l) => l.raw),
            parsedLines: secondLines,
          },
        ],
      },
    ];
  }

  const heights = sections.map((sec) => estimateReadingSectionUnits(sec, showChords));
  const totalHeight = heights.reduce((acc, h) => acc + h, 0);

  let bestCut = 1;
  let bestScore = Infinity;
  let leftSum = 0;

  for (let k = 1; k < sections.length; k++) {
    leftSum += heights[k - 1];
    const rightSum = totalHeight - leftSum;
    // Slight bias so column 1 is >= column 2 on equal splits
    const imbalance = Math.abs(leftSum - rightSum) + (rightSum > leftSum ? 0.25 : 0);
    if (imbalance < bestScore) {
      bestScore = imbalance;
      bestCut = k;
    }
  }

  return [
    { startIndex: 0, columnSections: sections.slice(0, bestCut) },
    { startIndex: bestCut, columnSections: sections.slice(bestCut) },
  ];
}
