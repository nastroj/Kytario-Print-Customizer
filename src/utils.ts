/**
 * Barrel re-exports for core import, layout, parsing, and rendering utilities.
 *
 * Modular implementations live under src/utils/:
 *   - jsonRepair.ts        low-level JSON sanitization/repair
 *   - chordpro.ts          Kytario AST -> ChordPro text conversion
 *   - normalizeSong.ts     raw object -> Song normalization (+ recovery scanner)
 *   - normalizeSongbook.ts raw payload -> SongbookData normalization
 *   - urlSlug.ts           URL/slug handling and cover URL resolution
 *   - safeParseSongbook.ts robust JSON parsing with multi-pass recovery
 *   - songHeading.ts       song title / subtitle / artist formatting
 *   - wordChordGroups.ts   unbroken multi-chord word grouping & width measurement
 *   - pageGeometry.ts      page margin resolution (standard & facing book mode)
 *   - layoutConstants.ts   shared song layout constants, regexes, and interfaces
 *   - songParser.ts        ChordPro / Kytario section & line parser
 *   - layoutEngine.ts      smart-fit scaling, column balancing & section filling
 *   - tocLayout.ts         Table of Contents column balancing & height helpers
 */

export * from './utils/jsonRepair';
export * from './utils/chordpro';
export * from './utils/normalizeSong';
export * from './utils/normalizeSongbook';
export * from './utils/urlSlug';
export * from './utils/safeParseSongbook';
export * from './utils/songHeading';
export * from './utils/wordChordGroups';
export * from './utils/pageGeometry';
export * from './utils/layoutConstants';
export * from './utils/songParser';
export * from './utils/interFontMetrics';
export * from './utils/fontMetrics';
export * from './utils/layoutEngine';
export * from './utils/tocLayout';
export * from './utils/htmlExport';
