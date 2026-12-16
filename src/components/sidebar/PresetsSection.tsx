import React, { useState, useMemo, useEffect } from 'react';
import { Button } from '@primer/react';
import {
  BookmarkIcon,
  PlusIcon,
  CheckIcon,
  PencilIcon,
  TrashIcon,
  XIcon,
  SyncIcon,
} from '@primer/octicons-react';
import { PrintSettings } from '../../types';
import {
  MAX_PRESET_NAME_LENGTH,
  SettingsPreset,
  buildSettingsPreset,
  doesPresetMatchSettings,
  formatPresetSummary,
  loadSettingsPresetsFromStorage,
  normalizePresetName,
  saveSettingsPresetsToStorage,
} from '../../utils/settingsPresetsStorage';
import { sanitizePrintSettings } from '../../utils/draftSettingsStorage';

export interface PresetsSectionProps {
  idSuffix: string;
  draftSettings: PrintSettings;
  onLoadPreset: (presetSettings: PrintSettings) => void;
  onNotify?: (message: string, type: 'success' | 'info' | 'error') => void;
}

type BarMode = 'browse' | 'create' | 'rename' | 'delete';

export const PresetsSection = React.memo(function PresetsSection({
  idSuffix,
  draftSettings,
  onLoadPreset,
  onNotify,
}: PresetsSectionProps) {
  const [presets, setPresets] = useState<SettingsPreset[]>(() =>
    loadSettingsPresetsFromStorage(),
  );
  const [mode, setMode] = useState<BarMode>('browse');
  const [selectedId, setSelectedId] = useState<string>('');
  const [nameInput, setNameInput] = useState<string>('');

  const activePreset = useMemo(
    () => presets.find((p) => doesPresetMatchSettings(p, draftSettings)) ?? null,
    [presets, draftSettings],
  );

  useEffect(() => {
    if (activePreset) {
      setSelectedId(activePreset.id);
    } else if (selectedId && !presets.some((p) => p.id === selectedId)) {
      setSelectedId('');
    }
  }, [activePreset, presets, selectedId]);

  const selectedPreset = useMemo(
    () => activePreset ?? presets.find((p) => p.id === selectedId) ?? null,
    [activePreset, presets, selectedId],
  );

  const persistPresets = (nextPresets: SettingsPreset[]): boolean => {
    const ok = saveSettingsPresetsToStorage(nextPresets);
    if (!ok) {
      onNotify?.('Could not save preset — browser storage is full', 'error');
      return false;
    }
    setPresets(nextPresets);
    return true;
  };

  const handleSelectChange = (nextId: string) => {
    setSelectedId(nextId);
    if (!nextId) return;
    const preset = presets.find((p) => p.id === nextId);
    if (preset) {
      onLoadPreset(preset.settings);
      onNotify?.(`Loaded preset "${preset.name}"`, 'info');
    }
  };

  const handleStartCreate = () => {
    setNameInput('');
    setMode('create');
  };

  const handleSaveNewPreset = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanedName = normalizePresetName(nameInput);
    if (!cleanedName) return;

    const existing = presets.find(
      (p) => p.name.toLowerCase() === cleanedName.toLowerCase(),
    );

    if (existing) {
      const updatedList = presets.map((p) =>
        p.id === existing.id
          ? {
              ...p,
              name: cleanedName,
              updatedAt: Date.now(),
              settings: sanitizePrintSettings(draftSettings),
            }
          : p,
      );
      if (persistPresets(updatedList)) {
        setSelectedId(existing.id);
        setNameInput('');
        setMode('browse');
        onNotify?.(`Updated preset "${cleanedName}"`, 'success');
      }
      return;
    }

    const created = buildSettingsPreset(cleanedName, draftSettings);
    if (persistPresets([created, ...presets])) {
      setSelectedId(created.id);
      setNameInput('');
      setMode('browse');
      onNotify?.(`Saved preset "${created.name}"`, 'success');
    }
  };

  const handleOverwritePreset = () => {
    if (!selectedPreset) return;
    const updatedList = presets.map((p) =>
      p.id === selectedPreset.id
        ? {
            ...p,
            updatedAt: Date.now(),
            settings: sanitizePrintSettings(draftSettings),
          }
        : p,
    );
    if (persistPresets(updatedList)) {
      onNotify?.(`Updated preset "${selectedPreset.name}" with current settings`, 'success');
    }
  };

  const handleStartRename = () => {
    if (!selectedPreset) return;
    setNameInput(selectedPreset.name);
    setMode('rename');
  };

  const handleConfirmRename = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedPreset) {
      setMode('browse');
      return;
    }
    const cleaned = normalizePresetName(nameInput);
    if (!cleaned) {
      setMode('browse');
      return;
    }
    const duplicate = presets.find(
      (p) => p.id !== selectedPreset.id && p.name.toLowerCase() === cleaned.toLowerCase(),
    );
    if (duplicate) {
      onNotify?.(`A preset named "${duplicate.name}" already exists`, 'error');
      return;
    }
    const updatedList = presets.map((p) =>
      p.id === selectedPreset.id ? { ...p, name: cleaned, updatedAt: Date.now() } : p,
    );
    if (persistPresets(updatedList)) {
      setNameInput('');
      setMode('browse');
      onNotify?.(`Renamed preset to "${cleaned}"`, 'success');
    }
  };

  const handleDeletePreset = () => {
    if (!selectedPreset) {
      setMode('browse');
      return;
    }
    const deletedName = selectedPreset.name;
    const deletedId = selectedPreset.id;
    const updatedList = presets.filter((p) => p.id !== deletedId);
    if (persistPresets(updatedList)) {
      if (selectedId === deletedId) setSelectedId('');
      setMode('browse');
      onNotify?.(`Deleted preset "${deletedName}"`, 'info');
    }
  };

  const trimmedInput = normalizePresetName(nameInput);

  if (mode === 'create') {
    return (
      <form
        onSubmit={handleSaveNewPreset}
        className="p-2.5 sm:p-3 bg-white rounded-md border border-[#0969da] space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#1f2328] flex items-center gap-1.5">
            <BookmarkIcon size={14} className="text-[#0969da] shrink-0" aria-hidden="true" />
            Save current settings as preset
          </span>
          <Button
            type="button"
            size="small"
            variant="invisible"
            leadingVisual={() => <XIcon size={14} />}
            onClick={() => setMode('browse')}
            aria-label="Cancel saving preset"
            title="Cancel"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <input
            id={`new-preset-name-${idSuffix}`}
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setMode('browse');
              }
            }}
            maxLength={MAX_PRESET_NAME_LENGTH}
            placeholder="Preset name..."
            aria-label="New preset name"
            autoFocus
            className="flex-1 min-w-0 text-xs px-2.5 py-1.5 border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none focus:ring-1 focus:ring-[#0969da]"
          />
          <Button
            type="submit"
            id={`save-preset-btn-${idSuffix}`}
            size="small"
            variant="primary"
            leadingVisual={() => <CheckIcon size={14} />}
            disabled={!trimmedInput}
            title="Save current settings as preset"
          >
            Save
          </Button>
        </div>
      </form>
    );
  }

  if (mode === 'rename' && selectedPreset) {
    return (
      <form
        onSubmit={handleConfirmRename}
        className="p-2.5 sm:p-3 bg-white rounded-md border border-[#0969da] space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#1f2328] truncate">
            Rename &ldquo;{selectedPreset.name}&rdquo;
          </span>
          <Button
            type="button"
            size="small"
            variant="invisible"
            leadingVisual={() => <XIcon size={14} />}
            onClick={() => setMode('browse')}
            aria-label="Cancel rename"
            title="Cancel"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setMode('browse');
              }
            }}
            maxLength={MAX_PRESET_NAME_LENGTH}
            aria-label={`Rename preset ${selectedPreset.name}`}
            autoFocus
            className="flex-1 min-w-0 text-xs px-2.5 py-1.5 border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none focus:ring-1 focus:ring-[#0969da]"
          />
          <Button
            type="submit"
            size="small"
            variant="primary"
            leadingVisual={() => <CheckIcon size={14} />}
            disabled={!trimmedInput}
            aria-label="Save preset name"
            title="Save name"
          >
            Save
          </Button>
        </div>
      </form>
    );
  }

  if (mode === 'delete' && selectedPreset) {
    return (
      <div className="p-2.5 sm:p-3 bg-[#ffebe9] rounded-md border border-[#ff8182]/50 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#cf222e] leading-snug break-words min-w-0">
          Delete preset &ldquo;{selectedPreset.name}&rdquo;?
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button size="small" variant="default" onClick={() => setMode('browse')}>
            Cancel
          </Button>
          <Button size="small" variant="danger" onClick={handleDeletePreset}>
            Delete
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-2.5 sm:p-3 bg-white rounded-md border border-[#d0d7de] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={`preset-select-${idSuffix}`}
          className="text-xs font-semibold text-[#1f2328] flex items-center gap-2 min-w-0"
        >
          <BookmarkIcon size={16} className="text-[#0969da] shrink-0" aria-hidden="true" />
          <span>Presets</span>
        </label>
        <span className="text-[11px] text-[#656d76] tabular-nums shrink-0">
          {activePreset
            ? `Active · ${presets.length} saved`
            : presets.length > 0
              ? `${presets.length} saved`
              : 'None saved'}
        </span>
      </div>

      <select
        id={`preset-select-${idSuffix}`}
        aria-label="Custom Presets"
        disabled={presets.length === 0}
        value={selectedPreset?.id ?? ''}
        onChange={(e) => handleSelectChange(e.target.value)}
        className="w-full text-xs px-2.5 py-1.5 border border-[#d0d7de] rounded-md bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none focus:ring-1 focus:ring-[#0969da] disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <option value="">
          {presets.length === 0 ? 'No presets saved yet' : `Choose a preset (${presets.length})...`}
        </option>
        {presets.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {activePreset?.id === preset.id ? `${preset.name} (Active)` : preset.name}
          </option>
        ))}
      </select>

      {selectedPreset && (
        <p className="text-[11px] text-[#656d76] leading-snug tabular-nums">
          {activePreset
            ? formatPresetSummary(selectedPreset.settings)
            : `Modified · ${formatPresetSummary(selectedPreset.settings)}`}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        {selectedPreset ? (
          <div className="flex items-center gap-1">
            {!activePreset && (
              <Button
                type="button"
                size="small"
                variant="default"
                leadingVisual={() => <SyncIcon size={14} />}
                onClick={handleOverwritePreset}
                title={`Update "${selectedPreset.name}" with current settings`}
                aria-label={`Update preset ${selectedPreset.name}`}
              >
                Update
              </Button>
            )}
            <Button
              type="button"
              size="small"
              variant="invisible"
              leadingVisual={() => <PencilIcon size={14} />}
              onClick={handleStartRename}
              title={`Rename "${selectedPreset.name}"`}
              aria-label={`Rename preset ${selectedPreset.name}`}
            />
            <Button
              type="button"
              size="small"
              variant="invisible"
              leadingVisual={() => <TrashIcon size={14} />}
              onClick={() => setMode('delete')}
              title={`Delete "${selectedPreset.name}"`}
              aria-label={`Delete preset ${selectedPreset.name}`}
            />
          </div>
        ) : (
          <span className="text-[11px] text-[#656d76]">Reuse layouts across songbooks</span>
        )}

        <Button
          type="button"
          id={`open-save-preset-btn-${idSuffix}`}
          size="small"
          variant="primary"
          leadingVisual={() => <PlusIcon size={14} />}
          onClick={handleStartCreate}
          title="Save current settings as a custom preset"
          className="shrink-0 whitespace-nowrap ml-auto"
        >
          Save presets
        </Button>
      </div>
    </div>
  );
});
