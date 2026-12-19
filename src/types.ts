export interface Song {
  id?: number | string;
  title?: string;
  name?: string;
  artist?: string;
  author?: string;
  authorLabel?: string;
  interpreter?: string;
  text?: string;
  lyrics?: string;
  content?: string;
  chords?: string;
  rating?: number;
  key?: string;
  tonalKey?: string;
  originalKey?: string;
  capo?: number | string;
  tempo?: number | string;
  releaseYear?: number | string;
  isPrivate?: boolean;
  createdAt?: string;
  transposition?: number;
}

export interface SongbookData {
  title?: string;
  name?: string;
  urlToken?: string;
  url?: string;
  shortUrl?: string;
  slug?: string;
  code?: string;
  songs?: Song[];
  items?: Song[];
  songbookSongs?: { song: Song }[];
  [key: string]: any;
}

export type PageFormat =
  | 'A3'
  | 'A4'
  | 'A5'
  | 'A6'
  | 'B4'
  | 'B5'
  | 'Letter'
  | 'Legal'
  | 'Tabloid'
  | 'Statement'
  | 'SRA3'
  | 'SRA4';

export type PagesPerSheet = 1 | 2 | 4 | 6 | 8;

export type ImpositionMode = 'sequential' | 'booklet';

export interface PrintSettings {
  pageFormat: PageFormat;
  orientation: 'portrait' | 'landscape';
  sheetFormat?: PageFormat; // Physical output PDF sheet format (defaults to pageFormat when omitted)
  sheetOrientation?: 'portrait' | 'landscape'; // Physical output sheet orientation (defaults to orientation when omitted)
  sheetAuto?: boolean; // Auto-select the output sheet size/orientation so all pages fit (default: true)
  pagesPerSheet?: PagesPerSheet; // 1 (default), 2, 4, 6, 8 pages per physical sheet
  impositionMode?: ImpositionMode; // 'sequential' (default) or 'booklet' (saddle-stitch 2-up)
  sheetGapMm?: number; // Spacing/gutter between pages on multi-page sheets in mm (default: 0)
  showCropMarks?: boolean; // Prepress corner trim / crop marks + N-up cut ticks (default: false)
  showRegistrationMarks?: boolean; // Center fold/spine ticks + registration crosshairs (default: false)
  cropMarkMarginMm?: number; // Outer trim/bleed margin around crop marks in mm (default: 6)
  columns: number;
  titleColor: string;
  artistColor: string;
  lyricsColor: string;
  chordsColor: string;
  markerColor: string;
  tocColor: string;
  tocArtistColor?: string;
  tocPageColor?: string;
  titleFontSize: number;
  artistFontSize: number;
  lyricsFontSize: number;
  chordsFontSize: number;
  tocFontSize: number;
  showChords: boolean;
  showSongMeta?: boolean; // Show song key and capo metadata beneath title (default: true)
  smartFit: boolean;
  smartSectionFilling?: boolean;
  maxLineHeight?: number; // Maximum line-height multiplier when smart auto-scaling (default: 1.6)
  sectionMarginCap?: number; // Maximum section gap/margin in px when smart auto-scaling (default: 28)
  lineHeight?: number;
  sectionMargin?: number;
  lyricsItalic?: boolean;
  chordsItalic?: boolean;
  titleItalic?: boolean;
  artistItalic?: boolean;
  tocItalic?: boolean;
  maxScaleMultiplier?: number;
  maxAutoFontSize?: number;
  maxFontSizePx?: number;
  indexSortOrder: 'original' | 'alphabetical';
  tocAlphabeticalGrouping?: boolean;
  tocGroupDividers?: boolean;
  pageMargin?: number; // Legacy/fallback margin in mm (default: 5)
  pageMarginTopBottom?: number; // Vertical margin (top & bottom) in mm (default: 6)
  pageMarginLeftRight?: number; // Horizontal margin (left & right / inner & outer) in mm (default: 5)
  pageMarginTop?: number; // Top margin in mm (default: 6)
  pageMarginBottom?: number; // Bottom margin in mm (default: 6)
  pageMarginLeft?: number; // Left margin in mm (when bookMode is false, default: 5)
  pageMarginRight?: number; // Right margin in mm (when bookMode is true, default: 5)
  pageMarginInner?: number; // Inner (binding/gutter) margin in mm (when bookMode is true, default: 5)
  pageMarginOuter?: number; // Outer margin in mm (when bookMode is true, default: 5)
  bookMode?: boolean; // Book mode (facing pages: inner/outer margins, alternating page numbers)
  pageNumberPosition?: 'left' | 'right' | 'outer' | 'none'; // Position of page number badge on top (default: 'right' when bookMode is false, 'outer' when bookMode is true)
  showSectionLines?: boolean;
  separatorLineColor?: string;
  sectionSeparatorColor?: string;
  sectionLineColor?: string;
  refrainLineColor?: string;
  fontFamily?: string;

  // Front & Back Cover Page Settings
  showFrontCover?: boolean; // default: true
  showTableOfContents?: boolean; // default: true (includes Table of Contents in printout / PDF)
  showToc?: boolean; // alias for showTableOfContents
  showIndex?: boolean; // alias for showTableOfContents
  frontCoverType?: 'auto' | 'custom'; // 'auto' (Kytario classic) or 'custom'
  frontCoverTitle?: string; // custom title override
  frontCoverSubtitle?: string; // custom subtitle or description
  frontCoverUrl?: string; // custom URL
  frontCoverShowQr?: boolean; // default: true
  frontCoverQrUrl?: string; // custom QR target URL
  frontCoverShowFooter?: boolean; // default: false
  frontCoverFooterText?: string; // custom footer text
  frontCoverCustomImage?: string; // base64 / data URL
  frontCoverImagePosition?: 'above-title' | 'replace-qr' | 'below-qr'; // default: 'replace-qr'
  frontCoverAlignment?: 'center' | 'left'; // default: 'center'
  frontCoverDedication?: string; // user-defined dedication or subtitle note
  frontCoverShowDedication?: boolean; // default: true
  showBackCover?: boolean; // default: true
  backCoverType?: 'auto' | 'custom';
  backCoverTitle?: string;
  backCoverSubtitle?: string;
  backCoverUrl?: string;
  backCoverShowQr?: boolean;
  backCoverQrUrl?: string;
  backCoverShowFooter?: boolean;
  backCoverFooterText?: string;
  backCoverCustomImage?: string;
  backCoverImagePosition?: 'above-title' | 'replace-qr' | 'below-qr';
  backCoverAlignment?: 'center' | 'left';
  backCoverDedication?: string;
  backCoverShowDedication?: boolean;
}

export interface SectionDebugDetail {
  marker: string;
  lineCount: number;
  estimatedHeight: number;
}

export interface SectionBalancePlan {
  sectionIndex: number;
  breakBeforeColumn: boolean;
  avoidBreakInside: boolean;
  orphanProtection: {
    hasHeadGroup: boolean;
    headGroupCount: number;
    hasTailGroup: boolean;
    tailGroupStartIndex: number;
  };
}

export interface ColumnBalancePlan {
  colCount: number;
  isMultiColumn: boolean;
  sections: SectionBalancePlan[];
  cuts?: number[];
  orphanPrevented: boolean;
  strategy: 'single-column' | 'inter-section-clean' | 'protected-split';
}

export interface SongFitDebugInfo {
  songIndex: number;
  title: string;
  artist: string;
  totalLines: number; // Total non-empty content lines
  rawLinesCount: number; // All raw lines in source string
  nonEmptyLinesCount: number; // Non-empty raw lines in source string
  sectionLinesCount: number; // Sum of lines across parsed sections
  sectionsCount: number; // Number of sections
  visualLinesAtScale: number; // Visual lines after column wrap calculation
  baseLyricsFontSize: number; // e.g. 12
  baseChordsFontSize: number; // e.g. 12
  baseTitleFontSize: number; // e.g. 16
  computedScale: number; // e.g. 1.49
  chosenLyricsFontSize: number; // e.g. 17.9
  chosenChordsFontSize: number; // e.g. 17.9
  minFontSizeConstraint: number; // e.g. 9.0 (enforced minimum readability constraint)
  isMinConstraintActive: boolean; // whether scale was clamped by the minimum constraint
  calculatedHeight: number; // Estimated height in px
  availColHeight: number; // Available column height in px
  heightUtilization: number; // e.g. 90%
  columns: number;
  maxWrapLines: number;
  pageFormat: string;
  orientation: string;
  smartFitEnabled: boolean;
  smartSectionFilling?: {
    isSongShort: boolean;
    hasUnevenColumns: boolean;
    heightUtilization: number;
    extraLineSpacing?: number;
    extraSectionGap?: number;
    extraWhitespacePerGap?: number;
  };
  sectionsDetail: SectionDebugDetail[];
  columnBalancing?: {
    isBalanced: boolean;
    orphanPrevented: boolean;
    strategy: string;
    sections?: SectionBalancePlan[];
  };
}

export type { SongSection } from './utils';

export type ZoomMode = 'fit-width' | 'fit-page' | 'custom';

export type PreviewViewMode = 'print' | 'reading';
