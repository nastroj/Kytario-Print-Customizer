import React, { useState, useEffect, useMemo } from 'react';
import { Button, ProgressBar, Spinner } from '@primer/react';
import {
  CheckCircleIcon,
  CheckCircleFillIcon,
  AlertIcon,
  XIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  DownloadIcon,
  SyncIcon,
  CheckIcon,
} from '@primer/octicons-react';
import type {
  CachedPdfInfo,
  GenerationProgress,
  GeneratedFileInfo,
} from '../hooks/useBackgroundPdfGenerator';
import type { PrintSettings } from '../types';
import {
  CachedPdfSnapshot,
  getCachedSnapshotDifferences,
  getSectionPipelineSteps,
  resolveActiveRenderSection,
  SongbookRenderSection,
} from '../utils/pdfProgressTypes';
import { PdfCacheThumbnail } from './PdfCacheThumbnail';

interface BackgroundPdfProgressModalProps {
  isGenerating: boolean;
  progress: GenerationProgress | null;
  error: string | null;
  lastGenerated: GeneratedFileInfo | null;
  cachedPdf?: CachedPdfInfo | null;
  currentSettings?: PrintSettings;
  isPdfReady?: boolean;
  initialMinimized?: boolean;
  onDownloadAgain?: () => void;
  onRegenerate?: () => void;
  onCancel: () => void;
  onClearError: () => void;
  onClearLastGenerated: () => void;
}

const SECTION_DESCRIPTIONS: Record<SongbookRenderSection, string> = {
  setup: 'Preparing typography',
  'front-cover': 'Front cover',
  toc: 'Table of contents',
  songs: 'Song pages',
  'back-cover': 'Back cover',
  imposition: 'Sheet imposition',
  compressing: 'Optimizing PDF',
};

const COMPACT_SECTION_LABELS: Record<SongbookRenderSection, string> = {
  setup: 'Setup',
  'front-cover': 'Cover',
  toc: 'ToC',
  songs: 'Songs',
  'back-cover': 'Back',
  imposition: 'Sheets',
  compressing: 'Optimize',
};

/**
 * Formats minimized chip progress label with explicit distinctions between song counts and PDF page counts.
 * Prevents user confusion during the songs phase (where previous "Songs 12/24" was mistaken for songs instead of pages).
 */
export function getMinimizedProgressLabel(
  activeSection: SongbookRenderSection,
  progress: GenerationProgress,
  curPage: number | null,
  totalPages: number | null,
): string {
  if (activeSection === 'songs') {
    const hasSongCounts =
      typeof progress.currentSongIndex === 'number' &&
      typeof progress.totalSongs === 'number' &&
      progress.totalSongs > 0;
    const hasPageCounts = curPage !== null && totalPages !== null;

    if (hasSongCounts && hasPageCounts) {
      return `Song ${progress.currentSongIndex}/${progress.totalSongs} · Page ${curPage}/${totalPages}`;
    }
    if (hasSongCounts) {
      return `Song ${progress.currentSongIndex}/${progress.totalSongs}`;
    }
    if (hasPageCounts) {
      return `Songs · Page ${curPage}/${totalPages}`;
    }
    return 'Songs';
  }

  if (activeSection === 'imposition') {
    return curPage !== null && totalPages !== null
      ? `Sheet ${curPage}/${totalPages}`
      : COMPACT_SECTION_LABELS[activeSection];
  }

  const baseLabel = COMPACT_SECTION_LABELS[activeSection];
  if (curPage !== null && totalPages !== null) {
    return `${baseLabel} · Page ${curPage}/${totalPages}`;
  }
  return baseLabel;
}

function formatCachedClockTime(timestamp?: number): string | null {
  if (!timestamp) return null;
  try {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return null;
  }
}

function formatSnapshotSummary(snapshot: CachedPdfSnapshot): string[] {
  const parts: string[] = [];
  parts.push(
    `${snapshot.pageFormat} ${snapshot.orientation === 'landscape' ? 'Landscape' : 'Portrait'}`,
  );
  if (snapshot.pagesPerSheet > 1) {
    parts.push(
      snapshot.impositionMode === 'booklet'
        ? '2-up Booklet'
        : `${snapshot.pagesPerSheet}-up`,
    );
  }
  parts.push(snapshot.showChords ? 'Chords' : 'Lyrics only');
  if (snapshot.bookMode) parts.push('Book margins');
  if (snapshot.showCropMarks || snapshot.showRegistrationMarks) parts.push('Print marks');
  return parts;
}

export const BackgroundPdfProgressModal: React.FC<BackgroundPdfProgressModalProps> = ({
  isGenerating,
  progress,
  error,
  lastGenerated,
  cachedPdf,
  currentSettings,
  isPdfReady = false,
  initialMinimized = false,
  onDownloadAgain,
  onRegenerate,
  onCancel,
  onClearError,
  onClearLastGenerated,
}) => {
  const [isMinimized, setIsMinimized] = useState(initialMinimized);

  useEffect(() => {
    if (isGenerating && !initialMinimized) {
      setIsMinimized(false);
    }
  }, [isGenerating, initialMinimized]);

  const activeSection = useMemo(
    () =>
      progress
        ? resolveActiveRenderSection({
            phase: progress.phase,
            section: progress.section,
            includeFrontCover: progress.includeFrontCover,
            includeToc: progress.includeToc,
            includeBackCover: progress.includeBackCover,
            includeImposition: progress.includeImposition,
          })
        : 'setup',
    [progress],
  );

  const sectionSteps = useMemo(() => {
    if (!progress) return [];
    return getSectionPipelineSteps({
      phase: progress.phase,
      section: progress.section,
      includeFrontCover: progress.includeFrontCover,
      includeToc: progress.includeToc,
      includeBackCover: progress.includeBackCover,
      includeImposition: progress.includeImposition,
    });
  }, [progress]);

  const totalPages =
    progress?.estimatedTotalPages ??
    (progress?.totalSongs
      ? progress.totalSongs + (progress.includeFrontCover !== false ? 1 : 0)
      : null);
  const curPage = progress?.currentPage ?? null;

  const displaySnapshot = lastGenerated?.snapshot ?? cachedPdf?.snapshot ?? null;

  const snapshotDiffs = useMemo(() => {
    if (isPdfReady || !displaySnapshot || !currentSettings) return [];
    return getCachedSnapshotDifferences(displaySnapshot, currentSettings);
  }, [isPdfReady, displaySnapshot, currentSettings]);

  const cachedTimeLabel = formatCachedClockTime(
    lastGenerated?.generatedAt ?? cachedPdf?.generatedAt,
  );

  if (!isGenerating && !error && !lastGenerated) {
    return null;
  }

  return (
    <div
      id="background-pdf-status-container"
      className="w-full flex flex-col items-end font-sans print:hidden pointer-events-none"
    >
      {/* 1. Compact Minimized Chip */}
      {isGenerating && progress && isMinimized && (
        <div
          id="bg-pdf-minimized-chip"
          className="pointer-events-auto flex items-center justify-between gap-2 pl-3 pr-1.5 py-1.5 rounded-md bg-white/95 backdrop-blur-md border border-[#d0d7de] shadow-lg text-xs text-[#1f2328] w-[300px] max-w-full select-none"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Spinner size="small" className="shrink-0" />
            <span className="font-semibold tabular-nums text-[#0969da] shrink-0 w-8 text-right">
              {progress.percent}%
            </span>
            <span className="text-[#d0d7de] shrink-0" aria-hidden="true">
              ·
            </span>
            <span className="text-[#656d76] font-medium truncate tabular-nums">
              {getMinimizedProgressLabel(activeSection, progress, curPage, totalPages)}
            </span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0 ml-1">
            <Button
              id="bg-pdf-expand-btn"
              variant="invisible"
              size="small"
              leadingVisual={() => <ChevronDownIcon size={14} />}
              onClick={() => setIsMinimized(false)}
              title="Expand PDF progress details"
              aria-label="Expand PDF progress details"
            />
            <Button
              id="bg-pdf-cancel-btn"
              variant="invisible"
              size="small"
              leadingVisual={() => <XIcon size={14} />}
              onClick={onCancel}
              title="Cancel background generation"
              aria-label="Cancel background generation"
            />
          </div>
        </div>
      )}

      {/* Expanded Generation Card */}
      {isGenerating && progress && !isMinimized && (
        <div
          id="background-pdf-generating-card"
          className="pointer-events-auto w-full bg-white/95 backdrop-blur-md border border-[#d0d7de] rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="flex items-center justify-between px-3.5 py-2 bg-[#f6f8fa] border-b border-[#d0d7de]">
            <div className="flex items-center gap-2.5 min-w-0">
              <Spinner size="small" className="shrink-0" />
              <div className="min-w-0">
                <h4 className="text-xs font-semibold text-[#1f2328] truncate leading-tight">Generating PDF</h4>
                <p className="text-[11px] text-[#656d76] flex items-center gap-1.5 mt-0.5 leading-tight">
                  {activeSection === 'songs' ? (
                    typeof progress.currentSongIndex === 'number' &&
                    typeof progress.totalSongs === 'number' &&
                    progress.totalSongs > 0 ? (
                      <span className="font-mono tabular-nums text-[#1f2328]">
                        Song {progress.currentSongIndex}/{progress.totalSongs}
                      </span>
                    ) : !curPage ? (
                      <span>Songs</span>
                    ) : null
                  ) : (
                    <span>{SECTION_DESCRIPTIONS[activeSection]}</span>
                  )}
                  {curPage && totalPages ? (
                    <>
                      {(activeSection !== 'songs' ||
                        (typeof progress.currentSongIndex === 'number' &&
                          typeof progress.totalSongs === 'number' &&
                          progress.totalSongs > 0)) && (
                        <span aria-hidden="true">·</span>
                      )}
                      <span className="font-mono tabular-nums text-[#1f2328]">
                        {activeSection === 'imposition'
                          ? `Sheet ${curPage}/${totalPages}`
                          : `Page ${curPage}/${totalPages}`}
                      </span>
                    </>
                  ) : totalPages ? (
                    <>
                      {activeSection !== 'songs' && <span aria-hidden="true">·</span>}
                      <span className="font-mono tabular-nums text-[#1f2328]">
                        {totalPages} est. pages
                      </span>
                    </>
                  ) : null}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Button
                id="bg-pdf-minimize-btn"
                variant="invisible"
                size="small"
                leadingVisual={() => <ChevronUpIcon size={14} />}
                onClick={() => setIsMinimized(true)}
                title="Minimize to compact chip"
                aria-label="Minimize to compact chip"
              />
              <Button
                id="bg-pdf-cancel-btn"
                variant="invisible"
                size="small"
                leadingVisual={() => <XIcon size={14} />}
                onClick={onCancel}
                title="Cancel background generation"
                aria-label="Cancel background generation"
              />
            </div>
          </div>

          <div className="p-4 space-y-3">
            {/* Section Pipeline */}
            <div
              data-testid="pdf-section-pipeline"
              className="flex items-center justify-between gap-1"
              aria-label="Songbook sections progress"
            >
              {sectionSteps.map((step, idx) => (
                <React.Fragment key={step.id}>
                  <div className="flex flex-col items-center gap-1 min-w-0">
                    <span
                      className={`w-4.5 h-4.5 rounded-full flex items-center justify-center text-[9px] font-semibold transition-colors ${
                        step.status === 'completed'
                          ? 'bg-[#1f883d] text-white'
                          : step.status === 'active'
                            ? 'bg-[#0969da] text-white ring-2 ring-[#ddf4ff]'
                            : 'bg-[#f6f8fa] text-[#656d76] border border-[#d0d7de]'
                      }`}
                    >
                      {step.status === 'completed' ? (
                        <CheckIcon size={10} />
                      ) : (
                        <span className="tabular-nums">{idx + 1}</span>
                      )}
                    </span>
                    <span
                      className={`text-[10px] leading-none truncate max-w-[3.2rem] ${
                        step.status === 'active'
                          ? 'font-semibold text-[#1f2328]'
                          : step.status === 'completed'
                            ? 'font-medium text-[#1f883d]'
                            : 'text-[#8c959f]'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                  {idx < sectionSteps.length - 1 && (
                    <div
                      className={`flex-1 h-[1.5px] -mt-3 rounded-full transition-colors ${
                        step.status === 'completed' ? 'bg-[#1f883d]/60' : 'bg-[#d0d7de]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </React.Fragment>
              ))}
            </div>

            {/* Progress bar and current item message */}
            <div className="space-y-1.5 pt-1 border-t border-[#d0d7de]">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-medium text-[#1f2328] truncate">{progress.message}</span>
                <span className="font-semibold text-[#0969da] tabular-nums shrink-0">
                  {progress.percent}%
                </span>
              </div>

              <ProgressBar
                progress={Math.max(3, progress.percent)}
                aria-label="PDF generation progress"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-[#656d76] truncate">
                Controls remain active while building.
              </p>
              <Button id="bg-pdf-abort-btn" variant="invisible" size="small" onClick={onCancel}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Cached / Success Notification */}
      {!isGenerating && lastGenerated && (
        <div
          id="background-pdf-success-card"
          className={`pointer-events-auto w-full bg-white/95 backdrop-blur-md border rounded-xl shadow-xl p-4 flex items-start gap-3.5 animate-in fade-in slide-in-from-top-2 duration-200 ${
            isPdfReady ? 'border-[#4ac26b]' : 'border-[#d0d7de]'
          }`}
        >
          {displaySnapshot ? (
            <PdfCacheThumbnail snapshot={displaySnapshot} isOutdated={!isPdfReady} />
          ) : (
            <div className="p-2 bg-[#dafbe1] text-[#1a7f37] rounded-md shrink-0 mt-0.5 border border-[#4ac26b]">
              <CheckCircleFillIcon size={20} />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328]">
                  {isPdfReady ? (
                    <CheckCircleIcon size={16} className="text-[#1a7f37] shrink-0" />
                  ) : (
                    <AlertIcon size={16} className="text-[#0969da] shrink-0" />
                  )}
                  <span className="truncate">
                    {isPdfReady ? 'PDF Ready in Cache' : 'Cached PDF Version'}
                  </span>
                </div>
                <p className="text-xs text-[#1f2328] truncate mt-0.5 font-medium">
                  {lastGenerated.filename}
                </p>
              </div>

              <Button
                id="bg-pdf-dismiss-success-btn"
                variant="invisible"
                size="small"
                leadingVisual={() => <XIcon size={14} />}
                onClick={onClearLastGenerated}
                title="Dismiss notification"
                aria-label="Dismiss notification"
              />
            </div>

            <p className="text-[11px] text-[#656d76] mt-0.5 tabular-nums">
              {lastGenerated.pageCount} {lastGenerated.pageCount === 1 ? 'page' : 'pages'} ·{' '}
              {lastGenerated.sizeFormatted}
              {cachedTimeLabel ? ` · Cached ${cachedTimeLabel}` : ''}
            </p>

            {displaySnapshot && (
              <p
                data-testid="cached-pdf-settings-summary"
                className="text-[11px] text-[#656d76] mt-1.5 leading-snug"
              >
                {formatSnapshotSummary(displaySnapshot).join(' · ')}
              </p>
            )}

            {!isPdfReady && (
              <p className="text-[11px] text-[#0969da] mt-1.5 leading-snug font-medium">
                {snapshotDiffs.length > 0
                  ? `Active settings changed (${snapshotDiffs.join(', ')})`
                  : 'Settings changed since this PDF was cached'}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2.5 mt-2.5 border-t border-[#d0d7de]">
              {onDownloadAgain && (
                <Button
                  id="bg-pdf-download-again-btn"
                  variant={isPdfReady ? 'primary' : 'default'}
                  size="small"
                  leadingVisual={() => <DownloadIcon size={14} />}
                  onClick={onDownloadAgain}
                  title={
                    isPdfReady
                      ? 'Download ready PDF without regenerating'
                      : 'Download the older cached PDF version'
                  }
                  className="flex-1 min-w-[130px]"
                >
                  {isPdfReady ? 'Download Again' : 'Download Cached'}
                </Button>
              )}
              {onRegenerate && (
                <Button
                  id="bg-pdf-force-regenerate-btn"
                  variant={isPdfReady ? 'default' : 'primary'}
                  size="small"
                  leadingVisual={() => <SyncIcon size={14} />}
                  onClick={onRegenerate}
                  title="Rebuild PDF with current settings"
                  className="flex-1 min-w-[110px]"
                >
                  {isPdfReady ? 'Regenerate' : 'Rebuild Now'}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Error Notification */}
      {!isGenerating && error && (
        <div
          id="background-pdf-error-card"
          className="pointer-events-auto w-full bg-white/95 backdrop-blur-md border border-[#ff8182]/50 rounded-xl shadow-xl p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="p-2 bg-[#ffebe9] text-[#cf222e] rounded-md shrink-0 mt-0.5 border border-[#ff8182]/40">
            <AlertIcon size={18} />
          </div>

          <div className="flex-1 min-w-0">
            <h4 className="text-xs font-semibold text-[#cf222e]">PDF Generation Failed</h4>
            <p className="text-[11px] text-[#656d76] mt-0.5 leading-relaxed">{error}</p>
          </div>

          <Button
            id="bg-pdf-dismiss-error-btn"
            variant="invisible"
            size="small"
            leadingVisual={() => <XIcon size={14} />}
            onClick={onClearError}
            title="Dismiss error"
            aria-label="Dismiss error"
          />
        </div>
      )}
    </div>
  );
};
