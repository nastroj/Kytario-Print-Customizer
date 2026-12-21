import { describe, expect, it } from 'vitest';
import { DEFAULT_PRINT_SETTINGS } from '../config/constants';
import { parseSongContent } from './songParser';
import {
  computeSmartColumnBalance,
  computeSmartSectionFilling,
  partitionSectionsIntoColumns,
  solveSongLayout,
  measureHeadingBlock,
} from './layoutEngine';
import { measureInterTextWidth } from './interFontMetrics';

const HAPPY_XMAS_TEXT = [
  '[1a.]',
  'So this is [A]Christmas[Asus2][Asus4]',
  'And [A]what have you [Hm]done?[Hsus2][Hsus4]',
  'A[Hm]nother year [Esus4]over[E][Esus2]',
  'And a [E]new one just be[A]gun[Asus2][Asus4]',
  '',
  '[1b.]',
  'And [A]so this is [D]Christmas[Dsus2][Dsus4]',
  'I [D]hope you have [Em]fun[Emmaj7][Emadd9]',
  'The [Em]near and the [Asus4]dear ones[A][Asus2]',
  'The [A]old and the [D]young[Dsus2][Dsus4]',
  '',
  '[REF1]',
  'A [D]very merry [G]Christmas',
  'And a happy New [A]Year',
  "Let's hope it's a [Em]good one[G]",
  'Without any [D]fear[E7]',
  '',
  '[2a.]',
  'And so this is [A]Christmas[Asus2][Asus4]',
  'For [A]weak and for [Hm]strong[Hsus2][Hsus4]',
  'The [Hm]rich and the [Esus4]poor ones[E][Esus2]',
  'The [E]road is so [A]long[Asus2][Asus4]',
  '',
  '[2b.]',
  'And [A]so happy [D]Christmas[Dsus2][Dsus4]',
  'For [D]black and for[Em] white[Emmaj7][Emadd9]',
  'For [Em]yellow and [Asus4]red ones[A][Asus2]',
  "Let's [A]stop all the [D]fights[Dsus2][Dsus4]",
  '',
  '[REF2]',
  'A [D]very merry [G]Christmas',
  'And a happy New [A]Year',
  "Let's hope it's a [Em]good one[G]",
  'Without any [D]fear[E7]',
  '',
  '[3a.]',
  'And so this is [A]Christmas[Asus2][Asus4]',
  'And [A]what have we [Hm]done?[Hsus2][Hsus4]',
  'A[Hm]nother year [Esus4]over[E][Esus2]',
  'And a [E]new one just be[A]gun[Asus2][Asus4]',
  '',
  '[3b.]',
  'And [A]so happy [D]Christmas[Dsus2][Dsus4]',
  'We [D]hope you have [Em]fun[Emmaj7][Emadd9]',
  'The [Em]near and the [Asus4]dear ones[A][Asus2]',
  'The [A]old and the [D]young[Dsus2][Dsus4]',
  '',
  '[REF3]',
  'A [D]very merry [G]Christmas',
  'And a happy New [A]Year',
  "Let's hope it's a [Em]good one[G]",
  'Without any [D]fear[E7]',
  '',
  '[OUT]',
  '[A]War {-}{-} [Asus2]is {-}{-} [Asus4]o -{-}{-} [A]ver',
  '[Hm]If {-}{-} [Hsus2]you {-}{-} [Hsus4]want{-}{-} [Hm]it',
  '[Esus4]War {-}{-} [E]is {-}{-} [Esus2]o -{-}{-} [E]ver',
  '[A]Now...{-}{-} [Asus2]{-}{-} [Asus4]{-}{-} [A]',
].join('\n');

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
      col.extraLineSpacing * col.marginLineSlots;
    expect(projectedHeight).toBeLessThanOrEqual(availColH * 0.985 + 1);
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

describe('solveSongLayout line-margin auto-fit solver', () => {
  const happyXmasSections = parseSongContent(HAPPY_XMAS_TEXT);

  it('keeps user font sizes strictly unchanged across A4/A5 portrait and landscape with Smart Auto-scale on and off', () => {
    const cases = [
      { pageFormat: 'A4' as const, orientation: 'portrait' as const, lyricsFontSize: 12, chordsFontSize: 11 },
      { pageFormat: 'A4' as const, orientation: 'landscape' as const, lyricsFontSize: 12, chordsFontSize: 11 },
      { pageFormat: 'A5' as const, orientation: 'portrait' as const, lyricsFontSize: 9, chordsFontSize: 8 },
      { pageFormat: 'A5' as const, orientation: 'landscape' as const, lyricsFontSize: 9, chordsFontSize: 8 },
    ];

    for (const { pageFormat, orientation, lyricsFontSize, chordsFontSize } of cases) {
      for (const smartFit of [false, true]) {
        const solved = solveSongLayout(
          happyXmasSections,
          {
            ...DEFAULT_PRINT_SETTINGS,
            pageFormat,
            orientation,
            smartFit,
            lyricsFontSize,
            chordsFontSize,
          },
          {
            heading: {
              title: 'Happy Xmas (War Is Over)',
              inlineSuffix: ' - John Lennon',
              metaLabel: '(A)',
              hasTitle: true,
              hasArtist: true,
            },
          },
        );

        expect(solved.scale).toBe(1);
        expect(solved.chosenLyricsFontSize).toBe(lyricsFontSize);
        expect(solved.chosenChordsFontSize).toBe(chordsFontSize);
        expect(solved.wasDownscaled).toBe(false);
        expect(solved.wasUpscaled).toBe(false);
        expect(solved.fits).toBe(true);
        expect(solved.maxColHeight).toBeLessThanOrEqual(solved.safeAvailColH + 0.5);
        for (const col of solved.columnDetails) {
          expect(col.finalHeight).toBeLessThanOrEqual(solved.safeAvailColH + 1);
        }
      }
    }
  });

  it('subtracts desired page margins and heading height from paper dimensions', () => {
    const mediumSections = parseSongContent(
      Array.from(
        { length: 5 },
        (_, i) =>
          `[${i + 1}]\n[C]Verse ${i + 1} line [G]one\n[Am]Verse ${i + 1} line [F]two\n[C]Verse ${i + 1} line [G]three\n[Am]Verse ${i + 1} line [F]four`,
      ).join('\n\n'),
    );
    const smallMarginSolved = solveSongLayout(mediumSections, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A5',
      orientation: 'landscape',
      pageMarginTop: 6,
      pageMarginBottom: 6,
      smartFit: true,
    });
    const largeMarginSolved = solveSongLayout(mediumSections, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A5',
      orientation: 'landscape',
      pageMarginTop: 14,
      pageMarginBottom: 14,
      smartFit: true,
    });

    expect(largeMarginSolved.colCount).toBe(smallMarginSolved.colCount);
    expect(largeMarginSolved.availColH).toBeLessThan(smallMarginSolved.availColH);
    expect(largeMarginSolved.lineMargin).toBeLessThan(smallMarginSolved.lineMargin);
    expect(largeMarginSolved.chosenLyricsFontSize).toBe(smallMarginSolved.chosenLyricsFontSize);
  });

  it('caps maximum line spacing so short songs do not stretch across the whole page height', () => {
    const shortSections = parseSongContent(
      '[1]\n[C]Line one\n[G]Line two\n[Am]Line three\n[F]Line four\n\n[R]\n[C]Chorus one\n[G]Chorus two\n[Am]Chorus three',
    );
    const solved = solveSongLayout(shortSections, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'portrait',
      smartFit: true,
      lyricsFontSize: 12,
      chordsFontSize: 11,
    });

    expect(solved.fits).toBe(true);
    expect(solved.scale).toBe(1);
    expect(solved.lineMargin).toBe(24);
    expect(solved.sectionFillingPlan.columns[0].sectionGap).toBeLessThanOrEqual(38.4);
    expect(solved.heightUtilization).toBeLessThan(50);

    // Explicit higher maxLineHeight override is respected
    const overridden = solveSongLayout(shortSections, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'portrait',
      smartFit: true,
      lyricsFontSize: 12,
      chordsFontSize: 11,
      maxLineHeight: 4.0,
    });
    expect(overridden.lineMargin).toBe(36);
  });

  it('increases line margins (and proportional section gaps) to fill page height without changing font size', () => {
    const shortSections = parseSongContent(
      '[1] [C]Short line one\n[G]Short line two\n[Am]Short line three\n[F]Short line four\n\n[R] [Am]Chorus line\n[F]Chorus line two\n[C]Chorus line three',
    );

    const solvedAuto = solveSongLayout(shortSections, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'portrait',
      smartFit: true,
      smartSectionFilling: true,
      lyricsFontSize: 12,
      chordsFontSize: 12,
    });

    const solvedOff = solveSongLayout(shortSections, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'portrait',
      smartFit: false,
      lyricsFontSize: 12,
      chordsFontSize: 12,
    });

    expect(solvedAuto.fits).toBe(true);
    expect(solvedAuto.scale).toBe(1);
    expect(solvedAuto.chosenLyricsFontSize).toBe(12);
    expect(solvedAuto.chosenChordsFontSize).toBe(12);
    expect(solvedAuto.wasUpscaled).toBe(false);
    // Exceeds the old 1.6x line-height cap (~7.2px) and expands beyond baseLineMargin
    expect(solvedAuto.lineMargin).toBeGreaterThan(solvedAuto.baseLineMargin);
    expect(solvedAuto.lineMargin).toBeGreaterThan(10);
    expect(solvedAuto.sectionFillingPlan.columns[0].lineMargin).toBe(solvedAuto.lineMargin);
    expect(solvedAuto.sectionFillingPlan.columns[0].extraSectionGap).toBeGreaterThan(0);

    // When disabled, keeps default baseLineMargin and baseSectionGap
    expect(solvedOff.lineMargin).toBe(solvedOff.baseLineMargin);
    expect(solvedOff.sectionFillingPlan.columns[0].extraLineSpacing).toBe(0);
    expect(solvedOff.sectionFillingPlan.columns[0].extraSectionGap).toBe(0);
  });

  it('never alters font size even on oversized pages and tightens line margins when slightly tight', () => {
    const solvedA6 = solveSongLayout(
      happyXmasSections,
      {
        ...DEFAULT_PRINT_SETTINGS,
        pageFormat: 'A6',
        orientation: 'landscape',
        smartFit: true,
        lyricsFontSize: 14,
        chordsFontSize: 13,
      },
      {
        heading: {
          title: 'Happy Xmas (War Is Over)',
          inlineSuffix: ' - John Lennon',
          metaLabel: '(A)',
          hasTitle: true,
          hasArtist: true,
        },
      },
    );

    expect(solvedA6.scale).toBe(1);
    expect(solvedA6.chosenLyricsFontSize).toBe(14);
    expect(solvedA6.chosenChordsFontSize).toBe(13);
    expect(solvedA6.wasDownscaled).toBe(false);
    expect(solvedA6.lineMargin).toBeLessThanOrEqual(solvedA6.baseLineMargin);
  });

  it('splits multi-section songs that fit in 1 column into 2 balanced columns with larger line and section spacing', () => {
    const makeSong = (count: number) =>
      Array.from(
        { length: count },
        (_, i) =>
          `[${i + 1}]\n[C]Verse ${i + 1} line [G]one\n[Am]Verse ${i + 1} line [F]two\n[C]Verse ${i + 1} line [G]three\n[Am]Verse ${i + 1} line [F]four`,
      ).join('\n\n');

    const fourSectionSections = parseSongContent(makeSong(4));
    const sixSectionSections = parseSongContent(makeSong(6));

    // A4 landscape: 4 sections fit in 1 column, yet 2x2 balanced columns give much better spacing
    const landscapeAuto = solveSongLayout(fourSectionSections, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'landscape',
      smartFit: true,
      lyricsFontSize: 12,
      chordsFontSize: 11,
    });
    const landscapeOff = solveSongLayout(fourSectionSections, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'landscape',
      smartFit: false,
      lyricsFontSize: 12,
      chordsFontSize: 11,
    });

    expect(landscapeOff.colCount).toBe(1);
    expect(landscapeAuto.colCount).toBe(2);
    expect(landscapeAuto.columns.map((c) => c.columnSections.length)).toEqual([2, 2]);
    expect(landscapeAuto.fits).toBe(true);
    expect(landscapeAuto.scale).toBe(1);
    expect(landscapeAuto.maxWrapLines).toBe(1);
    expect(landscapeAuto.lineMargin).toBeGreaterThan(landscapeOff.lineMargin * 2);
    expect(landscapeAuto.sectionFillingPlan.columns[0].sectionGap).toBeGreaterThan(
      landscapeOff.sectionFillingPlan.columns[0].sectionGap * 2,
    );

    // A4 portrait: 6 sections fit in 1 column tightly, yet 3+3 columns give generous spacing
    const portraitAuto = solveSongLayout(sixSectionSections, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'portrait',
      smartFit: true,
      lyricsFontSize: 12,
      chordsFontSize: 11,
    });
    const portraitOff = solveSongLayout(sixSectionSections, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'portrait',
      smartFit: false,
      lyricsFontSize: 12,
      chordsFontSize: 11,
    });

    expect(portraitOff.colCount).toBe(1);
    expect(portraitAuto.colCount).toBe(2);
    expect(portraitAuto.columns.map((c) => c.columnSections.length)).toEqual([3, 3]);
    expect(portraitAuto.fits).toBe(true);
    expect(portraitAuto.maxWrapLines).toBe(1);
    expect(portraitAuto.lineMargin).toBeGreaterThan(portraitOff.lineMargin * 2);
  });

  it('keeps long-line songs in 1 column when splitting into 2 columns would introduce awkward wrapping', () => {
    const longLineSong = Array.from(
      { length: 5 },
      (_, i) =>
        `[${i + 1}]\n[C]This is a much longer lyric line that would wrap awkwardly inside narrow columns [G]today\n[Am]Another very long line with chords placed all across the wide single column [F]here\n[C]One more long line to verify that wrapping protection keeps it readable [G]now\n[Am]Ending the verse with a similarly extended lyric phrase and chord [F]change`,
    ).join('\n\n');

    const solved = solveSongLayout(parseSongContent(longLineSong), {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'portrait',
      smartFit: true,
      lyricsFontSize: 12,
      chordsFontSize: 11,
    });

    expect(solved.fits).toBe(true);
    expect(solved.colCount).toBe(1);
    expect(solved.maxWrapLines).toBe(1);
  });

  it('keeps very short 2-section songs in 1 column instead of awkwardly splitting one verse per column', () => {
    const tinySections = parseSongContent(
      '[1]\n[C]Line one\n[G]Line two\n[Am]Line three\n[F]Line four\n\n[R]\n[Am]Chorus line\n[F]Chorus line two\n[C]Chorus line three',
    );
    const solved = solveSongLayout(tinySections, {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A4',
      orientation: 'landscape',
      smartFit: true,
      lyricsFontSize: 12,
      chordsFontSize: 11,
    });

    expect(solved.fits).toBe(true);
    expect(solved.colCount).toBe(1);
  });

  it('reserves extra heading height when a long title and metadata wrap onto multiple lines', () => {
    const shortHeading = measureHeadingBlock(
      DEFAULT_PRINT_SETTINGS,
      420,
      { title: 'Song', inlineSuffix: ' - Author', metaLabel: '(A)' },
      { id: 'test', measureText: (t, s, st) => measureInterTextWidth(t, s, st?.bold, st?.italic) },
    );
    const longHeading = measureHeadingBlock(
      DEFAULT_PRINT_SETTINGS,
      420,
      {
        title: 'Happy Xmas (War Is Over) Extended Acoustic Arrangement',
        inlineSuffix: ' - John Lennon & Yoko Ono',
        metaLabel: '(capo 2, F#m)',
      },
      { id: 'test', measureText: (t, s, st) => measureInterTextWidth(t, s, st?.bold, st?.italic) },
    );

    expect(shortHeading.lines).toBe(1);
    expect(longHeading.lines).toBeGreaterThanOrEqual(2);
    expect(longHeading.heightPx).toBeGreaterThan(shortHeading.heightPx);
  });

  it('measures bold chords wider than regular lyrics using exact Inter glyph metrics', () => {
    const regW = measureInterTextWidth('Emmaj7 Emadd9', 12, false, false);
    const boldW = measureInterTextWidth('Emmaj7 Emadd9', 12, true, false);
    expect(boldW).toBeGreaterThan(regW);
    expect(regW).toBeGreaterThan(13 * 12 * 0.48); // old underestimated factor
  });
});

