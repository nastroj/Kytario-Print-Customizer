import React, { useState, useEffect, useMemo } from 'react';
import { Button, Flash, ToggleSwitch } from '@primer/react';
import {
  FileCodeIcon,
  DownloadIcon,
  SyncIcon,
  RowsIcon,
  ColumnsIcon,
} from '@primer/octicons-react';
import { ImpositionMode, PageFormat, PagesPerSheet, PrintSettings } from '../types';
import {
  PAPER_FORMAT_GROUPS,
  buildSheetAssignments,
  computeSheetMarksGeometry,
} from '../utils/pageGeometry';
import { UnifiedBottomSheet } from './UnifiedBottomSheet';

export type PressExportSettings = Pick<
  PrintSettings,
  | 'pageFormat'
  | 'orientation'
  | 'sheetFormat'
  | 'sheetOrientation'
  | 'pagesPerSheet'
  | 'impositionMode'
  | 'sheetGapMm'
  | 'showCropMarks'
  | 'showRegistrationMarks'
  | 'cropMarkMarginMm'
>;

export interface ExportPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  songbookTitle: string;
  songCount: number;
  settings: PrintSettings;
  hasUnappliedSettings: boolean;
  isGenerating: boolean;
  hasCachedPdfMatch: (candidateSettings: PrintSettings) => boolean;
  onApplyPendingSettings?: () => void;
  onExport: (pressSettings: PressExportSettings, forceRegenerate?: boolean) => void;
}

type QuickPresetId = 'standard-1up' | 'handout-2up' | 'a5-booklet' | 'compact-4up';

function buildInitialDraft(
  settings: Pick<
    PrintSettings,
    | 'pageFormat'
    | 'orientation'
    | 'sheetFormat'
    | 'sheetOrientation'
    | 'pagesPerSheet'
    | 'impositionMode'
    | 'sheetGapMm'
    | 'showCropMarks'
    | 'showRegistrationMarks'
    | 'cropMarkMarginMm'
  >,
): PressExportSettings {
  const pageFormat = settings.pageFormat ?? 'A4';
  const orientation = settings.orientation ?? 'portrait';
  return {
    pageFormat,
    orientation,
    sheetFormat: settings.sheetFormat ?? pageFormat,
    sheetOrientation: settings.sheetOrientation ?? orientation,
    pagesPerSheet: settings.pagesPerSheet ?? 1,
    impositionMode: settings.impositionMode ?? 'sequential',
    sheetGapMm: settings.sheetGapMm ?? 0,
    showCropMarks: Boolean(settings.showCropMarks),
    showRegistrationMarks: Boolean(settings.showRegistrationMarks),
    cropMarkMarginMm: settings.cropMarkMarginMm ?? 6,
  };
}

export const ExportPdfModal: React.FC<ExportPdfModalProps> = ({
  isOpen,
  onClose,
  songbookTitle,
  songCount,
  settings,
  hasUnappliedSettings,
  isGenerating,
  hasCachedPdfMatch,
  onApplyPendingSettings,
  onExport,
}) => {
  const [pressDraft, setPressDraft] = useState<PressExportSettings>(() =>
    buildInitialDraft(settings),
  );
  const [sheetCustomized, setSheetCustomized] = useState<boolean>(() =>
    Boolean(
      (settings.sheetFormat && settings.sheetFormat !== settings.pageFormat) ||
        (settings.sheetOrientation && settings.sheetOrientation !== settings.orientation),
    ),
  );
  const [previewSide, setPreviewSide] = useState<'front' | 'back'>('front');
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1024, height: 800 },
  );

  useEffect(() => {
    const onResize = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const {
    pageFormat: settingsPageFormat,
    orientation: settingsOrientation,
    sheetFormat: settingsSheetFormat,
    sheetOrientation: settingsSheetOrientation,
    pagesPerSheet: settingsPagesPerSheet,
    impositionMode: settingsImpositionMode,
    sheetGapMm: settingsSheetGapMm,
    showCropMarks: settingsShowCropMarks,
    showRegistrationMarks: settingsShowRegistrationMarks,
    cropMarkMarginMm: settingsCropMarkMarginMm,
  } = settings;

  useEffect(() => {
    if (isOpen) {
      setPressDraft(
        buildInitialDraft({
          pageFormat: settingsPageFormat,
          orientation: settingsOrientation,
          sheetFormat: settingsSheetFormat,
          sheetOrientation: settingsSheetOrientation,
          pagesPerSheet: settingsPagesPerSheet,
          impositionMode: settingsImpositionMode,
          sheetGapMm: settingsSheetGapMm,
          showCropMarks: settingsShowCropMarks,
          showRegistrationMarks: settingsShowRegistrationMarks,
          cropMarkMarginMm: settingsCropMarkMarginMm,
        }),
      );
      setSheetCustomized(
        Boolean(
          (settingsSheetFormat && settingsSheetFormat !== settingsPageFormat) ||
            (settingsSheetOrientation && settingsSheetOrientation !== settingsOrientation),
        ),
      );
      setPreviewSide('front');
    }
  }, [
    isOpen,
    settingsPageFormat,
    settingsOrientation,
    settingsSheetFormat,
    settingsSheetOrientation,
    settingsPagesPerSheet,
    settingsImpositionMode,
    settingsSheetGapMm,
    settingsShowCropMarks,
    settingsShowRegistrationMarks,
    settingsCropMarkMarginMm,
  ]);

  const activePagesPerSheet: PagesPerSheet =
    pressDraft.pagesPerSheet === 2 ||
    pressDraft.pagesPerSheet === 4 ||
    pressDraft.pagesPerSheet === 6 ||
    pressDraft.pagesPerSheet === 8
      ? pressDraft.pagesPerSheet
      : 1;

  const activeImposition: ImpositionMode =
    activePagesPerSheet === 2 && pressDraft.impositionMode === 'booklet'
      ? 'booklet'
      : 'sequential';

  const hasAnyMarks = Boolean(pressDraft.showCropMarks || pressDraft.showRegistrationMarks);

  const mergedCandidate: PrintSettings = useMemo(
    () => ({
      ...settings,
      ...pressDraft,
    }),
    [settings, pressDraft],
  );

  const hasFrontCover = settings.showFrontCover !== false && songCount > 0;
  const hasToc =
    settings.showTableOfContents !== false &&
    settings.showToc !== false &&
    settings.showIndex !== false &&
    songCount > 0;
  const hasBackCover = settings.showBackCover !== false && songCount > 0;

  const logicalLabels = useMemo(() => {
    const labels: string[] = [];
    if (hasFrontCover) labels.push('Cover');
    if (hasToc) labels.push('ToC');
    const safeSongCount = Math.max(1, songCount);
    for (let i = 1; i <= safeSongCount; i++) {
      labels.push(String(i));
    }
    if (hasBackCover) labels.push('Back');
    return labels;
  }, [hasFrontCover, hasToc, hasBackCover, songCount]);

  const { metrics, sheets } = useMemo(
    () => buildSheetAssignments(logicalLabels.length, mergedCandidate, hasBackCover),
    [logicalLabels.length, mergedCandidate, hasBackCover],
  );

  const marks = useMemo(() => computeSheetMarksGeometry(metrics), [metrics]);

  const activePreviewSheet = useMemo(() => {
    if (sheets.length === 0) return null;
    if (activeImposition === 'booklet' && previewSide === 'back' && sheets.length > 1) {
      return sheets[1];
    }
    return sheets[0];
  }, [sheets, activeImposition, previewSide]);

  const isCachedMatch = !hasUnappliedSettings && hasCachedPdfMatch(mergedCandidate);

  // Larger sticky schematic stage box utilizing expanded sheet height/width
  const previewStageBox = useMemo(() => {
    const maxW = Math.min(440, Math.max(240, viewport.width - 80));
    const maxH = viewport.height <= 680 ? 148 : viewport.height <= 820 ? 184 : 216;
    const ratio = metrics.sheetWidthMm / Math.max(1, metrics.sheetHeightMm);
    let width = maxW;
    let height = width / ratio;
    if (height > maxH) {
      height = maxH;
      width = height * ratio;
    }
    return { width: Math.round(width), height: Math.round(height) };
  }, [metrics.sheetWidthMm, metrics.sheetHeightMm, viewport.width, viewport.height]);

  const effectiveSheetFormat = pressDraft.sheetFormat ?? pressDraft.pageFormat;
  const effectiveSheetOrientation = pressDraft.sheetOrientation ?? pressDraft.orientation;

  const activePresetId: QuickPresetId | null = useMemo(() => {
    if (
      activePagesPerSheet === 1 &&
      effectiveSheetFormat === pressDraft.pageFormat &&
      effectiveSheetOrientation === pressDraft.orientation
    ) {
      return 'standard-1up';
    }
    if (
      pressDraft.pageFormat === 'A5' &&
      pressDraft.orientation === 'portrait' &&
      activePagesPerSheet === 2 &&
      activeImposition === 'sequential' &&
      effectiveSheetFormat === 'A4' &&
      effectiveSheetOrientation === 'landscape'
    ) {
      return 'handout-2up';
    }
    if (
      pressDraft.pageFormat === 'A5' &&
      pressDraft.orientation === 'portrait' &&
      activePagesPerSheet === 2 &&
      activeImposition === 'booklet' &&
      effectiveSheetFormat === 'A4' &&
      effectiveSheetOrientation === 'landscape'
    ) {
      return 'a5-booklet';
    }
    if (
      pressDraft.pageFormat === 'A4' &&
      pressDraft.orientation === 'portrait' &&
      activePagesPerSheet === 4 &&
      effectiveSheetFormat === 'A4' &&
      effectiveSheetOrientation === 'portrait'
    ) {
      return 'compact-4up';
    }
    return null;
  }, [
    activePagesPerSheet,
    activeImposition,
    pressDraft.pageFormat,
    pressDraft.orientation,
    effectiveSheetFormat,
    effectiveSheetOrientation,
  ]);

  const handleApplyPreset = (presetId: QuickPresetId) => {
    if (presetId === 'standard-1up') {
      setSheetCustomized(false);
      setPressDraft((prev) => ({
        ...prev,
        pagesPerSheet: 1,
        impositionMode: 'sequential',
        sheetFormat: prev.pageFormat,
        sheetOrientation: prev.orientation,
      }));
      return;
    }
    if (presetId === 'handout-2up') {
      setSheetCustomized(false);
      setPressDraft((prev) => ({
        ...prev,
        pageFormat: 'A5',
        orientation: 'portrait',
        pagesPerSheet: 2,
        impositionMode: 'sequential',
        sheetFormat: 'A4',
        sheetOrientation: 'landscape',
        sheetGapMm: 0,
      }));
      return;
    }
    if (presetId === 'a5-booklet') {
      setSheetCustomized(false);
      setPressDraft((prev) => ({
        ...prev,
        pageFormat: 'A5',
        orientation: 'portrait',
        pagesPerSheet: 2,
        impositionMode: 'booklet',
        sheetFormat: 'A4',
        sheetOrientation: 'landscape',
        sheetGapMm: 0,
      }));
      return;
    }
    setSheetCustomized(false);
    setPressDraft((prev) => ({
      ...prev,
      pageFormat: 'A4',
      orientation: 'portrait',
      pagesPerSheet: 4,
      impositionMode: 'sequential',
      sheetFormat: 'A4',
      sheetOrientation: 'portrait',
      sheetGapMm: 0,
    }));
  };

  const handlePageFormatChange = (nextFormat: PageFormat) => {
    setPressDraft((prev) => {
      const shouldSyncSheet = !sheetCustomized && prev.pagesPerSheet === 1;
      return {
        ...prev,
        pageFormat: nextFormat,
        sheetFormat: shouldSyncSheet ? nextFormat : prev.sheetFormat,
      };
    });
  };

  const handlePageOrientationChange = (nextOrientation: 'portrait' | 'landscape') => {
    setPressDraft((prev) => {
      const shouldSyncSheet = !sheetCustomized && prev.pagesPerSheet === 1;
      return {
        ...prev,
        orientation: nextOrientation,
        sheetOrientation: shouldSyncSheet ? nextOrientation : prev.sheetOrientation,
      };
    });
  };

  const handlePagesPerSheetChange = (n: PagesPerSheet) => {
    setPressDraft((prev) => {
      const nextImposition =
        n !== 2 && prev.impositionMode === 'booklet' ? 'sequential' : prev.impositionMode;

      let nextSheetOrientation = prev.sheetOrientation;
      if (!sheetCustomized) {
        if (n === 1) {
          nextSheetOrientation = prev.orientation;
        } else if (n === 2 || n === 6) {
          nextSheetOrientation = prev.orientation === 'portrait' ? 'landscape' : 'portrait';
        } else {
          nextSheetOrientation = prev.orientation;
        }
      }

      return {
        ...prev,
        pagesPerSheet: n,
        impositionMode: nextImposition,
        sheetFormat: !sheetCustomized && n === 1 ? prev.pageFormat : prev.sheetFormat,
        sheetOrientation: nextSheetOrientation,
      };
    });
  };

  const handleSheetFormatChange = (nextSheetFormat: PageFormat) => {
    setSheetCustomized(true);
    setPressDraft((prev) => ({
      ...prev,
      sheetFormat: nextSheetFormat,
    }));
  };

  const handleSheetOrientationChange = (nextSheetOrientation: 'portrait' | 'landscape') => {
    setSheetCustomized(true);
    setPressDraft((prev) => ({
      ...prev,
      sheetOrientation: nextSheetOrientation,
    }));
  };

  const handleResetSheetToPage = () => {
    setSheetCustomized(false);
    setPressDraft((prev) => ({
      ...prev,
      sheetFormat: prev.pageFormat,
      sheetOrientation:
        prev.pagesPerSheet === 2 || prev.pagesPerSheet === 6
          ? prev.orientation === 'portrait'
            ? 'landscape'
            : 'portrait'
          : prev.orientation,
    }));
  };

  const displayScalePct = Math.round(
    Math.min(
      metrics.cellWidthMm / Math.max(1, metrics.pageWidthMm),
      metrics.cellHeightMm / Math.max(1, metrics.pageHeightMm),
    ) * 100,
  );

  const isSheetExpanded = activePagesPerSheet > 1 || sheetCustomized;

  const topBanner = (
    <>
      {hasUnappliedSettings && (
        <Flash
          variant="warning"
          className="!border-x-0 !border-t-0 !rounded-none px-4 sm:px-6 py-2.5 shrink-0 text-xs flex flex-wrap items-center justify-between gap-2"
        >
          <span>Settings has unapplied changes that are not in the preview yet.</span>
          {onApplyPendingSettings && (
            <Button size="small" variant="default" onClick={onApplyPendingSettings}>
              Apply Settings First
            </Button>
          )}
        </Flash>
      )}
      {isCachedMatch && !isGenerating && (
        <Flash
          variant="success"
          className="!border-x-0 !border-t-0 !rounded-none px-4 sm:px-6 py-2.5 shrink-0 text-xs"
        >
          Matching high-quality PDF is cached and ready for instant download.
        </Flash>
      )}
    </>
  );

  // Sticky larger schematic preview pinned above the scrollable controls
  const stickyPreviewToolbar = (
    <div className="px-4 sm:px-6 py-2.5 bg-white border-b border-[#d0d7de] shrink-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-xs font-semibold text-[#1f2328]">Sheet Preview</span>
          <span className="text-[11px] text-[#656d76] tabular-nums">
            {sheets.length} {sheets.length === 1 ? 'sheet' : 'sheets'} · {metrics.cols}×
            {metrics.rows} layout · {displayScalePct}% fit
          </span>
        </div>

        {activeImposition === 'booklet' && sheets.length > 1 && (
          <div className="flex items-center gap-0.5 bg-[#f6f8fa] p-0.5 rounded-md border border-[#d0d7de] shrink-0">
            <button
              type="button"
              onClick={() => setPreviewSide('front')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                previewSide === 'front'
                  ? 'bg-white text-[#1f2328] shadow-xs'
                  : 'text-[#656d76] hover:text-[#1f2328]'
              }`}
            >
              Front
            </button>
            <button
              type="button"
              onClick={() => setPreviewSide('back')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                previewSide === 'back'
                  ? 'bg-white text-[#1f2328] shadow-xs'
                  : 'text-[#656d76] hover:text-[#1f2328]'
              }`}
            >
              Back
            </button>
          </div>
        )}
      </div>

      <div className="bg-[#f6f8fa] border border-[#d0d7de] rounded-lg py-2.5 px-3 flex items-center justify-center">
        <div
          aria-label={`Preview of ${metrics.sheetFormat} ${metrics.sheetOrientation} sheet with ${activePagesPerSheet} pages per sheet`}
          className="bg-white relative shadow-[0_2px_10px_rgba(31,35,40,0.1)] border border-[#d0d7de]"
          style={{
            width: `${previewStageBox.width}px`,
            height: `${previewStageBox.height}px`,
          }}
        >
          <svg
            viewBox={`0 0 ${metrics.sheetWidthMm} ${metrics.sheetHeightMm}`}
            className="w-full h-full block"
            preserveAspectRatio="none"
          >
            {/* Outer trim margin guide when marks are enabled */}
            {metrics.outerMarginMm > 0 && (
              <rect
                x={metrics.outerMarginMm}
                y={metrics.outerMarginMm}
                width={Math.max(0, metrics.sheetWidthMm - 2 * metrics.outerMarginMm)}
                height={Math.max(0, metrics.sheetHeightMm - 2 * metrics.outerMarginMm)}
                fill="none"
                stroke="#0969da"
                strokeOpacity={0.25}
                strokeWidth={0.6}
                strokeDasharray="2 2"
              />
            )}

            {/* Sheet cell slots & rendered page rectangles */}
            {(activePreviewSheet?.cells ?? []).map((cell, idx) => {
              const label =
                cell.logicalPageIndex !== null
                  ? logicalLabels[cell.logicalPageIndex] ?? String(cell.logicalPageIndex + 1)
                  : null;
              const isBlank = label === null;
              const rx = cell.renderXMm;
              const ry = cell.renderYMm;
              const rw = cell.renderWidthMm;
              const rh = cell.renderHeightMm;
              const fontSize = Math.max(4.5, Math.min(rw, rh) * 0.16);

              return (
                <g key={idx}>
                  {/* Cell slot outline if page aspect ratio leaves letterbox space */}
                  {(Math.abs(rw - cell.widthMm) > 0.5 || Math.abs(rh - cell.heightMm) > 0.5) && (
                    <rect
                      x={cell.xMm}
                      y={cell.yMm}
                      width={cell.widthMm}
                      height={cell.heightMm}
                      fill="#f6f8fa"
                      stroke="#d0d7de"
                      strokeWidth={0.5}
                      strokeDasharray="1.5 1.5"
                    />
                  )}

                  {/* Rendered logical page bounds */}
                  <rect
                    x={rx + 0.4}
                    y={ry + 0.4}
                    width={Math.max(1, rw - 0.8)}
                    height={Math.max(1, rh - 0.8)}
                    rx={1}
                    fill={isBlank ? '#f6f8fa' : '#f0f7ff'}
                    stroke={isBlank ? '#d0d7de' : '#0969da'}
                    strokeOpacity={isBlank ? 0.7 : 0.48}
                    strokeWidth={0.7}
                    strokeDasharray={isBlank ? '2 2' : undefined}
                  />

                  {/* Subtle songbook wireframe lines inside active pages */}
                  {!isBlank && rw > 18 && rh > 22 && (
                    <g opacity={0.22} fill="#0969da">
                      <rect
                        x={rx + rw * 0.18}
                        y={ry + rh * 0.14}
                        width={rw * 0.64}
                        height={Math.max(1.2, rh * 0.04)}
                        rx={0.5}
                      />
                      <rect
                        x={rx + rw * 0.14}
                        y={ry + rh * 0.25}
                        width={rw * 0.32}
                        height={Math.max(0.8, rh * 0.02)}
                        rx={0.4}
                      />
                      <rect
                        x={rx + rw * 0.54}
                        y={ry + rh * 0.25}
                        width={rw * 0.32}
                        height={Math.max(0.8, rh * 0.02)}
                        rx={0.4}
                      />
                      <rect
                        x={rx + rw * 0.14}
                        y={ry + rh * 0.76}
                        width={rw * 0.28}
                        height={Math.max(0.8, rh * 0.02)}
                        rx={0.4}
                      />
                      <rect
                        x={rx + rw * 0.54}
                        y={ry + rh * 0.76}
                        width={rw * 0.28}
                        height={Math.max(0.8, rh * 0.02)}
                        rx={0.4}
                      />
                    </g>
                  )}

                  {/* Centered Page Number / Label */}
                  <text
                    x={rx + rw / 2}
                    y={ry + rh / 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={fontSize}
                    fontWeight={600}
                    fill={isBlank ? '#8c959f' : '#0969da'}
                  >
                    {isBlank ? 'Blank' : label}
                  </text>
                </g>
              );
            })}

            {/* Prepress Crop, Cut, Fold & Registration Marks */}
            {marks.lines.map((line, idx) => (
              <line
                key={`m-${idx}`}
                x1={line.x1}
                y1={line.y1}
                x2={line.x2}
                y2={line.y2}
                stroke={
                  line.kind === 'cut'
                    ? '#656d76'
                    : line.kind === 'fold'
                      ? '#0969da'
                      : '#1f2328'
                }
                strokeWidth={line.kind === 'crop' ? 0.85 : 0.75}
                strokeDasharray={
                  line.kind === 'cut' ? '3 2.5' : line.kind === 'fold' ? '4 2.5' : undefined
                }
              />
            ))}

            {marks.targets.map((target, idx) => {
              const arm = target.r * 1.5;
              return (
                <g key={`t-${idx}`} stroke="#1f2328" strokeWidth={0.65} fill="none">
                  <circle cx={target.cx} cy={target.cy} r={target.r} />
                  <line x1={target.cx - arm} y1={target.cy} x2={target.cx + arm} y2={target.cy} />
                  <line x1={target.cx} y1={target.cy - arm} x2={target.cx} y2={target.cy + arm} />
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-[#656d76] tabular-nums">
        <span>
          Page:{' '}
          <strong className="font-semibold text-[#1f2328]">
            {metrics.pageFormat} {metrics.pageOrientation === 'landscape' ? 'Landscape' : 'Portrait'}
          </strong>{' '}
          ({Math.round(metrics.pageWidthMm)}×{Math.round(metrics.pageHeightMm)} mm)
        </span>
        <span>
          Sheet:{' '}
          <strong className="font-semibold text-[#1f2328]">
            {metrics.sheetFormat}{' '}
            {metrics.sheetOrientation === 'landscape' ? 'Landscape' : 'Portrait'}
          </strong>{' '}
          ({Math.round(metrics.sheetWidthMm)}×{Math.round(metrics.sheetHeightMm)} mm)
        </span>
      </div>
    </div>
  );

  // Single-row footer matching Settings sidebar Reset/Save button style
  const footerActions = (
    <div
      className={`grid gap-2 w-full ${
        isCachedMatch ? 'grid-cols-[1fr_1fr_1.35fr]' : 'grid-cols-2'
      }`}
    >
      <Button
        type="button"
        variant="default"
        size="medium"
        onClick={onClose}
        className="w-full"
      >
        Cancel
      </Button>
      {isCachedMatch && (
        <Button
          id="export-pdf-rebuild-btn"
          type="button"
          variant="default"
          size="medium"
          leadingVisual={SyncIcon}
          disabled={isGenerating}
          onClick={() => onExport(pressDraft, true)}
          className="w-full whitespace-nowrap"
        >
          Rebuild
        </Button>
      )}
      <Button
        id="export-pdf-confirm-btn"
        type="button"
        variant="primary"
        size="medium"
        leadingVisual={DownloadIcon}
        disabled={isGenerating || songCount === 0}
        onClick={() => onExport(pressDraft, false)}
        className="w-full whitespace-nowrap"
      >
        {isGenerating ? 'Generating...' : isCachedMatch ? 'Download' : 'Export PDF'}
      </Button>
    </div>
  );

  return (
    <UnifiedBottomSheet
      id="export-pdf-modal"
      titleId="export-pdf-sheet-title"
      isOpen={isOpen}
      onClose={onClose}
      title="Export PDF"
      subtitle={
        <span className="tabular-nums">
          {songbookTitle || 'Songbook'} · {songCount} {songCount === 1 ? 'song' : 'songs'} ·{' '}
          {metrics.pageFormat} → {metrics.sheetFormat}
        </span>
      }
      icon={<FileCodeIcon size={24} />}
      banner={topBanner}
      toolbar={stickyPreviewToolbar}
      footer={footerActions}
      hideMobileClose
      bodyClassName="space-y-2.5"
      closeLabel="Close Export PDF"
    >
      {/* 1. Quick Print Presets */}
      <div className="p-3 bg-white rounded-md border border-[#d0d7de] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#1f2328]">Quick Print Presets</span>
          <span className="text-[11px] text-[#656d76]">
            {activePresetId ? 'Preset active' : 'Custom setup'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {(
            [
              { id: 'standard-1up', label: '1-up Standard' },
              { id: 'handout-2up', label: '2-up Handout' },
              { id: 'a5-booklet', label: 'A5 Booklet' },
              { id: 'compact-4up', label: '4-up Compact' },
            ] as const
          ).map((preset) => (
            <Button
              key={preset.id}
              id={`export-preset-${preset.id}`}
              type="button"
              size="small"
              variant={activePresetId === preset.id ? 'primary' : 'default'}
              aria-pressed={activePresetId === preset.id}
              onClick={() => handleApplyPreset(preset.id)}
              className="w-full whitespace-nowrap"
            >
              {preset.label}
            </Button>
          ))}
        </div>
      </div>

      {/* 2. Merged Page, N-up & Output Sheet Flow */}
      <div className="p-3 bg-white rounded-md border border-[#d0d7de] space-y-3">
        {/* Page Size & Orientation */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="min-w-0 space-y-1">
            <label htmlFor="export-pageFormat" className="block text-xs font-semibold text-[#1f2328]">
              Page Size
            </label>
            <select
              id="export-pageFormat"
              value={pressDraft.pageFormat}
              onChange={(e) => handlePageFormatChange(e.target.value as PageFormat)}
              className="w-full px-2.5 py-1.5 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
            >
              {PAPER_FORMAT_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.formats.map((spec) => (
                    <option key={spec.id} value={spec.id}>
                      {spec.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="min-w-0 space-y-1">
            <label className="block text-xs font-semibold text-[#1f2328]">
              Page Orientation
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                type="button"
                id="export-page-orientation-portrait"
                size="medium"
                variant={pressDraft.orientation === 'portrait' ? 'primary' : 'default'}
                leadingVisual={ColumnsIcon}
                onClick={() => handlePageOrientationChange('portrait')}
                aria-pressed={pressDraft.orientation === 'portrait'}
                className="w-full whitespace-nowrap"
              >
                Portrait
              </Button>
              <Button
                type="button"
                id="export-page-orientation-landscape"
                size="medium"
                variant={pressDraft.orientation === 'landscape' ? 'primary' : 'default'}
                leadingVisual={RowsIcon}
                onClick={() => handlePageOrientationChange('landscape')}
                aria-pressed={pressDraft.orientation === 'landscape'}
                className="w-full whitespace-nowrap"
              >
                Landscape
              </Button>
            </div>
          </div>
        </div>

        {/* Pages per Sheet & Imposition */}
        <div className="pt-2.5 border-t border-[#d0d7de] space-y-2.5">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1f2328]">Pages per Sheet</label>
            <div className="grid grid-cols-5 gap-1.5">
              {([1, 2, 4, 6, 8] as PagesPerSheet[]).map((n) => (
                <Button
                  key={n}
                  id={`export-pagesPerSheet-${n}`}
                  type="button"
                  size="medium"
                  variant={activePagesPerSheet === n ? 'primary' : 'default'}
                  aria-pressed={activePagesPerSheet === n}
                  onClick={() => handlePagesPerSheetChange(n)}
                  className="w-full tabular-nums px-1 whitespace-nowrap"
                >
                  {n}-up
                </Button>
              ))}
            </div>
          </div>

          {activePagesPerSheet === 2 && (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#1f2328]">Sheet Imposition</label>
                {activeImposition === 'booklet' && (
                  <span className="text-[11px] text-[#656d76]">Saddle-stitch duplex order</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  id="export-imposition-sequential"
                  type="button"
                  size="medium"
                  variant={activeImposition === 'sequential' ? 'primary' : 'default'}
                  aria-pressed={activeImposition === 'sequential'}
                  onClick={() =>
                    setPressDraft((prev) => ({ ...prev, impositionMode: 'sequential' }))
                  }
                  className="w-full whitespace-nowrap"
                >
                  Sequential
                </Button>
                <Button
                  id="export-imposition-booklet"
                  type="button"
                  size="medium"
                  variant={activeImposition === 'booklet' ? 'primary' : 'default'}
                  aria-pressed={activeImposition === 'booklet'}
                  onClick={() =>
                    setPressDraft((prev) => ({ ...prev, impositionMode: 'booklet' }))
                  }
                  className="w-full whitespace-nowrap"
                >
                  Booklet Spread
                </Button>
              </div>
            </div>
          )}

          {activePagesPerSheet > 1 && activeImposition !== 'booklet' && (
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="export-sheetGapMm"
                className="text-xs font-semibold text-[#1f2328] shrink-0"
              >
                Cell Cut Gap
              </label>
              <select
                id="export-sheetGapMm"
                value={String(pressDraft.sheetGapMm ?? 0)}
                onChange={(e) =>
                  setPressDraft((prev) => ({
                    ...prev,
                    sheetGapMm: parseInt(e.target.value, 10),
                  }))
                }
                className="w-36 max-w-full px-2 py-1 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
              >
                <option value="0">0 mm (Flush)</option>
                <option value="2">2 mm</option>
                <option value="4">4 mm</option>
                <option value="6">6 mm</option>
                <option value="8">8 mm</option>
                <option value="10">10 mm</option>
              </select>
            </div>
          )}
        </div>

        {/* Integrated Output Sheet Controls */}
        <div className="pt-2.5 border-t border-[#d0d7de] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-[#1f2328] block">Output Sheet</span>
              <span className="text-[11px] text-[#656d76] truncate block tabular-nums">
                {!isSheetExpanded
                  ? `Same as page · ${metrics.sheetFormat} ${metrics.sheetOrientation === 'landscape' ? 'Landscape' : 'Portrait'}`
                  : `${metrics.sheetFormat} ${metrics.sheetOrientation === 'landscape' ? 'Landscape' : 'Portrait'} · ${displayScalePct}% fit`}
              </span>
            </div>

            {activePagesPerSheet === 1 ? (
              <Button
                type="button"
                size="small"
                variant="default"
                onClick={() =>
                  sheetCustomized ? handleResetSheetToPage() : setSheetCustomized(true)
                }
                className="shrink-0 whitespace-nowrap"
              >
                {sheetCustomized ? 'Match Page' : 'Custom Sheet'}
              </Button>
            ) : (
              sheetCustomized && (
                <Button
                  type="button"
                  size="small"
                  variant="invisible"
                  onClick={handleResetSheetToPage}
                  className="shrink-0 whitespace-nowrap"
                >
                  Auto Sheet
                </Button>
              )
            )}
          </div>

          {isSheetExpanded && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0 space-y-1">
                <label htmlFor="export-sheetFormat" className="block text-xs font-semibold text-[#1f2328]">
                  Sheet Size
                </label>
                <select
                  id="export-sheetFormat"
                  value={effectiveSheetFormat}
                  onChange={(e) => handleSheetFormatChange(e.target.value as PageFormat)}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
                >
                  {PAPER_FORMAT_GROUPS.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.formats.map((spec) => (
                        <option key={spec.id} value={spec.id}>
                          {spec.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="min-w-0 space-y-1">
                <label className="block text-xs font-semibold text-[#1f2328]">
                  Sheet Orientation
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    type="button"
                    id="export-sheet-orientation-portrait"
                    size="medium"
                    variant={effectiveSheetOrientation === 'portrait' ? 'primary' : 'default'}
                    leadingVisual={ColumnsIcon}
                    onClick={() => handleSheetOrientationChange('portrait')}
                    aria-pressed={effectiveSheetOrientation === 'portrait'}
                    className="w-full whitespace-nowrap"
                  >
                    Portrait
                  </Button>
                  <Button
                    type="button"
                    id="export-sheet-orientation-landscape"
                    size="medium"
                    variant={effectiveSheetOrientation === 'landscape' ? 'primary' : 'default'}
                    leadingVisual={RowsIcon}
                    onClick={() => handleSheetOrientationChange('landscape')}
                    aria-pressed={effectiveSheetOrientation === 'landscape'}
                    className="w-full whitespace-nowrap"
                  >
                    Landscape
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Compact Print Marks */}
      <div className="p-3 bg-white rounded-md border border-[#d0d7de] space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <div
            id="export-crop-marks-card"
            onClick={() =>
              setPressDraft((prev) => ({ ...prev, showCropMarks: !prev.showCropMarks }))
            }
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-[#d0d7de] bg-[#f6f8fa] hover:border-[#afb8c1] cursor-pointer select-none min-h-[44px] transition-colors"
            title="Corner trim and cut guides"
          >
            <span id="export-crop-marks-label" className="text-xs font-semibold text-[#1f2328] truncate">Crop Marks</span>
            <ToggleSwitch
              aria-labelledby="export-crop-marks-label"
              checked={Boolean(pressDraft.showCropMarks)}
              onClick={(e) => e.stopPropagation()}
              onChange={(checked) =>
                setPressDraft((prev) => ({ ...prev, showCropMarks: checked }))
              }
            />
          </div>

          <div
            id="export-reg-marks-card"
            onClick={() =>
              setPressDraft((prev) => ({
                ...prev,
                showRegistrationMarks: !prev.showRegistrationMarks,
              }))
            }
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-[#d0d7de] bg-[#f6f8fa] hover:border-[#afb8c1] cursor-pointer select-none min-h-[44px] transition-colors"
            title="Crosshairs and fold ticks"
          >
            <span id="export-reg-marks-label" className="text-xs font-semibold text-[#1f2328] truncate">Reg Marks</span>
            <ToggleSwitch
              aria-labelledby="export-reg-marks-label"
              checked={Boolean(pressDraft.showRegistrationMarks)}
              onClick={(e) => e.stopPropagation()}
              onChange={(checked) =>
                setPressDraft((prev) => ({ ...prev, showRegistrationMarks: checked }))
              }
            />
          </div>
        </div>

        {hasAnyMarks && (
          <div className="pt-2.5 border-t border-[#d0d7de] flex items-center justify-between gap-3">
            <label
              htmlFor="export-cropMarkMarginMm"
              className="text-xs font-semibold text-[#1f2328] shrink-0"
            >
              Trim / Bleed Margin
            </label>
            <select
              id="export-cropMarkMarginMm"
              value={String(pressDraft.cropMarkMarginMm ?? 6)}
              onChange={(e) =>
                setPressDraft((prev) => ({
                  ...prev,
                  cropMarkMarginMm: parseInt(e.target.value, 10),
                }))
              }
              className="w-40 max-w-full px-2 py-1 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
            >
              <option value="0">0 mm (Edge)</option>
              <option value="3">3 mm (Minimal)</option>
              <option value="5">5 mm</option>
              <option value="6">6 mm (Standard)</option>
              <option value="8">8 mm</option>
              <option value="10">10 mm (Wide)</option>
              <option value="12">12 mm</option>
              <option value="15">15 mm</option>
            </select>
          </div>
        )}
      </div>
    </UnifiedBottomSheet>
  );
};
