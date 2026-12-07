import React, { useState, useEffect, useMemo, useCallback, memo } from 'react';
import { PrintSettings } from '../types';
import { APP_CONFIG } from '../config';
import { PWAInstallButton } from './PWAInstallButton';
import {
  Settings2,
  FileDown,
  FolderOpen,
  Loader2,
  RefreshCw,
  Save,
  RotateCcw,
  Eye,
} from 'lucide-react';
import { ChangedSettingItem, getChangedSettingsList } from './UnappliedSettingsBanner';
import { PageLayoutSection } from './sidebar/PageLayoutSection';
import { CoverPageSection } from './sidebar/CoverPageSection';
import { TypographySection } from './sidebar/TypographySection';
import { UnifiedBottomSheet } from './UnifiedBottomSheet';

interface SidebarProps {
  settings: PrintSettings;
  draftSettings?: PrintSettings;
  onDraftSettingsChange?: (
    settings: PrintSettings | ((prev: PrintSettings) => PrintSettings),
  ) => void;
  onDiscardSettings?: () => void;
  hasUnappliedChanges?: boolean;
  changes?: ChangedSettingItem[];
  onApplySettings: (settings: PrintSettings) => void;
  onSaveSettings?: () => void;
  onResetToDefaults?: () => void;
  onResetSongbook?: () => void;
  onFileUpload?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDownloadPdf?: () => void;
  isDownloadingPdf?: boolean;
  isPdfReady?: boolean;
  hasCachedPdf?: boolean;
  onInspectCachedPdf?: () => void;
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
  isUpdatingLayout?: boolean;
  isLoadingJson?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: (collapsed: boolean) => void;
}

export const Sidebar = memo(function Sidebar({
  settings,
  draftSettings: externalDraftSettings,
  onDraftSettingsChange,
  onDiscardSettings,
  hasUnappliedChanges: externalHasUnappliedChanges,
  changes: externalChanges,
  onApplySettings,
  onSaveSettings,
  onResetToDefaults,
  onResetSongbook,
  onDownloadPdf,
  isDownloadingPdf = false,
  isPdfReady = false,
  hasCachedPdf = false,
  onInspectCachedPdf,
  isMobileOpen = false,
  onMobileClose,
  isUpdatingLayout = false,
  isLoadingJson = false,
}: SidebarProps) {
  const [internalDraftSettings, setInternalDraftSettings] = useState<PrintSettings>(settings);

  useEffect(() => {
    setInternalDraftSettings(settings);
  }, [settings]);

  const draftSettings = externalDraftSettings ?? internalDraftSettings;

  const changes = useMemo(() => {
    return externalChanges ?? getChangedSettingsList(draftSettings, settings);
  }, [externalChanges, draftSettings, settings]);

  const hasChanges =
    externalHasUnappliedChanges !== undefined ? externalHasUnappliedChanges : changes.length > 0;

  const hasLayoutChanges = useMemo(
    () => changes.some((c) => c.section === 'layout'),
    [changes],
  );
  const hasCoverChanges = useMemo(
    () => changes.some((c) => c.section === 'cover'),
    [changes],
  );
  const hasTypographyChanges = useMemo(
    () => changes.some((c) => c.section === 'typography'),
    [changes],
  );

  const updateDraft = useCallback(
    (updater: (prev: PrintSettings) => PrintSettings) => {
      if (onDraftSettingsChange) {
        (onDraftSettingsChange as (fn: (prev: PrintSettings) => PrintSettings) => void)(
          (prev: PrintSettings) => updater(prev),
        );
      } else {
        setInternalDraftSettings(updater);
      }
    },
    [onDraftSettingsChange],
  );

  const handleSettingChange = useCallback(
    (keyOrPartial: keyof PrintSettings | Partial<PrintSettings>, value?: unknown) => {
      updateDraft((prev) => {
        if (typeof keyOrPartial === 'object' && keyOrPartial !== null) {
          return {
            ...prev,
            ...keyOrPartial,
          };
        }
        return {
          ...prev,
          [keyOrPartial as keyof PrintSettings]: value,
        };
      });
    },
    [updateDraft],
  );

  const handleApplyChanges = useCallback(() => {
    onApplySettings(draftSettings);
    if (onMobileClose) {
      setTimeout(() => {
        onMobileClose();
      }, 0);
    }
  }, [onApplySettings, draftSettings, onMobileClose]);

  const handleDiscardChanges = useCallback(() => {
    if (onDiscardSettings) {
      onDiscardSettings();
    } else {
      setInternalDraftSettings(settings);
    }
  }, [onDiscardSettings, settings]);

  const handleClose = useCallback(() => {
    onMobileClose?.();
  }, [onMobileClose]);

  const pendingBanner = hasChanges ? (
    <div className="px-4 sm:px-6 py-2.5 bg-amber-100/75 border-b border-amber-300/60 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
      <span className="text-xs font-semibold text-amber-950 tabular-nums">
        {changes.length} {changes.length === 1 ? 'change' : 'changes'} pending
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleDiscardChanges}
          className="h-9 px-3 bg-[#FAF8F5] hover:bg-stone-100 text-stone-700 border border-stone-300/80 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          title="Discard changes and revert to current preview"
        >
          Discard
        </button>
        <button
          type="button"
          id="sidebar-apply-btn-bottom-sheet"
          onClick={handleApplyChanges}
          disabled={isUpdatingLayout}
          className="h-9 px-3.5 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white rounded-xl text-xs font-semibold shadow-2xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          title="Apply changes to update songbook layout"
        >
          {isUpdatingLayout ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Updating...</span>
            </>
          ) : (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Apply Changes</span>
            </>
          )}
        </button>
      </div>
    </div>
  ) : null;

  const footerContent = (
    <div className="space-y-2 w-full">
      <PWAInstallButton />

      {/* Primary Actions */}
      <div className="flex items-center gap-2">
        {onResetSongbook && (
          <button
            type="button"
            id="sidebar-switch-songbook-btn-bottom-sheet"
            onClick={onResetSongbook}
            disabled={isLoadingJson}
            className="flex-1 min-h-[44px] px-3 bg-[#EAE4D9] hover:bg-[#DFD7C8] active:bg-[#D5CCB9] text-stone-800 rounded-2xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
            title="Import a different songbook"
          >
            {isLoadingJson ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FolderOpen className="w-4 h-4 text-stone-600 shrink-0" />
            )}
            <span>Import</span>
          </button>
        )}

        <button
          type="button"
          id="sidebar-pdf-download-btn-bottom-sheet"
          onClick={() => onDownloadPdf?.()}
          disabled={isDownloadingPdf}
          className={`flex-[1.5] min-h-[44px] px-4 rounded-2xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-2xs ${
            isPdfReady
              ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
              : 'bg-[#1C1917] hover:bg-stone-800 active:bg-stone-950 text-[#FAF8F5]'
          }`}
          title={isPdfReady ? 'PDF generated! Click to save' : 'Export and download as PDF'}
        >
          {isDownloadingPdf ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Building PDF...</span>
            </>
          ) : (
            <>
              <FileDown className="w-4 h-4 shrink-0" />
              <span>{isPdfReady ? 'Save PDF' : 'Export PDF'}</span>
            </>
          )}
        </button>

        {hasCachedPdf && onInspectCachedPdf && !isDownloadingPdf && (
          <button
            type="button"
            id="sidebar-inspect-cached-pdf-btn-bottom-sheet"
            onClick={() => {
              onInspectCachedPdf();
              handleClose();
            }}
            className="w-11 min-h-[44px] bg-[#EAE4D9] hover:bg-[#DFD7C8] text-stone-700 rounded-2xl transition-colors flex items-center justify-center cursor-pointer shrink-0"
            title="Verify cached PDF version and settings"
            aria-label="Verify cached PDF version and settings"
          >
            <Eye className="w-4.5 h-4.5" />
          </button>
        )}
      </div>

      {/* Secondary / Maintenance Actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          id="reset-settings-btn-bottom-sheet"
          onClick={onResetToDefaults}
          className="flex-1 py-2 px-3 bg-[#FAF8F5] hover:bg-[#EFEAE0] text-stone-700 rounded-xl text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer border border-stone-200/90"
          title="Reset all settings to default"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0 text-stone-500" />
          <span>Reset defaults</span>
        </button>
        <button
          type="button"
          id="save-settings-btn-bottom-sheet"
          onClick={onSaveSettings}
          className="flex-1 py-2 px-3 bg-[#FAF8F5] hover:bg-[#EFEAE0] text-stone-700 rounded-xl text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer border border-stone-200/90"
          title="Save settings locally in browser"
        >
          <Save className="w-3.5 h-3.5 shrink-0 text-stone-500" />
          <span>Save settings</span>
        </button>
      </div>
    </div>
  );

  return (
    <UnifiedBottomSheet
      id="mobile-settings-sidebar"
      titleId="settings-sheet-title"
      isOpen={isMobileOpen}
      onClose={handleClose}
      title="Settings"
      subtitle={`Kytario Print Customizer · v${APP_CONFIG.APP_VERSION}`}
      icon={<Settings2 className="w-4.5 h-4.5" />}
      banner={pendingBanner}
      footer={footerContent}
      footerClassName="flex-col items-stretch md:flex-row md:items-end"
      bodyClassName="space-y-4"
      closeLabel="Close Settings"
    >
      <PageLayoutSection
        idSuffix="bottom-sheet"
        draftSettings={draftSettings}
        hasLayoutChanges={hasLayoutChanges}
        onSettingChange={handleSettingChange}
      />

      <CoverPageSection
        idSuffix="bottom-sheet"
        draftSettings={draftSettings}
        hasCoverChanges={hasCoverChanges}
        onSettingChange={handleSettingChange}
      />

      <TypographySection
        idSuffix="bottom-sheet"
        draftSettings={draftSettings}
        hasTypoChanges={hasTypographyChanges}
        onSettingChange={handleSettingChange}
      />
    </UnifiedBottomSheet>
  );
});
