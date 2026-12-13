/**
 * Page geometry helpers: centralized paper formats, N-up/booklet sheet imposition,
 * prepress crop/registration mark coordinates, and margin resolution for single
 * and book (facing-page) layouts.
 * Shared by the on-screen preview, the layout engine, and the PDF worker.
 */
import type { ImpositionMode, PageFormat, PagesPerSheet, PrintSettings } from '../types';

export const MM_TO_PX = 96 / 25.4; // 3.7795275590551185 (CSS 96 DPI)
export const MM_TO_PT = 72 / 25.4; // 2.834645669291339 (PDF 72 DPI)

export interface PaperFormatSpec {
  id: PageFormat;
  label: string;
  shortLabel: string;
  category: 'iso-a' | 'iso-b' | 'na' | 'press';
  widthMm: number;
  heightMm: number;
  dimensionsText: string;
  cssWidthPortrait: string;
  cssHeightPortrait: string;
  cssPageKeyword?: string;
}

export const PAPER_FORMAT_SPECS: Record<PageFormat, PaperFormatSpec> = {
  A3: {
    id: 'A3',
    label: 'A3 (297×420 mm)',
    shortLabel: 'A3',
    category: 'iso-a',
    widthMm: 297,
    heightMm: 420,
    dimensionsText: '297×420 mm',
    cssWidthPortrait: '297mm',
    cssHeightPortrait: '420mm',
    cssPageKeyword: 'A3',
  },
  A4: {
    id: 'A4',
    label: 'A4 (210×297 mm)',
    shortLabel: 'A4',
    category: 'iso-a',
    widthMm: 210,
    heightMm: 297,
    dimensionsText: '210×297 mm',
    cssWidthPortrait: '210mm',
    cssHeightPortrait: '297mm',
    cssPageKeyword: 'A4',
  },
  A5: {
    id: 'A5',
    label: 'A5 (148×210 mm)',
    shortLabel: 'A5',
    category: 'iso-a',
    widthMm: 148,
    heightMm: 210,
    dimensionsText: '148×210 mm',
    cssWidthPortrait: '148mm',
    cssHeightPortrait: '210mm',
    cssPageKeyword: 'A5',
  },
  A6: {
    id: 'A6',
    label: 'A6 (105×148 mm)',
    shortLabel: 'A6',
    category: 'iso-a',
    widthMm: 105,
    heightMm: 148,
    dimensionsText: '105×148 mm',
    cssWidthPortrait: '105mm',
    cssHeightPortrait: '148mm',
  },
  B4: {
    id: 'B4',
    label: 'B4 ISO (250×353 mm)',
    shortLabel: 'B4',
    category: 'iso-b',
    widthMm: 250,
    heightMm: 353,
    dimensionsText: '250×353 mm',
    cssWidthPortrait: '250mm',
    cssHeightPortrait: '353mm',
    cssPageKeyword: 'B4',
  },
  B5: {
    id: 'B5',
    label: 'B5 ISO (176×250 mm)',
    shortLabel: 'B5',
    category: 'iso-b',
    widthMm: 176,
    heightMm: 250,
    dimensionsText: '176×250 mm',
    cssWidthPortrait: '176mm',
    cssHeightPortrait: '250mm',
    cssPageKeyword: 'B5',
  },
  Letter: {
    id: 'Letter',
    label: 'US Letter (8.5×11 in)',
    shortLabel: 'Letter',
    category: 'na',
    widthMm: 215.9,
    heightMm: 279.4,
    dimensionsText: '8.5×11 in',
    cssWidthPortrait: '8.5in',
    cssHeightPortrait: '11in',
    cssPageKeyword: 'letter',
  },
  Legal: {
    id: 'Legal',
    label: 'US Legal (8.5×14 in)',
    shortLabel: 'Legal',
    category: 'na',
    widthMm: 215.9,
    heightMm: 355.6,
    dimensionsText: '8.5×14 in',
    cssWidthPortrait: '8.5in',
    cssHeightPortrait: '14in',
    cssPageKeyword: 'legal',
  },
  Tabloid: {
    id: 'Tabloid',
    label: 'Tabloid / Ledger (11×17 in)',
    shortLabel: 'Tabloid',
    category: 'na',
    widthMm: 279.4,
    heightMm: 431.8,
    dimensionsText: '11×17 in',
    cssWidthPortrait: '11in',
    cssHeightPortrait: '17in',
    cssPageKeyword: 'ledger',
  },
  Statement: {
    id: 'Statement',
    label: 'Half Letter (5.5×8.5 in)',
    shortLabel: 'Half Letter',
    category: 'na',
    widthMm: 139.7,
    heightMm: 215.9,
    dimensionsText: '5.5×8.5 in',
    cssWidthPortrait: '5.5in',
    cssHeightPortrait: '8.5in',
  },
  SRA3: {
    id: 'SRA3',
    label: 'SRA3 Press (320×450 mm)',
    shortLabel: 'SRA3',
    category: 'press',
    widthMm: 320,
    heightMm: 450,
    dimensionsText: '320×450 mm',
    cssWidthPortrait: '320mm',
    cssHeightPortrait: '450mm',
  },
  SRA4: {
    id: 'SRA4',
    label: 'SRA4 Press (225×320 mm)',
    shortLabel: 'SRA4',
    category: 'press',
    widthMm: 225,
    heightMm: 320,
    dimensionsText: '225×320 mm',
    cssWidthPortrait: '225mm',
    cssHeightPortrait: '320mm',
  },
};

export const PAPER_FORMAT_GROUPS: Array<{
  label: string;
  formats: PaperFormatSpec[];
}> = [
  {
    label: 'ISO A Series',
    formats: [
      PAPER_FORMAT_SPECS.A3,
      PAPER_FORMAT_SPECS.A4,
      PAPER_FORMAT_SPECS.A5,
      PAPER_FORMAT_SPECS.A6,
    ],
  },
  {
    label: 'ISO B Series',
    formats: [PAPER_FORMAT_SPECS.B4, PAPER_FORMAT_SPECS.B5],
  },
  {
    label: 'North American',
    formats: [
      PAPER_FORMAT_SPECS.Letter,
      PAPER_FORMAT_SPECS.Legal,
      PAPER_FORMAT_SPECS.Tabloid,
      PAPER_FORMAT_SPECS.Statement,
    ],
  },
  {
    label: 'Commercial Press (Oversize Trim)',
    formats: [PAPER_FORMAT_SPECS.SRA3, PAPER_FORMAT_SPECS.SRA4],
  },
];

export function isValidPageFormat(value: unknown): value is PageFormat {
  return typeof value === 'string' && value in PAPER_FORMAT_SPECS;
}

export function normalizePagesPerSheet(value: unknown): PagesPerSheet {
  if (value === 2 || value === 4 || value === 6 || value === 8) return value;
  return 1;
}

export function normalizeImpositionMode(
  value: unknown,
  pagesPerSheet: PagesPerSheet,
): ImpositionMode {
  if (pagesPerSheet === 2 && value === 'booklet') return 'booklet';
  return 'sequential';
}

export interface PaperDimensions {
  format: PageFormat;
  orientation: 'portrait' | 'landscape';
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
  widthPt: number;
  heightPt: number;
  cssWidth: string;
  cssHeight: string;
  cssPageKeyword?: string;
}

export function getPaperDimensions(
  format: unknown = 'A4',
  orientation: 'portrait' | 'landscape' = 'portrait',
): PaperDimensions {
  const safeFormat: PageFormat = isValidPageFormat(format) ? format : 'A4';
  const spec = PAPER_FORMAT_SPECS[safeFormat];
  const isLandscape = orientation === 'landscape';

  const widthMm = isLandscape ? spec.heightMm : spec.widthMm;
  const heightMm = isLandscape ? spec.widthMm : spec.heightMm;

  return {
    format: safeFormat,
    orientation: isLandscape ? 'landscape' : 'portrait',
    widthMm,
    heightMm,
    widthPx: widthMm * MM_TO_PX,
    heightPx: heightMm * MM_TO_PX,
    widthPt: widthMm * MM_TO_PT,
    heightPt: heightMm * MM_TO_PT,
    cssWidth: isLandscape ? spec.cssHeightPortrait : spec.cssWidthPortrait,
    cssHeight: isLandscape ? spec.cssWidthPortrait : spec.cssHeightPortrait,
    cssPageKeyword: spec.cssPageKeyword,
  };
}

export interface SheetGrid {
  cols: number;
  rows: number;
}

export function getSheetGrid(
  pagesPerSheet: PagesPerSheet,
  orientation: 'portrait' | 'landscape',
): SheetGrid {
  const isLand = orientation === 'landscape';
  switch (pagesPerSheet) {
    case 2:
      return isLand ? { cols: 2, rows: 1 } : { cols: 1, rows: 2 };
    case 4:
      return { cols: 2, rows: 2 };
    case 6:
      return isLand ? { cols: 3, rows: 2 } : { cols: 2, rows: 3 };
    case 8:
      return isLand ? { cols: 4, rows: 2 } : { cols: 2, rows: 4 };
    case 1:
    default:
      return { cols: 1, rows: 1 };
  }
}

export interface SmartOutputSheet {
  sheetFormat: PageFormat;
  sheetOrientation: 'portrait' | 'landscape';
}

/**
 * Selects the optimal physical output sheet format and orientation for placing
 * `pagesPerSheet` logical pages of `(pageFormat, pageOrientation)`.
 */
export function getSmartOutputSheet(
  pageFormat: unknown = 'A4',
  pageOrientation: 'portrait' | 'landscape' = 'portrait',
  pagesPerSheet: unknown = 1,
): SmartOutputSheet {
  const pageDims = getPaperDimensions(pageFormat, pageOrientation);
  const normalizedN = normalizePagesPerSheet(pagesPerSheet);

  if (normalizedN === 1) {
    return {
      sheetFormat: pageDims.format,
      sheetOrientation: pageDims.orientation,
    };
  }

  const pageSpec = PAPER_FORMAT_SPECS[pageDims.format];
  const familySpecs = Object.values(PAPER_FORMAT_SPECS).filter(
    (spec) => spec.category === pageSpec.category,
  );
  const candidates = familySpecs.length > 0 ? familySpecs : [pageSpec];

  interface EvaluatedCandidate {
    sheetFormat: PageFormat;
    sheetOrientation: 'portrait' | 'landscape';
    fitScale: number;
    utilization: number;
    sheetAreaMm2: number;
    fitsUnscaled: boolean;
    sameFormat: boolean;
    sameOrientation: boolean;
  }

  const evaluated: EvaluatedCandidate[] = [];
  const totalPageAreaMm2 = normalizedN * pageDims.widthMm * pageDims.heightMm;

  for (const spec of candidates) {
    for (const orient of ['portrait', 'landscape'] as const) {
      const sheetDims = getPaperDimensions(spec.id, orient);
      const { cols, rows } = getSheetGrid(normalizedN, orient);
      const cellW = sheetDims.widthMm / cols;
      const cellH = sheetDims.heightMm / rows;
      const fitScale = Math.min(cellW / pageDims.widthMm, cellH / pageDims.heightMm);
      const sheetAreaMm2 = sheetDims.widthMm * sheetDims.heightMm;
      const utilization = (totalPageAreaMm2 * fitScale * fitScale) / sheetAreaMm2;

      evaluated.push({
        sheetFormat: spec.id,
        sheetOrientation: orient,
        fitScale,
        utilization,
        sheetAreaMm2,
        fitsUnscaled: fitScale >= 0.995,
        sameFormat: spec.id === pageDims.format,
        sameOrientation: orient === pageDims.orientation,
      });
    }
  }

  const unscaledFits = evaluated.filter((c) => c.fitsUnscaled);
  if (unscaledFits.length > 0) {
    unscaledFits.sort((a, b) => {
      if (Math.abs(a.sheetAreaMm2 - b.sheetAreaMm2) > 1) {
        return a.sheetAreaMm2 - b.sheetAreaMm2;
      }
      if (Math.abs(b.utilization - a.utilization) > 0.001) {
        return b.utilization - a.utilization;
      }
      if (Math.abs(b.fitScale - a.fitScale) > 0.001) {
        return b.fitScale - a.fitScale;
      }
      if (a.sameFormat !== b.sameFormat) return a.sameFormat ? -1 : 1;
      return 0;
    });
    return {
      sheetFormat: unscaledFits[0].sheetFormat,
      sheetOrientation: unscaledFits[0].sheetOrientation,
    };
  }

  evaluated.sort((a, b) => {
    if (Math.abs(b.fitScale - a.fitScale) > 0.002) {
      return b.fitScale - a.fitScale;
    }
    if (Math.abs(b.utilization - a.utilization) > 0.002) {
      return b.utilization - a.utilization;
    }
    if (Math.abs(a.sheetAreaMm2 - b.sheetAreaMm2) > 1) {
      return a.sheetAreaMm2 - b.sheetAreaMm2;
    }
    if (a.sameFormat !== b.sameFormat) return a.sameFormat ? -1 : 1;
    if (a.sameOrientation !== b.sameOrientation) return a.sameOrientation ? -1 : 1;
    return 0;
  });

  return {
    sheetFormat: evaluated[0].sheetFormat,
    sheetOrientation: evaluated[0].sheetOrientation,
  };
}

export function isSmartOutputSheetMatch(
  pageFormat: unknown,
  pageOrientation: 'portrait' | 'landscape',
  pagesPerSheet: unknown,
  sheetFormat?: unknown,
  sheetOrientation?: unknown,
): boolean {
  // An omitted output sheet means "auto": let the smart matcher choose it.
  const hasExplicitSheet =
    isValidPageFormat(sheetFormat) ||
    sheetOrientation === 'portrait' ||
    sheetOrientation === 'landscape';
  if (!hasExplicitSheet) return true;

  const smart = getSmartOutputSheet(pageFormat, pageOrientation, pagesPerSheet);
  const resolvedSheetFormat = isValidPageFormat(sheetFormat)
    ? sheetFormat
    : getPaperDimensions(pageFormat, pageOrientation).format;
  const resolvedSheetOrientation =
    sheetOrientation === 'portrait' || sheetOrientation === 'landscape'
      ? sheetOrientation
      : pageOrientation;
  return (
    resolvedSheetFormat === smart.sheetFormat &&
    resolvedSheetOrientation === smart.sheetOrientation
  );
}

export interface LogicalPageMetrics {
  // Logical songbook page
  pageFormat: PageFormat;
  pageOrientation: 'portrait' | 'landscape';
  pageWidthMm: number;
  pageHeightMm: number;

  // Physical output sheet
  sheetFormat: PageFormat;
  sheetOrientation: 'portrait' | 'landscape';
  sheetWidthMm: number;
  sheetHeightMm: number;
  sheetWidthPx: number;
  sheetHeightPx: number;
  sheetWidthPt: number;
  sheetHeightPt: number;
  sheetCssWidth: string;
  sheetCssHeight: string;
  sheetCssPageKeyword?: string;

  // Imposition grid & spacing
  pagesPerSheet: PagesPerSheet;
  impositionMode: ImpositionMode;
  cols: number;
  rows: number;
  outerMarginMm: number;
  gapMm: number;
  showCropMarks: boolean;
  showRegistrationMarks: boolean;
  isComposedSheet: boolean;

  // Individual cell slot on the physical sheet
  cellWidthMm: number;
  cellHeightMm: number;
  cellWidthPx: number;
  cellHeightPx: number;
  cellWidthPt: number;
  cellHeightPt: number;

  // Virtual logical page dimensions passed to layoutEngine / SongDisplay / Toc / Cover
  // Equals cell dimensions when sheetFormat/sheetOrientation are omitted (scaling up tiny cells);
  // equals chosen pageFormat/orientation when explicit sheetFormat/sheetOrientation are set.
  logicalScaleFactor: number;
  cellFitScale: number;
  logicalWidthMm: number;
  logicalHeightMm: number;
  logicalWidthPx: number;
  logicalHeightPx: number;
  logicalWidthPt: number;
  logicalHeightPt: number;
  logicalCssWidth: string;
  logicalCssHeight: string;
  logicalOrientation: 'portrait' | 'landscape';
}

const MIN_LOGICAL_SHORT_EDGE_MM = 135;
const MAX_LOGICAL_SCALE_FACTOR = 2.6;

function clampNumber(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function getLogicalPageMetrics(settings?: Partial<PrintSettings>): LogicalPageMetrics {
  const pageDims = getPaperDimensions(
    settings?.pageFormat ?? 'A4',
    settings?.orientation ?? 'portrait',
  );
  const hasExplicitSheet = Boolean(settings?.sheetFormat || settings?.sheetOrientation);
  const resolvedSheetFormat = isValidPageFormat(settings?.sheetFormat)
    ? settings!.sheetFormat!
    : pageDims.format;
  const resolvedSheetOrientation =
    settings?.sheetOrientation === 'portrait' || settings?.sheetOrientation === 'landscape'
      ? settings.sheetOrientation
      : pageDims.orientation;
  const sheet = getPaperDimensions(resolvedSheetFormat, resolvedSheetOrientation);

  const pagesPerSheet = normalizePagesPerSheet(settings?.pagesPerSheet);
  const impositionMode = normalizeImpositionMode(settings?.impositionMode, pagesPerSheet);
  const { cols, rows } = getSheetGrid(pagesPerSheet, sheet.orientation);

  const showCropMarks = Boolean(settings?.showCropMarks);
  const showRegistrationMarks = Boolean(settings?.showRegistrationMarks);
  const hasMarks = showCropMarks || showRegistrationMarks;

  const outerMarginMm = hasMarks ? clampNumber(settings?.cropMarkMarginMm, 6, 0, 25) : 0;
  const gapMm =
    pagesPerSheet > 1 && impositionMode !== 'booklet'
      ? clampNumber(settings?.sheetGapMm, 0, 0, 20)
      : 0;

  const usableSheetW = Math.max(20, sheet.widthMm - 2 * outerMarginMm - (cols - 1) * gapMm);
  const usableSheetH = Math.max(20, sheet.heightMm - 2 * outerMarginMm - (rows - 1) * gapMm);

  const cellWidthMm = usableSheetW / cols;
  const cellHeightMm = usableSheetH / rows;

  let logicalScaleFactor: number;
  let cellFitScale: number;
  let logicalWidthMm: number;
  let logicalHeightMm: number;
  let logicalOrientation: 'portrait' | 'landscape';
  let isComposedSheet: boolean;

  if (hasExplicitSheet) {
    logicalWidthMm = pageDims.widthMm;
    logicalHeightMm = pageDims.heightMm;
    logicalOrientation = pageDims.orientation;
    cellFitScale = Math.min(cellWidthMm / logicalWidthMm, cellHeightMm / logicalHeightMm);
    logicalScaleFactor = cellFitScale > 0 ? 1 / cellFitScale : 1;
    isComposedSheet =
      pagesPerSheet > 1 ||
      hasMarks ||
      sheet.format !== pageDims.format ||
      sheet.orientation !== pageDims.orientation;
  } else {
    const minCellEdgeMm = Math.min(cellWidthMm, cellHeightMm);
    const rawScale =
      minCellEdgeMm < MIN_LOGICAL_SHORT_EDGE_MM ? MIN_LOGICAL_SHORT_EDGE_MM / minCellEdgeMm : 1;
    logicalScaleFactor = Math.min(MAX_LOGICAL_SCALE_FACTOR, Math.max(1, rawScale));
    cellFitScale = 1 / logicalScaleFactor;

    logicalWidthMm = cellWidthMm * logicalScaleFactor;
    logicalHeightMm = cellHeightMm * logicalScaleFactor;
    logicalOrientation = logicalWidthMm >= logicalHeightMm ? 'landscape' : 'portrait';
    isComposedSheet = pagesPerSheet > 1 || hasMarks;
  }

  return {
    pageFormat: pageDims.format,
    pageOrientation: pageDims.orientation,
    pageWidthMm: pageDims.widthMm,
    pageHeightMm: pageDims.heightMm,

    sheetFormat: sheet.format,
    sheetOrientation: sheet.orientation,
    sheetWidthMm: sheet.widthMm,
    sheetHeightMm: sheet.heightMm,
    sheetWidthPx: sheet.widthPx,
    sheetHeightPx: sheet.heightPx,
    sheetWidthPt: sheet.widthPt,
    sheetHeightPt: sheet.heightPt,
    sheetCssWidth: sheet.cssWidth,
    sheetCssHeight: sheet.cssHeight,
    sheetCssPageKeyword: sheet.cssPageKeyword,

    pagesPerSheet,
    impositionMode,
    cols,
    rows,
    outerMarginMm,
    gapMm,
    showCropMarks,
    showRegistrationMarks,
    isComposedSheet,

    cellWidthMm,
    cellHeightMm,
    cellWidthPx: cellWidthMm * MM_TO_PX,
    cellHeightPx: cellHeightMm * MM_TO_PX,
    cellWidthPt: cellWidthMm * MM_TO_PT,
    cellHeightPt: cellHeightMm * MM_TO_PT,

    logicalScaleFactor,
    cellFitScale,
    logicalWidthMm,
    logicalHeightMm,
    logicalWidthPx: logicalWidthMm * MM_TO_PX,
    logicalHeightPx: logicalHeightMm * MM_TO_PX,
    logicalWidthPt: logicalWidthMm * MM_TO_PT,
    logicalHeightPt: logicalHeightMm * MM_TO_PT,
    logicalCssWidth: `${logicalWidthMm.toFixed(4)}mm`,
    logicalCssHeight: `${logicalHeightMm.toFixed(4)}mm`,
    logicalOrientation,
  };
}

export interface BookletSheetSpec {
  sheetIndex: number;
  side: 'front' | 'back';
  slots: [number | null, number | null];
}

/**
 * Generates saddle-stitch 2-up booklet imposition order.
 * Pads page count up to a multiple of 4. When `pinLastPageToBack` is true and
 * `totalLogicalPages >= 2`, the final logical page (back cover) is pinned to the
 * outside-back slot (`padded - 1`) with any blank padding placed right before it.
 */
export function buildBookletSheetOrder(
  totalLogicalPages: number,
  pinLastPageToBack: boolean = false,
): BookletSheetSpec[] {
  if (totalLogicalPages <= 0) return [];

  const padded = Math.max(4, Math.ceil(totalLogicalPages / 4) * 4);
  const resolveSlot = (slotIdx: number): number | null => {
    if (pinLastPageToBack && totalLogicalPages >= 2 && totalLogicalPages < padded) {
      if (slotIdx === padded - 1) return totalLogicalPages - 1;
      if (slotIdx < totalLogicalPages - 1) return slotIdx;
      return null;
    }
    return slotIdx < totalLogicalPages ? slotIdx : null;
  };

  const sheetCount = padded / 4;
  const result: BookletSheetSpec[] = [];

  for (let s = 0; s < sheetCount; s++) {
    const frontLeft = resolveSlot(padded - 1 - 2 * s);
    const frontRight = resolveSlot(2 * s);
    const backLeft = resolveSlot(2 * s + 1);
    const backRight = resolveSlot(padded - 2 - 2 * s);

    result.push({
      sheetIndex: result.length,
      side: 'front',
      slots: [frontLeft, frontRight],
    });
    result.push({
      sheetIndex: result.length,
      side: 'back',
      slots: [backLeft, backRight],
    });
  }

  return result;
}

export interface SheetCellAssignment {
  col: number;
  row: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  renderXMm: number;
  renderYMm: number;
  renderWidthMm: number;
  renderHeightMm: number;
  logicalPageIndex: number | null;
}

export interface SheetAssignment {
  sheetIndex: number;
  side?: 'front' | 'back';
  cells: SheetCellAssignment[];
}

export function buildSheetAssignments(
  totalLogicalPages: number,
  settings?: Partial<PrintSettings>,
  pinLastPageToBack: boolean = false,
): { metrics: LogicalPageMetrics; sheets: SheetAssignment[] } {
  const metrics = getLogicalPageMetrics(settings);
  if (totalLogicalPages <= 0) {
    return { metrics, sheets: [] };
  }

  const {
    cols,
    rows,
    outerMarginMm,
    gapMm,
    cellWidthMm,
    cellHeightMm,
    logicalWidthMm,
    logicalHeightMm,
    cellFitScale,
    impositionMode,
  } = metrics;

  const renderWidthMm = Math.min(cellWidthMm, logicalWidthMm * cellFitScale);
  const renderHeightMm = Math.min(cellHeightMm, logicalHeightMm * cellFitScale);
  const insetXMm = Math.max(0, (cellWidthMm - renderWidthMm) / 2);
  const insetYMm = Math.max(0, (cellHeightMm - renderHeightMm) / 2);

  const makeCell = (
    col: number,
    row: number,
    logicalPageIndex: number | null,
  ): SheetCellAssignment => {
    const xMm = outerMarginMm + col * (cellWidthMm + gapMm);
    const yMm = outerMarginMm + row * (cellHeightMm + gapMm);
    return {
      col,
      row,
      xMm,
      yMm,
      widthMm: cellWidthMm,
      heightMm: cellHeightMm,
      renderXMm: xMm + insetXMm,
      renderYMm: yMm + insetYMm,
      renderWidthMm,
      renderHeightMm,
      logicalPageIndex,
    };
  };

  if (impositionMode === 'booklet' && metrics.pagesPerSheet === 2) {
    const bookletSpecs = buildBookletSheetOrder(totalLogicalPages, pinLastPageToBack);
    const sheets: SheetAssignment[] = bookletSpecs.map((spec) => ({
      sheetIndex: spec.sheetIndex,
      side: spec.side,
      cells:
        cols === 2
          ? [makeCell(0, 0, spec.slots[0]), makeCell(1, 0, spec.slots[1])]
          : [makeCell(0, 0, spec.slots[0]), makeCell(0, 1, spec.slots[1])],
    }));
    return { metrics, sheets };
  }

  const perSheet = metrics.pagesPerSheet;
  const totalSheets = Math.ceil(totalLogicalPages / perSheet);
  const sheets: SheetAssignment[] = [];

  for (let s = 0; s < totalSheets; s++) {
    const cells: SheetCellAssignment[] = [];
    for (let idx = 0; idx < perSheet; idx++) {
      const logicalIdx = s * perSheet + idx;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      if (row >= rows) break;
      cells.push(makeCell(col, row, logicalIdx < totalLogicalPages ? logicalIdx : null));
    }
    sheets.push({ sheetIndex: s, cells });
  }

  return { metrics, sheets };
}

export interface MarkLineMm {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'crop' | 'cut' | 'fold';
}

export interface RegistrationTargetMm {
  cx: number;
  cy: number;
  r: number;
}

export interface SheetMarksGeometry {
  lines: MarkLineMm[];
  targets: RegistrationTargetMm[];
}

/**
 * Computes prepress crop marks, interior N-up cut guides, fold/spine ticks,
 * and registration crosshairs in millimeters from the top-left corner of the physical sheet.
 */
export function computeSheetMarksGeometry(metrics: LogicalPageMetrics): SheetMarksGeometry {
  const lines: MarkLineMm[] = [];
  const targets: RegistrationTargetMm[] = [];

  const {
    sheetWidthMm,
    sheetHeightMm,
    cols,
    rows,
    outerMarginMm,
    gapMm,
    cellWidthMm,
    cellHeightMm,
    showCropMarks,
    showRegistrationMarks,
    impositionMode,
  } = metrics;

  if (!showCropMarks && !showRegistrationMarks) {
    return { lines, targets };
  }

  const pushUniqueLine = (line: MarkLineMm) => {
    const dup = lines.some(
      (l) =>
        l.kind === line.kind &&
        Math.abs(l.x1 - line.x1) < 0.05 &&
        Math.abs(l.y1 - line.y1) < 0.05 &&
        Math.abs(l.x2 - line.x2) < 0.05 &&
        Math.abs(l.y2 - line.y2) < 0.05,
    );
    if (!dup) lines.push(line);
  };

  if (showCropMarks) {
    const hasOuterBleed = outerMarginMm >= 2.5;
    const gapOffset = hasOuterBleed ? Math.min(1.5, outerMarginMm * 0.25) : 0;
    const outerTickLen = hasOuterBleed
      ? Math.max(1.5, Math.min(4.5, outerMarginMm - gapOffset))
      : 3.0;

    // 1. Corner crop marks for each cell
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x0 = outerMarginMm + c * (cellWidthMm + gapMm);
        const y0 = outerMarginMm + r * (cellHeightMm + gapMm);
        const x1 = x0 + cellWidthMm;
        const y1 = y0 + cellHeightMm;

        // Horizontal crop marks extend outward on left/right outer edges or into gap
        const isLeftOuter = c === 0;
        const isRightOuter = c === cols - 1;
        const isTopOuter = r === 0;
        const isBottomOuter = r === rows - 1;

        const hLeftLen = isLeftOuter
          ? hasOuterBleed
            ? outerTickLen
            : 0
          : gapMm >= 2.5
            ? Math.min(3.5, gapMm * 0.4)
            : 0;
        const hRightLen = isRightOuter
          ? hasOuterBleed
            ? outerTickLen
            : 0
          : gapMm >= 2.5
            ? Math.min(3.5, gapMm * 0.4)
            : 0;
        const vTopLen = isTopOuter
          ? hasOuterBleed
            ? outerTickLen
            : 0
          : gapMm >= 2.5
            ? Math.min(3.5, gapMm * 0.4)
            : 0;
        const vBottomLen = isBottomOuter
          ? hasOuterBleed
            ? outerTickLen
            : 0
          : gapMm >= 2.5
            ? Math.min(3.5, gapMm * 0.4)
            : 0;

        const hLeftGap = isLeftOuter ? gapOffset : gapMm >= 2.5 ? 0.6 : 0;
        const hRightGap = isRightOuter ? gapOffset : gapMm >= 2.5 ? 0.6 : 0;
        const vTopGap = isTopOuter ? gapOffset : gapMm >= 2.5 ? 0.6 : 0;
        const vBottomGap = isBottomOuter ? gapOffset : gapMm >= 2.5 ? 0.6 : 0;

        // Top-Left corner
        if (hLeftLen > 0) {
          pushUniqueLine({
            x1: x0 - hLeftGap - hLeftLen,
            y1: y0,
            x2: x0 - hLeftGap,
            y2: y0,
            kind: 'crop',
          });
        } else if (isLeftOuter && !hasOuterBleed) {
          pushUniqueLine({ x1: x0, y1: y0, x2: x0 + 3, y2: y0, kind: 'crop' });
        }
        if (vTopLen > 0) {
          pushUniqueLine({
            x1: x0,
            y1: y0 - vTopGap - vTopLen,
            x2: x0,
            y2: y0 - vTopGap,
            kind: 'crop',
          });
        } else if (isTopOuter && !hasOuterBleed) {
          pushUniqueLine({ x1: x0, y1: y0, x2: x0, y2: y0 + 3, kind: 'crop' });
        }

        // Top-Right corner
        if (hRightLen > 0) {
          pushUniqueLine({
            x1: x1 + hRightGap,
            y1: y0,
            x2: x1 + hRightGap + hRightLen,
            y2: y0,
            kind: 'crop',
          });
        } else if (isRightOuter && !hasOuterBleed) {
          pushUniqueLine({ x1: x1 - 3, y1: y0, x2: x1, y2: y0, kind: 'crop' });
        }
        if (vTopLen > 0) {
          pushUniqueLine({
            x1: x1,
            y1: y0 - vTopGap - vTopLen,
            x2: x1,
            y2: y0 - vTopGap,
            kind: 'crop',
          });
        } else if (isTopOuter && !hasOuterBleed) {
          pushUniqueLine({ x1: x1, y1: y0, x2: x1, y2: y0 + 3, kind: 'crop' });
        }

        // Bottom-Left corner
        if (hLeftLen > 0) {
          pushUniqueLine({
            x1: x0 - hLeftGap - hLeftLen,
            y1: y1,
            x2: x0 - hLeftGap,
            y2: y1,
            kind: 'crop',
          });
        } else if (isLeftOuter && !hasOuterBleed) {
          pushUniqueLine({ x1: x0, y1: y1, x2: x0 + 3, y2: y1, kind: 'crop' });
        }
        if (vBottomLen > 0) {
          pushUniqueLine({
            x1: x0,
            y1: y1 + vBottomGap,
            x2: x0,
            y2: y1 + vBottomGap + vBottomLen,
            kind: 'crop',
          });
        } else if (isBottomOuter && !hasOuterBleed) {
          pushUniqueLine({ x1: x0, y1: y1 - 3, x2: x0, y2: y1, kind: 'crop' });
        }

        // Bottom-Right corner
        if (hRightLen > 0) {
          pushUniqueLine({
            x1: x1 + hRightGap,
            y1: y1,
            x2: x1 + hRightGap + hRightLen,
            y2: y1,
            kind: 'crop',
          });
        } else if (isRightOuter && !hasOuterBleed) {
          pushUniqueLine({ x1: x1 - 3, y1: y1, x2: x1, y2: y1, kind: 'crop' });
        }
        if (vBottomLen > 0) {
          pushUniqueLine({
            x1: x1,
            y1: y1 + vBottomGap,
            x2: x1,
            y2: y1 + vBottomGap + vBottomLen,
            kind: 'crop',
          });
        } else if (isBottomOuter && !hasOuterBleed) {
          pushUniqueLine({ x1: x1, y1: y1 - 3, x2: x1, y2: y1, kind: 'crop' });
        }
      }
    }

    // 2. Interior N-up cut/fold guides between cells
    if (cols > 1 && gapMm === 0 && impositionMode !== 'booklet') {
      for (let c = 1; c < cols; c++) {
        const cutX = outerMarginMm + c * cellWidthMm;
        pushUniqueLine({
          x1: cutX,
          y1: outerMarginMm,
          x2: cutX,
          y2: sheetHeightMm - outerMarginMm,
          kind: 'cut',
        });
      }
    }
    if (rows > 1 && gapMm === 0 && impositionMode !== 'booklet') {
      for (let r = 1; r < rows; r++) {
        const cutY = outerMarginMm + r * cellHeightMm;
        pushUniqueLine({
          x1: outerMarginMm,
          y1: cutY,
          x2: sheetWidthMm - outerMarginMm,
          y2: cutY,
          kind: 'cut',
        });
      }
    }
  }

  // 3. Fold / Spine ticks + Prepress Registration Targets
  if (showRegistrationMarks) {
    const foldTickLen = outerMarginMm >= 2.5 ? Math.min(4.5, outerMarginMm - 1) : 3;

    // Spine / fold dashed center mark for 2-up / booklet or multi-up grids
    if (cols === 2 && rows === 1) {
      const centerX = sheetWidthMm / 2;
      pushUniqueLine({ x1: centerX, y1: 0.5, x2: centerX, y2: 0.5 + foldTickLen, kind: 'fold' });
      pushUniqueLine({
        x1: centerX,
        y1: sheetHeightMm - 0.5 - foldTickLen,
        x2: centerX,
        y2: sheetHeightMm - 0.5,
        kind: 'fold',
      });
      if (impositionMode === 'booklet') {
        pushUniqueLine({
          x1: centerX,
          y1: outerMarginMm,
          x2: centerX,
          y2: sheetHeightMm - outerMarginMm,
          kind: 'fold',
        });
      }
    } else if (cols === 1 && rows === 2) {
      const centerY = sheetHeightMm / 2;
      pushUniqueLine({ x1: 0.5, y1: centerY, x2: 0.5 + foldTickLen, y2: centerY, kind: 'fold' });
      pushUniqueLine({
        x1: sheetWidthMm - 0.5 - foldTickLen,
        y1: centerY,
        x2: sheetWidthMm - 0.5,
        y2: centerY,
        kind: 'fold',
      });
      if (impositionMode === 'booklet') {
        pushUniqueLine({
          x1: outerMarginMm,
          y1: centerY,
          x2: sheetWidthMm - outerMarginMm,
          y2: centerY,
          kind: 'fold',
        });
      }
    }

    // Standard registration targets placed cleanly in outer trim margins (when >= 4mm)
    // Offset slightly from sheet midpoint if a fold tick sits at midpoint
    if (outerMarginMm >= 4) {
      const r = Math.min(2.0, outerMarginMm * 0.32);
      const midOffset = outerMarginMm / 2;
      const topX = cols === 2 ? sheetWidthMm * 0.25 : sheetWidthMm / 2;
      const leftY = rows === 2 ? sheetHeightMm * 0.25 : sheetHeightMm / 2;

      targets.push(
        { cx: topX, cy: midOffset, r },
        { cx: topX, cy: sheetHeightMm - midOffset, r },
        { cx: midOffset, cy: leftY, r },
        { cx: sheetWidthMm - midOffset, cy: leftY, r },
      );
    }
  }

  return { lines, targets };
}

export interface PageMarginsMm {
  top: number;
  bottom: number;
  left: number;
  right: number;
  inner?: number;
  outer?: number;
}

/**
 * Calculates exact page margins in millimeters for any page index,
 * fully supporting separate margins (top, bottom, left, right) and
 * Book Mode (facing pages with alternating inner/outer margins).
 *
 * In Book Mode:
 * - Page 1 (index 0, odd): Inner is Left, Outer is Right
 * - Page 2 (index 1, even): Outer is Left, Inner is Right
 * - Page 3 (index 2, odd): Inner is Left, Outer is Right
 */
export function getPageMargins(
  settings?: Partial<PrintSettings>,
  pageIndex: number = 0,
): PageMarginsMm {
  const defaultTopBottom = 6;
  const defaultLeftRight = 5;
  const defaultInner = 15;
  const defaultOuter = 5;

  const top =
    settings?.pageMarginTop ??
    settings?.pageMarginTopBottom ??
    (settings?.pageMargin ? Math.round(settings.pageMargin * 1.2) : defaultTopBottom);
  const bottom =
    settings?.pageMarginBottom ??
    settings?.pageMarginTopBottom ??
    (settings?.pageMargin ? Math.round(settings.pageMargin * 1.2) : defaultTopBottom);

  let left = defaultLeftRight;
  let right = defaultLeftRight;
  let inner: number | undefined;
  let outer: number | undefined;

  if (settings?.bookMode) {
    inner =
      settings?.pageMarginInner ??
      settings?.pageMarginLeftRight ??
      settings?.pageMargin ??
      defaultInner;
    outer =
      settings?.pageMarginOuter ??
      settings?.pageMarginLeftRight ??
      settings?.pageMargin ??
      defaultOuter;
    const isOddPage = pageIndex % 2 === 0;
    left = isOddPage ? inner : outer;
    right = isOddPage ? outer : inner;
  } else {
    left =
      settings?.pageMarginLeft ??
      settings?.pageMarginLeftRight ??
      settings?.pageMargin ??
      defaultLeftRight;
    right =
      settings?.pageMarginRight ??
      settings?.pageMarginLeftRight ??
      settings?.pageMargin ??
      defaultLeftRight;
  }

  return { top, bottom, left, right, inner, outer };
}
