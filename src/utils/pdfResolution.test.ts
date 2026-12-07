import { describe, expect, it } from 'vitest';
import { DEFAULT_PRINT_SETTINGS } from '../config/constants';
import { sanitizePrintSettings } from './draftSettingsStorage';
import { encodeQrMatrixToPng, getPdfResolutionProfile } from './pdfResolution';
import { getChangedSettingsList } from '../components/UnappliedSettingsBanner';

describe('pdfResolution', () => {
  it('returns high-quality defaults when resolution is omitted or set to high', () => {
    const highProfile = getPdfResolutionProfile('high');
    const defaultProfile = getPdfResolutionProfile(undefined);

    expect(highProfile).toEqual(defaultProfile);
    expect(highProfile.resolution).toBe('high');
    expect(highProfile.reencodeCoverImagesAsJpeg).toBe(false);
    expect(highProfile.embedItalicFonts).toBe(true);
    expect(highProfile.qrPixelScale).toBe(4);
    expect(highProfile.useObjectStreams).toBe(true);
  });

  it('returns compact image, font, and stream profile for low resolution', () => {
    const lowProfile = getPdfResolutionProfile('low');

    expect(lowProfile.resolution).toBe('low');
    expect(lowProfile.reencodeCoverImagesAsJpeg).toBe(true);
    expect(lowProfile.maxCoverImagePx).toBe(480);
    expect(lowProfile.coverImageJpegQuality).toBeLessThan(0.75);
    expect(lowProfile.embedItalicFonts).toBe(false);
    expect(lowProfile.qrPixelScale).toBe(1);
    expect(lowProfile.useObjectStreams).toBe(true);
  });

  it('encodes valid PNG headers with exact scaled dimensions for high vs low QR rasters', () => {
    const size = 5;
    const matrix = new Uint8Array(size * size);
    matrix[0] = 1;
    matrix[12] = 1;
    matrix[24] = 1;

    const lowPng = encodeQrMatrixToPng(matrix, size, 1);
    const highPng = encodeQrMatrixToPng(matrix, size, 4);

    // Check PNG signature
    expect(Array.from(lowPng.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(Array.from(highPng.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const readDims = (png: Uint8Array) => {
      const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
      return {
        width: view.getUint32(16, false),
        height: view.getUint32(20, false),
      };
    };

    expect(readDims(lowPng)).toEqual({ width: 5, height: 5 });
    expect(readDims(highPng)).toEqual({ width: 20, height: 20 });
    expect(lowPng.byteLength).toBeLessThan(highPng.byteLength);
  });

  it('sanitizes pdfResolution and tracks unapplied resolution changes', () => {
    expect(sanitizePrintSettings({ pdfResolution: 'low' }).pdfResolution).toBe('low');
    expect(sanitizePrintSettings({ pdfResolution: 'invalid' }).pdfResolution).toBe('high');

    const changes = getChangedSettingsList(
      { ...DEFAULT_PRINT_SETTINGS, pdfResolution: 'low' },
      { ...DEFAULT_PRINT_SETTINGS, pdfResolution: 'high' },
    );
    expect(changes.some((c) => c.key === 'pdfResolution')).toBe(true);
  });
});
