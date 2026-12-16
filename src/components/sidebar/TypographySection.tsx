import React, { useState, useRef } from 'react';
import { Button } from '@primer/react';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ItalicIcon,
  PaintbrushIcon,
} from '@primer/octicons-react';
import { PrintSettings } from '../../types';
import { DEFAULT_PRINT_SETTINGS } from '../../config/constants';
import { ColorDotInput } from './ColorDotInput';
import { Stepper } from './Stepper';
import { scrollSectionIntoView } from '../../utils/scrollHelper';

export interface TypographySectionProps {
  idSuffix: string;
  draftSettings: PrintSettings;
  hasTypoChanges: boolean;
  onSettingChange: (key: keyof PrintSettings, value: any) => void;
}

interface TypographyRowItemProps {
  id: string;
  label: string;
  colorTitle: string;
  color: string;
  defaultColor?: string;
  onColorChange: (color: string) => void;
  italic: boolean;
  italicTitle: string;
  italicAriaLabel: string;
  onItalicChange: (italic: boolean) => void;
  fontSize: number;
  fontSizeMin: number;
  fontSizeMax: number;
  fontSizeDefault: number;
  fontSizeAriaLabel: string;
  onFontSizeChange: (size: number) => void;
}

const TypographyRowItem = React.memo(function TypographyRowItem({
  id,
  label,
  colorTitle,
  color,
  defaultColor,
  onColorChange,
  italic,
  italicTitle,
  italicAriaLabel,
  onItalicChange,
  fontSize,
  fontSizeMin,
  fontSizeMax,
  fontSizeDefault,
  fontSizeAriaLabel,
  onFontSizeChange,
}: TypographyRowItemProps) {
  return (
    <div className="flex flex-wrap items-center justify-between p-2.5 bg-[#f6f8fa] rounded-md border border-[#d0d7de] gap-2">
      <ColorDotInput
        id={`color-${id}`}
        value={color}
        defaultColor={defaultColor}
        onChange={onColorChange}
        label={label}
        pickerTitle={label}
        title={colorTitle}
        size="sm"
        className="min-w-0"
      />
      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
        <Button
          type="button"
          size="small"
          variant={italic ? 'primary' : 'default'}
          leadingVisual={ItalicIcon}
          onClick={() => onItalicChange(!italic)}
          aria-pressed={italic}
          title={italicTitle}
          aria-label={italicAriaLabel}
          className="!min-w-[32px] !w-[32px] !h-[32px] p-0"
        />
        <Stepper
          id={`size-${id}`}
          value={fontSize}
          min={fontSizeMin}
          max={fontSizeMax}
          step={1}
          defaultValue={fontSizeDefault}
          suffix="px"
          onChange={onFontSizeChange}
          ariaLabel={fontSizeAriaLabel}
        />
      </div>
    </div>
  );
});

interface AccentColorCardProps {
  id: string;
  label: string;
  color: string;
  defaultColor?: string;
  title: string;
  onChange: (color: string) => void;
}

const AccentColorCard = React.memo(function AccentColorCard({
  id,
  label,
  color,
  defaultColor,
  title,
  onChange,
}: AccentColorCardProps) {
  return (
    <div className="p-2.5 bg-[#f6f8fa] rounded-md border border-[#d0d7de] flex items-center justify-between gap-2">
      <label
        htmlFor={id}
        className="text-xs font-semibold text-[#1f2328] cursor-pointer select-none leading-snug flex-1 py-0.5 min-w-0"
        title={title}
      >
        {label}
      </label>
      <ColorDotInput
        id={id}
        value={color}
        defaultColor={defaultColor}
        pickerTitle={label}
        onChange={onChange}
        title={title}
      />
    </div>
  );
});

const TYPO_KEYS: (keyof PrintSettings)[] = [
  'titleFontSize',
  'artistFontSize',
  'lyricsFontSize',
  'chordsFontSize',
  'titleColor',
  'artistColor',
  'lyricsColor',
  'chordsColor',
  'markerColor',
  'titleItalic',
  'artistItalic',
  'lyricsItalic',
  'chordsItalic',
  'sectionLineColor',
  'refrainLineColor',
  'sectionSeparatorColor',
  'tocFontSize',
  'tocColor',
  'tocItalic',
  'tocArtistColor',
  'tocPageColor',
];

function areTypographyPropsEqual(
  prev: TypographySectionProps,
  next: TypographySectionProps,
): boolean {
  if (prev.idSuffix !== next.idSuffix) return false;
  if (prev.hasTypoChanges !== next.hasTypoChanges) return false;
  if (prev.onSettingChange !== next.onSettingChange) return false;

  for (const key of TYPO_KEYS) {
    if (prev.draftSettings[key] !== next.draftSettings[key]) {
      return false;
    }
  }
  return true;
}

export const TypographySection = React.memo(function TypographySection({
  idSuffix,
  draftSettings,
  onSettingChange,
}: TypographySectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) scrollSectionIntoView(containerRef.current);
      return next;
    });
  };

  const showTocSection =
    draftSettings.showTableOfContents !== false &&
    draftSettings.showToc !== false &&
    draftSettings.showIndex !== false;

  return (
    <div
      ref={containerRef}
      className="p-2.5 sm:p-3 bg-white rounded-md border border-[#d0d7de] space-y-2.5"
    >
      <div
        onClick={handleToggle}
        className="flex items-center justify-between cursor-pointer select-none group"
      >
        <div className="flex items-center gap-2 min-w-0 pr-2">
          <PaintbrushIcon size={16} className="text-[#0969da] shrink-0" />
          <div className="min-w-0">
            <span className="text-xs font-semibold text-[#1f2328] block">Typography & Colors</span>
            <p className="text-[11px] text-[#656d76] leading-snug tabular-nums mt-0.5">
              Title {draftSettings.titleFontSize ?? 18}px · Lyrics{' '}
              {draftSettings.lyricsFontSize ?? 12}px · Chords{' '}
              {draftSettings.chordsFontSize ?? 11}px
            </p>
          </div>
        </div>
        <div className="text-[#656d76] group-hover:text-[#1f2328] transition-colors shrink-0">
          {isOpen ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
        </div>
      </div>

      {isOpen && (
        <div className="pt-2 border-t border-[#d0d7de] space-y-2 animate-in fade-in duration-100">
          <div className="space-y-2">
            <TypographyRowItem
              id={`title-${idSuffix}`}
              label="Song Title"
              colorTitle="Change Song Title color"
              color={draftSettings.titleColor || '#18181b'}
              defaultColor={DEFAULT_PRINT_SETTINGS.titleColor}
              onColorChange={(c) => onSettingChange('titleColor', c)}
              italic={draftSettings.titleItalic || false}
              italicTitle="Toggle italic style for Song Title"
              italicAriaLabel="Toggle Title italic"
              onItalicChange={(it) => onSettingChange('titleItalic', it)}
              fontSize={draftSettings.titleFontSize ?? 18}
              fontSizeMin={12}
              fontSizeMax={48}
              fontSizeDefault={18}
              fontSizeAriaLabel="Song Title Font Size"
              onFontSizeChange={(val) => onSettingChange('titleFontSize', val)}
            />

            <TypographyRowItem
              id={`artist-${idSuffix}`}
              label="Artist / Author"
              colorTitle="Change Author & Subtitle color"
              color={draftSettings.artistColor || '#52525b'}
              defaultColor={DEFAULT_PRINT_SETTINGS.artistColor}
              onColorChange={(c) => onSettingChange('artistColor', c)}
              italic={draftSettings.artistItalic || false}
              italicTitle="Toggle italic style for Author name"
              italicAriaLabel="Toggle Author italic"
              onItalicChange={(it) => onSettingChange('artistItalic', it)}
              fontSize={draftSettings.artistFontSize ?? 11}
              fontSizeMin={8}
              fontSizeMax={32}
              fontSizeDefault={11}
              fontSizeAriaLabel="Author Font Size"
              onFontSizeChange={(val) => onSettingChange('artistFontSize', val)}
            />

            <TypographyRowItem
              id={`lyrics-${idSuffix}`}
              label="Lyrics"
              colorTitle="Change Main Lyrics color"
              color={draftSettings.lyricsColor || '#18181b'}
              defaultColor={DEFAULT_PRINT_SETTINGS.lyricsColor}
              onColorChange={(c) => onSettingChange('lyricsColor', c)}
              italic={draftSettings.lyricsItalic || false}
              italicTitle="Toggle italic style for Lyrics"
              italicAriaLabel="Toggle Lyrics italic"
              onItalicChange={(it) => onSettingChange('lyricsItalic', it)}
              fontSize={draftSettings.lyricsFontSize ?? 12}
              fontSizeMin={8}
              fontSizeMax={36}
              fontSizeDefault={12}
              fontSizeAriaLabel="Lyrics Font Size"
              onFontSizeChange={(val) => onSettingChange('lyricsFontSize', val)}
            />

            <TypographyRowItem
              id={`chords-${idSuffix}`}
              label="Chords"
              colorTitle="Change Chords notation color"
              color={draftSettings.chordsColor || '#d97706'}
              defaultColor={DEFAULT_PRINT_SETTINGS.chordsColor}
              onColorChange={(c) => onSettingChange('chordsColor', c)}
              italic={draftSettings.chordsItalic || false}
              italicTitle="Toggle italic style for Chords"
              italicAriaLabel="Toggle Chords italic"
              onItalicChange={(it) => onSettingChange('chordsItalic', it)}
              fontSize={draftSettings.chordsFontSize ?? 11}
              fontSizeMin={8}
              fontSizeMax={36}
              fontSizeDefault={11}
              fontSizeAriaLabel="Chords Font Size"
              onFontSizeChange={(val) => onSettingChange('chordsFontSize', val)}
            />

            {showTocSection && (
              <div className="pt-2 border-t border-[#d0d7de] space-y-2">
                <TypographyRowItem
                  id={`toc-${idSuffix}`}
                  label="ToC Items"
                  colorTitle="Change Table of Contents item color"
                  color={draftSettings.tocColor || '#18181b'}
                  defaultColor={DEFAULT_PRINT_SETTINGS.tocColor}
                  onColorChange={(c) => onSettingChange('tocColor', c)}
                  italic={draftSettings.tocItalic || false}
                  italicTitle="Toggle italic style for Table of Contents items"
                  italicAriaLabel="Toggle ToC italic"
                  onItalicChange={(it) => onSettingChange('tocItalic', it)}
                  fontSize={draftSettings.tocFontSize ?? 11}
                  fontSizeMin={8}
                  fontSizeMax={24}
                  fontSizeDefault={11}
                  fontSizeAriaLabel="Table of Contents Font Size"
                  onFontSizeChange={(val) => onSettingChange('tocFontSize', val)}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <AccentColorCard
                    id={`tocArtistColor-${idSuffix}`}
                    label="ToC Authors"
                    color={draftSettings.tocArtistColor || '#52525b'}
                    defaultColor={DEFAULT_PRINT_SETTINGS.tocArtistColor}
                    title="Author/artist name color in Table of Contents"
                    onChange={(c) => onSettingChange('tocArtistColor', c)}
                  />
                  <AccentColorCard
                    id={`tocPageColor-${idSuffix}`}
                    label="ToC Page Nums"
                    color={draftSettings.tocPageColor || '#71717a'}
                    defaultColor={DEFAULT_PRINT_SETTINGS.tocPageColor}
                    title="Page number and subtext color in Table of Contents"
                    onChange={(c) => onSettingChange('tocPageColor', c)}
                  />
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-[#d0d7de]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <AccentColorCard
                  id={`markerColor-${idSuffix}`}
                  label="Markers"
                  color={draftSettings.markerColor}
                  defaultColor={DEFAULT_PRINT_SETTINGS.markerColor}
                  title="Section markers (Verse 1, Chorus...)"
                  onChange={(c) => onSettingChange('markerColor', c)}
                />

                <AccentColorCard
                  id={`sectionLineColor-${idSuffix}`}
                  label="Verse Line"
                  color={draftSettings.sectionLineColor || '#71717a'}
                  defaultColor={DEFAULT_PRINT_SETTINGS.sectionLineColor}
                  title="Vertical line along verses"
                  onChange={(c) => onSettingChange('sectionLineColor', c)}
                />

                <AccentColorCard
                  id={`refrainLineColor-${idSuffix}`}
                  label="Refrain Line"
                  color={draftSettings.refrainLineColor || '#18181b'}
                  defaultColor={DEFAULT_PRINT_SETTINGS.refrainLineColor}
                  title="Vertical line along refrains / chorus"
                  onChange={(c) => onSettingChange('refrainLineColor', c)}
                />

                <AccentColorCard
                  id={`sectionSeparatorColor-${idSuffix}`}
                  label="Separator"
                  color={draftSettings.sectionSeparatorColor || '#e4e4e7'}
                  defaultColor={DEFAULT_PRINT_SETTINGS.sectionSeparatorColor}
                  title="Horizontal line between sections"
                  onChange={(c) => onSettingChange('sectionSeparatorColor', c)}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}, areTypographyPropsEqual);
