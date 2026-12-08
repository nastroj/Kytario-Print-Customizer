import { STORAGE_KEYS } from '../config/constants';
import type { PrintSettings } from '../types';
import { arePrintSettingsEqual, sanitizePrintSettings } from './draftSettingsStorage';

export interface SettingsPreset {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  settings: PrintSettings;
}

export const MAX_PRESET_NAME_LENGTH = 60;

function createPresetId(): string {
  return `preset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Normalize preset name by trimming and limiting length.
 */
export function normalizePresetName(rawName: string): string {
  return rawName.trim().slice(0, MAX_PRESET_NAME_LENGTH);
}

/**
 * Load all saved user settings presets from localStorage.
 * Corrupt or invalid entries are filtered out gracefully.
 */
export function loadSettingsPresetsFromStorage(): SettingsPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS_PRESETS);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const valid: SettingsPreset[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : '';
      const name = typeof item.name === 'string' ? normalizePresetName(item.name) : '';
      if (!id || !name || !item.settings || typeof item.settings !== 'object') continue;

      const createdAt =
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : Date.now();
      const updatedAt =
        typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
          ? item.updatedAt
          : createdAt;

      valid.push({
        id,
        name,
        createdAt,
        updatedAt,
        settings: sanitizePrintSettings(item.settings),
      });
    }

    return valid;
  } catch {
    return [];
  }
}

/**
 * Persist settings presets list to localStorage.
 * Returns false if storage write fails (e.g. QuotaExceededError).
 */
export function saveSettingsPresetsToStorage(presets: SettingsPreset[]): boolean {
  try {
    const sanitizedList = presets.map((preset) => ({
      ...preset,
      name: normalizePresetName(preset.name),
      settings: sanitizePrintSettings(preset.settings),
    }));
    localStorage.setItem(STORAGE_KEYS.SETTINGS_PRESETS, JSON.stringify(sanitizedList));
    return true;
  } catch {
    return false;
  }
}

/**
 * Create a new SettingsPreset object from the given name and settings.
 */
export function buildSettingsPreset(name: string, settings: PrintSettings): SettingsPreset {
  const now = Date.now();
  return {
    id: createPresetId(),
    name: normalizePresetName(name),
    createdAt: now,
    updatedAt: now,
    settings: sanitizePrintSettings(settings),
  };
}

/**
 * Returns true when a preset's settings match the target settings object.
 */
export function doesPresetMatchSettings(preset: SettingsPreset, target: PrintSettings): boolean {
  return arePrintSettingsEqual(
    sanitizePrintSettings(preset.settings),
    sanitizePrintSettings(target),
  );
}

/**
 * Build a short human-readable summary of a preset's key layout parameters.
 */
export function formatPresetSummary(settings: PrintSettings): string {
  const format = settings.pageFormat || 'A4';
  const orientation = settings.orientation === 'portrait' ? 'Portrait' : 'Landscape';
  const nUp =
    settings.pagesPerSheet && settings.pagesPerSheet > 1
      ? settings.pagesPerSheet === 2 && settings.impositionMode === 'booklet'
        ? '2-up Booklet'
        : `${settings.pagesPerSheet}-up`
      : '1-up';
  const mode = settings.bookMode ? 'Book' : 'Flat';
  return `${format} ${orientation} · ${nUp} · ${mode}`;
}
