import { describe, expect, it } from 'vitest';
import { parseSongContent } from './songParser';
import {
  computeReadingLayoutMetrics,
  partitionReadingSectionsIntoColumns,
} from './readingLayout';

describe('readingLayout', () => {
  it('selects 1-column fluid mobile-portrait layout for narrow portrait screens', () => {
    const metrics = computeReadingLayoutMetrics(390, 844, 18);

    expect(metrics.orientation).toBe('portrait');
    expect(metrics.mode).toBe('mobile-portrait');
    expect(metrics.columns).toBe(1);
    expect(metrics.cardMaxWidth).toBe('100%');
    expect(metrics.targetSpreadHeightPx).toBeUndefined();
    expect(metrics.lyricsFontSize).toBeGreaterThanOrEqual(13);
    expect(metrics.lyricsFontSize).toBeLessThanOrEqual(16);
  });

  it('selects 2-column landscape layout on mobile landscape without crushing font size', () => {
    const metrics = computeReadingLayoutMetrics(844, 390, 18);

    expect(metrics.orientation).toBe('landscape');
    expect(metrics.mode).toBe('mobile-landscape');
    expect(metrics.columns).toBe(2);
    expect(metrics.cardMaxWidth).toBe('100%');
    expect(metrics.targetSpreadHeightPx).toBeUndefined();
    expect(metrics.lyricsFontSize).toBeGreaterThanOrEqual(13);
    expect(metrics.lyricsFontSize).toBeLessThanOrEqual(16);
  });

  it('selects 1-column centered sheet layout on tablet portrait', () => {
    const metrics = computeReadingLayoutMetrics(768, 1024, 18);

    expect(metrics.orientation).toBe('portrait');
    expect(metrics.mode).toBe('tablet-portrait');
    expect(metrics.columns).toBe(1);
    expect(metrics.cardMaxWidth).toBe('48rem');
    expect(metrics.lyricsFontSize).toBeGreaterThanOrEqual(17);
  });

  it('selects 2-column kytario-style sheet spread on desktop landscape and scales proportionally with user font zoom', () => {
    const base = computeReadingLayoutMetrics(1440, 900, 18);
    const zoomedIn = computeReadingLayoutMetrics(1440, 900, 22);

    expect(base.orientation).toBe('landscape');
    expect(base.mode).toBe('desktop-landscape');
    expect(base.columns).toBe(2);
    expect(base.cardMaxWidth).toBe('min(100%, 72em)');
    expect(base.targetSpreadHeightPx).toBeGreaterThan(400);
    expect(base.lyricsFontSize).toBe(18);
    expect(zoomedIn.lyricsFontSize).toBe(22);
    expect(base.titleFontSize).toBe(base.lyricsFontSize);
    expect(base.artistFontSize).toBe(base.lyricsFontSize);

    const compactDesktop = computeReadingLayoutMetrics(1440, 900, 12);
    const compactMobile = computeReadingLayoutMetrics(390, 844, 12);
    expect(compactDesktop.lyricsFontSize).toBe(12);
    expect(compactDesktop.titleFontSize).toBe(12);
    expect(compactDesktop.artistFontSize).toBe(12);
    expect(compactMobile.lyricsFontSize).toBe(12);
    expect(compactMobile.titleFontSize).toBe(12);
    expect(compactMobile.artistFontSize).toBe(12);
  });

  it('balances multi-section songs across two columns in Reading Mode while keeping short single-verse songs in 1 column', () => {
    const multiSection = parseSongContent(
      '[1] [C]Line one\nLine two\n\n[R] [G]Chorus one\nChorus two\n\n[2] [Am]Verse two\nLine two\n\n[3] [F]Verse three\nLine two',
    );
    const cols = partitionReadingSectionsIntoColumns(multiSection, 2, true);

    expect(cols).toHaveLength(2);
    expect(cols[0].startIndex).toBe(0);
    expect(cols[0].columnSections.length).toBeGreaterThanOrEqual(1);
    expect(cols[1].startIndex).toBe(cols[0].columnSections.length);
    expect(cols[0].columnSections.length + cols[1].columnSections.length).toBe(
      multiSection.length,
    );

    const tinySingle = parseSongContent('[1] [C]Just one\nshort verse');
    const tinyCols = partitionReadingSectionsIntoColumns(tinySingle, 2, true);
    expect(tinyCols).toHaveLength(1);
  });
});
