import React, { useState, useRef } from 'react';
import { Button } from '@primer/react';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ColumnsIcon,
  RowsIcon,
  BookIcon,
  HashIcon,
  FileIcon,
  ScreenNormalIcon,
  SpacingMediumIcon,
  SpacingLargeIcon,
  MoveToTopIcon,
  MoveToBottomIcon,
  MoveToStartIcon,
  MoveToEndIcon,
  ListOrderedIcon,
  SortAscIcon,
  HorizontalRuleIcon,
  KeyIcon,
  NoteIcon,
  QuoteIcon,
  SparkleIcon,
  TypographyIcon,
  UnfoldIcon,
} from '@primer/octicons-react';
import { PageFormat, PrintSettings } from '../../types';
import { Stepper } from './Stepper';
import { MaterialToggle } from './MaterialToggle';
import { scrollSectionIntoView } from '../../utils/scrollHelper';
import { PAPER_FORMAT_GROUPS } from '../../utils/pageGeometry';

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
  'showSongMeta',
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

const MARGIN_OPTIONS = [
  { value: '2', label: '2 mm (Minimal)' },
  { value: '3', label: '3 mm (Tight)' },
  { value: '4', label: '4 mm' },
  { value: '5', label: '5 mm' },
  { value: '6', label: '6 mm (Standard)' },
  { value: '7', label: '7 mm' },
  { value: '8', label: '8 mm' },
  { value: '9', label: '9 mm' },
  { value: '10', label: '10 mm' },
  { value: '12', label: '12 mm' },
  { value: '14', label: '14 mm' },
  { value: '15', label: '15 mm (Wide)' },
  { value: '18', label: '18 mm' },
  { value: '20', label: '20 mm' },
  { value: '25', label: '25 mm' },
];

export const PageLayoutSection = React.memo(function PageLayoutSection({
  idSuffix,
  draftSettings,
  onSettingChange,
}: PageLayoutSectionProps) {
  const [isSmartFitOpen, setIsSmartFitOpen] = useState(false);
  const [isMarginsOpen, setIsMarginsOpen] = useState(false);
  const marginsRef = useRef<HTMLDivElement>(null);
  const smartFitRef = useRef<HTMLDivElement>(null);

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
    onSettingChange({ pageFormat: newFormat });
  };

  const maxFontCap =
    typeof draftSettings.maxFontSizePx === 'number' ? draftSettings.maxFontSizePx : 16;
  const maxLineHeightCap =
    typeof draftSettings.maxLineHeight === 'number' ? draftSettings.maxLineHeight : 1.6;
  const sectionMarginCap =
    typeof draftSettings.sectionMarginCap === 'number' ? draftSettings.sectionMarginCap : 28;

  return (
    <div className="space-y-2.5">
      {/* Row 1: Paper Size & Orientation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-2.5 sm:p-3 bg-white rounded-md border border-[#d0d7de]">
        <div className="min-w-0 space-y-1">
          <label
            htmlFor={`pageFormat-${idSuffix}`}
            className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328]"
          >
            <FileIcon size={15} className="text-[#0969da] shrink-0" />
            <span>Paper Size</span>
          </label>
          <select
            id={`pageFormat-${idSuffix}`}
            value={draftSettings.pageFormat}
            onChange={(e) => handlePaperFormatChange(e.target.value as PageFormat)}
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
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328]">
            <ScreenNormalIcon size={15} className="text-[#0969da] shrink-0" />
            <span>Orientation</span>
          </label>
          <div className="grid grid-cols-1 xs:grid-cols-2 gap-1.5">
            <Button
              type="button"
              id={`orientation-portrait-btn-${idSuffix}`}
              size="medium"
              variant={draftSettings.orientation === 'portrait' ? 'primary' : 'default'}
              leadingVisual={ColumnsIcon}
              onClick={() => handleOrientationToggle('portrait')}
              aria-pressed={draftSettings.orientation === 'portrait'}
              title="Vertical Portrait layout (standard document page)"
              className="w-full whitespace-nowrap"
            >
              Portrait
            </Button>
            <Button
              type="button"
              id={`orientation-landscape-btn-${idSuffix}`}
              size="medium"
              variant={draftSettings.orientation === 'landscape' ? 'primary' : 'default'}
              leadingVisual={RowsIcon}
              onClick={() => handleOrientationToggle('landscape')}
              aria-pressed={draftSettings.orientation === 'landscape'}
              title="Horizontal Landscape layout (wide spread)"
              className="w-full whitespace-nowrap"
            >
              Landscape
            </Button>
          </div>
        </div>
      </div>

      {/* Row 2: Book Mode & Page Margins */}
      <div
        ref={marginsRef}
        className="bg-white rounded-md border border-[#d0d7de] overflow-hidden"
      >
        <div
          onClick={() => {
            const nextBookMode = !draftSettings.bookMode;
            onSettingChange({
              bookMode: nextBookMode,
              pageNumberPosition: nextBookMode ? 'outer' : 'right',
            });
          }}
          className="min-h-[44px] px-2.5 sm:px-3 py-2 hover:bg-[#f6f8fa] flex items-center justify-between gap-2 cursor-pointer transition-colors select-none"
          title="Alternate inner/outer page margins & page numbers for book binding"
        >
          <div className="flex items-center gap-2 min-w-0">
            <BookIcon size={16} className="text-[#0969da] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#1f2328] leading-snug">Book Mode</div>
              <div className="text-[11px] text-[#656d76] leading-snug">Facing-page layout</div>
            </div>
          </div>
          <MaterialToggle
            id={`bookMode-${idSuffix}`}
            checked={!!draftSettings.bookMode}
            onChange={(checked) => {
              onSettingChange({
                bookMode: checked,
                pageNumberPosition: checked ? 'outer' : 'right',
              });
            }}
            ariaLabel="Book Mode"
          />
        </div>

        <div className="p-3 border-t border-[#d0d7de] space-y-2.5">
          <div
            onClick={handleToggleMargins}
            className="flex items-center justify-between cursor-pointer select-none group"
          >
            <div className="flex items-center gap-2 min-w-0 pr-2">
              <SpacingMediumIcon size={16} className="text-[#0969da] shrink-0" />
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#1f2328]">
                  Page Margins {draftSettings.bookMode ? '(Book)' : '(Standard)'}
                </span>
                <p className="text-[11px] text-[#656d76] leading-snug tabular-nums mt-0.5">
                  {draftSettings.bookMode
                    ? `Top ${draftSettings.pageMarginTop ?? 6} · Bottom ${draftSettings.pageMarginBottom ?? 6} · Inner ${draftSettings.pageMarginInner ?? 15} · Outer ${draftSettings.pageMarginOuter ?? 5} mm`
                    : `Top ${draftSettings.pageMarginTop ?? 6} · Bottom ${draftSettings.pageMarginBottom ?? 6} · Left ${draftSettings.pageMarginLeft ?? 5} · Right ${draftSettings.pageMarginRight ?? 5} mm`}
                </p>
              </div>
            </div>
            <div className="text-[#656d76] group-hover:text-[#1f2328] transition-colors shrink-0">
              {isMarginsOpen ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
            </div>
          </div>

          {isMarginsOpen && (
            <div className="grid grid-cols-1 xs:grid-cols-2 gap-2.5 pt-2.5 border-t border-[#d0d7de] animate-in fade-in duration-100">
              <div className="min-w-0 space-y-1">
                <label
                  htmlFor={`pageMarginTop-${idSuffix}`}
                  className="flex items-center gap-1 text-xs font-semibold text-[#1f2328]"
                >
                  <MoveToTopIcon size={13} className="text-[#656d76] shrink-0" />
                  <span>Top</span>
                </label>
                <select
                  id={`pageMarginTop-${idSuffix}`}
                  value={String(
                    draftSettings.pageMarginTop ??
                      draftSettings.pageMarginTopBottom ??
                      (draftSettings.pageMargin ? Math.round(draftSettings.pageMargin * 1.2) : 6),
                  )}
                  onChange={(e) => onSettingChange('pageMarginTop', parseInt(e.target.value, 10))}
                  className="w-full px-2 py-1 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
                >
                  {MARGIN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0 space-y-1">
                <label
                  htmlFor={`pageMarginBottom-${idSuffix}`}
                  className="flex items-center gap-1 text-xs font-semibold text-[#1f2328]"
                >
                  <MoveToBottomIcon size={13} className="text-[#656d76] shrink-0" />
                  <span>Bottom</span>
                </label>
                <select
                  id={`pageMarginBottom-${idSuffix}`}
                  value={String(
                    draftSettings.pageMarginBottom ??
                      draftSettings.pageMarginTopBottom ??
                      (draftSettings.pageMargin ? Math.round(draftSettings.pageMargin * 1.2) : 6),
                  )}
                  onChange={(e) =>
                    onSettingChange('pageMarginBottom', parseInt(e.target.value, 10))
                  }
                  className="w-full px-2 py-1 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
                >
                  {MARGIN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {draftSettings.bookMode ? (
                <>
                  <div className="min-w-0 space-y-1">
                    <label
                      htmlFor={`pageMarginInner-${idSuffix}`}
                      className="flex items-center gap-1 text-xs font-semibold text-[#1f2328]"
                    >
                      <MoveToStartIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>Inner (Binding)</span>
                    </label>
                    <select
                      id={`pageMarginInner-${idSuffix}`}
                      value={String(
                        draftSettings.pageMarginInner ??
                          draftSettings.pageMarginLeftRight ??
                          draftSettings.pageMargin ??
                          15,
                      )}
                      onChange={(e) =>
                        onSettingChange('pageMarginInner', parseInt(e.target.value, 10))
                      }
                      className="w-full px-2 py-1 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
                    >
                      {MARGIN_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.value === '15' ? '15 mm (Binding)' : opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <label
                      htmlFor={`pageMarginOuter-${idSuffix}`}
                      className="flex items-center gap-1 text-xs font-semibold text-[#1f2328]"
                    >
                      <MoveToEndIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>Outer Edge</span>
                    </label>
                    <select
                      id={`pageMarginOuter-${idSuffix}`}
                      value={String(
                        draftSettings.pageMarginOuter ??
                          draftSettings.pageMarginLeftRight ??
                          draftSettings.pageMargin ??
                          5,
                      )}
                      onChange={(e) =>
                        onSettingChange('pageMarginOuter', parseInt(e.target.value, 10))
                      }
                      className="w-full px-2 py-1 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
                    >
                      {MARGIN_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.value === '5' ? '5 mm (Standard)' : opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div className="min-w-0 space-y-1">
                    <label
                      htmlFor={`pageMarginLeft-${idSuffix}`}
                      className="flex items-center gap-1 text-xs font-semibold text-[#1f2328]"
                    >
                      <MoveToStartIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>Left</span>
                    </label>
                    <select
                      id={`pageMarginLeft-${idSuffix}`}
                      value={String(
                        draftSettings.pageMarginLeft ??
                          draftSettings.pageMarginLeftRight ??
                          draftSettings.pageMargin ??
                          5,
                      )}
                      onChange={(e) =>
                        onSettingChange('pageMarginLeft', parseInt(e.target.value, 10))
                      }
                      className="w-full px-2 py-1 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
                    >
                      {MARGIN_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.value === '5' ? '5 mm (Standard)' : opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <label
                      htmlFor={`pageMarginRight-${idSuffix}`}
                      className="flex items-center gap-1 text-xs font-semibold text-[#1f2328]"
                    >
                      <MoveToEndIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>Right</span>
                    </label>
                    <select
                      id={`pageMarginRight-${idSuffix}`}
                      value={String(
                        draftSettings.pageMarginRight ??
                          draftSettings.pageMarginLeftRight ??
                          draftSettings.pageMargin ??
                          5,
                      )}
                      onChange={(e) =>
                        onSettingChange('pageMarginRight', parseInt(e.target.value, 10))
                      }
                      className="w-full px-2 py-1 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
                    >
                      {MARGIN_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.value === '5' ? '5 mm (Standard)' : opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Table of Contents Sort Order & Grouping */}
      <div className="p-2.5 sm:p-3 bg-white rounded-md border border-[#d0d7de] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <label
            htmlFor={`indexSortOrder-${idSuffix}`}
            className="text-xs font-semibold text-[#1f2328] flex items-center gap-2 shrink-0"
          >
            <ListOrderedIcon size={16} className="text-[#0969da] shrink-0" />
            <span>ToC Sort Order</span>
          </label>
          <select
            id={`indexSortOrder-${idSuffix}`}
            value={draftSettings.indexSortOrder}
            onChange={(e) => onSettingChange('indexSortOrder', e.target.value)}
            className="w-40 max-w-full px-2 py-1 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
          >
            <option value="alphabetical">Alphabetical</option>
            <option value="original">As in File</option>
          </select>
        </div>

        {draftSettings.indexSortOrder === 'alphabetical' && (
          <div className="pt-2 border-t border-[#d0d7de] flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div
              onClick={() =>
                onSettingChange('tocAlphabeticalGrouping', !draftSettings.tocAlphabeticalGrouping)
              }
              className="flex items-center gap-1.5 min-w-0 cursor-pointer select-none"
            >
              <SortAscIcon size={15} className="text-[#0969da] shrink-0" />
              <span className="text-xs font-medium text-[#1f2328] whitespace-nowrap">
                A–Z Groups
              </span>
              <MaterialToggle
                id={`tocAlphabeticalGrouping-${idSuffix}`}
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
                className="flex items-center gap-1.5 min-w-0 shrink-0 cursor-pointer select-none"
              >
                <HorizontalRuleIcon size={15} className="text-[#0969da] shrink-0" />
                <span className="text-xs font-medium text-[#1f2328] whitespace-nowrap">
                  Dividers
                </span>
                <MaterialToggle
                  id={`tocGroupDividers-${idSuffix}`}
                  checked={draftSettings.tocGroupDividers ?? true}
                  onChange={(checked) => onSettingChange('tocGroupDividers', checked)}
                  ariaLabel="Show Letter Group Dividers"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Row 4: Page Numbers */}
      <div className="min-h-[44px] px-2.5 sm:px-3 py-2 bg-white rounded-md border border-[#d0d7de] flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 min-w-0">
        <label
          htmlFor={`pageNumberPosition-${idSuffix}`}
          className="text-xs font-semibold text-[#1f2328] flex items-center gap-2 shrink-0"
        >
          <HashIcon size={16} className="text-[#0969da] shrink-0" />
          <span>Page numbers</span>
        </label>
        <select
          id={`pageNumberPosition-${idSuffix}`}
          value={
            draftSettings.bookMode
              ? (draftSettings.pageNumberPosition ?? 'outer')
              : draftSettings.pageNumberPosition === 'outer' || !draftSettings.pageNumberPosition
                ? 'right'
                : draftSettings.pageNumberPosition
          }
          onChange={(e) => onSettingChange('pageNumberPosition', e.target.value as any)}
          className="w-36 sm:w-40 max-w-full px-2 py-1 text-xs border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
        >
          {draftSettings.bookMode && <option value="outer">Outer</option>}
          <option value="right">Right</option>
          <option value="left">Left</option>
          <option value="none">Hidden</option>
        </select>
      </div>

      {/* Row 5: Chords (own full-width white row) */}
      <div
        onClick={() => onSettingChange('showChords', !draftSettings.showChords)}
        className="min-h-[44px] px-2.5 sm:px-3 py-2 bg-white rounded-md border border-[#d0d7de] hover:bg-[#f6f8fa] flex items-center justify-between gap-2 cursor-pointer transition-colors select-none"
        title="Show chord diagrams & notation above lyrics"
      >
        <div className="flex items-center gap-2 min-w-0">
          <NoteIcon size={16} className="text-[#0969da] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1f2328] leading-snug">Chords</div>
            <div className="text-[11px] text-[#656d76] leading-snug">
              Notation & diagrams above lyrics
            </div>
          </div>
        </div>
        <MaterialToggle
          id={`showChords-${idSuffix}`}
          checked={draftSettings.showChords}
          onChange={(checked) => onSettingChange('showChords', checked)}
          ariaLabel="Display chords"
        />
      </div>

      {/* Row 5b: Key & Capo (own full-width white row) */}
      <div
        onClick={() => onSettingChange('showSongMeta', !(draftSettings.showSongMeta ?? true))}
        className="min-h-[44px] px-2.5 sm:px-3 py-2 bg-white rounded-md border border-[#d0d7de] hover:bg-[#f6f8fa] flex items-center justify-between gap-2 cursor-pointer transition-colors select-none"
        title="Show song key and capo in the heading"
      >
        <div className="flex items-center gap-2 min-w-0">
          <KeyIcon size={16} className="text-[#0969da] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1f2328] leading-snug">Key & Capo</div>
            <div className="text-[11px] text-[#656d76] leading-snug">
              Show song key and capo position
            </div>
          </div>
        </div>
        <MaterialToggle
          id={`showSongMeta-${idSuffix}`}
          checked={draftSettings.showSongMeta ?? true}
          onChange={(checked) => onSettingChange('showSongMeta', checked)}
          ariaLabel="Display key and capo"
        />
      </div>

      {/* Row 6: Guide lines (own full-width white row) */}
      <div
        onClick={() =>
          onSettingChange('showSectionLines', !(draftSettings.showSectionLines ?? true))
        }
        className="min-h-[44px] px-2.5 sm:px-3 py-2 bg-white rounded-md border border-[#d0d7de] hover:bg-[#f6f8fa] flex items-center justify-between gap-2 cursor-pointer transition-colors select-none"
        title="Vertical guide lines beside verses & chorus"
      >
        <div className="flex items-center gap-2 min-w-0">
          <QuoteIcon size={16} className="text-[#0969da] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1f2328] leading-snug">Guide lines</div>
            <div className="text-[11px] text-[#656d76] leading-snug">
              Vertical verse & chorus bars
            </div>
          </div>
        </div>
        <MaterialToggle
          id={`showSectionLines-${idSuffix}`}
          checked={draftSettings.showSectionLines ?? true}
          onChange={(checked) => onSettingChange('showSectionLines', checked)}
          ariaLabel="Section guide lines"
        />
      </div>

      {/* Collapsible Card: Smart Auto-scale & Layout Caps */}
      <div
        ref={smartFitRef}
        className="p-2.5 sm:p-3 bg-white rounded-md border border-[#d0d7de] space-y-2.5"
      >
        <div
          onClick={handleToggleSmartFit}
          className="flex items-center justify-between cursor-pointer select-none group"
        >
          <div className="flex items-center gap-2 min-w-0 pr-2">
            <SparkleIcon size={16} className="text-[#0969da] shrink-0" />
            <div className="min-w-0">
              <span className="text-xs font-semibold text-[#1f2328] block">Smart Auto-scale</span>
              <p className="text-[11px] text-[#656d76] leading-snug tabular-nums mt-0.5">
                {draftSettings.smartFit
                  ? `On · Max ${maxFontCap}px · ${maxLineHeightCap}× · ${sectionMarginCap}px`
                  : 'Off · Fixed typography sizes'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <MaterialToggle
              id={`smartFit-${idSuffix}`}
              checked={draftSettings.smartFit}
              onChange={(checked) => onSettingChange('smartFit', checked)}
              ariaLabel="Smart Auto-scale"
            />
            <div className="text-[#656d76] group-hover:text-[#1f2328] transition-colors">
              {isSmartFitOpen ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
            </div>
          </div>
        </div>

        {isSmartFitOpen && (
          <div className="pt-2.5 p-3 bg-[#f6f8fa] rounded-md border border-[#d0d7de] space-y-2 animate-in fade-in duration-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={`max-font-${idSuffix}`}
                className="flex items-center gap-1.5 text-xs font-medium text-[#1f2328] min-w-0 leading-snug"
              >
                <TypographyIcon size={14} className="text-[#656d76] shrink-0" />
                <span>Max Font Cap</span>
              </label>
              <Stepper
                id={`max-font-${idSuffix}`}
                value={maxFontCap}
                min={12}
                max={72}
                step={1}
                defaultValue={16}
                suffix="px"
                onChange={(val) => onSettingChange('maxFontSizePx', val)}
                ariaLabel="Max Font Size Cap"
              />
            </div>

            <div className="pt-2 border-t border-[#d0d7de] flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={`max-line-height-${idSuffix}`}
                className="flex items-center gap-1.5 text-xs font-medium text-[#1f2328] min-w-0 leading-snug"
              >
                <UnfoldIcon size={14} className="text-[#656d76] shrink-0" />
                <span>Max Line Height</span>
              </label>
              <Stepper
                id={`max-line-height-${idSuffix}`}
                value={maxLineHeightCap}
                min={1.1}
                max={2.5}
                step={0.1}
                defaultValue={1.6}
                suffix="×"
                onChange={(val) => onSettingChange('maxLineHeight', val)}
                ariaLabel="Maximum Line Height Multiplier"
              />
            </div>

            <div className="pt-2 border-t border-[#d0d7de] flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={`section-margin-cap-${idSuffix}`}
                className="flex items-center gap-1.5 text-xs font-medium text-[#1f2328] min-w-0 leading-snug"
              >
                <SpacingLargeIcon size={14} className="text-[#656d76] shrink-0" />
                <span>Section Margin Cap</span>
              </label>
              <Stepper
                id={`section-margin-cap-${idSuffix}`}
                value={sectionMarginCap}
                min={8}
                max={72}
                step={1}
                defaultValue={28}
                suffix="px"
                onChange={(val) => onSettingChange('sectionMarginCap', val)}
                ariaLabel="Section Margin Cap"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}, arePageLayoutPropsEqual);
