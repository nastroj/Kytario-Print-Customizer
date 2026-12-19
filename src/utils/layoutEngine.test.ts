import { describe, expect, it } from 'vitest';
import { DEFAULT_PRINT_SETTINGS } from '../config/constants';
import { parseSongContent } from './songParser';
import {
  computeSmartColumnBalance,
  computeSmartSectionFilling,
  partitionSectionsIntoColumns,
} from './layoutEngine';

describe('computeSmartSectionFilling with sectionMarginCap', () => {
  it('does not add extra section margin or line spacing when the song fills or overflows the page', () => {
    const sections = parseSongContent(
      [
        '[1] [C]Line one of verse one',
        '[G]Line two of verse one',
        '[Am]Line three of verse one',
        '[F]Line four of verse one',
        '',
        '[R] [C]Chorus line one here',
        '[G]Chorus line two here',
        '[Am]Chorus line three here',
        '[F]Chorus line four here',
        '',
        '[2] [C]Line one of verse two',
        '[G]Line two of verse two',
        '[Am]Line three of verse two',
        '[F]Line four of verse two',
      ].join('\n'),
    );

    const plan = computeSmartSectionFilling(
      [{ startIndex: 0, columnSections: sections }],
      {
        ...DEFAULT_PRINT_SETTINGS,
        smartSectionFilling: true,
        sectionMarginCap: 120,
      },
      300, // Tight available height so the whole song cannot fit with spare space
      1,
    );

    expect(plan.columns[0].extraSectionGap).toBe(0);
    expect(plan.columns[0].extraLineSpacing).toBe(0);
    expect(plan.columns[0].sectionGap).toBe(plan.baseSectionGap);
  });

  it('does not expand gaps on a shorter column when another column already fills the page', () => {
    const longColSections = parseSongContent(
      Array.from({ length: 5 }, (_, s) =>
        `[${s + 1}] [C]Line one ${s}\n[G]Line two ${s}\n[Am]Line three ${s}`,
      ).join('\n\n'),
    );
    const shortColSections = parseSongContent(
      '[R] [C]Short chorus one\n[G]Short chorus two\n\n[3] [Am]Short ending one\n[F]Short ending two',
    );

    const plan = computeSmartSectionFilling(
      [
        { startIndex: 0, columnSections: longColSections },
        { startIndex: 5, columnSections: shortColSections },
      ],
      {
        ...DEFAULT_PRINT_SETTINGS,
        smartSectionFilling: true,
        sectionMarginCap: 100,
      },
      450,
      1,
    );

    expect(plan.columns[0].extraSectionGap).toBe(0);
    expect(plan.columns[1].extraSectionGap).toBe(0);
    expect(plan.columns[1].sectionGap).toBe(plan.baseSectionGap);
  });

  it('expands section spacing for short songs up to sectionMarginCap while staying within page height', () => {
    const shortSections = parseSongContent(
      '[1] [C]Short line one\n[G]Short line two\n\n[R] [Am]Chorus line\n[F]Chorus two\n\n[2] [C]Ending one\n[G]Ending two',
    );
    const availColH = 600;

    const smallCap = computeSmartSectionFilling(
      [{ startIndex: 0, columnSections: shortSections }],
      {
        ...DEFAULT_PRINT_SETTINGS,
        smartSectionFilling: true,
        sectionMarginCap: 28,
      },
      availColH,
      1,
    );

    const largeCap = computeSmartSectionFilling(
      [{ startIndex: 0, columnSections: shortSections }],
      {
        ...DEFAULT_PRINT_SETTINGS,
        smartSectionFilling: true,
        sectionMarginCap: 200,
      },
      availColH,
      1,
    );

    expect(largeCap.columns[0].sectionGap).toBeGreaterThan(smallCap.columns[0].sectionGap);
    expect(largeCap.columns[0].sectionGap).toBeLessThanOrEqual(200);

    const col = largeCap.columns[0];
    const projectedHeight =
      col.estimatedHeight +
      col.extraSectionGap * (col.sectionCount - 1) +
      col.extraLineSpacing * Math.max(0, col.lineCount - 1);
    expect(projectedHeight).toBeLessThanOrEqual(availColH * 0.98 + 1);
  });

  it('accounts for wrapped long lines so section margin cap does not push songs past the page', () => {
    const wrappedSections = parseSongContent(
      [
        '[1] [C]This is a very long lyric line that definitely wraps onto multiple visual rows inside a narrow print column',
        '[G]Another very long lyric line with chords that wraps across two or even three visual lines on the page',
        '[Am]A third long lyric line to make the column comfortably taller when wrapping is counted properly',
        '',
        '[R] [F]Long chorus line that wraps around the edge of the column during layout calculation in print preview',
        '[C]Second long chorus line that wraps around the edge of the column during layout calculation as well',
        '',
        '[2] [G]Long verse two line that also wraps around the narrow print column edge during rendering',
        '[Am]Another long verse two line that pushes the true rendered column height close to the bottom edge',
      ].join('\n'),
    );

    const availColH = 420;
    const plan = computeSmartSectionFilling(
      [
        { startIndex: 0, columnSections: wrappedSections },
        { startIndex: 3, columnSections: wrappedSections },
      ],
      {
        ...DEFAULT_PRINT_SETTINGS,
        pageFormat: 'A5',
        orientation: 'portrait',
        smartSectionFilling: true,
        sectionMarginCap: 120,
      },
      availColH,
      1,
    );

    expect(plan.columns[0].extraSectionGap).toBe(0);
    expect(plan.columns[0].sectionGap).toBe(plan.baseSectionGap);
  });
});

describe('computeSmartColumnBalance greedy fill-left-first', () => {
  it('fills the left column with as many complete sections as fit before moving to the right column', () => {
    const sections = parseSongContent(
      Array.from(
        { length: 5 },
        (_, i) => `[${i + 1}] [C]Line one\n[G]Line two\n[Am]Line three`,
      ).join('\n\n'),
    );

    // At 12px default lyrics/chords, each 3-line section is ~100px + ~12px gap.
    // availColH = 380 fits 3 complete sections in col 0 (no trailing gap!) and puts remaining 2 in col 1.
    const plan = computeSmartColumnBalance(
      sections,
      {
        ...DEFAULT_PRINT_SETTINGS,
        pageFormat: 'A4',
        orientation: 'landscape',
      },
      380,
      1,
    );
    const cols = partitionSectionsIntoColumns(sections, plan, 2);

    expect(cols).toHaveLength(2);
    expect(cols[0].columnSections.length).toBeGreaterThanOrEqual(3);
    expect(cols[0].columnSections.length).toBeGreaterThan(cols[1].columnSections.length);
  });

  it('keeps all sections in the first column when everything fits inside it', () => {
    const sections = parseSongContent(
      '[1] [C]Short line one\n[G]Short line two\n\n[R] [Am]Chorus line\n[F]Chorus two',
    );

    const plan = computeSmartColumnBalance(
      sections,
      {
        ...DEFAULT_PRINT_SETTINGS,
        pageFormat: 'A4',
        orientation: 'landscape',
      },
      600,
      1,
    );
    const cols = partitionSectionsIntoColumns(sections, plan, 2);

    expect(plan.cuts).toEqual([]);
    expect(cols).toHaveLength(1);
    expect(cols[0].columnSections).toHaveLength(2);
  });
});

