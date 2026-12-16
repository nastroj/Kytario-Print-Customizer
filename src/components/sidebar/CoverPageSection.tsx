import React, { useState, useRef } from 'react';
import { Button, Spinner } from '@primer/react';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  UploadIcon,
  TrashIcon,
  SparkleIcon,
  FileIcon,
  FileBadgeIcon,
  TypographyIcon,
  LinkIcon,
  CommentIcon,
  DeviceMobileIcon,
  HorizontalRuleIcon,
  ImageIcon,
  PinIcon,
} from '@primer/octicons-react';
import { PrintSettings } from '../../types';
import { resizeAndCompressImage } from '../../utils/imageResize';
import { MaterialToggle } from './MaterialToggle';
import { LocalizedInput, LocalizedTextarea } from './LocalizedInput';
import { scrollSectionIntoView } from '../../utils/scrollHelper';

export const DEFAULT_FOOTER_TEXT = '';

export interface CoverPageSectionProps {
  idSuffix: string;
  draftSettings: PrintSettings;
  hasCoverChanges: boolean;
  onSettingChange: (key: keyof PrintSettings, value: any) => void;
}

const COVER_KEYS: (keyof PrintSettings)[] = [
  'showFrontCover',
  'frontCoverType',
  'frontCoverTitle',
  'frontCoverSubtitle',
  'frontCoverDedication',
  'frontCoverShowDedication',
  'frontCoverUrl',
  'frontCoverQrUrl',
  'frontCoverShowQr',
  'frontCoverCustomImage',
  'frontCoverImagePosition',
  'frontCoverAlignment',
  'frontCoverShowFooter',
  'frontCoverFooterText',
  'showBackCover',
  'backCoverType',
  'backCoverTitle',
  'backCoverSubtitle',
  'backCoverDedication',
  'backCoverShowDedication',
  'backCoverUrl',
  'backCoverQrUrl',
  'backCoverShowQr',
  'backCoverCustomImage',
  'backCoverImagePosition',
  'backCoverAlignment',
  'backCoverShowFooter',
  'backCoverFooterText',
];

function areCoverPropsEqual(prev: CoverPageSectionProps, next: CoverPageSectionProps): boolean {
  if (prev.idSuffix !== next.idSuffix) return false;
  if (prev.hasCoverChanges !== next.hasCoverChanges) return false;
  if (prev.onSettingChange !== next.onSettingChange) return false;

  for (const key of COVER_KEYS) {
    if (prev.draftSettings[key] !== next.draftSettings[key]) {
      return false;
    }
  }
  return true;
}

export const CoverPageSection = React.memo(function CoverPageSection({
  idSuffix,
  draftSettings,
  onSettingChange,
}: CoverPageSectionProps) {
  const [isProcessingFrontImage, setIsProcessingFrontImage] = useState(false);
  const [isProcessingBackImage, setIsProcessingBackImage] = useState(false);
  const [isFrontCoverOpen, setIsFrontCoverOpen] = useState(false);
  const [isBackCoverOpen, setIsBackCoverOpen] = useState(false);
  const frontCoverRef = useRef<HTMLDivElement>(null);
  const backCoverRef = useRef<HTMLDivElement>(null);

  const handleToggleFrontCover = () => {
    setIsFrontCoverOpen((prev) => {
      const next = !prev;
      if (next) scrollSectionIntoView(frontCoverRef.current);
      return next;
    });
  };

  const handleToggleBackCover = () => {
    setIsBackCoverOpen((prev) => {
      const next = !prev;
      if (next) scrollSectionIntoView(backCoverRef.current);
      return next;
    });
  };

  const handleFrontImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsProcessingFrontImage(true);
      const compressedDataUrl = await resizeAndCompressImage(file, 1200, 0.85);
      onSettingChange('frontCoverCustomImage', compressedDataUrl);
    } catch (err) {
      console.error('Failed to resize front cover image:', err);
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onSettingChange('frontCoverCustomImage', reader.result);
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsProcessingFrontImage(false);
    }
  };

  const handleBackImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsProcessingBackImage(true);
      const compressedDataUrl = await resizeAndCompressImage(file, 1200, 0.85);
      onSettingChange('backCoverCustomImage', compressedDataUrl);
    } catch (err) {
      console.error('Failed to resize back cover image:', err);
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onSettingChange('backCoverCustomImage', reader.result);
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsProcessingBackImage(false);
    }
  };

  return (
    <div className="space-y-2.5">
      {/* FRONT COVER */}
      <div
        ref={frontCoverRef}
        className="p-2.5 sm:p-3 bg-white rounded-md border border-[#d0d7de] transition-all"
      >
        <div
          onClick={handleToggleFrontCover}
          className="flex items-center justify-between select-none cursor-pointer group"
        >
          <div className="min-w-0 pr-2 flex items-center gap-2 flex-wrap">
            <FileBadgeIcon size={16} className="text-[#0969da] shrink-0" />
            <span
              id={`showFrontCover-label-${idSuffix}`}
              className="text-xs font-semibold text-[#1f2328]"
            >
              Front Cover
            </span>
            <span
              className={`text-[11px] font-medium ${
                draftSettings.showFrontCover === false
                  ? 'text-[#8c959f]'
                  : draftSettings.frontCoverType === 'custom'
                    ? 'text-[#0969da] font-semibold'
                    : 'text-[#656d76]'
              }`}
            >
              ·{' '}
              {draftSettings.showFrontCover === false
                ? 'Hidden'
                : draftSettings.frontCoverType === 'custom'
                  ? 'Custom'
                  : 'Auto (Kytario)'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <MaterialToggle
              id={`showFrontCover-toggle-${idSuffix}`}
              checked={draftSettings.showFrontCover !== false}
              onChange={(checked) => onSettingChange('showFrontCover', checked)}
              ariaLabel="Enable front cover page"
            />
            <div className="text-[#656d76] group-hover:text-[#1f2328] transition-colors">
              {isFrontCoverOpen ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
            </div>
          </div>
        </div>

        {isFrontCoverOpen && (
          <div className="space-y-2.5 pt-2.5 mt-2.5 border-t border-[#d0d7de]/70 animate-in fade-in duration-150">
            <div className="grid grid-cols-1 xs:grid-cols-2 gap-1.5">
              <Button
                type="button"
                size="small"
                variant={(draftSettings.frontCoverType || 'auto') === 'auto' ? 'primary' : 'default'}
                leadingVisual={() => <SparkleIcon size={14} />}
                onClick={() => onSettingChange('frontCoverType', 'auto')}
                className="w-full"
              >
                Auto (Kytario)
              </Button>
              <Button
                type="button"
                size="small"
                variant={draftSettings.frontCoverType === 'custom' ? 'primary' : 'default'}
                leadingVisual={() => <FileIcon size={14} />}
                onClick={() => onSettingChange('frontCoverType', 'custom')}
                className="w-full"
              >
                Custom Page
              </Button>
            </div>

            {(draftSettings.frontCoverType || 'auto') === 'auto' ? (
              <p className="p-2.5 bg-[#ddf4ff] rounded-md border border-[#54aeff]/40 text-[11px] text-[#0969da] leading-snug">
                Auto-renders songbook title, short link, centered QR code, and German chord guide.
              </p>
            ) : (
              <div className="space-y-2.5 p-3 bg-[#f6f8fa] rounded-md border border-[#d0d7de]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328] mb-1">
                      <TypographyIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>Cover Title</span>
                    </label>
                    <LocalizedInput
                      id={`frontCoverTitle-${idSuffix}`}
                      value={draftSettings.frontCoverTitle ?? ''}
                      onChange={(val) => onSettingChange('frontCoverTitle', val)}
                      placeholder="Defaults to songbook title"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1f2328] mb-1">Subtitle / Author / Date</label>
                    <LocalizedInput
                      id={`frontCoverSubtitle-${idSuffix}`}
                      value={draftSettings.frontCoverSubtitle ?? ''}
                      onChange={(val) => onSettingChange('frontCoverSubtitle', val)}
                      placeholder="e.g. Summer Camp 2026"
                    />
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328] mb-1">
                    <LinkIcon size={13} className="text-[#656d76] shrink-0" />
                    <span>Display Link / Web Address</span>
                  </label>
                  <LocalizedInput
                    id={`frontCoverUrl-${idSuffix}`}
                    value={draftSettings.frontCoverUrl ?? ''}
                    onChange={(val) => onSettingChange('frontCoverUrl', val)}
                    placeholder="e.g. kytario.com/your-songbook"
                  />
                </div>

                <div className="space-y-1.5">
                  <div
                    onClick={() =>
                      onSettingChange(
                        'frontCoverShowDedication',
                        draftSettings.frontCoverShowDedication === false ? true : false,
                      )
                    }
                    className="flex items-center justify-between cursor-pointer select-none"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-medium text-[#1f2328]">
                      <CommentIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>Dedication / Note Text</span>
                    </span>
                    <MaterialToggle
                      checked={draftSettings.frontCoverShowDedication !== false}
                      onChange={(checked) => onSettingChange('frontCoverShowDedication', checked)}
                      ariaLabel="Dedication / Note Text"
                    />
                  </div>
                  {draftSettings.frontCoverShowDedication !== false && (
                    <LocalizedTextarea
                      id={`frontCoverDedication-${idSuffix}`}
                      rows={2}
                      value={draftSettings.frontCoverDedication ?? ''}
                      onChange={(val) => onSettingChange('frontCoverDedication', val)}
                      placeholder="e.g. Dedicated to all campfire musicians and friends."
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#d0d7de]">
                  <div
                    onClick={() =>
                      onSettingChange(
                        'frontCoverShowQr',
                        draftSettings.frontCoverShowQr === false ? true : false,
                      )
                    }
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#d0d7de] bg-white cursor-pointer select-none hover:bg-[#f6f8fa] transition-colors min-h-[40px]"
                  >
                    <span className="flex items-center gap-1.5 text-xs text-[#1f2328] font-medium min-w-0 leading-snug">
                      <DeviceMobileIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>QR Code</span>
                    </span>
                    <MaterialToggle
                      id={`frontCoverShowQr-${idSuffix}`}
                      checked={draftSettings.frontCoverShowQr !== false}
                      onChange={(checked) => onSettingChange('frontCoverShowQr', checked)}
                      ariaLabel="Include QR Code"
                    />
                  </div>

                  <div
                    onClick={() =>
                      onSettingChange('frontCoverShowFooter', !draftSettings.frontCoverShowFooter)
                    }
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#d0d7de] bg-white cursor-pointer select-none hover:bg-[#f6f8fa] transition-colors min-h-[40px]"
                  >
                    <span className="flex items-center gap-1.5 text-xs text-[#1f2328] font-medium min-w-0 leading-snug">
                      <HorizontalRuleIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>Footer</span>
                    </span>
                    <MaterialToggle
                      id={`frontCoverShowFooter-${idSuffix}`}
                      checked={Boolean(draftSettings.frontCoverShowFooter)}
                      onChange={(checked) => onSettingChange('frontCoverShowFooter', checked)}
                      ariaLabel="Footer Attribution"
                    />
                  </div>
                </div>

                {Boolean(draftSettings.frontCoverShowFooter) && (
                  <LocalizedTextarea
                    id={`frontCoverFooterText-${idSuffix}`}
                    rows={2}
                    value={draftSettings.frontCoverFooterText ?? ''}
                    placeholder="Custom footer attribution note..."
                    onChange={(val) => onSettingChange('frontCoverFooterText', val)}
                    title="Edit footer attribution message"
                  />
                )}

                <div className="pt-2 border-t border-[#d0d7de] space-y-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328]">
                    <ImageIcon size={13} className="text-[#656d76] shrink-0" />
                    <span>Cover Image / Artwork</span>
                  </span>
                  {draftSettings.frontCoverCustomImage ? (
                    <div className="flex items-center gap-2 p-2 bg-white rounded-md border border-[#d0d7de]">
                      <img
                        src={draftSettings.frontCoverCustomImage}
                        alt="Cover Preview"
                        className="w-9 h-9 object-contain rounded bg-[#f6f8fa]"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-[#1f2328] truncate">
                          Custom Image Attached
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="invisible"
                        size="small"
                        leadingVisual={() => <TrashIcon size={14} />}
                        onClick={() => onSettingChange('frontCoverCustomImage', undefined)}
                        title="Remove custom image"
                        aria-label="Remove custom front cover image"
                      />
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 p-2.5 bg-white rounded-md border border-dashed border-[#d0d7de] hover:border-[#0969da] cursor-pointer transition-colors text-center">
                      {isProcessingFrontImage ? (
                        <Spinner size="small" />
                      ) : (
                        <UploadIcon size={16} className="text-[#0969da]" />
                      )}
                      <span className="text-xs text-[#1f2328] font-medium">
                        {isProcessingFrontImage
                          ? 'Resizing & optimizing...'
                          : 'Upload cover photo or logo'}
                      </span>
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/webp"
                        className="hidden"
                        disabled={isProcessingFrontImage}
                        onChange={handleFrontImageUpload}
                      />
                    </label>
                  )}

                  {draftSettings.frontCoverCustomImage && (
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328] mb-1">
                        <PinIcon size={13} className="text-[#656d76] shrink-0" />
                        <span>Placement</span>
                      </label>
                      <select
                        className="w-full text-xs border border-[#d0d7de] rounded-md px-2.5 py-1.5 bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none focus:ring-1 focus:ring-[#0969da]"
                        value={draftSettings.frontCoverImagePosition || 'replace-qr'}
                        onChange={(e) =>
                          onSettingChange('frontCoverImagePosition', e.target.value)
                        }
                      >
                        <option value="replace-qr">Replace QR code with image</option>
                        <option value="above-title">Above Title (Header Logo)</option>
                        <option value="below-qr">Below QR code</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* BACK COVER */}
      <div
        ref={backCoverRef}
        className="p-2.5 sm:p-3 bg-white rounded-md border border-[#d0d7de] transition-all"
      >
        <div
          onClick={handleToggleBackCover}
          className="flex items-center justify-between select-none cursor-pointer group"
        >
          <div className="min-w-0 pr-2 flex items-center gap-2 flex-wrap">
            <FileIcon size={16} className="text-[#0969da] shrink-0" />
            <span
              id={`showBackCover-label-${idSuffix}`}
              className="text-xs font-semibold text-[#1f2328]"
            >
              Back Cover
            </span>
            <span
              className={`text-[11px] font-medium ${
                draftSettings.showBackCover === false
                  ? 'text-[#8c959f]'
                  : draftSettings.backCoverType === 'custom'
                    ? 'text-[#0969da] font-semibold'
                    : 'text-[#656d76]'
              }`}
            >
              ·{' '}
              {draftSettings.showBackCover === false
                ? 'Hidden'
                : draftSettings.backCoverType === 'custom'
                  ? 'Custom'
                  : 'Auto (Standard)'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <MaterialToggle
              id={`showBackCover-toggle-${idSuffix}`}
              checked={draftSettings.showBackCover !== false}
              onChange={(checked) => onSettingChange('showBackCover', checked)}
              ariaLabel="Enable back cover page"
            />
            <div className="text-[#656d76] group-hover:text-[#1f2328] transition-colors">
              {isBackCoverOpen ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
            </div>
          </div>
        </div>

        {isBackCoverOpen && (
          <div className="space-y-2.5 pt-2.5 mt-2.5 border-t border-[#d0d7de]/70 animate-in fade-in duration-150">
            <div className="grid grid-cols-1 xs:grid-cols-2 gap-1.5">
              <Button
                type="button"
                size="small"
                variant={(draftSettings.backCoverType || 'auto') === 'auto' ? 'primary' : 'default'}
                leadingVisual={() => <SparkleIcon size={14} />}
                onClick={() => onSettingChange('backCoverType', 'auto')}
                className="w-full"
              >
                Auto (Standard)
              </Button>
              <Button
                type="button"
                size="small"
                variant={draftSettings.backCoverType === 'custom' ? 'primary' : 'default'}
                leadingVisual={() => <FileIcon size={14} />}
                onClick={() => onSettingChange('backCoverType', 'custom')}
                className="w-full"
              >
                Custom Page
              </Button>
            </div>

            {(draftSettings.backCoverType || 'auto') === 'auto' ? (
              <p className="p-2.5 bg-[#ddf4ff] rounded-md border border-[#54aeff]/40 text-[11px] text-[#0969da] leading-snug">
                Renders default back cover with QR code, German notation guide, and attributions.
              </p>
            ) : (
              <div className="space-y-2.5 p-3 bg-[#f6f8fa] rounded-md border border-[#d0d7de]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328] mb-1">
                      <TypographyIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>Back Cover Title</span>
                    </label>
                    <LocalizedInput
                      id={`backCoverTitle-${idSuffix}`}
                      value={draftSettings.backCoverTitle ?? ''}
                      onChange={(val) => onSettingChange('backCoverTitle', val)}
                      placeholder="Defaults to songbook title"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1f2328] mb-1">Subtitle / Author</label>
                    <LocalizedInput
                      id={`backCoverSubtitle-${idSuffix}`}
                      value={draftSettings.backCoverSubtitle ?? ''}
                      onChange={(val) => onSettingChange('backCoverSubtitle', val)}
                      placeholder="e.g. Epilogue • Notes"
                    />
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328] mb-1">
                    <LinkIcon size={13} className="text-[#656d76] shrink-0" />
                    <span>Display Link / Web Address</span>
                  </label>
                  <LocalizedInput
                    id={`backCoverUrl-${idSuffix}`}
                    value={draftSettings.backCoverUrl ?? ''}
                    onChange={(val) => onSettingChange('backCoverUrl', val)}
                    placeholder="e.g. kytario.com"
                  />
                </div>

                <div className="space-y-1.5">
                  <div
                    onClick={() =>
                      onSettingChange(
                        'backCoverShowDedication',
                        draftSettings.backCoverShowDedication === false ? true : false,
                      )
                    }
                    className="flex items-center justify-between cursor-pointer select-none"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-medium text-[#1f2328]">
                      <CommentIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>Dedication / Note Text</span>
                    </span>
                    <MaterialToggle
                      checked={draftSettings.backCoverShowDedication !== false}
                      onChange={(checked) => onSettingChange('backCoverShowDedication', checked)}
                      ariaLabel="Dedication / Note Text"
                    />
                  </div>
                  {draftSettings.backCoverShowDedication !== false && (
                    <LocalizedTextarea
                      id={`backCoverDedication-${idSuffix}`}
                      rows={2}
                      value={draftSettings.backCoverDedication ?? ''}
                      onChange={(val) => onSettingChange('backCoverDedication', val)}
                      placeholder="e.g. Keep on playing!"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#d0d7de]">
                  <div
                    onClick={() =>
                      onSettingChange(
                        'backCoverShowQr',
                        draftSettings.backCoverShowQr === false ? true : false,
                      )
                    }
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#d0d7de] bg-white cursor-pointer select-none hover:bg-[#f6f8fa] transition-colors min-h-[40px]"
                  >
                    <span className="flex items-center gap-1.5 text-xs text-[#1f2328] font-medium min-w-0 leading-snug">
                      <DeviceMobileIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>QR Code</span>
                    </span>
                    <MaterialToggle
                      id={`backCoverShowQr-${idSuffix}`}
                      checked={draftSettings.backCoverShowQr !== false}
                      onChange={(checked) => onSettingChange('backCoverShowQr', checked)}
                      ariaLabel="Include QR Code"
                    />
                  </div>

                  <div
                    onClick={() =>
                      onSettingChange('backCoverShowFooter', !draftSettings.backCoverShowFooter)
                    }
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#d0d7de] bg-white cursor-pointer select-none hover:bg-[#f6f8fa] transition-colors min-h-[40px]"
                  >
                    <span className="flex items-center gap-1.5 text-xs text-[#1f2328] font-medium min-w-0 leading-snug">
                      <HorizontalRuleIcon size={13} className="text-[#656d76] shrink-0" />
                      <span>Footer</span>
                    </span>
                    <MaterialToggle
                      id={`backCoverShowFooter-${idSuffix}`}
                      checked={Boolean(draftSettings.backCoverShowFooter)}
                      onChange={(checked) => onSettingChange('backCoverShowFooter', checked)}
                      ariaLabel="Footer Attribution"
                    />
                  </div>
                </div>

                {Boolean(draftSettings.backCoverShowFooter) && (
                  <LocalizedTextarea
                    id={`backCoverFooterText-${idSuffix}`}
                    rows={2}
                    value={draftSettings.backCoverFooterText ?? ''}
                    placeholder="Custom footer attribution note..."
                    onChange={(val) => onSettingChange('backCoverFooterText', val)}
                  />
                )}

                <div className="pt-2 border-t border-[#d0d7de] space-y-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328]">
                    <ImageIcon size={13} className="text-[#656d76] shrink-0" />
                    <span>Back Cover Artwork</span>
                  </span>
                  {draftSettings.backCoverCustomImage ? (
                    <div className="flex items-center gap-2 p-2 bg-white rounded-md border border-[#d0d7de]">
                      <img
                        src={draftSettings.backCoverCustomImage}
                        alt="Back Cover Preview"
                        className="w-9 h-9 object-contain rounded bg-[#f6f8fa]"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-[#1f2328] truncate">
                          Custom Image Attached
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="invisible"
                        size="small"
                        leadingVisual={() => <TrashIcon size={14} />}
                        onClick={() => onSettingChange('backCoverCustomImage', undefined)}
                        title="Remove custom image"
                        aria-label="Remove custom back cover image"
                      />
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 p-2.5 bg-white rounded-md border border-dashed border-[#d0d7de] hover:border-[#0969da] cursor-pointer transition-colors text-center">
                      {isProcessingBackImage ? (
                        <Spinner size="small" />
                      ) : (
                        <UploadIcon size={16} className="text-[#0969da]" />
                      )}
                      <span className="text-xs text-[#1f2328] font-medium">
                        {isProcessingBackImage
                          ? 'Resizing & optimizing...'
                          : 'Upload back cover image or logo'}
                      </span>
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/webp"
                        className="hidden"
                        disabled={isProcessingBackImage}
                        onChange={handleBackImageUpload}
                      />
                    </label>
                  )}

                  {draftSettings.backCoverCustomImage && (
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328] mb-1">
                        <PinIcon size={13} className="text-[#656d76] shrink-0" />
                        <span>Placement</span>
                      </label>
                      <select
                        className="w-full text-xs border border-[#d0d7de] rounded-md px-2.5 py-1.5 bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none focus:ring-1 focus:ring-[#0969da]"
                        value={draftSettings.backCoverImagePosition || 'replace-qr'}
                        onChange={(e) =>
                          onSettingChange('backCoverImagePosition', e.target.value)
                        }
                      >
                        <option value="replace-qr">Replace QR code with image</option>
                        <option value="above-title">Above Title (Header Logo)</option>
                        <option value="below-qr">Below QR code</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}, areCoverPropsEqual);
