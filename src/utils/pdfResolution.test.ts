import { describe, expect, it } from 'vitest';
import { DEFAULT_PRINT_SETTINGS } from '../config/constants';
import { sanitizePrintSettings } from './draftSettingsStorage';
import { encodeQrMatrixToPng, HIGH_QUALITY_PDF_PROFILE } from './pdfResolution';
import { getChangedSettingsList } from '../components/UnappliedSettingsBanner';

describe('pdfResolution', () => {
  it('enforces a fixed high print-quality profile with all 4 fonts and 4x QR raster', () => {
    expect(HIGH_QUALITY_PDF_PROFILE.embedItalicFonts).toBe(true);
    expect(HIGH_QUALITY_PDF_PROFILE.qrPixelScale).toBe(4);
    expect(HIGH_QUALITY_PDF_PROFILE.useObjectStreams).toBe(true);
  });

  it('encodes crisp scaled PNG QR headers at high quality scale', () => {
    const size = 5;
    const matrix = new Uint8Array(size * size);
    matrix[0] = 1;
    matrix[12] = 1;
    matrix[24] = 1;

    const highPng = encodeQrMatrixToPng(matrix, size, HIGH_QUALITY_PDF_PROFILE.qrPixelScale);

    expect(Array.from(highPng.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const view = new DataView(highPng.buffer, highPng.byteOffset, highPng.byteLength);
    expect({
      width: view.getUint32(16, false),
      height: view.getUint32(20, false),
    }).toEqual({ width: 20, height: 20 });
  });

  it('strips legacy pdfResolution keys cleanly during sanitization without false diffs', () => {
    const sanitizedLow = sanitizePrintSettings({ pdfResolution: 'low' });
    const sanitizedHigh = sanitizePrintSettings({ pdfResolution: 'high' });

    expect('pdfResolution' in sanitizedLow).toBe(false);
    expect('pdfResolution' in sanitizedHigh).toBe(false);
    expect(getChangedSettingsList(sanitizedLow, DEFAULT_PRINT_SETTINGS)).toEqual([]);
  });
});
