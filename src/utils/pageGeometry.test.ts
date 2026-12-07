import { describe, expect, it } from 'vitest';
import { DEFAULT_PRINT_SETTINGS } from '../config/constants';
import { sanitizePrintSettings } from './draftSettingsStorage';
import {
  PAPER_FORMAT_GROUPS,
  PAPER_FORMAT_SPECS,
  buildBookletSheetOrder,
  buildSheetAssignments,
  computeSheetMarksGeometry,
  getLogicalPageMetrics,
  getPaperDimensions,
  getSheetGrid,
} from './pageGeometry';
import { PageFormat, PagesPerSheet } from '../types';

describe('pageGeometry', () => {
  it('defines all 12 paper formats across 4 groups with accurate portrait and landscape dimensions', () => {
    const groupedIds = PAPER_FORMAT_GROUPS.flatMap((g) => g.formats.map((f) => f.id));
    const allIds = Object.keys(PAPER_FORMAT_SPECS) as PageFormat[];
    expect(allIds).toHaveLength(12);
    expect(groupedIds).toHaveLength(12);
    expect(new Set(groupedIds).size).toBe(12);

    const sra3Portrait = getPaperDimensions('SRA3', 'portrait');
    expect(sra3Portrait.widthMm).toBe(320);
    expect(sra3Portrait.heightMm).toBe(450);

    const sra3Landscape = getPaperDimensions('SRA3', 'landscape');
    expect(sra3Landscape.widthMm).toBe(450);
    expect(sra3Landscape.heightMm).toBe(320);

    const tabloid = getPaperDimensions('Tabloid', 'portrait');
    expect(tabloid.cssWidth).toBe('11in');
    expect(tabloid.cssHeight).toBe('17in');

    // Unknown format safely falls back to A4
    expect(getPaperDimensions('UnknownFormat', 'portrait').format).toBe('A4');
  });

  it('computes N-up grid dimensions cleanly for portrait and landscape sheets', () => {
    const cases: Array<[PagesPerSheet, 'portrait' | 'landscape', number, number]> = [
      [1, 'portrait', 1, 1],
      [2, 'portrait', 1, 2],
      [2, 'landscape', 2, 1],
      [4, 'portrait', 2, 2],
      [4, 'landscape', 2, 2],
      [6, 'portrait', 2, 3],
      [6, 'landscape', 3, 2],
      [8, 'portrait', 2, 4],
      [8, 'landscape', 4, 2],
    ];

    for (const [n, orientation, cols, rows] of cases) {
      expect(getSheetGrid(n, orientation)).toEqual({ cols, rows });
    }
  });

  it('resolves logical metrics identically for 1-up and keeps tiny N-up cells readable with proportional scaling', () => {
    const a4Single = getLogicalPageMetrics({
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'portrait',
      pagesPerSheet: 1,
      showCropMarks: false,
      showRegistrationMarks: false,
    });
    expect(a4Single.isComposedSheet).toBe(false);
    expect(a4Single.logicalScaleFactor).toBe(1);
    expect(a4Single.cellFitScale).toBe(1);
    expect(a4Single.logicalWidthMm).toBe(210);
    expect(a4Single.logicalHeightMm).toBe(297);

    // 2-up A4 Landscape produces two A5 Portrait cells (148.5 x 210mm >= 135mm short edge)
    const twoUpLandscape = getLogicalPageMetrics({
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'landscape',
      pagesPerSheet: 2,
      showCropMarks: false,
      showRegistrationMarks: false,
    });
    expect(twoUpLandscape.isComposedSheet).toBe(true);
    expect(twoUpLandscape.cols).toBe(2);
    expect(twoUpLandscape.rows).toBe(1);
    expect(twoUpLandscape.cellWidthMm).toBeCloseTo(148.5, 2);
    expect(twoUpLandscape.cellHeightMm).toBeCloseTo(210, 2);
    expect(twoUpLandscape.logicalScaleFactor).toBe(1);
    expect(twoUpLandscape.logicalOrientation).toBe('portrait');

    // 8-up A4 Portrait produces 4x2 tiny cells (<135mm short edge), so logical page scales up proportionally
    const eightUp = getLogicalPageMetrics({
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'portrait',
      pagesPerSheet: 8,
      sheetGapMm: 4,
      showCropMarks: true,
      cropMarkMarginMm: 6,
    });
    expect(eightUp.isComposedSheet).toBe(true);
    expect(eightUp.logicalScaleFactor).toBeGreaterThan(1);
    expect(eightUp.cellFitScale).toBeCloseTo(1 / eightUp.logicalScaleFactor, 6);
    expect(eightUp.logicalWidthMm / eightUp.logicalHeightMm).toBeCloseTo(
      eightUp.cellWidthMm / eightUp.cellHeightMm,
      4,
    );
  });

  it('generates exact saddle-stitch booklet imposition sheets with multiple-of-4 padding and pinned back cover', () => {
    // 4 logical pages -> 1 duplex sheet (Front: [3, 0], Back: [1, 2]) (0-indexed)
    expect(buildBookletSheetOrder(4, true)).toEqual([
      { sheetIndex: 0, side: 'front', slots: [3, 0] },
      { sheetIndex: 1, side: 'back', slots: [1, 2] },
    ]);

    // 6 logical pages with back cover pinned: pads to 8 slots, page 5 sits on outside-back (slot 7)
    // Slots: [0, 1, 2, 3, 4, null, null, 5]
    expect(buildBookletSheetOrder(6, true)).toEqual([
      { sheetIndex: 0, side: 'front', slots: [5, 0] },
      { sheetIndex: 1, side: 'back', slots: [1, null] },
      { sheetIndex: 2, side: 'front', slots: [null, 2] },
      { sheetIndex: 3, side: 'back', slots: [3, 4] },
    ]);

    // 6 logical pages without pinning: blanks at slots 6 and 7
    expect(buildBookletSheetOrder(6, false)).toEqual([
      { sheetIndex: 0, side: 'front', slots: [null, 0] },
      { sheetIndex: 1, side: 'back', slots: [1, null] },
      { sheetIndex: 2, side: 'front', slots: [5, 2] },
      { sheetIndex: 3, side: 'back', slots: [3, 4] },
    ]);
  });

  it('assigns sequential N-up sheet cells cleanly within sheet margins and gaps', () => {
    const { metrics, sheets } = buildSheetAssignments(5, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'portrait',
      pagesPerSheet: 4,
      impositionMode: 'sequential',
      sheetGapMm: 4,
      showCropMarks: true,
      cropMarkMarginMm: 8,
    });

    expect(sheets).toHaveLength(2);
    expect(sheets[0].cells).toHaveLength(4);
    expect(sheets[0].cells.map((c) => c.logicalPageIndex)).toEqual([0, 1, 2, 3]);
    expect(sheets[1].cells.map((c) => c.logicalPageIndex)).toEqual([4, null, null, null]);

    // First cell starts at outerMarginMm (8mm), second cell starts after cellWidth + gap (4mm)
    expect(sheets[0].cells[0].xMm).toBe(8);
    expect(sheets[0].cells[0].yMm).toBe(8);
    expect(sheets[0].cells[1].xMm).toBeCloseTo(8 + metrics.cellWidthMm + 4, 4);
    expect(sheets[0].cells[2].yMm).toBeCloseTo(8 + metrics.cellHeightMm + 4, 4);
  });

  it('computes crop marks, interior cut guides, fold spine lines, and registration targets', () => {
    const disabledMarks = computeSheetMarksGeometry(
      getLogicalPageMetrics({
        ...DEFAULT_PRINT_SETTINGS,
        showCropMarks: false,
        showRegistrationMarks: false,
      }),
    );
    expect(disabledMarks.lines).toHaveLength(0);
    expect(disabledMarks.targets).toHaveLength(0);

    // 2-up booklet landscape with both crop & registration marks and 6mm trim margin
    const bookletMarks = computeSheetMarksGeometry(
      getLogicalPageMetrics({
        ...DEFAULT_PRINT_SETTINGS,
        pageFormat: 'A4',
        orientation: 'landscape',
        pagesPerSheet: 2,
        impositionMode: 'booklet',
        showCropMarks: true,
        showRegistrationMarks: true,
        cropMarkMarginMm: 6,
      }),
    );
    expect(bookletMarks.lines.some((l) => l.kind === 'crop')).toBe(true);
    expect(bookletMarks.lines.some((l) => l.kind === 'fold')).toBe(true);
    expect(bookletMarks.targets).toHaveLength(4);

    // 4-up flush sequential with crop marks includes interior cut lines
    const fourUpFlushMarks = computeSheetMarksGeometry(
      getLogicalPageMetrics({
        ...DEFAULT_PRINT_SETTINGS,
        pageFormat: 'A4',
        orientation: 'portrait',
        pagesPerSheet: 4,
        sheetGapMm: 0,
        showCropMarks: true,
        cropMarkMarginMm: 6,
      }),
    );
    expect(fourUpFlushMarks.lines.filter((l) => l.kind === 'cut')).toHaveLength(2);
  });

  it('sanitizes professional print settings bounds and normalizes invalid combinations', () => {
    const sanitized = sanitizePrintSettings({
      pageFormat: 'SRA3',
      pagesPerSheet: 6,
      impositionMode: 'booklet', // invalid for 6-up -> resets to sequential
      sheetGapMm: 99, // clamped to 20
      showCropMarks: true,
      showRegistrationMarks: true,
      cropMarkMarginMm: -5, // clamped to 0
    });

    expect(sanitized.pageFormat).toBe('SRA3');
    expect(sanitized.pagesPerSheet).toBe(6);
    expect(sanitized.impositionMode).toBe('sequential');
    expect(sanitized.sheetGapMm).toBe(20);
    expect(sanitized.showCropMarks).toBe(true);
    expect(sanitized.showRegistrationMarks).toBe(true);
    expect(sanitized.cropMarkMarginMm).toBe(0);
  });
});
