import React, { useState, useEffect, useMemo, useCallback, memo } from 'react';
import { Button } from '@primer/react';
import {
  GearIcon,
  SyncIcon,
  ReplyIcon,
  AlertIcon,
  BookmarkIcon,
  HistoryIcon,
} from '@primer/octicons-react';
import { PrintSettings } from '../types';
import { APP_CONFIG } from '../config';
import { PWAInstallButton } from './PWAInstallButton';
import { ChangedSettingItem, getChangedSettingsList } from './UnappliedSettingsBanner';
import { PresetsSection } from './sidebar/PresetsSection';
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
  onNotify?: (message: string, type: 'success' | 'info' | 'error') => void;
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
  isUpdatingLayout?: boolean;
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
  onNotify,
  isMobileOpen = false,
  onMobileClose,
  isUpdatingLayout = false,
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

  const handleLoadPreset = useCallback(
    (presetSettings: PrintSettings) => {
      updateDraft(() => presetSettings);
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

  const pendingFooter = hasChanges ? (
    <div
      role="status"
      aria-live="polite"
      className="w-full rounded-md bg-[#fff8c5] border border-[#d4a72c] px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertIcon className="text-[#9a6700] shrink-0" aria-hidden="true" />
        <span className="text-xs sm:text-sm font-semibold text-[#1f2328] tabular-nums leading-5">
          {changes.length} {changes.length === 1 ? 'change' : 'changes'} pending
        </span>
      </div>

      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
        <Button
          size="medium"
          variant="default"
          leadingVisual={ReplyIcon}
          onClick={handleDiscardChanges}
          disabled={isUpdatingLayout}
          className="w-full sm:w-auto"
        >
          Discard
        </Button>
        <Button
          id="sidebar-apply-btn-bottom-sheet"
          size="medium"
          variant="primary"
          leadingVisual={SyncIcon}
          onClick={handleApplyChanges}
          disabled={isUpdatingLayout}
          className="w-full sm:w-auto"
        >
          {isUpdatingLayout ? 'Updating...' : 'Apply Changes'}
        </Button>
      </div>
    </div>
  ) : undefined;

  return (
    <UnifiedBottomSheet
      id="mobile-settings-sidebar"
      titleId="settings-sheet-title"
      isOpen={isMobileOpen}
      onClose={handleClose}
      title="Settings"
      subtitle={`Kytario Print Customizer · v${APP_CONFIG.APP_VERSION}`}
      icon={<GearIcon size={24} />}
      footer={pendingFooter}
      bodyClassName="space-y-2.5"
      closeLabel="Close Settings"
    >
      <PageLayoutSection
        idSuffix="bottom-sheet"
        draftSettings={draftSettings}
        hasLayoutChanges={hasLayoutChanges}
        onSettingChange={handleSettingChange}
      />

      <TypographySection
        idSuffix="bottom-sheet"
        draftSettings={draftSettings}
        hasTypoChanges={hasTypographyChanges}
        onSettingChange={handleSettingChange}
      />

      <CoverPageSection
        idSuffix="bottom-sheet"
        draftSettings={draftSettings}
        hasCoverChanges={hasCoverChanges}
        onSettingChange={handleSettingChange}
      />

      {/* Non-sticky Custom Presets & Maintenance Actions at bottom of scrollable body */}
      <div className="pt-2.5 border-t border-[#d0d7de] space-y-2">
        <PresetsSection
          idSuffix="bottom-sheet"
          draftSettings={draftSettings}
          onLoadPreset={handleLoadPreset}
          onNotify={onNotify}
        />

        <PWAInstallButton />

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            id="reset-settings-btn-bottom-sheet"
            variant="default"
            size="medium"
            leadingVisual={HistoryIcon}
            onClick={onResetToDefaults}
            title="Reset all settings to default"
            className="w-full"
          >
            Reset defaults
          </Button>
          <Button
            type="button"
            id="save-settings-btn-bottom-sheet"
            variant="default"
            size="medium"
            leadingVisual={BookmarkIcon}
            onClick={onSaveSettings}
            title="Save settings locally in browser"
            className="w-full"
          >
            Save settings
          </Button>
        </div>
      </div>
    </UnifiedBottomSheet>
  );
});
