import React, { useState, useRef } from 'react';
import {
  RectangleVertical,
  RectangleHorizontal,
  ArrowLeftRight,
  BookOpen,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Hash,
  ChevronDown,
  ChevronRight,
  Printer,
  Gauge,
  Sparkles,
  Minimize2,
} from 'lucide-react';
import { ImpositionMode, PageFormat, PagesPerSheet, PdfResolution, PrintSettings } from '../../types';
import { Stepper } from './Stepper';
import { MaterialToggle } from './MaterialToggle';
import { scrollSectionIntoView } from '../../utils/scrollHelper';
import { PAPER_FORMAT_GROUPS, getSheetGrid } from '../../utils/pageGeometry';

export interface PageLayoutSectionProps {
  idSuffix: string;
  draftSettings: PrintSettings;
  hasLayoutChanges: boolean;
  onSettingChange: (
    keyOrPartial: keyof PrintSettings | Partial<PrintSettings>,
    value?: any,
  ) => void;
}

const LAYOUT_KEYS: (keyof PrintSettings)[] = [
  'pageFormat',
  'orientation',
  'pdfResolution',
  'pagesPerSheet',
  'impositionMode',
  'sheetGapMm',
  'showCropMarks',
  'showRegistrationMarks',
  'cropMarkMarginMm',
  'bookMode',
  'pageNumberPosition',
  'pageMarginTop',
  'pageMarginBottom',
  'pageMarginLeft',
  'pageMarginRight',
  'pageMarginInner',
  'pageMarginOuter',
  'pageMargin',
  'pageMarginTopBottom',
  'pageMarginLeftRight',
  'showTableOfContents',
  'showToc',
  'showIndex',
  'indexSortOrder',
  'tocAlphabeticalGrouping',
  'tocGroupDividers',
  'showChords',
  'showSectionLines',
  'smartFit',
  'maxFontSizePx',
  'maxLineHeight',
  'sectionMarginCap',
];

function arePageLayoutPropsEqual(
  prev: PageLayoutSectionProps,
  next: PageLayoutSectionProps,
): boolean {
  if (prev.idSuffix !== next.idSuffix) return false;
  if (prev.hasLayoutChanges !== next.hasLayoutChanges) return false;
  if (prev.onSettingChange !== next.onSettingChange) return false;

  for (const key of LAYOUT_KEYS) {
    if (prev.draftSettings[key] !== next.draftSettings[key]) {
      return false;
    }
  }
  return true;
}

export const PageLayoutSection = React.memo(function PageLayoutSection({
  idSuffix,
  draftSettings,
  onSettingChange,
}: PageLayoutSectionProps) {
  const isOpen = true;
  const [isProPrintOpen, setIsProPrintOpen] = useState(false);
  const [isSmartFitOpen, setIsSmartFitOpen] = useState(false);
  const [isMarginsOpen, setIsMarginsOpen] = useState(false);
  const proPrintRef = useRef<HTMLDivElement>(null);
  const marginsRef = useRef<HTMLDivElement>(null);
  const smartFitRef = useRef<HTMLDivElement>(null);

  const handleToggleProPrint = () => {
    setIsProPrintOpen((prev) => {
      const next = !prev;
      if (next) scrollSectionIntoView(proPrintRef.current);
      return next;
    });
  };

  const handleToggleMargins = () => {
    setIsMarginsOpen((prev) => {
      const next = !prev;
      if (next) scrollSectionIntoView(marginsRef.current);
      return next;
    });
  };

  const handleToggleSmartFit = () => {
    setIsSmartFitOpen((prev) => {
      const next = !prev;
      if (next) scrollSectionIntoView(smartFitRef.current);
      return next;
    });
  };

  const handleOrientationToggle = (newOrientation: 'portrait' | 'landscape') => {
    onSettingChange('orientation', newOrientation);
  };

  const handlePaperFormatChange = (newFormat: PageFormat) => {
    onSettingChange({
      pageFormat: newFormat,
    });
  };

  const activeResolution: PdfResolution =
    draftSettings.pdfResolution === 'low' ? 'low' : 'high';
  const activePagesPerSheet: PagesPerSheet =
    draftSettings.pagesPerSheet === 2 ||
    draftSettings.pagesPerSheet === 4 ||
    draftSettings.pagesPerSheet === 6 ||
    draftSettings.pagesPerSheet === 8
      ? draftSettings.pagesPerSheet
      : 1;
  const activeImposition: ImpositionMode =
    activePagesPerSheet === 2 && draftSettings.impositionMode === 'booklet'
      ? 'booklet'
      : 'sequential';
  const hasAnyMarks = Boolean(draftSettings.showCropMarks || draftSettings.showRegistrationMarks);
  const sheetGrid = getSheetGrid(activePagesPerSheet, draftSettings.orientation);
  const proPrintSummary = [
    activePagesPerSheet === 1
      ? '1-up'
      : activeImposition === 'booklet'
        ? '2-up Booklet'
        : `${activePagesPerSheet}-up (${sheetGrid.cols}×${sheetGrid.rows})`,
    draftSettings.showCropMarks && draftSettings.showRegistrationMarks
      ? `Crop + Reg (${draftSettings.cropMarkMarginMm ?? 6}mm)`
      : draftSettings.showCropMarks
        ? `Crop marks (${draftSettings.cropMarkMarginMm ?? 6}mm)`
        : draftSettings.showRegistrationMarks
          ? `Reg marks (${draftSettings.cropMarkMarginMm ?? 6}mm)`
          : 'No marks',
  ].join(' • ');

  return (
    <div className="space-y-3">
      {isOpen && (
        <div className="space-y-2 animate-in fade-in duration-150">
          {/* Paper Format */}
          <div className="flex items-center justify-between gap-2 p-2 bg-[#F4F0E8] rounded-2xl border border-stone-200/80">
            <label
              htmlFor={`pageFormat-${idSuffix}`}
              className="text-xs font-semibold text-stone-800 shrink-0"
            >
              Paper Format
            </label>
            <select
              id={`pageFormat-${idSuffix}`}
              className="w-36 sm:w-40 min-w-0 max-w-full truncate rounded-md border border-stone-300/80 bg-[#FAF8F5] px-2 py-1 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
              value={draftSettings.pageFormat}
              onChange={(e) => handlePaperFormatChange(e.target.value as PageFormat)}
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

          {/* Orientation Toggle: Portrait vs Landscape */}
          <div className="p-2 bg-[#F4F0E8] rounded-2xl border border-stone-200/80 space-y-1.5">
            <span className="block text-xs font-semibold text-stone-800">Orientation</span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#E7E1D6] rounded-xl">
              <button
                type="button"
                id={`orientation-portrait-btn-${idSuffix}`}
                onClick={() => handleOrientationToggle('portrait')}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  draftSettings.orientation === 'portrait'
                    ? 'bg-[#FAF8F5] text-stone-900 font-semibold shadow-2xs'
                    : 'text-stone-600 hover:text-zinc-900'
                }`}
                title="Vertical Portrait layout (standard document page)"
                aria-pressed={draftSettings.orientation === 'portrait'}
              >
                <RectangleVertical className="w-3.5 h-3.5 shrink-0" />
                <span>Portrait</span>
              </button>
              <button
                type="button"
                id={`orientation-landscape-btn-${idSuffix}`}
                onClick={() => handleOrientationToggle('landscape')}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  draftSettings.orientation === 'landscape'
                    ? 'bg-[#FAF8F5] text-stone-900 font-semibold shadow-2xs'
                    : 'text-stone-600 hover:text-zinc-900'
                }`}
                title="Horizontal Landscape layout (wide spread)"
                aria-pressed={draftSettings.orientation === 'landscape'}
              >
                <RectangleHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Landscape</span>
              </button>
            </div>
          </div>

          {/* PDF Export Resolution Toggle: High Quality vs Low (Compact File Size) */}
          <div className="p-2 bg-[#F4F0E8] rounded-2xl border border-stone-200/80 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                <Gauge className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                <span>PDF Export Resolution</span>
              </span>
              <span className="text-[10px] font-medium text-stone-500">
                {activeResolution === 'high' ? 'Print Quality' : 'Compact Size'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#E7E1D6] rounded-xl">
              <button
                type="button"
                id={`pdfResolution-high-${idSuffix}`}
                onClick={() => onSettingChange('pdfResolution', 'high')}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  activeResolution === 'high'
                    ? 'bg-[#FAF8F5] text-stone-900 font-semibold shadow-2xs'
                    : 'text-stone-600 hover:text-zinc-900'
                }`}
                title="High resolution: full cover artwork, crisp QR graphics, and all 4 font variants"
                aria-pressed={activeResolution === 'high'}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>High (Print)</span>
              </button>
              <button
                type="button"
                id={`pdfResolution-low-${idSuffix}`}
                onClick={() => onSettingChange('pdfResolution', 'low')}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  activeResolution === 'low'
                    ? 'bg-[#FAF8F5] text-stone-900 font-semibold shadow-2xs'
                    : 'text-stone-600 hover:text-zinc-900'
                }`}
                title="Low resolution: downsampled cover images, compact 2-font subsetting, and stream compression for smaller files"
                aria-pressed={activeResolution === 'low'}
              >
                <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                <span>Low (Compact)</span>
              </button>
            </div>
            <p className="text-[10.5px] text-stone-500 leading-tight">
              {activeResolution === 'high'
                ? 'Full-res cover images, sharp QR raster, and all 4 font styles for professional print.'
                : 'Downsampled JPEG images, compact 2-font embedding, and compressed streams for smaller PDFs.'}
            </p>
          </div>

          {/* Professional Print & Press: N-up, Booklet Imposition & Crop Marks */}
          <div
            ref={proPrintRef}
            className="p-2.5 bg-[#F4F0E8] rounded-2xl border border-stone-200/80 space-y-2.5"
          >
            <div
              onClick={handleToggleProPrint}
              className="flex items-center justify-between cursor-pointer select-none group"
            >
              <div className="min-w-0 pr-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                  <Printer className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                  <span className="truncate">Professional Print & Press</span>
                </span>
                <p className="text-[10.5px] text-stone-500 leading-tight truncate mt-0.5">
                  {proPrintSummary}
                </p>
              </div>
              <div className="p-0.5 text-zinc-400 group-hover:text-stone-700 transition-colors shrink-0">
                {isProPrintOpen ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </div>
            </div>

            {isProPrintOpen && (
              <div className="pt-2 border-t border-black/5 space-y-2.5 animate-in fade-in duration-100">
                {/* Pages per Sheet (N-up) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-stone-700">
                      Pages per Sheet
                    </span>
                    <span className="text-[10px] text-stone-500">
                      {activePagesPerSheet === 1
                        ? 'Single page'
                        : `${sheetGrid.cols}×${sheetGrid.rows} grid`}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1 p-1 bg-[#E7E1D6] rounded-xl">
                    {([1, 2, 4, 6, 8] as PagesPerSheet[]).map((n) => (
                      <button
                        key={n}
                        type="button"
                        id={`pagesPerSheet-${n}-${idSuffix}`}
                        onClick={() => {
                          if (n !== 2 && draftSettings.impositionMode === 'booklet') {
                            onSettingChange({ pagesPerSheet: n, impositionMode: 'sequential' });
                          } else {
                            onSettingChange('pagesPerSheet', n);
                          }
                        }}
                        className={`py-1 px-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                          activePagesPerSheet === n
                            ? 'bg-[#FAF8F5] text-stone-900 font-semibold shadow-2xs'
                            : 'text-stone-600 hover:text-zinc-900'
                        }`}
                        aria-pressed={activePagesPerSheet === n}
                        title={`${n} page${n > 1 ? 's' : ''} per physical sheet`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sheet Imposition Order (2-up only) */}
                {activePagesPerSheet === 2 && (
                  <div className="space-y-1.5 pt-1 border-t border-stone-200/80">
                    <span className="block text-[11px] font-semibold text-stone-700">
                      Sheet Imposition
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#E7E1D6] rounded-xl">
                      <button
                        type="button"
                        id={`imposition-sequential-${idSuffix}`}
                        onClick={() => onSettingChange('impositionMode', 'sequential')}
                        className={`py-1 px-2 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                          activeImposition === 'sequential'
                            ? 'bg-[#FAF8F5] text-stone-900 font-semibold shadow-2xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                        aria-pressed={activeImposition === 'sequential'}
                      >
                        Sequential
                      </button>
                      <button
                        type="button"
                        id={`imposition-booklet-${idSuffix}`}
                        onClick={() => onSettingChange('impositionMode', 'booklet')}
                        className={`py-1 px-2 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                          activeImposition === 'booklet'
                            ? 'bg-[#FAF8F5] text-stone-900 font-semibold shadow-2xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                        aria-pressed={activeImposition === 'booklet'}
                      >
                        Booklet Spread
                      </button>
                    </div>
                    {activeImposition === 'booklet' && (
                      <p className="text-[10px] text-stone-500 leading-tight">
                        Saddle-stitch duplex order (pads to multiples of 4). Landscape orientation
                        is ideal for side-by-side folding.
                      </p>
                    )}
                  </div>
                )}

                {/* Cut Spacing / Cell Gap (multi-up non-booklet) */}
                {activePagesPerSheet > 1 && activeImposition !== 'booklet' && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200/80">
                    <label
                      htmlFor={`sheetGapMm-${idSuffix}`}
                      className="text-[11px] font-medium text-stone-700 shrink-0"
                    >
                      Cell Cut Gap
                    </label>
                    <select
                      id={`sheetGapMm-${idSuffix}`}
                      className="w-28 rounded-md border border-stone-300/80 bg-[#FAF8F5] px-2 py-1 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
                      value={draftSettings.sheetGapMm ?? 0}
                      onChange={(e) => onSettingChange('sheetGapMm', parseInt(e.target.value, 10))}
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

                {/* Crop & Trim Marks */}
                <div
                  onClick={() => onSettingChange('showCropMarks', !draftSettings.showCropMarks)}
                  className="flex items-center justify-between gap-2 pt-1.5 border-t border-stone-200/80 cursor-pointer select-none"
                >
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-stone-800 block">
                      Crop & Trim Marks
                    </span>
                    <span className="text-[10px] text-stone-500 leading-tight block">
                      Corner trim lines & interior cut guides
                    </span>
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <MaterialToggle
                      id={`showCropMarks-${idSuffix}`}
                      size="sm"
                      checked={Boolean(draftSettings.showCropMarks)}
                      onChange={(checked) => onSettingChange('showCropMarks', checked)}
                      ariaLabel="Crop and Trim Marks"
                    />
                  </div>
                </div>

                {/* Registration & Fold Marks */}
                <div
                  onClick={() =>
                    onSettingChange('showRegistrationMarks', !draftSettings.showRegistrationMarks)
                  }
                  className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200/80 cursor-pointer select-none"
                >
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-stone-800 block">
                      Registration & Fold Marks
                    </span>
                    <span className="text-[10px] text-stone-500 leading-tight block">
                      Press crosshairs & spine fold ticks
                    </span>
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <MaterialToggle
                      id={`showRegistrationMarks-${idSuffix}`}
                      size="sm"
                      checked={Boolean(draftSettings.showRegistrationMarks)}
                      onChange={(checked) => onSettingChange('showRegistrationMarks', checked)}
                      ariaLabel="Registration and Fold Marks"
                    />
                  </div>
                </div>

                {/* Bleed / Mark Trim Margin */}
                {hasAnyMarks && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-stone-200/80">
                    <label
                      htmlFor={`cropMarkMarginMm-${idSuffix}`}
                      className="text-[11px] font-medium text-stone-700 shrink-0"
                    >
                      Trim / Bleed Margin
                    </label>
                    <select
                      id={`cropMarkMarginMm-${idSuffix}`}
                      className="w-32 rounded-md border border-stone-300/80 bg-[#FAF8F5] px-2 py-1 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
                      value={draftSettings.cropMarkMarginMm ?? 6}
                      onChange={(e) =>
                        onSettingChange('cropMarkMarginMm', parseInt(e.target.value, 10))
                      }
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
            )}
          </div>

          {/* Granular Separate Margins */}
          <div
            ref={marginsRef}
            className="p-2.5 bg-[#F4F0E8] rounded-2xl border border-stone-200/80 space-y-2.5"
          >
            <div
              onClick={handleToggleMargins}
              className="flex items-center justify-between cursor-pointer select-none group"
            >
              <div className="min-w-0 pr-2">
                <span className="block text-xs font-semibold text-stone-800">
                  Page Margins {draftSettings.bookMode ? '(Book Layout)' : '(Standard)'}
                </span>
                <p className="text-[10.5px] text-stone-500 leading-tight truncate">
                  {draftSettings.bookMode
                    ? `Top: ${draftSettings.pageMarginTop ?? 6}mm • Bottom: ${draftSettings.pageMarginBottom ?? 6}mm • Inner: ${draftSettings.pageMarginInner ?? 15}mm • Outer: ${draftSettings.pageMarginOuter ?? 5}mm`
                    : `Top: ${draftSettings.pageMarginTop ?? 6}mm • Bottom: ${draftSettings.pageMarginBottom ?? 6}mm • Left: ${draftSettings.pageMarginLeft ?? 5}mm • Right: ${draftSettings.pageMarginRight ?? 5}mm`}
                </p>
              </div>
              <div className="p-0.5 text-stone-500 group-hover:text-stone-700 transition-colors shrink-0">
                {isMarginsOpen ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </div>
            </div>

            {isMarginsOpen && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-200/80 animate-in fade-in duration-100">
                {/* Top Margin */}
                <div className="space-y-1">
                  <label
                    htmlFor={`pageMarginTop-${idSuffix}`}
                    className="text-[11px] font-medium text-stone-600 flex items-center gap-1 truncate"
                    title="Top page margin"
                  >
                    <ArrowUp className="w-3 h-3 text-stone-500 shrink-0" />
                    <span>Top</span>
                  </label>
                  <select
                    id={`pageMarginTop-${idSuffix}`}
                    className="w-full rounded-md border border-stone-300/80 bg-[#FAF8F5] px-2 py-1.5 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
                    value={
                      draftSettings.pageMarginTop ??
                      draftSettings.pageMarginTopBottom ??
                      (draftSettings.pageMargin ? Math.round(draftSettings.pageMargin * 1.2) : 6)
                    }
                    onChange={(e) => onSettingChange('pageMarginTop', parseInt(e.target.value, 10))}
                  >
                    <option value="2">2 mm (Minimal)</option>
                    <option value="3">3 mm (Tight)</option>
                    <option value="4">4 mm</option>
                    <option value="5">5 mm</option>
                    <option value="6">6 mm (Standard)</option>
                    <option value="7">7 mm</option>
                    <option value="8">8 mm</option>
                    <option value="9">9 mm</option>
                    <option value="10">10 mm</option>
                    <option value="12">12 mm</option>
                    <option value="14">14 mm</option>
                    <option value="15">15 mm (Wide)</option>
                    <option value="18">18 mm</option>
                    <option value="20">20 mm</option>
                    <option value="25">25 mm</option>
                  </select>
                </div>

                {/* Bottom Margin */}
                <div className="space-y-1">
                  <label
                    htmlFor={`pageMarginBottom-${idSuffix}`}
                    className="text-[11px] font-medium text-stone-600 flex items-center gap-1 truncate"
                    title="Bottom page margin"
                  >
                    <ArrowDown className="w-3 h-3 text-stone-500 shrink-0" />
                    <span>Bottom</span>
                  </label>
                  <select
                    id={`pageMarginBottom-${idSuffix}`}
                    className="w-full rounded-md border border-stone-300/80 bg-[#FAF8F5] px-2 py-1.5 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
                    value={
                      draftSettings.pageMarginBottom ??
                      draftSettings.pageMarginTopBottom ??
                      (draftSettings.pageMargin ? Math.round(draftSettings.pageMargin * 1.2) : 6)
                    }
                    onChange={(e) =>
                      onSettingChange('pageMarginBottom', parseInt(e.target.value, 10))
                    }
                  >
                    <option value="2">2 mm (Minimal)</option>
                    <option value="3">3 mm (Tight)</option>
                    <option value="4">4 mm</option>
                    <option value="5">5 mm</option>
                    <option value="6">6 mm (Standard)</option>
                    <option value="7">7 mm</option>
                    <option value="8">8 mm</option>
                    <option value="9">9 mm</option>
                    <option value="10">10 mm</option>
                    <option value="12">12 mm</option>
                    <option value="14">14 mm</option>
                    <option value="15">15 mm (Wide)</option>
                    <option value="18">18 mm</option>
                    <option value="20">20 mm</option>
                    <option value="25">25 mm</option>
                  </select>
                </div>

                {draftSettings.bookMode ? (
                  <>
                    {/* Inner Margin (Binding / Gutter) */}
                    <div className="space-y-1">
                      <label
                        htmlFor={`pageMarginInner-${idSuffix}`}
                        className="text-[11px] font-medium text-stone-600 flex items-center gap-1 truncate"
                        title="Inner margin (binding gutter between facing pages)"
                      >
                        <ArrowLeftRight className="w-3 h-3 text-stone-500 shrink-0" />
                        <span>Inner (Binding)</span>
                      </label>
                      <select
                        id={`pageMarginInner-${idSuffix}`}
                        className="w-full rounded-md border border-stone-300/80 bg-[#FAF8F5] px-2 py-1.5 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
                        value={
                          draftSettings.pageMarginInner ??
                          draftSettings.pageMarginLeftRight ??
                          draftSettings.pageMargin ??
                          15
                        }
                        onChange={(e) =>
                          onSettingChange('pageMarginInner', parseInt(e.target.value, 10))
                        }
                      >
                        <option value="2">2 mm (Minimal)</option>
                        <option value="3">3 mm</option>
                        <option value="4">4 mm</option>
                        <option value="5">5 mm (Narrow)</option>
                        <option value="6">6 mm</option>
                        <option value="7">7 mm</option>
                        <option value="8">8 mm</option>
                        <option value="9">9 mm</option>
                        <option value="10">10 mm</option>
                        <option value="12">12 mm</option>
                        <option value="14">14 mm</option>
                        <option value="15">15 mm (Standard Binding)</option>
                        <option value="18">18 mm</option>
                        <option value="20">20 mm (Wide Binding)</option>
                        <option value="25">25 mm (Deep Gutter)</option>
                      </select>
                    </div>

                    {/* Outer Margin */}
                    <div className="space-y-1">
                      <label
                        htmlFor={`pageMarginOuter-${idSuffix}`}
                        className="text-[11px] font-medium text-stone-600 flex items-center gap-1 truncate"
                        title="Outer margin (external edge of the book)"
                      >
                        <ArrowLeftRight className="w-3 h-3 text-stone-500 shrink-0" />
                        <span>Outer Edge</span>
                      </label>
                      <select
                        id={`pageMarginOuter-${idSuffix}`}
                        className="w-full rounded-md border border-stone-300/80 bg-[#FAF8F5] px-2 py-1.5 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
                        value={
                          draftSettings.pageMarginOuter ??
                          draftSettings.pageMarginLeftRight ??
                          draftSettings.pageMargin ??
                          5
                        }
                        onChange={(e) =>
                          onSettingChange('pageMarginOuter', parseInt(e.target.value, 10))
                        }
                      >
                        <option value="2">2 mm (Minimal)</option>
                        <option value="3">3 mm</option>
                        <option value="4">4 mm</option>
                        <option value="5">5 mm (Standard)</option>
                        <option value="6">6 mm</option>
                        <option value="7">7 mm</option>
                        <option value="8">8 mm</option>
                        <option value="9">9 mm</option>
                        <option value="10">10 mm</option>
                        <option value="12">12 mm</option>
                        <option value="14">14 mm</option>
                        <option value="15">15 mm (Wide)</option>
                        <option value="18">18 mm</option>
                        <option value="20">20 mm</option>
                        <option value="25">25 mm</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Left Margin */}
                    <div className="space-y-1">
                      <label
                        htmlFor={`pageMarginLeft-${idSuffix}`}
                        className="text-[11px] font-medium text-stone-600 flex items-center gap-1 truncate"
                        title="Left page margin"
                      >
                        <ArrowLeft className="w-3 h-3 text-stone-500 shrink-0" />
                        <span>Left</span>
                      </label>
                      <select
                        id={`pageMarginLeft-${idSuffix}`}
                        className="w-full rounded-md border border-stone-300/80 bg-[#FAF8F5] px-2 py-1.5 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
                        value={
                          draftSettings.pageMarginLeft ??
                          draftSettings.pageMarginLeftRight ??
                          draftSettings.pageMargin ??
                          5
                        }
                        onChange={(e) =>
                          onSettingChange('pageMarginLeft', parseInt(e.target.value, 10))
                        }
                      >
                        <option value="2">2 mm (Minimal)</option>
                        <option value="3">3 mm (Tight)</option>
                        <option value="4">4 mm</option>
                        <option value="5">5 mm (Standard)</option>
                        <option value="6">6 mm</option>
                        <option value="7">7 mm</option>
                        <option value="8">8 mm</option>
                        <option value="9">9 mm</option>
                        <option value="10">10 mm</option>
                        <option value="12">12 mm</option>
                        <option value="14">14 mm</option>
                        <option value="15">15 mm (Wide)</option>
                        <option value="18">18 mm</option>
                        <option value="20">20 mm (Binding)</option>
                        <option value="25">25 mm</option>
                      </select>
                    </div>

                    {/* Right Margin */}
                    <div className="space-y-1">
                      <label
                        htmlFor={`pageMarginRight-${idSuffix}`}
                        className="text-[11px] font-medium text-stone-600 flex items-center gap-1 truncate"
                        title="Right page margin"
                      >
                        <ArrowRight className="w-3 h-3 text-stone-500 shrink-0" />
                        <span>Right</span>
                      </label>
                      <select
                        id={`pageMarginRight-${idSuffix}`}
                        className="w-full rounded-md border border-stone-300/80 bg-[#FAF8F5] px-2 py-1.5 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
                        value={
                          draftSettings.pageMarginRight ??
                          draftSettings.pageMarginLeftRight ??
                          draftSettings.pageMargin ??
                          5
                        }
                        onChange={(e) =>
                          onSettingChange('pageMarginRight', parseInt(e.target.value, 10))
                        }
                      >
                        <option value="2">2 mm (Minimal)</option>
                        <option value="3">3 mm (Tight)</option>
                        <option value="4">4 mm</option>
                        <option value="5">5 mm (Standard)</option>
                        <option value="6">6 mm</option>
                        <option value="7">7 mm</option>
                        <option value="8">8 mm</option>
                        <option value="9">9 mm</option>
                        <option value="10">10 mm</option>
                        <option value="12">12 mm</option>
                        <option value="14">14 mm</option>
                        <option value="15">15 mm (Wide)</option>
                        <option value="18">18 mm</option>
                        <option value="20">20 mm (Binding)</option>
                        <option value="25">25 mm</option>
                      </select>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Book Mode Switch */}
          <div className="p-2.5 bg-[#F4F0E8] rounded-2xl border border-stone-200/80 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <BookOpen className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                <label
                  htmlFor={`bookMode-${idSuffix}`}
                  className="text-xs font-semibold text-stone-800 cursor-pointer select-none truncate"
                >
                  Book Mode
                </label>
              </div>
              <MaterialToggle
                id={`bookMode-${idSuffix}`}
                checked={!!draftSettings.bookMode}
                onChange={(checked) => {
                  if (checked) {
                    onSettingChange({
                      bookMode: true,
                      pageNumberPosition: 'outer',
                    });
                  } else {
                    onSettingChange({
                      bookMode: false,
                      pageNumberPosition: 'right',
                    });
                  }
                }}
              />
            </div>
            <p className="text-[10.5px] text-stone-500 leading-tight">Alternate page numbers</p>
          </div>

          {/* Page Number Position (Top) */}
          <div className="p-2.5 bg-[#F4F0E8] rounded-2xl border border-stone-200/80 space-y-2">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <label
                htmlFor={`pageNumberPosition-${idSuffix}`}
                className="text-xs font-semibold text-stone-800 flex items-center gap-1.5 shrink-0"
              >
                <Hash className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                <span>Page Numbers</span>
              </label>
              <select
                id={`pageNumberPosition-${idSuffix}`}
                className="w-28 sm:w-32 min-w-0 max-w-full truncate rounded-md border border-stone-300/80 bg-[#FAF8F5] px-2 py-1.5 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
                value={
                  draftSettings.bookMode
                    ? (draftSettings.pageNumberPosition ?? 'outer')
                    : draftSettings.pageNumberPosition === 'outer' ||
                        !draftSettings.pageNumberPosition
                      ? 'right'
                      : draftSettings.pageNumberPosition
                }
                onChange={(e) => onSettingChange('pageNumberPosition', e.target.value as any)}
              >
                {draftSettings.bookMode && <option value="outer">Outer (Alternating)</option>}
                <option value="right">Right</option>
                <option value="left">Left</option>
                <option value="none">Hidden / None</option>
              </select>
            </div>
            {(() => {
              const pageNumText = draftSettings.bookMode
                ? (draftSettings.pageNumberPosition ?? 'outer') === 'outer'
                  ? 'Alternates based on book spread: outer right on recto pages, outer left on verso pages.'
                  : draftSettings.pageNumberPosition === 'left'
                    ? 'Positioned on the top-left of every page.'
                    : draftSettings.pageNumberPosition === 'none'
                      ? 'Page numbers are hidden.'
                      : ''
                : draftSettings.pageNumberPosition === 'left'
                  ? 'Positioned on the top-left of every page.'
                  : draftSettings.pageNumberPosition === 'none'
                    ? 'Page numbers are hidden.'
                    : '';
              return pageNumText ? (
                <p className="text-[10.5px] text-stone-500 leading-tight">{pageNumText}</p>
              ) : null;
            })()}
          </div>

          {/* Table of Contents Ordering */}
          <div className="p-2 bg-[#F4F0E8] rounded-2xl border border-stone-200/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`indexSortOrder-${idSuffix}`}
                className="text-xs font-semibold text-stone-800 shrink-0"
              >
                ToC Sort Order
              </label>
              <select
                id={`indexSortOrder-${idSuffix}`}
                className="w-28 sm:w-32 min-w-0 max-w-full truncate rounded-md border border-stone-300/80 bg-[#FAF8F5] px-2 py-1 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
                value={draftSettings.indexSortOrder}
                onChange={(e) => onSettingChange('indexSortOrder', e.target.value)}
              >
                <option value="alphabetical">Alphabetical</option>
                <option value="original">As in File</option>
              </select>
            </div>

            {draftSettings.indexSortOrder === 'alphabetical' && (
              <div className="pt-2 border-t border-stone-200/80 space-y-2">
                <div
                  onClick={() =>
                    onSettingChange(
                      'tocAlphabeticalGrouping',
                      !draftSettings.tocAlphabeticalGrouping,
                    )
                  }
                  className="flex items-center justify-between cursor-pointer select-none"
                >
                  <span className="text-xs text-stone-700 font-medium">
                    Group by Starting Letter
                  </span>
                  <MaterialToggle
                    id={`tocAlphabeticalGrouping-${idSuffix}`}
                    size="sm"
                    checked={draftSettings.tocAlphabeticalGrouping || false}
                    onChange={(checked) => onSettingChange('tocAlphabeticalGrouping', checked)}
                    ariaLabel="Group Table of Contents by Starting Letter"
                  />
                </div>

                {draftSettings.tocAlphabeticalGrouping && (
                  <div
                    onClick={() =>
                      onSettingChange('tocGroupDividers', !(draftSettings.tocGroupDividers ?? true))
                    }
                    className="flex items-center justify-between pl-3 border-l-2 border-stone-300 cursor-pointer select-none"
                  >
                    <span className="text-xs text-stone-700 font-medium">Letter Group Dividers</span>
                    <MaterialToggle
                      id={`tocGroupDividers-${idSuffix}`}
                      size="sm"
                      checked={draftSettings.tocGroupDividers ?? true}
                      onChange={(checked) => onSettingChange('tocGroupDividers', checked)}
                      ariaLabel="Show Letter Group Dividers"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Song Layout Toggles */}
          <div
            onClick={() => onSettingChange('showChords', !draftSettings.showChords)}
            className="flex items-center justify-between p-2.5 bg-[#F4F0E8] rounded-2xl border border-stone-200/80 cursor-pointer hover:bg-[#EAE4D9] transition-colors select-none"
          >
            <div>
              <span className="text-xs font-semibold text-stone-800 block">Display Chords</span>
              <span className="text-[10.5px] text-stone-500 leading-tight block">
                Show chord diagrams & notation above lyrics
              </span>
            </div>
            <MaterialToggle
              id={`showChords-${idSuffix}`}
              checked={draftSettings.showChords}
              onChange={(checked) => onSettingChange('showChords', checked)}
              ariaLabel="Display Chords"
            />
          </div>

          <div
            onClick={() =>
              onSettingChange('showSectionLines', !(draftSettings.showSectionLines ?? true))
            }
            className="flex items-center justify-between p-2.5 bg-[#F4F0E8] rounded-2xl border border-stone-200/80 cursor-pointer hover:bg-[#EAE4D9] transition-colors select-none"
          >
            <div>
              <span className="text-xs font-semibold text-stone-800 block">Section Guide Lines</span>
              <span className="text-[10.5px] text-stone-500 leading-tight block">
                Vertical guide lines beside verses & chorus
              </span>
            </div>
            <MaterialToggle
              id={`showSectionLines-${idSuffix}`}
              checked={draftSettings.showSectionLines ?? true}
              onChange={(checked) => onSettingChange('showSectionLines', checked)}
              ariaLabel="Section Guide Lines"
            />
          </div>

          {/* Smart Auto-scale & Layout Caps */}
          <div
            ref={smartFitRef}
            className="p-2.5 bg-[#F4F0E8] rounded-2xl border border-stone-200/80 space-y-2"
          >
            <div
              onClick={handleToggleSmartFit}
              className="flex items-center justify-between cursor-pointer select-none group"
            >
              <div className="min-w-0 pr-2">
                <span className="text-xs font-semibold text-stone-800 block">Smart Auto-scale</span>
                <p className="text-[10.5px] text-stone-500 leading-tight truncate">
                  Fit lyrics comfortably on page
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div onClick={(e) => e.stopPropagation()}>
                  <MaterialToggle
                    id={`smartFit-${idSuffix}`}
                    size="sm"
                    checked={draftSettings.smartFit}
                    onChange={(checked) => onSettingChange('smartFit', checked)}
                    ariaLabel="Smart Auto-scale"
                  />
                </div>
                <div className="p-0.5 text-stone-500 group-hover:text-stone-700 transition-colors">
                  {isSmartFitOpen ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </div>
              </div>
            </div>

            {isSmartFitOpen && (
              <div className="pt-2.5 p-3 bg-[#EAE4D9]/70 rounded-xl border border-stone-200/80 space-y-2 animate-in fade-in duration-100">
                {/* Max Font Cap */}
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label
                      htmlFor={`max-font-${idSuffix}`}
                      className="text-xs font-medium text-stone-700 block"
                    >
                      Max Font Cap
                    </label>
                    <span className="text-[10px] text-stone-500 block">Max lyric size</span>
                  </div>
                  <Stepper
                    id={`max-font-${idSuffix}`}
                    value={
                      typeof draftSettings.maxFontSizePx === 'number'
                        ? draftSettings.maxFontSizePx
                        : 16
                    }
                    min={12}
                    max={72}
                    step={1}
                    defaultValue={16}
                    suffix="px"
                    onChange={(val) => onSettingChange('maxFontSizePx', val)}
                    ariaLabel="Max Font Size Cap"
                  />
                </div>

                {/* Max. Line Height */}
                <div className="pt-2 border-t border-stone-200/80 flex items-center justify-between gap-2">
                  <div>
                    <label
                      htmlFor={`max-line-height-${idSuffix}`}
                      className="text-xs font-medium text-stone-700 block"
                    >
                      Max. Line Height
                    </label>
                    <span className="text-[10px] text-stone-500 block">Max line spacing</span>
                  </div>
                  <Stepper
                    id={`max-line-height-${idSuffix}`}
                    value={
                      typeof draftSettings.maxLineHeight === 'number'
                        ? draftSettings.maxLineHeight
                        : 1.6
                    }
                    min={1.1}
                    max={2.5}
                    step={0.1}
                    defaultValue={1.6}
                    suffix="×"
                    onChange={(val) => onSettingChange('maxLineHeight', val)}
                    ariaLabel="Maximum Line Height Multiplier"
                  />
                </div>

                {/* Section Margin Cap */}
                <div className="pt-2 border-t border-stone-200/80 flex items-center justify-between gap-2">
                  <div>
                    <label
                      htmlFor={`section-margin-cap-${idSuffix}`}
                      className="text-xs font-medium text-stone-700 block"
                    >
                      Section Margin Cap
                    </label>
                    <span className="text-[10px] text-stone-500 block">Max gap between stanzas</span>
                  </div>
                  <Stepper
                    id={`section-margin-cap-${idSuffix}`}
                    value={
                      typeof draftSettings.sectionMarginCap === 'number'
                        ? draftSettings.sectionMarginCap
                        : 28
                    }
                    min={8}
                    max={72}
                    step={1}
                    defaultValue={28}
                    suffix="px"
                    onChange={(val) => onSettingChange('sectionMarginCap', val)}
                    ariaLabel="Section Margin Cap"
                  />
                </div>

                <p className="text-[10px] text-stone-500 leading-tight pt-1">
                  Caps font size, line height, and section padding when auto-fitting songs to the
                  page.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}, arePageLayoutPropsEqual);
