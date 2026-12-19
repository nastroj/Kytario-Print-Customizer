/**
 * Shared exact font-metrics contract used by the unified layout solver across
 * the on-screen preview, unit tests, and the background PDF worker.
 *
 * - Default ('Inter', tests, SSR): exact advance tables extracted directly from
 *   the bundled Inter font files (`interFontMetrics.ts`).
 * - Browser preview with non-Inter font families: cached Canvas 2D measurements
 *   matching the active font stack (falling back to Inter metrics if unavailable).
 * - PDF worker: direct adapter over the embedded `pdf-lib` fonts.
 */
import { getFontFamilyStack } from '../fonts';
import { measureInterTextWidth } from './interFontMetrics';

export interface FontStyleSpec {
  bold?: boolean;
  italic?: boolean;
}

export interface FontMetricsProvider {
  readonly id: string;
  measureText(text: string, fontSizePx: number, style?: FontStyleSpec): number;
}

export const INTER_FONT_METRICS: FontMetricsProvider = {
  id: 'Inter',
  measureText(text: string, fontSizePx: number, style?: FontStyleSpec): number {
    return measureInterTextWidth(text, fontSizePx, Boolean(style?.bold), Boolean(style?.italic));
  },
};

export interface PdfFontLike {
  widthOfTextAtSize(text: string, size: number): number;
}

export function createPdfFontMetricsProvider(
  fonts: {
    regular: PdfFontLike;
    bold: PdfFontLike;
    italic?: PdfFontLike;
    boldItalic?: PdfFontLike;
  },
  ptPerPx: number,
  id = 'pdf-inter',
): FontMetricsProvider {
  const safePtPerPx = ptPerPx > 0 ? ptPerPx : 0.75;
  return {
    id,
    measureText(text: string, fontSizePx: number, style?: FontStyleSpec): number {
      if (!text || fontSizePx <= 0) return 0;
      const isBold = Boolean(style?.bold);
      const isItalic = Boolean(style?.italic);
      const font = isBold && isItalic
        ? fonts.boldItalic || fonts.bold
        : isBold
          ? fonts.bold
          : isItalic
            ? fonts.italic || fonts.regular
            : fonts.regular;
      const widthPt = font.widthOfTextAtSize(text, fontSizePx * safePtPerPx);
      return widthPt / safePtPerPx;
    },
  };
}

let sharedMeasureCanvas: HTMLCanvasElement | null = null;
const browserProviderCache = new Map<string, FontMetricsProvider>();
const MAX_WIDTH_CACHE_ENTRIES = 6000;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  try {
    if (!sharedMeasureCanvas) {
      sharedMeasureCanvas = document.createElement('canvas');
    }
    return sharedMeasureCanvas.getContext('2d');
  } catch {
    return null;
  }
}

/**
 * Returns a cached `FontMetricsProvider` for the given font family.
 * For `Inter` (also the PDF default), always returns the deterministic bundled
 * Inter advance table so preview and PDF stay in exact lockstep.
 */
export function getFontMetricsProvider(fontFamily?: string): FontMetricsProvider {
  const normalized = (fontFamily || 'Inter').trim();
  if (!normalized || normalized.toLowerCase() === 'inter') {
    return INTER_FONT_METRICS;
  }

  const cached = browserProviderCache.get(normalized);
  if (cached) return cached;

  const ctx = getMeasureContext();
  if (!ctx) {
    return INTER_FONT_METRICS;
  }

  const stack = getFontFamilyStack(normalized);
  const unitCache = new Map<string, number>();

  const provider: FontMetricsProvider = {
    id: `canvas:${normalized}`,
    measureText(text: string, fontSizePx: number, style?: FontStyleSpec): number {
      if (!text || fontSizePx <= 0) return 0;
      const isBold = Boolean(style?.bold);
      const isItalic = Boolean(style?.italic);
      const variantKey = isBold && isItalic ? 'bi' : isBold ? 'b' : isItalic ? 'i' : 'r';

      // Measure at a reference size of 100px so scaling stays linear & cache stays tiny
      const cacheKey = text.length <= 64 ? `${variantKey}:${text}` : '';
      if (cacheKey) {
        const hit = unitCache.get(cacheKey);
        if (hit !== undefined) {
          return (hit * fontSizePx) / 100;
        }
      }

      const fontStyle = isItalic ? 'italic' : 'normal';
      const fontWeight = isBold ? '700' : '400';
      ctx.font = `${fontStyle} ${fontWeight} 100px ${stack}`;
      const widthAt100 = ctx.measureText(text).width;

      if (cacheKey && widthAt100 > 0) {
        if (unitCache.size >= MAX_WIDTH_CACHE_ENTRIES) {
          const oldest = unitCache.keys().next().value;
          if (oldest !== undefined) unitCache.delete(oldest);
        }
        unitCache.set(cacheKey, widthAt100);
      }

      return widthAt100 > 0
        ? (widthAt100 * fontSizePx) / 100
        : measureInterTextWidth(text, fontSizePx, isBold, isItalic);
    },
  };

  browserProviderCache.set(normalized, provider);
  return provider;
}
