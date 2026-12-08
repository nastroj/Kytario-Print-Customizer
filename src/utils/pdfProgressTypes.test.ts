import { describe, expect, it } from 'vitest';
import { DEFAULT_PRINT_SETTINGS } from '../config/constants';
import {
  buildPageStripCells,
  createCachedPdfSnapshot,
  getCachedSnapshotDifferences,
  getSectionPipelineSteps,
  getThumbnailSheetGeometry,
} from './pdfProgressTypes';

describe('pdfProgressTypes', () => {
  it('computes section pipeline statuses and hides disabled sections', () => {
    const steps = getSectionPipelineSteps({
      phase: 'songs',
      section: 'songs',
      includeFrontCover: true,
      includeToc: false,
      includeBackCover: true,
      includeImposition: true,
    });

    expect(steps.map((s) => [s.id, s.status])).toEqual([
      ['setup', 'completed'],
      ['front-cover', 'completed'],
      ['songs', 'active'],
      ['back-cover', 'pending'],
      ['imposition', 'pending'],
      ['compressing', 'pending'],
    ]);
  });

  it('builds a windowed page-by-page strip with accurate active/done/pending page states', () => {
    const strip = buildPageStripCells(15, 30, 'songs', {
      includeFrontCover: true,
      includeToc: true,
      includeBackCover: true,
      maxSlots: 10,
    });

    expect(strip.cells).toHaveLength(10);
    expect(strip.windowStart).toBeGreaterThan(1);
    expect(strip.windowEnd).toBeLessThan(30);

    const activeCell = strip.cells.find((c) => c.status === 'active');
    expect(activeCell?.pageNumber).toBe(15);
    expect(strip.cells.filter((c) => c.pageNumber < 15).every((c) => c.status === 'done')).toBe(
      true,
    );
    expect(strip.cells.filter((c) => c.pageNumber > 15).every((c) => c.status === 'pending')).toBe(
      true,
    );

    const smallStrip = buildPageStripCells(1, 4, 'front-cover', {
      includeFrontCover: true,
      includeToc: true,
      includeBackCover: true,
      maxSlots: 12,
    });
    expect(smallStrip.cells.map((c) => [c.pageNumber, c.kind, c.status])).toEqual([
      [1, 'cover', 'active'],
      [2, 'toc', 'pending'],
      [3, 'song', 'pending'],
      [4, 'back-cover', 'pending'],
    ]);
  });

  it('creates a compact cached PDF snapshot, resolves thumbnail geometry, and detects setting diffs', () => {
    const snapshot = createCachedPdfSnapshot(
      {
        title: 'Zpěvník',
        songs: [{ id: 1, title: 'První píseň', content: '[C]Text' }],
      },
      {
        ...DEFAULT_PRINT_SETTINGS,
        pageFormat: 'A5',
        orientation: 'landscape',
        pagesPerSheet: 2,
        impositionMode: 'booklet',
        showCropMarks: true,
        showChords: false,
      },
    );

    expect(snapshot.bookTitle).toBe('Zpěvník');
    expect(snapshot.pageFormat).toBe('A5');
    expect(snapshot.orientation).toBe('landscape');
    expect(snapshot.pagesPerSheet).toBe(2);
    expect(snapshot.impositionMode).toBe('booklet');
    expect(snapshot.showCropMarks).toBe(true);
    expect(snapshot.showChords).toBe(false);

    const geom = getThumbnailSheetGeometry(snapshot);
    expect(geom.aspectRatio).toBeGreaterThan(1);
    expect(geom.cols).toBe(2);
    expect(geom.rows).toBe(1);
    expect(geom.sheetLabel).toBe('Booklet');

    const noDiffs = getCachedSnapshotDifferences(snapshot, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A5',
      orientation: 'landscape',
      pagesPerSheet: 2,
      impositionMode: 'booklet',
      showCropMarks: true,
      showChords: false,
    });
    expect(noDiffs).toEqual([]);

    const diffs = getCachedSnapshotDifferences(snapshot, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'portrait',
      pagesPerSheet: 1,
      showCropMarks: false,
      showChords: true,
    });
    expect(diffs).toEqual([
      'A4',
      'Portrait',
      '1-up',
      'With chords',
      'Print marks off',
    ]);

    const explicitSheetDiffs = getCachedSnapshotDifferences(snapshot, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A5',
      orientation: 'landscape',
      sheetFormat: 'SRA3',
      sheetOrientation: 'landscape',
      pagesPerSheet: 2,
      impositionMode: 'booklet',
      showCropMarks: true,
      showChords: false,
    });
    expect(explicitSheetDiffs).toEqual(['Sheet SRA3 Landscape']);
  });
});
