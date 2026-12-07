import React, { useState, useEffect, useMemo } from 'react';
import {
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  ChevronDown,
  ChevronUp,
  FileDown,
  RotateCw,
  Check,
} from 'lucide-react';
import type {
  CachedPdfInfo,
  GenerationProgress,
  GeneratedFileInfo,
} from '../hooks/useBackgroundPdfGenerator';
import type { PrintSettings } from '../types';
import {
  buildPageStripCells,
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
  parts.push(snapshot.pdfResolution === 'low' ? 'Compact quality' : 'High quality');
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
  onDownloadAgain,
  onRegenerate,
  onCancel,
  onClearError,
  onClearLastGenerated,
}) => {
  const [isMinimized, setIsMinimized] = useState(false);

  // Automatically expand dock when a fresh generation begins
  useEffect(() => {
    if (isGenerating) {
      setIsMinimized(false);
    }
  }, [isGenerating]);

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

  const pageStrip = useMemo(() => {
    if (!progress) return null;
    const estTotal =
      progress.estimatedTotalPages ??
      Math.max(1, (progress.totalSongs ?? 1) + (progress.includeFrontCover !== false ? 1 : 0));
    const curPage = progress.currentPage ?? 0;
    return buildPageStripCells(curPage, estTotal, activeSection, {
      includeFrontCover: progress.includeFrontCover,
      includeToc: progress.includeToc,
      includeBackCover: progress.includeBackCover,
      maxSlots: 12,
    });
  }, [progress, activeSection]);

  const displaySnapshot = lastGenerated?.snapshot ?? cachedPdf?.snapshot ?? null;

  const snapshotDiffs = useMemo(() => {
    if (isPdfReady || !displaySnapshot || !currentSettings) return [];
    return getCachedSnapshotDifferences(displaySnapshot, currentSettings);
  }, [isPdfReady, displaySnapshot, currentSettings]);

  const cachedTimeLabel = formatCachedClockTime(
    lastGenerated?.generatedAt ?? cachedPdf?.generatedAt,
  );

  // If nothing is happening, don't render anything
  if (!isGenerating && !error && !lastGenerated) {
    return null;
  }

  return (
    <div
      id="background-pdf-status-container"
      className="w-full flex flex-col items-end font-sans print:hidden pointer-events-none"
    >
      {/* 1. Active Generation State: Compact Top-Right Chip when minimized, M3 Dock when expanded */}
      {isGenerating && progress && isMinimized && (
        <div
          id="bg-pdf-minimized-chip"
          className="pointer-events-auto inline-flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-2xl bg-[#FAF8F5]/95 backdrop-blur-md border border-stone-200/90 shadow-lg text-xs text-stone-900 max-w-full animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <Loader2 className="w-3.5 h-3.5 text-amber-600 animate-spin shrink-0" />
          <span className="font-semibold tabular-nums text-amber-800 shrink-0">
            {progress.percent}%
          </span>
          <span className="text-stone-300" aria-hidden="true">
            ·
          </span>
          <span className="text-stone-700 font-medium truncate">
            {COMPACT_SECTION_LABELS[activeSection]}
            {pageStrip && pageStrip.totalPages > 0 && progress.currentPage
              ? ` ${Math.min(Math.max(1, progress.currentPage), pageStrip.totalPages)}/${pageStrip.totalPages}`
              : ''}
          </span>
          <div className="flex items-center gap-0.5 shrink-0 ml-1">
            <button
              type="button"
              id="bg-pdf-expand-btn"
              onClick={() => setIsMinimized(false)}
              className="w-7 h-7 rounded-xl text-stone-500 hover:text-stone-900 hover:bg-[#EAE4D9] transition-colors flex items-center justify-center cursor-pointer"
              title="Expand PDF progress details"
              aria-label="Expand PDF progress details"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              id="bg-pdf-cancel-btn"
              onClick={onCancel}
              className="w-7 h-7 rounded-xl text-stone-400 hover:text-rose-700 hover:bg-rose-50 transition-colors flex items-center justify-center cursor-pointer"
              title="Cancel background generation"
              aria-label="Cancel background generation"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {isGenerating && progress && !isMinimized && (
        <div
          id="background-pdf-generating-card"
          className="pointer-events-auto w-full bg-[#FAF8F5]/95 backdrop-blur-md border border-stone-200/90 rounded-3xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-[#F4F0E8]/90 border-b border-stone-200/80">
            <div className="flex items-center gap-2.5 min-w-0">
              <Loader2 className="w-4 h-4 text-amber-600 animate-spin shrink-0" />
              <div className="min-w-0">
                <h4 className="text-xs font-semibold text-stone-900 truncate">
                  Generating PDF
                </h4>
                <p className="text-[11px] text-stone-500 flex items-center gap-1.5">
                  <span>{SECTION_DESCRIPTIONS[activeSection]}</span>
                  {pageStrip && pageStrip.totalPages > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-stone-700">
                        {activeSection === 'imposition'
                          ? `Sheet ${Math.max(1, progress.currentPage ?? 1)}/${pageStrip.totalPages}`
                          : activeSection === 'setup'
                            ? `${pageStrip.totalPages} est. pages`
                            : `Page ${Math.min(Math.max(1, progress.currentPage ?? 1), pageStrip.totalPages)}/${pageStrip.totalPages}`}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                id="bg-pdf-minimize-btn"
                onClick={() => setIsMinimized(true)}
                className="w-8 h-8 rounded-xl text-stone-500 hover:text-stone-900 hover:bg-[#EAE4D9] transition-colors flex items-center justify-center cursor-pointer"
                title="Minimize to compact chip"
                aria-label="Minimize to compact chip"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                id="bg-pdf-cancel-btn"
                onClick={onCancel}
                className="w-8 h-8 rounded-xl text-stone-400 hover:text-rose-700 hover:bg-rose-50 transition-colors flex items-center justify-center cursor-pointer"
                title="Cancel background generation"
                aria-label="Cancel background generation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3">
            {/* Songbook Section Stepper */}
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
                          ? 'bg-emerald-600 text-white'
                          : step.status === 'active'
                            ? 'bg-amber-600 text-white ring-2 ring-amber-500/25'
                            : 'bg-[#EAE4D9] text-stone-500 border border-stone-300/70'
                      }`}
                    >
                      {step.status === 'completed' ? (
                        <Check className="w-2.5 h-2.5" strokeWidth={3} />
                      ) : (
                        <span className="tabular-nums">{idx + 1}</span>
                      )}
                    </span>
                    <span
                      className={`text-[10px] leading-none truncate max-w-[3.2rem] ${
                        step.status === 'active'
                          ? 'font-semibold text-stone-900'
                          : step.status === 'completed'
                            ? 'font-medium text-emerald-800'
                            : 'text-stone-400'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                  {idx < sectionSteps.length - 1 && (
                    <div
                      className={`flex-1 h-[1.5px] -mt-3 rounded-full transition-colors ${
                        step.status === 'completed' ? 'bg-emerald-500/60' : 'bg-stone-200'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </React.Fragment>
              ))}
            </div>

            {/* Visual Page-by-Page Rendering Strip */}
            {pageStrip && (
              <div
                data-testid="pdf-page-render-strip"
                className="pt-2.5 border-t border-stone-200/80 space-y-1.5"
              >
                <div className="flex items-center justify-between text-[11px] text-stone-500">
                  <span>
                    {activeSection === 'imposition'
                      ? 'Sheet layout pass'
                      : 'Page-by-page rendering'}
                  </span>
                  <span className="font-mono tabular-nums text-stone-700">
                    {pageStrip.windowStart > 1 || pageStrip.windowEnd < pageStrip.totalPages
                      ? `Showing ${pageStrip.windowStart}–${pageStrip.windowEnd} of ${pageStrip.totalPages}`
                      : `${pageStrip.totalPages} ${activeSection === 'imposition' ? 'sheets' : 'pages'}`}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {pageStrip.cells.map((cell) => (
                    <div
                      key={cell.pageNumber}
                      title={`${cell.kind === 'sheet' ? 'Sheet' : 'Page'} ${cell.pageNumber}`}
                      className={`flex-1 h-7 rounded-md border flex flex-col items-center justify-between py-1 px-0.5 transition-colors ${
                        cell.status === 'done'
                          ? 'bg-emerald-50 border-emerald-300/80 text-emerald-800'
                          : cell.status === 'active'
                            ? 'bg-amber-100/80 border-amber-500 text-amber-950 ring-1 ring-amber-400/40'
                            : 'bg-[#F4F0E8] border-stone-200/90 text-stone-400'
                      }`}
                    >
                      <span
                        className={`w-2/3 h-[1.5px] rounded-full ${
                          cell.status === 'done'
                            ? 'bg-emerald-500/70'
                            : cell.status === 'active'
                              ? 'bg-amber-600'
                              : 'bg-stone-300/80'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-[8px] font-mono tabular-nums leading-none">
                        {cell.kind === 'cover'
                          ? 'C'
                          : cell.kind === 'toc'
                            ? 'I'
                            : cell.kind === 'back-cover'
                              ? 'B'
                              : cell.pageNumber}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Progress bar and current item message */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-medium text-stone-700 truncate">{progress.message}</span>
                <span className="font-semibold text-amber-800 tabular-nums shrink-0">
                  {progress.percent}%
                </span>
              </div>

              <div className="w-full h-1.5 bg-[#EAE4D9] rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-600 rounded-full transition-all duration-200 ease-out"
                  style={{ width: `${Math.max(3, progress.percent)}%` }}
                />
              </div>
            </div>

            {/* Footer note and Cancel */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-stone-500 truncate">
                Controls remain active while building.
              </p>
              <button
                type="button"
                id="bg-pdf-abort-btn"
                onClick={onCancel}
                className="text-xs px-2.5 py-1 rounded-xl text-stone-600 hover:text-rose-700 hover:bg-rose-50 font-semibold transition-colors cursor-pointer shrink-0"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Cached / Success Notification */}
      {!isGenerating && lastGenerated && (
        <div
          id="background-pdf-success-card"
          className={`pointer-events-auto w-full bg-[#FAF8F5]/95 backdrop-blur-md border rounded-3xl shadow-xl p-4 flex items-start gap-3.5 animate-in fade-in slide-in-from-top-2 duration-200 ${
            isPdfReady ? 'border-emerald-600/30' : 'border-amber-400/60'
          }`}
        >
          {displaySnapshot ? (
            <PdfCacheThumbnail snapshot={displaySnapshot} isOutdated={!isPdfReady} />
          ) : (
            <div className="p-2 bg-emerald-500/10 text-emerald-700 rounded-2xl shrink-0 mt-0.5">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-900">
                  {isPdfReady ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  )}
                  <span className="truncate">
                    {isPdfReady ? 'PDF Ready in Cache' : 'Cached PDF Version'}
                  </span>
                </div>
                <p className="text-xs text-stone-700 truncate mt-0.5 font-medium">
                  {lastGenerated.filename}
                </p>
              </div>

              <button
                type="button"
                id="bg-pdf-dismiss-success-btn"
                onClick={onClearLastGenerated}
                className="w-7 h-7 -mt-1 -mr-1 rounded-xl text-stone-400 hover:text-stone-800 hover:bg-[#EAE4D9] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                title="Dismiss notification"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
              {lastGenerated.pageCount} {lastGenerated.pageCount === 1 ? 'page' : 'pages'} ·{' '}
              {lastGenerated.sizeFormatted}
              {cachedTimeLabel ? ` · Cached ${cachedTimeLabel}` : ''}
            </p>

            {displaySnapshot && (
              <p
                data-testid="cached-pdf-settings-summary"
                className="text-[11px] text-stone-600 mt-1.5 leading-snug"
              >
                {formatSnapshotSummary(displaySnapshot).join(' · ')}
              </p>
            )}

            {!isPdfReady && (
              <p className="text-[11px] text-amber-800 mt-1.5 leading-snug">
                {snapshotDiffs.length > 0
                  ? `Active settings changed (${snapshotDiffs.join(', ')})`
                  : 'Settings changed since this PDF was cached'}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2.5 mt-2.5 border-t border-stone-200/80">
              {onDownloadAgain && (
                <button
                  type="button"
                  id="bg-pdf-download-again-btn"
                  onClick={onDownloadAgain}
                  className={`inline-flex items-center justify-center gap-1.5 flex-1 min-w-[130px] px-3.5 py-2.5 text-xs font-semibold rounded-2xl transition-colors cursor-pointer whitespace-nowrap ${
                    isPdfReady
                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                      : 'bg-[#1C1917] hover:bg-stone-800 text-[#FAF8F5]'
                  }`}
                  title={
                    isPdfReady
                      ? 'Download ready PDF without regenerating'
                      : 'Download the older cached PDF version'
                  }
                >
                  <FileDown className="w-3.5 h-3.5 shrink-0" />
                  <span>{isPdfReady ? 'Download Again' : 'Download Cached'}</span>
                </button>
              )}
              {onRegenerate && (
                <button
                  type="button"
                  id="bg-pdf-force-regenerate-btn"
                  onClick={onRegenerate}
                  className={`inline-flex items-center justify-center gap-1.5 flex-1 min-w-[110px] px-3 py-2.5 text-xs font-semibold rounded-2xl transition-colors cursor-pointer whitespace-nowrap ${
                    isPdfReady
                      ? 'text-stone-700 hover:text-stone-900 bg-[#EAE4D9] hover:bg-[#DFD7C8]'
                      : 'bg-amber-600 hover:bg-amber-700 text-white'
                  }`}
                  title="Rebuild PDF with current settings"
                >
                  <RotateCw className="w-3 h-3 shrink-0" />
                  <span>{isPdfReady ? 'Regenerate' : 'Rebuild Now'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Error Notification */}
      {!isGenerating && error && (
        <div
          id="background-pdf-error-card"
          className="pointer-events-auto w-full bg-[#FAF8F5]/95 backdrop-blur-md border border-rose-500/35 rounded-3xl shadow-xl p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="p-2 bg-rose-500/10 text-rose-700 rounded-2xl shrink-0 mt-0.5">
            <AlertCircle className="w-5 h-5" />
          </div>

          <div className="flex-1 min-w-0">
            <h4 className="text-xs font-semibold text-rose-800">PDF Generation Failed</h4>
            <p className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">{error}</p>
          </div>

          <button
            type="button"
            id="bg-pdf-dismiss-error-btn"
            onClick={onClearError}
            className="w-7 h-7 rounded-xl text-stone-400 hover:text-stone-800 hover:bg-[#EAE4D9] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            title="Dismiss error"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
