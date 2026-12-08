import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PRINT_SETTINGS, STORAGE_KEYS } from '../config/constants';
import {
  buildSettingsPreset,
  doesPresetMatchSettings,
  formatPresetSummary,
  loadSettingsPresetsFromStorage,
  normalizePresetName,
  saveSettingsPresetsToStorage,
} from './settingsPresetsStorage';

function installMockLocalStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  });
  return store;
}

describe('settingsPresetsStorage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('creates, saves, and loads custom settings presets cleanly', () => {
    installMockLocalStorage();
    const customSettings = {
      ...DEFAULT_PRINT_SETTINGS,
      pageFormat: 'A5' as const,
      orientation: 'portrait' as const,
      pagesPerSheet: 2 as const,
      impositionMode: 'booklet' as const,
      chordsColor: '#dc2626',
    };

    const preset = buildSettingsPreset('  Pocket Booklet  ', customSettings);
    expect(preset.name).toBe('Pocket Booklet');
    expect(saveSettingsPresetsToStorage([preset])).toBe(true);

    const loaded = loadSettingsPresetsFromStorage();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].name).toBe('Pocket Booklet');
    expect(loaded[0].settings.pageFormat).toBe('A5');
    expect(loaded[0].settings.impositionMode).toBe('booklet');
    expect(loaded[0].settings.chordsColor).toBe('#dc2626');
  });

  it('detects when a preset matches active settings', () => {
    const preset = buildSettingsPreset('Default Copy', DEFAULT_PRINT_SETTINGS);
    expect(doesPresetMatchSettings(preset, DEFAULT_PRINT_SETTINGS)).toBe(true);
    expect(
      doesPresetMatchSettings(preset, { ...DEFAULT_PRINT_SETTINGS, bookMode: false }),
    ).toBe(false);
  });

  it('filters malformed or corrupt localStorage preset entries gracefully', () => {
    const store = installMockLocalStorage();
    store.set(STORAGE_KEYS.SETTINGS_PRESETS, '{bad json');
    expect(loadSettingsPresetsFromStorage()).toEqual([]);

    store.set(
      STORAGE_KEYS.SETTINGS_PRESETS,
      JSON.stringify([
        null,
        { id: '', name: 'No ID', settings: DEFAULT_PRINT_SETTINGS },
        { id: 'p1', name: '   ', settings: DEFAULT_PRINT_SETTINGS },
        { id: 'p2', name: 'Valid Preset', settings: { pageFormat: 'A5' } },
      ]),
    );
    const loaded = loadSettingsPresetsFromStorage();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe('p2');
    expect(loaded[0].settings.pageFormat).toBe('A5');
    expect(loaded[0].settings.columns).toBe(2);
  });

  it('handles storage write failure safely without throwing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    });

    const preset = buildSettingsPreset('Heavy Preset', DEFAULT_PRINT_SETTINGS);
    expect(saveSettingsPresetsToStorage([preset])).toBe(false);
  });

  it('normalizes preset names and formats readable summaries', () => {
    expect(normalizePresetName('   My Campfire Book   ')).toBe('My Campfire Book');
    expect(
      formatPresetSummary({
        ...DEFAULT_PRINT_SETTINGS,
        pageFormat: 'A5',
        orientation: 'portrait',
        pagesPerSheet: 2,
        impositionMode: 'booklet',
        bookMode: true,
      }),
    ).toBe('A5 Portrait · 2-up Booklet · Book');
  });
});
