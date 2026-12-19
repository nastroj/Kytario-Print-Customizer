import {
  ImpositionMode,
  PageFormat,
  PagesPerSheet,
  PrintSettings,
  SongbookData,
} from '../types';
import { PAPER_FORMAT_SPECS, getSheetGrid } from './pageGeometry';

export type SongbookRenderSection =
  | 'setup'
  | 'front-cover'
  | 'toc'
  | 'songs'
  | 'back-cover'
  | 'imposition'
  | 'compressing';

export interface SectionPipelineStep {
  id: SongbookRenderSection;
  label: string;
  status: 'completed' | 'active' | 'pending';
}

export interface PageStripCell {
  pageNumber: number;
  kind: 'cover' | 'toc' | 'song' | 'back-cover' | 'sheet';
  status: 'done' | 'active' | 'pending';
}

export interface CachedPdfSnapshot {
  bookTitle: string;
  pageFormat: PageFormat;
  orientation: 'portrait' | 'landscape';
  sheetFormat?: PageFormat;
  sheetOrientation?: 'portrait' | 'landscape';
  pagesPerSheet: PagesPerSheet;
  impositionMode: ImpositionMode;
  bookMode: boolean;
  showFrontCover: boolean;
  showTableOfContents: boolean;
  showBackCover: boolean;
  showChords: boolean;
  showSongMeta?: boolean;
  showCropMarks: boolean;
  showRegistrationMarks: boolean;
  frontCoverType: 'auto' | 'custom';
  frontCoverTitle?: string;
  frontCoverSubtitle?: string;
  frontCoverImageDataUrl?: string;
  titleColor: string;
  artistColor: string;
  lyricsColor: string;
  chordsColor: string;
  songCount: number;
  firstSongTitle?: string;
}

export interface ProgressSnapshotInput {
  phase: 'fonts' | 'cover' | 'toc' | 'songs' | 'finalizing';
  section?: SongbookRenderSection;
  includeFrontCover?: boolean;
  includeToc?: boolean;
  includeBackCover?: boolean;
  includeImposition?: boolean;
}

const MAX_INLINE_THUMBNAIL_DATA_URL_LEN = 220_000;

function normalizePagesPerSheet(val: unknown): PagesPerSheet {
  return val === 2 || val === 4 || val === 6 || val === 8 ? val : 1;
}

export function createCachedPdfSnapshot(
  songbookData: SongbookData,
  settings: PrintSettings,
): CachedPdfSnapshot {
  const songs =
    songbookData.songs ||
    songbookData.items ||
    songbookData.songbookSongs?.map((item) => item.song) ||
    [];

  const pagesPerSheet = normalizePagesPerSheet(settings.pagesPerSheet);
  const impositionMode: ImpositionMode =
    pagesPerSheet === 2 && settings.impositionMode === 'booklet' ? 'booklet' : 'sequential';

  const rawFrontImage = settings.frontCoverCustomImage;
  const safeCoverImage =
    typeof rawFrontImage === 'string' &&
    rawFrontImage.startsWith('data:image/') &&
    rawFrontImage.length <= MAX_INLINE_THUMBNAIL_DATA_URL_LEN
      ? rawFrontImage
      : undefined;

  const showFrontCover = settings.showFrontCover !== false && songs.length > 0;
  const showTableOfContents =
    settings.showTableOfContents !== false &&
    settings.showToc !== false &&
    settings.showIndex !== false &&
    songs.length > 0;
  const showBackCover = settings.showBackCover !== false && songs.length > 0;

  return {
    bookTitle: (settings.frontCoverTitle || songbookData.title || songbookData.name || 'Songbook').trim(),
    pageFormat: settings.pageFormat || 'A4',
    orientation: settings.orientation === 'landscape' ? 'landscape' : 'portrait',
    sheetFormat: settings.sheetFormat,
    sheetOrientation: settings.sheetOrientation,
    pagesPerSheet,
    impositionMode,
    bookMode: Boolean(settings.bookMode),
    showFrontCover,
    showTableOfContents,
    showBackCover,
    showChords: settings.showChords !== false,
    showSongMeta: settings.showSongMeta !== false,
    showCropMarks: Boolean(settings.showCropMarks),
    showRegistrationMarks: Boolean(settings.showRegistrationMarks),
    frontCoverType: settings.frontCoverType === 'custom' ? 'custom' : 'auto',
    frontCoverTitle: settings.frontCoverTitle,
    frontCoverSubtitle: settings.frontCoverSubtitle,
    frontCoverImageDataUrl: safeCoverImage,
    titleColor: settings.titleColor || '#18181b',
    artistColor: settings.artistColor || '#52525b',
    lyricsColor: settings.lyricsColor || '#18181b',
    chordsColor: settings.chordsColor || '#d97706',
    songCount: songs.length,
    firstSongTitle: songs[0]?.title || songs[0]?.name,
  };
}

export function resolveActiveRenderSection(input: ProgressSnapshotInput): SongbookRenderSection {
  if (input.section) return input.section;
  switch (input.phase) {
    case 'fonts':
      return 'setup';
    case 'cover':
      return 'front-cover';
    case 'toc':
      return 'toc';
    case 'songs':
      return 'songs';
    case 'finalizing':
      return 'compressing';
    default:
      return 'setup';
  }
}

export function getSectionPipelineSteps(input: ProgressSnapshotInput): SectionPipelineStep[] {
  const activeSection = resolveActiveRenderSection(input);

  const orderedSections: Array<{ id: SongbookRenderSection; label: string; enabled: boolean }> = [
    { id: 'setup', label: 'Fonts', enabled: true },
    { id: 'front-cover', label: 'Cover', enabled: input.includeFrontCover !== false },
    { id: 'toc', label: 'Index', enabled: input.includeToc !== false },
    { id: 'songs', label: 'Songs', enabled: true },
    { id: 'back-cover', label: 'Back', enabled: input.includeBackCover !== false },
    { id: 'imposition', label: 'Sheets', enabled: Boolean(input.includeImposition) },
    { id: 'compressing', label: 'Optimize', enabled: true },
  ];

  const visibleSections = orderedSections.filter((s) => s.enabled);
  let activeIdx = visibleSections.findIndex((s) => s.id === activeSection);
  if (activeIdx === -1) activeIdx = 0;

  return visibleSections.map((step, idx) => ({
    id: step.id,
    label: step.label,
    status: idx < activeIdx ? 'completed' : idx === activeIdx ? 'active' : 'pending',
  }));
}

export function buildPageStripCells(
  currentPage: number,
  estimatedTotalPages: number,
  activeSection: SongbookRenderSection,
  options: {
    includeFrontCover?: boolean;
    includeToc?: boolean;
    includeBackCover?: boolean;
    maxSlots?: number;
  } = {},
): {
  cells: PageStripCell[];
  windowStart: number;
  windowEnd: number;
  totalPages: number;
} {
  const maxSlots = Math.max(5, options.maxSlots ?? 12);
  const safeTotal = Math.max(1, estimatedTotalPages, currentPage);
  const safeCurrent = Math.max(0, Math.min(currentPage, safeTotal));

  const getPageKind = (pageNumber: number): PageStripCell['kind'] => {
    if (activeSection === 'imposition') return 'sheet';
    if (options.includeFrontCover !== false && pageNumber === 1) return 'cover';
    const tocStart = options.includeFrontCover !== false ? 2 : 1;
    if (options.includeToc !== false && pageNumber === tocStart) return 'toc';
    if (options.includeBackCover !== false && pageNumber === safeTotal && safeTotal > 1) {
      return 'back-cover';
    }
    return 'song';
  };

  let windowStart = 1;
  let windowEnd = safeTotal;

  if (safeTotal > maxSlots) {
    const focusPage = Math.max(1, safeCurrent || 1);
    const halfBefore = Math.floor((maxSlots - 1) * 0.65);
    windowStart = Math.max(1, focusPage - halfBefore);
    windowEnd = Math.min(safeTotal, windowStart + maxSlots - 1);
    if (windowEnd - windowStart + 1 < maxSlots) {
      windowStart = Math.max(1, windowEnd - maxSlots + 1);
    }
  }

  const cells: PageStripCell[] = [];
  for (let p = windowStart; p <= windowEnd; p++) {
    let status: PageStripCell['status'] = 'pending';
    if (activeSection === 'compressing') {
      status = 'done';
    } else if (p < safeCurrent) {
      status = 'done';
    } else if (p === safeCurrent) {
      status = 'active';
    } else if (safeCurrent === 0 && p === 1 && activeSection !== 'setup') {
      status = 'active';
    }
    cells.push({
      pageNumber: p,
      kind: getPageKind(p),
      status,
    });
  }

  return {
    cells,
    windowStart,
    windowEnd,
    totalPages: safeTotal,
  };
}

export function getThumbnailSheetGeometry(snapshot: CachedPdfSnapshot): {
  aspectRatio: number;
  cols: number;
  rows: number;
  sheetLabel: string;
} {
  const effectiveFormat = snapshot.sheetFormat ?? snapshot.pageFormat;
  const effectiveOrientation = snapshot.sheetOrientation ?? snapshot.orientation;
  const spec = PAPER_FORMAT_SPECS[effectiveFormat] ?? PAPER_FORMAT_SPECS.A4;
  const baseW = effectiveOrientation === 'landscape' ? spec.heightMm : spec.widthMm;
  const baseH = effectiveOrientation === 'landscape' ? spec.widthMm : spec.heightMm;

  const grid = getSheetGrid(snapshot.pagesPerSheet, effectiveOrientation);
  const sheetLabel =
    snapshot.pagesPerSheet === 1
      ? '1-up'
      : snapshot.impositionMode === 'booklet'
        ? 'Booklet'
        : `${snapshot.pagesPerSheet}-up`;

  return {
    aspectRatio: baseW / Math.max(1, baseH),
    cols: grid.cols,
    rows: grid.rows,
    sheetLabel,
  };
}

export function getCachedSnapshotDifferences(
  cached: CachedPdfSnapshot,
  currentSettings: PrintSettings,
): string[] {
  const diffs: string[] = [];
  if (cached.pageFormat !== currentSettings.pageFormat) {
    diffs.push(`${currentSettings.pageFormat}`);
  }
  if (cached.orientation !== currentSettings.orientation) {
    diffs.push(currentSettings.orientation === 'landscape' ? 'Landscape' : 'Portrait');
  }
  const cachedSheetFormat = cached.sheetFormat ?? cached.pageFormat;
  const cachedSheetOrientation = cached.sheetOrientation ?? cached.orientation;
  const curSheetFormat = currentSettings.sheetFormat ?? currentSettings.pageFormat;
  const curSheetOrientation = currentSettings.sheetOrientation ?? currentSettings.orientation;
  const sheetExplicitlyConfigured =
    Boolean(cached.sheetFormat || cached.sheetOrientation) ||
    Boolean(currentSettings.sheetFormat || currentSettings.sheetOrientation);

  if (
    sheetExplicitlyConfigured &&
    (cachedSheetFormat !== curSheetFormat || cachedSheetOrientation !== curSheetOrientation)
  ) {
    const so = curSheetOrientation === 'landscape' ? 'Landscape' : 'Portrait';
    diffs.push(`Sheet ${curSheetFormat} ${so}`);
  }
  const curPagesPerSheet = normalizePagesPerSheet(currentSettings.pagesPerSheet);
  const curImposition: ImpositionMode =
    curPagesPerSheet === 2 && currentSettings.impositionMode === 'booklet'
      ? 'booklet'
      : 'sequential';
  if (cached.pagesPerSheet !== curPagesPerSheet || cached.impositionMode !== curImposition) {
    diffs.push(
      curPagesPerSheet === 1
        ? '1-up'
        : curImposition === 'booklet'
          ? '2-up Booklet'
          : `${curPagesPerSheet}-up`,
    );
  }
  if (cached.showChords !== (currentSettings.showChords !== false)) {
    diffs.push(currentSettings.showChords !== false ? 'With chords' : 'Lyrics only');
  }
  if (
    cached.showSongMeta !== undefined &&
    cached.showSongMeta !== (currentSettings.showSongMeta !== false)
  ) {
    diffs.push(currentSettings.showSongMeta !== false ? 'Key & capo on' : 'Key & capo off');
  }
  if (cached.bookMode !== Boolean(currentSettings.bookMode)) {
    diffs.push(currentSettings.bookMode ? 'Book margins' : 'Standard margins');
  }
  if (
    cached.showCropMarks !== Boolean(currentSettings.showCropMarks) ||
    cached.showRegistrationMarks !== Boolean(currentSettings.showRegistrationMarks)
  ) {
    diffs.push(
      currentSettings.showCropMarks || currentSettings.showRegistrationMarks
        ? 'Print marks on'
        : 'Print marks off',
    );
  }
  if (cached.showFrontCover !== (currentSettings.showFrontCover !== false)) {
    diffs.push(currentSettings.showFrontCover !== false ? 'Front cover on' : 'Front cover off');
  }
  if (
    cached.showTableOfContents !==
    (currentSettings.showTableOfContents !== false &&
      currentSettings.showToc !== false &&
      currentSettings.showIndex !== false)
  ) {
    diffs.push(currentSettings.showTableOfContents !== false ? 'Index on' : 'Index off');
  }
  return diffs;
}
