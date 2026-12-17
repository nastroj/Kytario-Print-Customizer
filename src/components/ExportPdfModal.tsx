import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Button, Flash, ToggleSwitch } from '@primer/react';
import {
  FileCodeIcon,
  DownloadIcon,
  SyncIcon,
  RowsIcon,
  ColumnsIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CheckCircleIcon,
} from '@primer/octicons-react';
import { ImpositionMode, PageFormat, PagesPerSheet, PrintSettings } from '../types';
import {
  PAPER_FORMAT_GROUPS,
  buildSheetAssignments,
  computeSheetMarksGeometry,
  getSmartOutputSheet,
} from '../utils/pageGeometry';
import { UnifiedBottomSheet } from './UnifiedBottomSheet';

export type PressExportSettings = Pick<
  PrintSettings,
  | 'pageFormat'
  | 'orientation'
  | 'sheetFormat'
  | 'sheetOrientation'
  | 'sheetAuto'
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
  onPressSettingsChange?: (pressSettings: PressExportSettings) => void;
  onExport: (pressSettings: PressExportSettings, forceRegenerate?: boolean) => void;
  onExportHtml?: () => void;
}

function arePressSettingsEqual(a: PressExportSettings, b: PressExportSettings): boolean {
  return (
    a.pageFormat === b.pageFormat &&
    a.orientation === b.orientation &&
    (a.sheetFormat ?? a.pageFormat) === (b.sheetFormat ?? b.pageFormat) &&
    (a.sheetOrientation ?? a.orientation) === (b.sheetOrientation ?? b.orientation) &&
    (a.sheetAuto !== false) === (b.sheetAuto !== false) &&
    (a.pagesPerSheet ?? 1) === (b.pagesPerSheet ?? 1) &&
    (a.impositionMode ?? 'sequential') === (b.impositionMode ?? 'sequential') &&
    (a.sheetGapMm ?? 0) === (b.sheetGapMm ?? 0) &&
    Boolean(a.showCropMarks) === Boolean(b.showCropMarks) &&
    Boolean(a.showRegistrationMarks) === Boolean(b.showRegistrationMarks) &&
    (a.cropMarkMarginMm ?? 6) === (b.cropMarkMarginMm ?? 6)
  );
}

function buildInitialDraft(
  settings: Pick<
    PrintSettings,
    | 'pageFormat'
    | 'orientation'
    | 'sheetFormat'
    | 'sheetOrientation'
    | 'sheetAuto'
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
  const pagesPerSheet = settings.pagesPerSheet ?? 1;

  const hasExplicitSheet = Boolean(settings.sheetFormat || settings.sheetOrientation);
  const resolvedSheetFormat = settings.sheetFormat ?? pageFormat;
  const resolvedSheetOrientation = settings.sheetOrientation ?? orientation;
  const smartCandidate = getSmartOutputSheet(pageFormat, orientation, pagesPerSheet);
  const legacyImplicitSheet =
    resolvedSheetFormat === pageFormat && resolvedSheetOrientation === orientation;
  const matchesSmartSheet =
    resolvedSheetFormat === smartCandidate.sheetFormat &&
    resolvedSheetOrientation === smartCandidate.sheetOrientation;
  const sheetAuto =
    typeof settings.sheetAuto === 'boolean'
      ? settings.sheetAuto
      : !hasExplicitSheet || legacyImplicitSheet || matchesSmartSheet;

  const smart = sheetAuto ? smartCandidate : null;

  return {
    pageFormat,
    orientation,
    sheetAuto,
    sheetFormat: smart?.sheetFormat ?? settings.sheetFormat ?? pageFormat,
    sheetOrientation: smart?.sheetOrientation ?? settings.sheetOrientation ?? orientation,
    pagesPerSheet,
    impositionMode: settings.impositionMode ?? 'sequential',
    sheetGapMm: settings.sheetGapMm ?? 0,
    showCropMarks: Boolean(settings.showCropMarks),
    showRegistrationMarks: Boolean(settings.showRegistrationMarks),
    cropMarkMarginMm: settings.cropMarkMarginMm ?? 6,
  };
}

export const ExportPdfModal = React.memo(function ExportPdfModal({
  isOpen,
  onClose,
  songbookTitle,
  songCount,
  settings,
  hasUnappliedSettings,
  isGenerating,
  hasCachedPdfMatch,
  onApplyPendingSettings,
  onPressSettingsChange,
  onExport,
  onExportHtml,
}: ExportPdfModalProps) {
  const [pressDraft, setPressDraft] = useState<PressExportSettings>(() =>
    buildInitialDraft(settings),
  );
  const pressDraftRef = useRef<PressExportSettings>(pressDraft);
  pressDraftRef.current = pressDraft;
  const wasOpenRef = useRef(false);
  const lastEmittedRef = useRef<PressExportSettings | null>(null);
  const sheetCustomized = pressDraft.sheetAuto === false;

  const [previewSide, setPreviewSide] = useState<'front' | 'back'>('front');
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1024, height: 800 },
  );
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > 740 && window.innerWidth > 640 : true,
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
    sheetAuto: settingsSheetAuto,
    pagesPerSheet: settingsPagesPerSheet,
    impositionMode: settingsImpositionMode,
    sheetGapMm: settingsSheetGapMm,
    showCropMarks: settingsShowCropMarks,
    showRegistrationMarks: settingsShowRegistrationMarks,
    cropMarkMarginMm: settingsCropMarkMarginMm,
  } = settings;

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      lastEmittedRef.current = null;
      return;
    }

    const incoming = buildInitialDraft({
      pageFormat: settingsPageFormat,
      orientation: settingsOrientation,
      sheetFormat: settingsSheetFormat,
      sheetOrientation: settingsSheetOrientation,
      sheetAuto: settingsSheetAuto,
      pagesPerSheet: settingsPagesPerSheet,
      impositionMode: settingsImpositionMode,
      sheetGapMm: settingsSheetGapMm,
      showCropMarks: settingsShowCropMarks,
      showRegistrationMarks: settingsShowRegistrationMarks,
      cropMarkMarginMm: settingsCropMarkMarginMm,
    });

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      lastEmittedRef.current = null;
      pressDraftRef.current = incoming;
      setPressDraft(incoming);
      setPreviewSide('front');
      return;
    }

    if (lastEmittedRef.current && arePressSettingsEqual(incoming, lastEmittedRef.current)) {
      return;
    }

    pressDraftRef.current = incoming;
    setPressDraft(incoming);
  }, [
    isOpen,
    settingsPageFormat,
    settingsOrientation,
    settingsSheetFormat,
    settingsSheetOrientation,
    settingsSheetAuto,
    settingsPagesPerSheet,
    settingsImpositionMode,
    settingsSheetGapMm,
    settingsShowCropMarks,
    settingsShowRegistrationMarks,
    settingsCropMarkMarginMm,
  ]);

  const applyPressChange = (updater: (prev: PressExportSettings) => PressExportSettings) => {
    const nextDraft = updater(pressDraftRef.current);
    pressDraftRef.current = nextDraft;
    lastEmittedRef.current = nextDraft;
    setPressDraft(nextDraft);
    onPressSettingsChange?.(nextDraft);
  };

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

  // Compact schematic stage (smaller on mobile/short viewports to preserve control space)
  const previewStageBox = useMemo(() => {
    const maxW = Math.min(420, Math.max(220, viewport.width - 96));
    const maxH = viewport.height <= 680 ? 112 : viewport.height <= 820 ? 136 : 168;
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

  const handlePageFormatChange = (nextFormat: PageFormat) => {
    applyPressChange((prev) => {
      if (prev.sheetAuto !== false) {
        const smart = getSmartOutputSheet(nextFormat, prev.orientation, prev.pagesPerSheet);
        return {
          ...prev,
          pageFormat: nextFormat,
          sheetAuto: true,
          sheetFormat: smart.sheetFormat,
          sheetOrientation: smart.sheetOrientation,
        };
      }
      return {
        ...prev,
        pageFormat: nextFormat,
      };
    });
  };

  const handlePageOrientationChange = (nextOrientation: 'portrait' | 'landscape') => {
    applyPressChange((prev) => {
      if (prev.sheetAuto !== false) {
        const smart = getSmartOutputSheet(prev.pageFormat, nextOrientation, prev.pagesPerSheet);
        return {
          ...prev,
          orientation: nextOrientation,
          sheetAuto: true,
          sheetFormat: smart.sheetFormat,
          sheetOrientation: smart.sheetOrientation,
        };
      }
      return {
        ...prev,
        orientation: nextOrientation,
      };
    });
  };

  const handlePagesPerSheetChange = (n: PagesPerSheet) => {
    applyPressChange((prev) => {
      const nextImposition =
        n !== 2 && prev.impositionMode === 'booklet' ? 'sequential' : prev.impositionMode;

      if (prev.sheetAuto !== false) {
        const smart = getSmartOutputSheet(prev.pageFormat, prev.orientation, n);
        return {
          ...prev,
          pagesPerSheet: n,
          impositionMode: nextImposition,
          sheetAuto: true,
          sheetFormat: smart.sheetFormat,
          sheetOrientation: smart.sheetOrientation,
        };
      }

      return {
        ...prev,
        pagesPerSheet: n,
        impositionMode: nextImposition,
      };
    });
  };

  const handleSheetFormatChange = (nextSheetFormat: PageFormat) => {
    applyPressChange((prev) => ({
      ...prev,
      sheetAuto: false,
      sheetFormat: nextSheetFormat,
    }));
  };

  const handleSheetOrientationChange = (nextSheetOrientation: 'portrait' | 'landscape') => {
    applyPressChange((prev) => ({
      ...prev,
      sheetAuto: false,
      sheetOrientation: nextSheetOrientation,
    }));
  };

  const handleResetSheetToPage = () => {
    applyPressChange((prev) => {
      const smart = getSmartOutputSheet(prev.pageFormat, prev.orientation, prev.pagesPerSheet);
      return {
        ...prev,
        sheetAuto: true,
        sheetFormat: smart.sheetFormat,
        sheetOrientation: smart.sheetOrientation,
      };
    });
  };

  const displayScalePct = Math.round(
    Math.min(
      metrics.cellWidthMm / Math.max(1, metrics.pageWidthMm),
      metrics.cellHeightMm / Math.max(1, metrics.pageHeightMm),
    ) * 100,
  );

  const isSheetExpanded = activePagesPerSheet > 1 || sheetCustomized;

  const topBanner = hasUnappliedSettings ? (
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
  ) : undefined;

  const cachedHeaderInfo =
    isCachedMatch && !isGenerating ? (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#dafbe1] border border-[#aceebb] text-[11px] font-medium text-[#1a7f37] shrink-0 whitespace-nowrap"
        title="Matching high-quality PDF is cached and ready for instant download"
      >
        <CheckCircleIcon size={12} className="text-[#1a7f37] shrink-0" aria-hidden="true" />
        <span>PDF file cached</span>
      </span>
    ) : undefined;

  // Compact sticky preview (collapsible) to preserve space for controls on mobile
  const stickyPreviewToolbar = (
    <div className="px-4 sm:px-6 py-2 bg-white border-b border-[#d0d7de] shrink-0">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={() => setIsPreviewExpanded((v) => !v)}
          className="min-w-0 flex items-center gap-2 text-left cursor-pointer rounded-md -ml-1 px-1 py-1 hover:bg-[#f6f8fa] transition-colors"
          aria-expanded={isPreviewExpanded}
          aria-controls="export-sheet-preview-panel"
          title={isPreviewExpanded ? 'Hide sheet preview' : 'Show sheet preview'}
        >
          <span className="text-[#656d76] shrink-0">
            {isPreviewExpanded ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
          </span>
          <span className="min-w-0 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="text-xs font-semibold text-[#1f2328]">Sheet preview</span>
            <span className="text-[11px] text-[#656d76] tabular-nums leading-tight">
              {metrics.pageFormat} → {metrics.sheetFormat} · {sheets.length}{' '}
              {sheets.length === 1 ? 'sheet' : 'sheets'} · {metrics.cols}×{metrics.rows} ·{' '}
              {displayScalePct}% fit
            </span>
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeImposition === 'booklet' && sheets.length > 1 && (
            <div className="flex items-center gap-0.5 bg-[#f6f8fa] p-0.5 rounded-md border border-[#d0d7de]">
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
          <span className="text-[11px] font-medium text-[#656d76] select-none hidden sm:inline">
            {isPreviewExpanded ? 'Hide' : 'Show'}
          </span>
        </div>
      </div>

      {isPreviewExpanded && (
        <div id="export-sheet-preview-panel" className="mt-2 space-y-1.5">
          <div className="bg-[#f6f8fa] border border-[#d0d7de] rounded-md py-2 px-2 flex items-center justify-center">
            <div
              aria-label={`Preview of ${metrics.sheetFormat} ${metrics.sheetOrientation} sheet with ${activePagesPerSheet} pages per sheet`}
              className="bg-white relative shadow-[0_1px_6px_rgba(31,35,40,0.1)] border border-[#d0d7de]"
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

          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#656d76] tabular-nums">
            <span>
              Page{' '}
              <strong className="font-semibold text-[#1f2328]">
                {metrics.pageFormat} {metrics.pageOrientation === 'landscape' ? 'Landscape' : 'Portrait'}
              </strong>{' '}
              <span className="text-[#8c959f]">({Math.round(metrics.pageWidthMm)}×{Math.round(metrics.pageHeightMm)} mm)</span>
            </span>
            <span className="text-[#d0d7de] hidden sm:inline">•</span>
            <span>
              Sheet{' '}
              <strong className="font-semibold text-[#1f2328]">
                {metrics.sheetFormat}{' '}
                {metrics.sheetOrientation === 'landscape' ? 'Landscape' : 'Portrait'}
              </strong>{' '}
              <span className="text-[#8c959f]">({Math.round(metrics.sheetWidthMm)}×{Math.round(metrics.sheetHeightMm)} mm)</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );

  // Standalone HTML export button flag (hidden for now per request; toggle to true when ready)
  const SHOW_HTML_EXPORT = false;
  const canShowHtmlExport = SHOW_HTML_EXPORT && Boolean(onExportHtml);

  // Single-row footer matching Settings sidebar Reset/Save button style
  const footerActions = (
    <div
      className={`grid gap-2 w-full ${
        isCachedMatch
          ? canShowHtmlExport
            ? 'grid-cols-2 xs:grid-cols-[1fr_1fr_1fr_1.35fr]'
            : 'grid-cols-2 xs:grid-cols-[1fr_1fr_1.35fr]'
          : canShowHtmlExport
            ? 'grid-cols-3'
            : 'grid-cols-2'
      }`}
    >
      <Button
        type="button"
        variant="default"
        size="medium"
        onClick={onClose}
        className="w-full"
      >
        Close
      </Button>
      {canShowHtmlExport && (
        <Button
          id="export-html-btn"
          type="button"
          variant="default"
          size="medium"
          leadingVisual={FileCodeIcon}
          disabled={songCount === 0}
          onClick={onExportHtml}
          className="w-full whitespace-nowrap"
          title="Download standalone offline HTML songbook"
        >
          HTML
        </Button>
      )}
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
        className={`w-full whitespace-nowrap ${isCachedMatch && !canShowHtmlExport ? 'col-span-2 xs:col-span-1' : ''}`}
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
      headerExtra={cachedHeaderInfo}
      banner={topBanner}
      toolbar={stickyPreviewToolbar}
      footer={footerActions}
      hideMobileClose
      bodyClassName="space-y-2.5"
      closeLabel="Close Export PDF"
    >
      {/* Merged Page, N-up & Output Sheet Flow */}
      <div className="p-2.5 sm:p-3 bg-white rounded-md border border-[#d0d7de] space-y-2.5">
        {/* Page Size & Orientation */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
              Page orientation
            </label>
            <div className="grid grid-cols-1 xs:grid-cols-2 gap-1.5">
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
        <div className="pt-2 border-t border-[#d0d7de] space-y-2">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1f2328]">Pages per sheet</label>
            <div className="grid grid-cols-3 xs:grid-cols-5 gap-1.5">
              {([1, 2, 4, 6, 8] as PagesPerSheet[]).map((n) => (
                <Button
                  key={n}
                  id={`export-pagesPerSheet-${n}`}
                  type="button"
                  size="medium"
                  variant={activePagesPerSheet === n ? 'primary' : 'default'}
                  aria-pressed={activePagesPerSheet === n}
                  onClick={() => handlePagesPerSheetChange(n)}
                  className="w-full tabular-nums !px-1.5 whitespace-nowrap"
                >
                  {n}-up
                </Button>
              ))}
            </div>
          </div>

          {activePagesPerSheet === 2 && (
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#1f2328]">Sheet imposition</label>
                {activeImposition === 'booklet' && (
                  <span className="text-[11px] text-[#656d76]">Saddle-stitch order</span>
                )}
              </div>
              <div className="grid grid-cols-1 xs:grid-cols-2 gap-2">
                <Button
                  id="export-imposition-sequential"
                  type="button"
                  size="medium"
                  variant={activeImposition === 'sequential' ? 'primary' : 'default'}
                  aria-pressed={activeImposition === 'sequential'}
                  onClick={() =>
                    applyPressChange((prev) => ({ ...prev, impositionMode: 'sequential' }))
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
                    applyPressChange((prev) => ({ ...prev, impositionMode: 'booklet' }))
                  }
                  className="w-full whitespace-nowrap"
                >
                  Booklet Spread
                </Button>
              </div>
            </div>
          )}

          {activePagesPerSheet > 1 && activeImposition !== 'booklet' && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              <label
                htmlFor="export-sheetGapMm"
                className="text-xs font-semibold text-[#1f2328] shrink-0"
              >
                Cell cut gap
              </label>
              <select
                id="export-sheetGapMm"
                value={String(pressDraft.sheetGapMm ?? 0)}
                onChange={(e) =>
                  applyPressChange((prev) => ({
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
        <div className="pt-2 border-t border-[#d0d7de] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <span className="text-xs font-semibold text-[#1f2328] block">Output sheet</span>
              <span className="text-[11px] text-[#656d76] leading-snug block tabular-nums">
                {!isSheetExpanded
                  ? `Same as page · ${metrics.sheetFormat} ${metrics.sheetOrientation === 'landscape' ? 'Landscape' : 'Portrait'}`
                  : `${sheetCustomized ? 'Custom' : 'Auto'} · ${metrics.sheetFormat} ${metrics.sheetOrientation === 'landscape' ? 'Landscape' : 'Portrait'} · ${displayScalePct}% fit`}
              </span>
            </div>

            {activePagesPerSheet === 1 ? (
              <Button
                type="button"
                size="small"
                variant="default"
                onClick={() =>
                  sheetCustomized
                    ? handleResetSheetToPage()
                    : applyPressChange((prev) => ({ ...prev, sheetAuto: false }))
                }
                className="shrink-0 whitespace-nowrap"
              >
                {sheetCustomized ? 'Match page' : 'Custom sheet'}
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
                  Auto sheet
                </Button>
              )
            )}
          </div>

          {isSheetExpanded && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="min-w-0 space-y-1">
                <label htmlFor="export-sheetFormat" className="block text-xs font-semibold text-[#1f2328]">
                  Sheet size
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
                  Sheet orientation
                </label>
                <div className="grid grid-cols-1 xs:grid-cols-2 gap-1.5">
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

      {/* Print marks */}
      <div className="p-2.5 sm:p-3 bg-white rounded-md border border-[#d0d7de] space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div
            id="export-crop-marks-card"
            onClick={() =>
              applyPressChange((prev) => ({ ...prev, showCropMarks: !prev.showCropMarks }))
            }
            className="flex min-w-0 items-center justify-between gap-2.5 px-2.5 py-2 rounded-md border border-[#d0d7de] bg-[#f6f8fa] hover:border-[#afb8c1] cursor-pointer select-none min-h-[44px] transition-colors"
            title="Corner trim and cut guides"
          >
            <div className="min-w-0 flex-1">
              <span
                id="export-crop-marks-label"
                className="block text-xs font-semibold text-[#1f2328] leading-snug"
              >
                Crop marks
              </span>
              <span className="block text-[11px] text-[#656d76] leading-snug">
                Corner trim and cut guides
              </span>
            </div>
            <ToggleSwitch
              className="shrink-0"
              aria-labelledby="export-crop-marks-label"
              checked={Boolean(pressDraft.showCropMarks)}
              onClick={(e) => e.stopPropagation()}
              onChange={(checked) =>
                applyPressChange((prev) => ({ ...prev, showCropMarks: checked }))
              }
            />
          </div>

          <div
            id="export-reg-marks-card"
            onClick={() =>
              applyPressChange((prev) => ({
                ...prev,
                showRegistrationMarks: !prev.showRegistrationMarks,
              }))
            }
            className="flex min-w-0 items-center justify-between gap-2.5 px-2.5 py-2 rounded-md border border-[#d0d7de] bg-[#f6f8fa] hover:border-[#afb8c1] cursor-pointer select-none min-h-[44px] transition-colors"
            title="Crosshairs and fold ticks"
          >
            <div className="min-w-0 flex-1">
              <span
                id="export-reg-marks-label"
                className="block text-xs font-semibold text-[#1f2328] leading-snug"
              >
                Registration marks
              </span>
              <span className="block text-[11px] text-[#656d76] leading-snug">
                Crosshairs and fold ticks
              </span>
            </div>
            <ToggleSwitch
              className="shrink-0"
              aria-labelledby="export-reg-marks-label"
              checked={Boolean(pressDraft.showRegistrationMarks)}
              onClick={(e) => e.stopPropagation()}
              onChange={(checked) =>
                applyPressChange((prev) => ({ ...prev, showRegistrationMarks: checked }))
              }
            />
          </div>
        </div>

        {hasAnyMarks && (
          <div className="pt-2 border-t border-[#d0d7de] flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <label
              htmlFor="export-cropMarkMarginMm"
              className="text-xs font-semibold text-[#1f2328] shrink-0"
            >
              Trim margin
            </label>
            <select
              id="export-cropMarkMarginMm"
              value={String(pressDraft.cropMarkMarginMm ?? 6)}
              onChange={(e) =>
                applyPressChange((prev) => ({
                  ...prev,
                  cropMarkMarginMm: parseInt(e.target.value, 10),
                }))
              }
              className="w-36 sm:w-40 max-w-full px-2 py-1 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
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
});
