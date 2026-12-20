import { PDFDocument, rgb, RGB } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import QRCode from 'qrcode';
import { SongbookData, PrintSettings, Song } from '../types';
import {
  parseSongContent,
  solveSongLayout,
  createPdfFontMetricsProvider,
  type SolvedSongLayout,
  SongSection,
  resolveCoverUrl,
  getPageMargins,
  getSongHeadingParts,
  getSongMetaInfo,
  groupWordChordChunks,
  balanceColumns,
  getColumnHeight,
  getLogicalPageMetrics,
  buildSheetAssignments,
  computeSheetMarksGeometry,
  MM_TO_PT,
} from '../utils';
import {
  encodeQrMatrixToPng,
  HIGH_QUALITY_PDF_PROFILE,
} from '../utils/pdfResolution';
import { autoCompressPdfDocument } from '../utils/pdfCompression';
import type { SongbookRenderSection } from '../utils/pdfProgressTypes';

export interface GeneratePdfPayload {
  jobId?: number;
  songbookData?: SongbookData;
  songbookDataTransferred?: Uint8Array; // Support for zero-copy transferred buffer
  settings: PrintSettings;
  fontRegularUrl: string;
  fontBoldUrl: string;
  fontItalicUrl?: string;
  fontBoldItalicUrl?: string;
}

export type WorkerInMessage =
  | {
      type: 'GENERATE_PDF';
      payload: GeneratePdfPayload;
    }
  | {
      type: 'CANCEL';
      payload?: { jobId?: number };
    };

export type WorkerProgressMessage = {
  type: 'PROGRESS';
  payload: {
    jobId?: number;
    percent: number;
    phase: 'fonts' | 'cover' | 'toc' | 'songs' | 'finalizing';
    section?: SongbookRenderSection;
    message: string;
    currentPage?: number;
    estimatedTotalPages?: number;
    currentSongIndex?: number;
    totalSongs?: number;
    currentSongTitle?: string;
    includeFrontCover?: boolean;
    includeToc?: boolean;
    includeBackCover?: boolean;
    includeImposition?: boolean;
  };
};

export type WorkerCompleteMessage = {
  type: 'COMPLETE';
  payload: {
    jobId?: number;
    pdfBytes: Uint8Array;
    filename: string;
    pageCount: number;
    sizeBytes: number;
  };
};

export type WorkerErrorMessage = {
  type: 'ERROR';
  payload: {
    jobId?: number;
    message: string;
  };
};

export type WorkerOutMessage = WorkerProgressMessage | WorkerCompleteMessage | WorkerErrorMessage;

// Helper: Convert hex color (e.g. "#1c1917" or "#f59e0b") to pdf-lib RGB
function hexToPdfRgb(hex: string | undefined, defaultHex = '#18181b'): RGB {
  let clean = (hex || defaultHex).trim();
  if (clean.startsWith('var(')) {
    clean = defaultHex;
  }
  clean = clean.replace('#', '');
  let r = 0,
    g = 0,
    b = 0;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  } else if (clean.length === 6) {
    r = parseInt(clean.substring(0, 2), 16);
    g = parseInt(clean.substring(2, 4), 16);
    b = parseInt(clean.substring(4, 6), 16);
  } else {
    return hexToPdfRgb(defaultHex);
  }
  return rgb((isNaN(r) ? 0 : r) / 255, (isNaN(g) ? 0 : g) / 255, (isNaN(b) ? 0 : b) / 255);
}

// Page dimensions are resolved centrally via getLogicalPageMetrics(settings) in utils/pageGeometry.ts

// Warm worker caches (persist across PDF exports in the same worker instance)
const fontBytesCache = new Map<string, ArrayBuffer>();
const fontWidthCaches = new Map<string, Map<number, Map<string, number>>>();
const parsedSongCache = new Map<string, SongSection[]>();

interface CachedSongLayout {
  solved: SolvedSongLayout;
}
const songLayoutCache = new Map<string, CachedSongLayout>();
const MAX_PARSED_SONG_CACHE = 800;
const MAX_SONG_LAYOUT_CACHE = 800;

let activeJobId = 0;

function getParsedSongCached(songText: string): SongSection[] {
  const cached = parsedSongCache.get(songText);
  if (cached) return cached;
  const parsed = parseSongContent(songText);
  if (parsedSongCache.size >= MAX_PARSED_SONG_CACHE) {
    const oldestKey = parsedSongCache.keys().next().value;
    if (oldestKey !== undefined) parsedSongCache.delete(oldestKey);
  }
  parsedSongCache.set(songText, parsed);
  return parsed;
}

function attachFontWidthCache(font: any, cacheSlot: string): any {
  if (!font || typeof font.widthOfTextAtSize !== 'function') return font;
  let slotCache = fontWidthCaches.get(cacheSlot);
  if (!slotCache) {
    slotCache = new Map();
    fontWidthCaches.set(cacheSlot, slotCache);
  }
  const origWidth = font.widthOfTextAtSize.bind(font);
  font.widthOfTextAtSize = (text: string, size: number): number => {
    if (!text) return 0;
    if (text.length > 64) return origWidth(text, size);
    const sizeKey = Math.round(size * 1000);
    let sizeMap = slotCache!.get(sizeKey);
    if (!sizeMap) {
      sizeMap = new Map();
      slotCache!.set(sizeKey, sizeMap);
    }
    const hit = sizeMap.get(text);
    if (hit !== undefined) return hit;
    const width = origWidth(text, size);
    if (sizeMap.size < 12000) {
      sizeMap.set(text, width);
    }
    return width;
  };
  return font;
}

function truncateTextToWidth(
  text: string,
  maxWidth: number,
  font: any,
  fontSize: number,
  suffix = '...',
): { text: string; width: number } {
  if (!text) return { text: '', width: 0 };
  const fullW = font.widthOfTextAtSize(text, fontSize);
  if (fullW <= maxWidth) return { text, width: fullW };

  const suffixW = font.widthOfTextAtSize(suffix, fontSize);
  if (suffixW >= maxWidth) {
    return { text: suffix, width: suffixW };
  }

  let lo = 1;
  let hi = text.length;
  let bestLen = 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const candidate = text.slice(0, mid) + suffix;
    const w = font.widthOfTextAtSize(candidate, fontSize);
    if (w <= maxWidth) {
      bestLen = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const out = text.slice(0, bestLen) + suffix;
  return { text: out, width: font.widthOfTextAtSize(out, fontSize) };
}

// Fetch helper with in-memory cache, fallback and validation to ensure valid font binary (not HTML 404)
async function fetchFontBytes(primaryUrl: string, fallbackUrl?: string): Promise<ArrayBuffer> {
  const cached = fontBytesCache.get(primaryUrl) || (fallbackUrl ? fontBytesCache.get(fallbackUrl) : undefined);
  if (cached) {
    return cached;
  }

  const tryFetch = async (url: string): Promise<ArrayBuffer | null> => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      if (buf.byteLength < 100) return null;
      const header = new Uint8Array(buf.slice(0, 10));
      const headerStr = String.fromCharCode(...header).trim();
      if (headerStr.startsWith('<') || headerStr.startsWith('<!') || headerStr.includes('html')) {
        return null;
      }
      return buf;
    } catch {
      return null;
    }
  };

  let buf = await tryFetch(primaryUrl);
  if (buf) {
    fontBytesCache.set(primaryUrl, buf);
    return buf;
  }
  if (fallbackUrl) {
    buf = await tryFetch(fallbackUrl);
    if (buf) {
      fontBytesCache.set(primaryUrl, buf);
      fontBytesCache.set(fallbackUrl, buf);
      return buf;
    }
  }
  throw new Error(`Failed to fetch valid font from ${primaryUrl}`);
}

// ----------------------------------------------------------------------
// COVER IMAGE HELPER (high-quality embedding & per-doc deduplication)
// ----------------------------------------------------------------------
const coverImageCacheByDoc = new WeakMap<PDFDocument, Map<string, Promise<any | null>>>();

async function embedCoverImageUncached(
  doc: PDFDocument,
  dataUrl: string,
): Promise<any | null> {
  try {
    const commaIdx = dataUrl.indexOf(',');
    const base64Str = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    const binaryStr = atob(base64Str);
    const imgBytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      imgBytes[i] = binaryStr.charCodeAt(i);
    }

    const isPng = dataUrl.startsWith('data:image/png');
    if (isPng) {
      return await doc.embedPng(imgBytes);
    }
    return await doc.embedJpg(imgBytes);
  } catch (e) {
    console.error('Failed to embed cover image in PDF:', e);
    return null;
  }
}

function embedCoverImage(
  doc: PDFDocument,
  dataUrl: string,
): Promise<any | null> {
  let docCache = coverImageCacheByDoc.get(doc);
  if (!docCache) {
    docCache = new Map();
    coverImageCacheByDoc.set(doc, docCache);
  }
  const existing = docCache.get(dataUrl);
  if (existing) {
    return existing;
  }
  const pending = embedCoverImageUncached(doc, dataUrl);
  docCache.set(dataUrl, pending);
  return pending;
}

// ----------------------------------------------------------------------
// FRONT COVER / TITLE PAGE RENDERING (PAGE 1)
// ----------------------------------------------------------------------
async function renderFrontCoverPage(
  doc: PDFDocument,
  songbookData: SongbookData,
  settings: PrintSettings,
  boldFont: any,
  regularFont: any,
  pageWidth: number,
  pageHeight: number,
  marginPtLeft: number,
  marginPtRight: number,
  marginPtTop: number,
  marginPtBottom: number,
  colTitle: RGB,
  colArtist: RGB,
  colSectionLine: RGB,
) {
  const isCustom = settings.frontCoverType === 'custom';
  const isLandscape = pageWidth >= pageHeight;
  const coverScale = Math.min(1.42, Math.max(0.62, Math.min(pageWidth, pageHeight) / MM_TO_PT / 210));

  const bTitle =
    isCustom && settings.frontCoverTitle?.trim()
      ? settings.frontCoverTitle.trim()
      : settings.frontCoverTitle?.trim() ||
        songbookData.title ||
        (songbookData as any).name ||
        'SONGBOOK';

  const { displayUrl, qrTarget } = resolveCoverUrl({
    isCustom,
    customUrl: settings.frontCoverUrl,
    customQrUrl: settings.frontCoverQrUrl,
    songbookUrl: songbookData.url,
    songbookShortUrl: songbookData.shortUrl,
    songbookSlug: songbookData.slug,
  });

  const subtitle = settings.frontCoverSubtitle?.trim();
  const dedicationText =
    settings.frontCoverShowDedication !== false ? settings.frontCoverDedication?.trim() : undefined;

  const showQr = settings.frontCoverShowQr !== false;

  const showFooter = Boolean(settings.frontCoverShowFooter);
  const footerText =
    isCustom && settings.frontCoverFooterText !== undefined
      ? settings.frontCoverFooterText
      : settings.frontCoverFooterText || '';

  const customImage = settings.frontCoverCustomImage;
  const imagePosition = settings.frontCoverImagePosition || 'replace-qr';
  const alignment = settings.frontCoverAlignment || 'center';

  const page = doc.addPage([pageWidth, pageHeight]);

  // Embed custom image if available (resolution-aware)
  const embeddedImage = customImage ? await embedCoverImage(doc, customImage) : null;

  // 1. Bottom Section (Footer Attribution)
  let bottomReservedH = 0;
  const footerLines = showFooter && footerText ? footerText.split('\n') : [];
  const footerPt = (isLandscape ? 7.5 : 8.5) * coverScale;

  let footY = Math.max(
    marginPtBottom + (isLandscape ? 8 : 12) * coverScale,
    (isLandscape ? 28 : 36) * coverScale,
  );
  if (showFooter && footerLines.length > 0) {
    for (let i = footerLines.length - 1; i >= 0; i--) {
      const line = footerLines[i].trim().replace(/❤️/g, '♥');
      if (!line) continue;
      const lineW = regularFont.widthOfTextAtSize(line, footerPt);
      const x = alignment === 'center' ? (pageWidth - lineW) / 2 : marginPtLeft;
      page.drawText(line, {
        x: Math.max(marginPtLeft, x),
        y: footY,
        size: footerPt,
        font: regularFont,
        color: colArtist,
      });
      footY += footerPt + 3 * coverScale;
    }

    const dividerY = footY + (isLandscape ? 6 : 10) * coverScale;
    const divWidth = Math.min(
      pageWidth - marginPtLeft - marginPtRight,
      (isLandscape ? 480 : 420) * coverScale,
    );
    const divStartX = alignment === 'center' ? (pageWidth - divWidth) / 2 : marginPtLeft;
    page.drawLine({
      start: { x: divStartX, y: dividerY },
      end: { x: divStartX + divWidth, y: dividerY },
      thickness: 0.5,
      color: colSectionLine,
      opacity: 0.4,
    });
    bottomReservedH = dividerY + 12 * coverScale;
  } else {
    bottomReservedH = marginPtBottom + 12 * coverScale;
  }

  // 2. Top Section (Title, Subtitle, URL, Header Image)
  let topY =
    pageHeight -
    Math.max(marginPtTop + (isLandscape ? 15 : 25) * coverScale, (isLandscape ? 60 : 100) * coverScale);

  // If custom image above title
  if (embeddedImage && imagePosition === 'above-title') {
    const maxLogoH = (isLandscape ? 50 : 70) * coverScale;
    const maxLogoW = 180 * coverScale;
    const scale = Math.min(maxLogoW / embeddedImage.width, maxLogoH / embeddedImage.height, 1);
    const imgW = embeddedImage.width * scale;
    const imgH = embeddedImage.height * scale;
    const imgX = alignment === 'center' ? (pageWidth - imgW) / 2 : marginPtLeft;
    page.drawImage(embeddedImage, {
      x: imgX,
      y: topY - imgH,
      width: imgW,
      height: imgH,
    });
    topY -= imgH + (isLandscape ? 12 : 18) * coverScale;
  }

  // Title
  const titleUpper = bTitle.toUpperCase();
  const maxTitleW = pageWidth - marginPtLeft - marginPtRight;
  let titlePt = (isLandscape ? 36 : 44) * coverScale;
  let titleW = boldFont.widthOfTextAtSize(titleUpper, titlePt);
  while (titleW > maxTitleW && titlePt > 10 * coverScale) {
    titlePt -= 1.5;
    titleW = boldFont.widthOfTextAtSize(titleUpper, titlePt);
  }

  const titleX = alignment === 'center' ? (pageWidth - titleW) / 2 : marginPtLeft;
  page.drawText(titleUpper, {
    x: Math.max(marginPtLeft, titleX),
    y: topY - titlePt,
    size: titlePt,
    font: boldFont,
    color: colTitle,
  });
  topY -= titlePt + (isLandscape ? 10 : 14) * coverScale;

  // Subtitle
  if (subtitle) {
    const subPt = (isLandscape ? 11 : 13) * coverScale;
    const subW = regularFont.widthOfTextAtSize(subtitle, subPt);
    const subX = alignment === 'center' ? (pageWidth - subW) / 2 : marginPtLeft;
    page.drawText(subtitle, {
      x: Math.max(marginPtLeft, subX),
      y: topY - subPt,
      size: subPt,
      font: regularFont,
      color: colArtist,
    });
    topY -= subPt + (isLandscape ? 8 : 10) * coverScale;
  }

  // Dedication
  if (dedicationText) {
    const dedPt = (isLandscape ? 10 : 12) * coverScale;
    const dedStr = `"${dedicationText}"`;
    const dedW = regularFont.widthOfTextAtSize(dedStr, dedPt);
    const dedX = alignment === 'center' ? (pageWidth - dedW) / 2 : marginPtLeft;
    page.drawText(dedStr, {
      x: Math.max(marginPtLeft, dedX),
      y: topY - dedPt,
      size: dedPt,
      font: regularFont,
      color: colArtist,
    });
    topY -= dedPt + (isLandscape ? 10 : 14) * coverScale;
  }

  // URL
  if (displayUrl) {
    const urlPt = (isLandscape ? 13 : 15) * coverScale;
    const urlW = regularFont.widthOfTextAtSize(displayUrl, urlPt);
    const urlX = alignment === 'center' ? (pageWidth - urlW) / 2 : marginPtLeft;
    page.drawText(displayUrl, {
      x: Math.max(marginPtLeft, urlX),
      y: topY - urlPt,
      size: urlPt,
      font: regularFont,
      color: colArtist,
    });
    topY -= urlPt + (isLandscape ? 16 : 24) * coverScale;
  }

  // 3. Middle Section: QR Code or Custom Image
  const availableH = Math.max(60 * coverScale, topY - bottomReservedH);
  const targetCenterY = bottomReservedH + availableH / 2;

  if (embeddedImage && (imagePosition === 'replace-qr' || !showQr)) {
    const maxImgH = Math.min((isLandscape ? 140 : 200) * coverScale, availableH * 0.85);
    const maxImgW = Math.min(
      (isLandscape ? 220 : 300) * coverScale,
      pageWidth - marginPtLeft - marginPtRight,
    );
    const scale = Math.min(maxImgW / embeddedImage.width, maxImgH / embeddedImage.height, 1);
    const imgW = embeddedImage.width * scale;
    const imgH = embeddedImage.height * scale;
    const imgX = (pageWidth - imgW) / 2;
    const imgY = targetCenterY - imgH / 2;

    page.drawImage(embeddedImage, {
      x: imgX,
      y: imgY,
      width: imgW,
      height: imgH,
    });
  } else if (showQr && qrTarget) {
    try {
      const qrData = QRCode.create(qrTarget, { errorCorrectionLevel: 'M' });
      const qrModuleCount = qrData.modules.size;
      const qrMatrix = qrData.modules.data;
      const qrPngBytes = encodeQrMatrixToPng(
        qrMatrix,
        qrModuleCount,
        HIGH_QUALITY_PDF_PROFILE.qrPixelScale,
      );
      const qrImage = await doc.embedPng(qrPngBytes);

      const qrPrintSize = Math.min((isLandscape ? 135 : 175) * coverScale, availableH * 0.78);
      const qrX = (pageWidth - qrPrintSize) / 2;
      const qrY = targetCenterY - qrPrintSize / 2;

      page.drawImage(qrImage, {
        x: qrX,
        y: qrY,
        width: qrPrintSize,
        height: qrPrintSize,
      });

      if (embeddedImage && imagePosition === 'below-qr') {
        const logoH = (isLandscape ? 30 : 40) * coverScale;
        const scale = Math.min(
          (100 * coverScale) / embeddedImage.width,
          logoH / embeddedImage.height,
          1,
        );
        const w = embeddedImage.width * scale;
        const h = embeddedImage.height * scale;
        page.drawImage(embeddedImage, {
          x: (pageWidth - w) / 2,
          y: qrY - h - 10 * coverScale,
          width: w,
          height: h,
        });
      }
    } catch (e) {
      console.error('Failed to draw QR code in PDF cover:', e);
    }
  }
}

// ----------------------------------------------------------------------
// BACK COVER PAGE RENDERING
// ----------------------------------------------------------------------
async function renderBackCoverPage(
  doc: PDFDocument,
  songbookData: SongbookData,
  settings: PrintSettings,
  boldFont: any,
  regularFont: any,
  pageWidth: number,
  pageHeight: number,
  marginPtLeft: number,
  marginPtRight: number,
  marginPtTop: number,
  marginPtBottom: number,
  colTitle: RGB,
  colArtist: RGB,
) {
  const isCustom = settings.backCoverType === 'custom';
  const isLandscape = pageWidth >= pageHeight;
  const coverScale = Math.min(1.42, Math.max(0.62, Math.min(pageWidth, pageHeight) / MM_TO_PT / 210));

  const bTitle =
    isCustom && settings.backCoverTitle?.trim()
      ? settings.backCoverTitle.trim()
      : settings.backCoverTitle?.trim() ||
        songbookData.title ||
        (songbookData as any).name ||
        'SONGBOOK';

  const { displayUrl, qrTarget } = resolveCoverUrl({
    isCustom,
    customUrl: settings.backCoverUrl,
    customQrUrl: settings.backCoverQrUrl,
    songbookUrl: songbookData.url,
    songbookShortUrl: songbookData.shortUrl,
    songbookSlug: songbookData.slug,
  });

  const subtitle = settings.backCoverSubtitle?.trim();
  const dedicationText =
    settings.backCoverShowDedication !== false ? settings.backCoverDedication?.trim() : undefined;

  const showQr = settings.backCoverShowQr !== false;

  const showFooter = Boolean(settings.backCoverShowFooter);
  const footerText =
    isCustom && settings.backCoverFooterText !== undefined
      ? settings.backCoverFooterText
      : settings.backCoverFooterText || '';

  const customImage = settings.backCoverCustomImage;
  const imagePosition = settings.backCoverImagePosition || 'replace-qr';
  const alignment = settings.backCoverAlignment || 'center';

  // Palette matching web preview
  const colSeparator = hexToPdfRgb(settings.separatorLineColor, '#e4e4e7');

  const page = doc.addPage([pageWidth, pageHeight]);

  const embeddedImage = customImage ? await embedCoverImage(doc, customImage) : null;

  // 1. Bottom Section (Footer Attribution)
  let bottomReservedH = 0;
  const footerLines = showFooter && footerText ? footerText.split('\n') : [];
  const footerPt = (isLandscape ? 7.5 : 8.5) * coverScale;

  let footY = Math.max(
    marginPtBottom + (isLandscape ? 8 : 12) * coverScale,
    (isLandscape ? 28 : 36) * coverScale,
  );
  if (showFooter && footerLines.length > 0) {
    for (let i = footerLines.length - 1; i >= 0; i--) {
      const line = footerLines[i].trim().replace(/❤️/g, '♥');
      if (!line) continue;
      const lineW = regularFont.widthOfTextAtSize(line, footerPt);
      const x = alignment === 'center' ? (pageWidth - lineW) / 2 : marginPtLeft;
      page.drawText(line, {
        x: Math.max(marginPtLeft, x),
        y: footY,
        size: footerPt,
        font: regularFont,
        color: colArtist,
        opacity: 0.75,
      });
      footY += footerPt + 3 * coverScale;
    }

    const dividerY = footY + (isLandscape ? 6 : 10) * coverScale;
    const divWidth = Math.min(
      pageWidth - marginPtLeft - marginPtRight,
      (isLandscape ? 480 : 420) * coverScale,
    );
    const divStartX = alignment === 'center' ? (pageWidth - divWidth) / 2 : marginPtLeft;
    page.drawLine({
      start: { x: divStartX, y: dividerY },
      end: { x: divStartX + divWidth, y: dividerY },
      thickness: 0.5,
      color: colSeparator,
      opacity: 0.3,
    });
    bottomReservedH = dividerY + 12 * coverScale;
  } else {
    bottomReservedH = marginPtBottom + 12 * coverScale;
  }

  // 2. Top Section (Title, Subtitle, URL, Header Image)
  let topY =
    pageHeight -
    Math.max(marginPtTop + (isLandscape ? 15 : 25) * coverScale, (isLandscape ? 60 : 100) * coverScale);

  if (embeddedImage && imagePosition === 'above-title') {
    const maxLogoH = (isLandscape ? 50 : 70) * coverScale;
    const maxLogoW = 180 * coverScale;
    const scale = Math.min(maxLogoW / embeddedImage.width, maxLogoH / embeddedImage.height, 1);
    const imgW = embeddedImage.width * scale;
    const imgH = embeddedImage.height * scale;
    const imgX = alignment === 'center' ? (pageWidth - imgW) / 2 : marginPtLeft;
    page.drawImage(embeddedImage, {
      x: imgX,
      y: topY - imgH,
      width: imgW,
      height: imgH,
    });
    topY -= imgH + (isLandscape ? 12 : 18) * coverScale;
  }

  const titleUpper = bTitle.toUpperCase();
  const maxTitleW = pageWidth - marginPtLeft - marginPtRight;
  let titlePt = (isLandscape ? 36 : 44) * coverScale;
  let titleW = boldFont.widthOfTextAtSize(titleUpper, titlePt);
  while (titleW > maxTitleW && titlePt > 10 * coverScale) {
    titlePt -= 1.5;
    titleW = boldFont.widthOfTextAtSize(titleUpper, titlePt);
  }

  const titleX = alignment === 'center' ? (pageWidth - titleW) / 2 : marginPtLeft;
  page.drawText(titleUpper, {
    x: Math.max(marginPtLeft, titleX),
    y: topY - titlePt,
    size: titlePt,
    font: boldFont,
    color: colTitle,
  });
  topY -= titlePt + (isLandscape ? 10 : 14) * coverScale;

  if (subtitle) {
    const subPt = (isLandscape ? 11 : 13) * coverScale;
    const subW = regularFont.widthOfTextAtSize(subtitle, subPt);
    const subX = alignment === 'center' ? (pageWidth - subW) / 2 : marginPtLeft;
    page.drawText(subtitle, {
      x: Math.max(marginPtLeft, subX),
      y: topY - subPt,
      size: subPt,
      font: regularFont,
      color: colTitle,
      opacity: 0.8,
    });
    topY -= subPt + (isLandscape ? 8 : 10) * coverScale;
  }

  if (dedicationText) {
    const dedPt = (isLandscape ? 10 : 12) * coverScale;
    const dedStr = `"${dedicationText}"`;
    const dedW = regularFont.widthOfTextAtSize(dedStr, dedPt);
    const dedX = alignment === 'center' ? (pageWidth - dedW) / 2 : marginPtLeft;
    page.drawText(dedStr, {
      x: Math.max(marginPtLeft, dedX),
      y: topY - dedPt,
      size: dedPt,
      font: regularFont,
      color: colArtist,
    });
    topY -= dedPt + (isLandscape ? 10 : 14) * coverScale;
  }

  if (displayUrl) {
    const urlPt = (isLandscape ? 13 : 15) * coverScale;
    const urlW = regularFont.widthOfTextAtSize(displayUrl, urlPt);
    const urlX = alignment === 'center' ? (pageWidth - urlW) / 2 : marginPtLeft;
    page.drawText(displayUrl, {
      x: Math.max(marginPtLeft, urlX),
      y: topY - urlPt,
      size: urlPt,
      font: regularFont,
      color: colTitle,
      opacity: 0.8,
    });
    topY -= urlPt + (isLandscape ? 16 : 24) * coverScale;
  }

  // 3. Middle Section: QR Code or Custom Image
  const availableH = Math.max(60 * coverScale, topY - bottomReservedH);
  const targetCenterY = bottomReservedH + availableH / 2;

  if (embeddedImage && (imagePosition === 'replace-qr' || !showQr)) {
    const maxImgH = Math.min((isLandscape ? 140 : 200) * coverScale, availableH * 0.78);
    const maxImgW = Math.min(
      (isLandscape ? 220 : 300) * coverScale,
      pageWidth - marginPtLeft - marginPtRight,
    );
    const scale = Math.min(maxImgW / embeddedImage.width, maxImgH / embeddedImage.height, 1);
    const imgW = embeddedImage.width * scale;
    const imgH = embeddedImage.height * scale;
    const imgX = alignment === 'center' ? (pageWidth - imgW) / 2 : marginPtLeft;
    const imgY = targetCenterY - imgH / 2;

    page.drawImage(embeddedImage, {
      x: imgX,
      y: imgY,
      width: imgW,
      height: imgH,
    });
  } else if (showQr && qrTarget) {
    try {
      const qrData = QRCode.create(qrTarget, { errorCorrectionLevel: 'M' });
      const qrModuleCount = qrData.modules.size;
      const qrMatrix = qrData.modules.data;
      const qrPngBytes = encodeQrMatrixToPng(
        qrMatrix,
        qrModuleCount,
        HIGH_QUALITY_PDF_PROFILE.qrPixelScale,
      );
      const qrImage = await doc.embedPng(qrPngBytes);

      const qrPrintSize = Math.min((isLandscape ? 135 : 175) * coverScale, availableH * 0.78);
      const qrX = alignment === 'center' ? (pageWidth - qrPrintSize) / 2 : marginPtLeft;
      const qrY = targetCenterY - qrPrintSize / 2;

      page.drawImage(qrImage, {
        x: qrX,
        y: qrY,
        width: qrPrintSize,
        height: qrPrintSize,
      });

      if (embeddedImage && imagePosition === 'below-qr') {
        const logoH = (isLandscape ? 30 : 40) * coverScale;
        const scale = Math.min(
          (100 * coverScale) / embeddedImage.width,
          logoH / embeddedImage.height,
          1,
        );
        const w = embeddedImage.width * scale;
        const h = embeddedImage.height * scale;
        page.drawImage(embeddedImage, {
          x: (pageWidth - w) / 2,
          y: qrY - h - 10 * coverScale,
          width: w,
          height: h,
        });
      }
    } catch (e) {
      console.error('Failed to draw QR code in PDF back cover:', e);
    }
  }
}

self.onmessage = async (e: MessageEvent<WorkerInMessage>) => {
  const { type } = e.data;
  if (type === 'CANCEL') {
    const cancelJobId = e.data.payload?.jobId;
    if (cancelJobId === undefined || cancelJobId === activeJobId) {
      activeJobId++;
    }
    return;
  }
  if (type !== 'GENERATE_PDF') return;

  const payload = e.data.payload;
  const jobId = payload.jobId ?? ++activeJobId;
  activeJobId = jobId;

  let lastProgressAt = 0;
  let lastProgressPhase = '';
  let lastProgressSection = '';
  let sectionFlags: {
    includeFrontCover?: boolean;
    includeToc?: boolean;
    includeBackCover?: boolean;
    includeImposition?: boolean;
  } = {};
  const postProgress = (progress: Omit<WorkerProgressMessage['payload'], 'jobId'>, force = false) => {
    if (jobId !== activeJobId) return;
    const now = performance.now();
    const nextSection = progress.section ?? '';
    if (
      !force &&
      progress.percent < 100 &&
      progress.phase === lastProgressPhase &&
      nextSection === lastProgressSection &&
      now - lastProgressAt < 50
    ) {
      return;
    }
    lastProgressAt = now;
    lastProgressPhase = progress.phase;
    lastProgressSection = nextSection;
    self.postMessage({
      type: 'PROGRESS',
      payload: { ...sectionFlags, ...progress, jobId },
    } as WorkerOutMessage);
  };

  let lastYieldAt = performance.now();
  const yieldIfNeeded = async (): Promise<boolean> => {
    if (jobId !== activeJobId) return false;
    const now = performance.now();
    if (now - lastYieldAt >= 30) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      lastYieldAt = performance.now();
    }
    return jobId === activeJobId;
  };

  try {
    const {
      songbookData: directData,
      songbookDataTransferred,
      settings,
      fontRegularUrl,
      fontBoldUrl,
      fontItalicUrl,
      fontBoldItalicUrl,
    } = payload;

    // 0. Bottleneck Audit: Zero-Copy Serialization Recovery
    // If data was transferred as a binary buffer, decode and parse it asynchronously
    let songbookData: SongbookData;
    if (songbookDataTransferred) {
      const decoded = new TextDecoder().decode(songbookDataTransferred);
      songbookData = JSON.parse(decoded);
    } else if (directData) {
      songbookData = directData;
    } else {
      throw new Error('No songbook data provided to worker.');
    }

    const rawSongs =
      songbookData.songs ||
      (songbookData as any).items ||
      (songbookData as any).songbookSongs?.map((i: any) => i.song) ||
      [];
    const totalSongs = rawSongs.length;
    const bookTitle = songbookData.title || songbookData.name || 'Songbook';
    const hasFrontCover = settings.showFrontCover !== false && totalSongs > 0;
    const hasToc =
      settings.showTableOfContents !== false &&
      settings.showToc !== false &&
      settings.showIndex !== false &&
      totalSongs > 0;
    const hasBackCover = settings.showBackCover !== false && totalSongs > 0;
    const pageMetrics = getLogicalPageMetrics(settings);
    const hasImposition = Boolean(pageMetrics.isComposedSheet && totalSongs > 0);

    sectionFlags = {
      includeFrontCover: hasFrontCover,
      includeToc: hasToc,
      includeBackCover: hasBackCover,
      includeImposition: hasImposition,
    };

    let estimatedTotalPages =
      (hasFrontCover ? 1 : 0) + (hasToc ? 1 : 0) + totalSongs + (hasBackCover ? 1 : 0);

    postProgress(
      {
        percent: 2,
        phase: 'fonts',
        section: 'setup',
        message: 'Processing song metadata...',
        currentPage: 0,
        estimatedTotalPages,
        totalSongs,
      },
      true,
    );

    // 0.5. Metadata Normalization with time-sliced yields
    const songs: Song[] = new Array(rawSongs.length);
    for (let i = 0; i < rawSongs.length; i++) {
      if (i > 0 && i % 200 === 0 && !(await yieldIfNeeded())) return;
      const s = rawSongs[i];
      songs[i] = {
        id: s.id || i + 1,
        title: s.title || s.name || `Song ${i + 1}`,
        name: s.title || s.name || `Song ${i + 1}`,
        author: s.author || s.authorLabel || s.artist || '',
        authorLabel: s.authorLabel,
        artist: s.artist || s.authorLabel || s.author || s.interpreter || '',
        interpreter: s.interpreter,
        content: s.content || s.lyrics || s.text || '',
        rating: s.rating,
        key: s.tonalKey || s.key || s.originalKey,
        tonalKey: s.tonalKey || s.key || s.originalKey,
        originalKey: s.originalKey,
        capo: s.capo,
        tempo: s.tempo,
      };
    }

    postProgress(
      {
        percent: 5,
        phase: 'fonts',
        section: 'setup',
        message: 'Loading embedded Unicode typography...',
        currentPage: 0,
        estimatedTotalPages,
        totalSongs,
      },
      true,
    );

    // 1. Create PDF Document and register fontkit
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);

    // 2. Fetch all 4 TrueType font variants (cached in memory across warm worker runs)
    const [regularBytes, boldBytes, italicBytes, boldItalicBytes] = await Promise.all([
      fetchFontBytes(
        fontRegularUrl,
        'https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/latin-400-normal.ttf',
      ),
      fetchFontBytes(
        fontBoldUrl,
        'https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/latin-700-normal.ttf',
      ),
      HIGH_QUALITY_PDF_PROFILE.embedItalicFonts && fontItalicUrl
        ? fetchFontBytes(
            fontItalicUrl,
            'https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/latin-400-italic.ttf',
          ).catch(() => null)
        : Promise.resolve(null),
      HIGH_QUALITY_PDF_PROFILE.embedItalicFonts && fontBoldItalicUrl
        ? fetchFontBytes(
            fontBoldItalicUrl,
            'https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/latin-700-italic.ttf',
          ).catch(() => null)
        : Promise.resolve(null),
    ]);

    if (jobId !== activeJobId) return;

    const [regularFontRaw, boldFontRaw, italicFontRaw, boldItalicFontRaw] = await Promise.all([
      doc.embedFont(regularBytes, { subset: true }),
      doc.embedFont(boldBytes, { subset: true }),
      italicBytes ? doc.embedFont(italicBytes, { subset: true }) : Promise.resolve(null),
      boldItalicBytes ? doc.embedFont(boldItalicBytes, { subset: true }) : Promise.resolve(null),
    ]);

    if (jobId !== activeJobId) return;

    const regularFont = attachFontWidthCache(regularFontRaw, 'regular');
    const boldFont = attachFontWidthCache(boldFontRaw, 'bold');
    const italicFont = italicFontRaw ? attachFontWidthCache(italicFontRaw, 'italic') : regularFont;
    const boldItalicFont = boldItalicFontRaw
      ? attachFontWidthCache(boldItalicFontRaw, 'boldItalic')
      : italicFontRaw
        ? italicFont
        : boldFont;

    postProgress(
      {
        percent: 7,
        phase: 'fonts',
        section: 'setup',
        message: 'Preparing layout geometry...',
        currentPage: 0,
        estimatedTotalPages,
        totalSongs,
      },
      true,
    );

    // Ratio between CSS pixels (96 DPI) and PDF points (72 DPI)
    // In preview, 1px on screen corresponds to 0.75 pt in PDF document space.
    // Applying this mathematical scale ensures 100% optical consistency with the CSS preview!
    const ptPerPx = 72 / 96; // 0.75
    const mmToPt = MM_TO_PT;

    // Logical page setup (either physical sheet or N-up cell scaled proportionally)
    const pageWidth = pageMetrics.logicalWidthPt;
    const pageHeight = pageMetrics.logicalHeightPt;
    const isLandscape = pageMetrics.logicalOrientation === 'landscape';

    // Palette (matching preview styles exactly)
    const colTitle = hexToPdfRgb(settings.titleColor, '#18181b');
    const colArtist = hexToPdfRgb(settings.artistColor, '#52525b');
    const colLyrics = hexToPdfRgb(settings.lyricsColor, '#18181b');
    const colChords = hexToPdfRgb(settings.chordsColor, '#d97706');
    const colMarker = hexToPdfRgb(settings.markerColor, '#71717a');
    const colSectionLine = hexToPdfRgb(settings.sectionLineColor, '#a1a1aa');
    const colRefrainLine = hexToPdfRgb(
      settings.refrainLineColor || settings.chordsColor,
      '#2563eb',
    );
    const colToc = hexToPdfRgb(settings.tocColor || settings.lyricsColor, '#18181b');
    const colTocArtist = hexToPdfRgb(settings.tocArtistColor || settings.artistColor, '#52525b');
    const colBadgeBg = hexToPdfRgb('#27272a');
    const colWhite = rgb(1, 1, 1);

    // ----------------------------------------------------
    // 2.5 FRONT COVER / TITLE PAGE (PAGE 1)
    // ----------------------------------------------------
    if (settings.showFrontCover !== false && songs.length > 0) {
      postProgress(
        {
          percent: 8,
          phase: 'cover',
          section: 'front-cover',
          message: 'Rendering Front Cover...',
          currentPage: 1,
          estimatedTotalPages,
          totalSongs,
        },
        true,
      );

      const frontMargins = getPageMargins(settings, 0);
      const frontPtLeft = frontMargins.left * mmToPt;
      const frontPtRight = frontMargins.right * mmToPt;
      const frontPtTop = frontMargins.top * mmToPt;
      const frontPtBottom = frontMargins.bottom * mmToPt;

      await renderFrontCoverPage(
        doc,
        songbookData,
        settings,
        boldFont,
        regularFont,
        pageWidth,
        pageHeight,
        frontPtLeft,
        frontPtRight,
        frontPtTop,
        frontPtBottom,
        colTitle,
        colArtist,
        colSectionLine,
      );
    }

    // ----------------------------------------------------
    // 3. Table of Contents (Matching SongbookPreview.tsx TOC)
    // ----------------------------------------------------
    if (
      settings.showTableOfContents !== false &&
      settings.showToc !== false &&
      settings.showIndex !== false &&
      songs.length > 0
    ) {
      const tocItems: Array<{
        song?: Song;
        originalIndex: number;
        title: string;
        artist?: string;
        groupLetter?: string;
      }> = songs.map((s, idx) => ({
        song: s,
        originalIndex: idx,
        title: s.title || `Song ${idx + 1}`,
        artist: s.artist || s.author || '',
      }));

      if (settings.indexSortOrder === 'alphabetical') {
        const getSortKey = (t: string) => t.trim().replace(/^["'„“\(\[\{]+/, '');
        tocItems.sort((a, b) => getSortKey(a.title).localeCompare(getSortKey(b.title), 'cs'));

        if (settings.tocAlphabeticalGrouping) {
          let currentLetter = '';
          for (const item of tocItems) {
            const cleanTitle = getSortKey(item.title);
            const upper = cleanTitle.toUpperCase();
            const isCh = upper.startsWith('CH');
            const firstChar = upper.charAt(0) || '#';
            const map: Record<string, string> = {
              Á: 'A',
              É: 'E',
              Í: 'I',
              Ó: 'O',
              Ú: 'U',
              Ý: 'Y',
              Ů: 'U',
              Ä: 'A',
              Ö: 'O',
              Ü: 'U',
              Ë: 'E',
            };
            let letter = isCh ? 'CH' : map[firstChar] || firstChar;
            letter = isCh ? 'CH' : /^[A-Z0-9ČĎŇŘŠŤŽ]$/i.test(letter) ? letter : '#';
            if (letter !== currentLetter) {
              currentLetter = letter;
              item.groupLetter = currentLetter;
            }
          }
        }
      }

      const hasFrontCover = settings.showFrontCover !== false && songs.length > 0;
      const tocStartPageIndex = hasFrontCover ? 1 : 0;
      const tocBaseMargins = getPageMargins(settings, tocStartPageIndex);
      const tocMarginPtTop = tocBaseMargins.top * mmToPt;
      const tocMarginPtBottom = tocBaseMargins.bottom * mmToPt;
      const tocPrintableHeight = pageHeight - tocMarginPtTop - tocMarginPtBottom;

      const safeTitleSize = Number(settings.titleFontSize) || 16;
      const safeTocSize =
        Number(settings.tocFontSize) || Number(settings.lyricsFontSize) * 0.95 || 12;

      const tocTitlePt = Math.round(safeTitleSize * 1.15) * ptPerPx;
      const tocItemPt = safeTocSize * ptPerPx;

      const rowLineHeight = 1.35;
      const rowLineHeightPx = Math.ceil(safeTocSize * rowLineHeight);
      const singleItemHeightPx = rowLineHeightPx + 4;
      const singleItemHeightPt = singleItemHeightPx * ptPerPx;
      const dividerTotalHeightPt = 7 * ptPerPx;
      const tocLineHeight = singleItemHeightPt;

      const tocCols = isLandscape ? 3 : 2;
      const tocColGap = (tocCols >= 3 ? 28 : 36) * ptPerPx;

      const hasLetterGrouping =
        settings.indexSortOrder === 'alphabetical' && !!settings.tocAlphabeticalGrouping;
      const showDividers = hasLetterGrouping && settings.tocGroupDividers !== false;

      const headerHPt = (Math.ceil(Math.round(safeTitleSize * 1.15) * 1.2) + 10) * ptPerPx;
      const bottomSafetyBufferPt = 2 * ptPerPx;

      const availableHeightPt = Math.max(
        80 * ptPerPx,
        tocPrintableHeight - headerHPt - bottomSafetyBufferPt,
      );

      const tocPagesData: Array<{
        items: typeof tocItems;
        columnsData: (typeof tocItems)[];
        isFirst: boolean;
        pageIndex: number;
      }> = [];

      let offset = 0;
      let tocPageNum = 1;
      const totalItems = tocItems.length;

      while (offset < totalItems) {
        if (tocPageNum > 1 && !(await yieldIfNeeded())) return;

        const isFirst = tocPageNum === 1;
        const availH = availableHeightPt;
        const remaining = totalItems - offset;

        const maxPossible = Math.min(remaining, Math.ceil(availH / singleItemHeightPt) * tocCols);
        let lo = 1;
        let hi = maxPossible;
        let K = 1;

        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const candidateItems = tocItems.slice(offset, offset + mid);
          const cols = balanceColumns(candidateItems, tocCols);
          let maxColH = 0;
          for (let cIdx = 0; cIdx < cols.length; cIdx++) {
            const h = getColumnHeight(cols[cIdx], showDividers, singleItemHeightPt, dividerTotalHeightPt);
            if (h > maxColH) maxColH = h;
          }

          if (maxColH <= availH) {
            K = mid;
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }

        // Orphan letter group guard: avoid ending a non-final page with a lone group header letter
        while (
          K > 1 &&
          offset + K < totalItems &&
          tocItems[offset + K - 1].groupLetter
        ) {
          K--;
        }

        const pageItems = tocItems.slice(offset, offset + K);
        const cols = balanceColumns(pageItems, tocCols);

        tocPagesData.push({
          items: pageItems,
          columnsData: cols,
          isFirst,
          pageIndex: tocPageNum,
        });

        offset += K;
        tocPageNum++;
      }

      estimatedTotalPages =
        (hasFrontCover ? 1 : 0) + tocPagesData.length + totalSongs + (hasBackCover ? 1 : 0);

      // Render TOC Pages
      for (let p = 0; p < tocPagesData.length; p++) {
        const tocPageInfo = tocPagesData[p];
        const currentTocPageIndex = tocStartPageIndex + p;
        const tocPageMargins = getPageMargins(settings, currentTocPageIndex);
        const pMarginPtLeft = tocPageMargins.left * mmToPt;
        const pMarginPtRight = tocPageMargins.right * mmToPt;
        const pMarginPtTop = tocPageMargins.top * mmToPt;
        const pPrintableWidth = pageWidth - pMarginPtLeft - pMarginPtRight;
        const pColWidth = (pPrintableWidth - (tocCols - 1) * tocColGap) / tocCols;

        const page = doc.addPage([pageWidth, pageHeight]);
        postProgress(
          {
            percent: Math.round(10 + ((p + 1) / Math.max(1, tocPagesData.length)) * 4),
            phase: 'toc',
            section: 'toc',
            message:
              tocPagesData.length > 1
                ? `Rendering Table of Contents (page ${p + 1}/${tocPagesData.length})...`
                : 'Rendering Table of Contents...',
            currentPage: doc.getPageCount(),
            estimatedTotalPages,
            totalSongs,
          },
          true,
        );
        let currentY = pageHeight - pMarginPtTop;

        // Header Centered (consistent layout across all TOC pages, matching preview)
        const titleUpper = bookTitle.toUpperCase();
        const titleW = boldFont.widthOfTextAtSize(titleUpper, tocTitlePt);
        page.drawText(titleUpper, {
          x: pMarginPtLeft + (pPrintableWidth - Math.min(pPrintableWidth, titleW)) / 2,
          y: currentY - tocTitlePt,
          size: tocTitlePt,
          font: boldFont,
          color: colTitle,
        });

        currentY -= headerHPt;

        // Distribute pageItems across tocCols with proper column balancing
        const columnsData = tocPageInfo.columnsData || balanceColumns(tocPageInfo.items, tocCols);
        const hasLetterGrouping =
          settings.indexSortOrder === 'alphabetical' && !!settings.tocAlphabeticalGrouping;
        const letterColPt = hasLetterGrouping ? 1.85 * tocItemPt : 0;
        const numColWidth =
          (songs.length >= 100 ? 2.8 : songs.length >= 10 ? 2.1 : 1.5) * tocItemPt;
        const colPadLeft = 2 * ptPerPx;

        for (let c = 0; c < tocCols; c++) {
          const colItems = columnsData[c] || [];
          const colX = pMarginPtLeft + c * (pColWidth + tocColGap);
          let rowY = currentY;
          for (let itemIdx = 0; itemIdx < colItems.length; itemIdx++) {
            const item = colItems[itemIdx];

            if (showDividers && item.groupLetter && itemIdx > 0) {
              const divPad = 3.5 * ptPerPx;
              rowY -= divPad;
              page.drawLine({
                start: { x: colX + colPadLeft, y: rowY },
                end: { x: colX + pColWidth - 2 * ptPerPx, y: rowY },
                thickness: 0.5,
                color: colSectionLine,
                opacity: 0.35,
              });
              rowY -= divPad;
            }

            if (hasLetterGrouping && item.groupLetter) {
              // Draw group letter in its dedicated letter slot with safe left clearance
              page.drawText(item.groupLetter, {
                x: colX + colPadLeft,
                y: rowY - tocItemPt,
                size: tocItemPt * 1.05,
                font: boldFont,
                color: colTitle,
              });
            }

            // Song Number right aligned within its column block (after letter slot)
            const numStartX = colX + colPadLeft + letterColPt;
            const numStr = `${item.originalIndex + 1}.`;
            const numW = boldFont.widthOfTextAtSize(numStr, tocItemPt);
            page.drawText(numStr, {
              x: numStartX + numColWidth - numW - 3 * ptPerPx,
              y: rowY - tocItemPt,
              size: tocItemPt,
              font: boldFont,
              color: colTitle,
            });

            // Song Title & Artist (after number block)
            const titleStartX = numStartX + numColWidth;
            const titleStr = item.title;
            const artistStr = item.artist ? ` - ${item.artist}` : '';
            const maxTextW = pColWidth - (titleStartX - colX) - 4 * ptPerPx;

            let displayTitle = titleStr;
            let titleW = boldFont.widthOfTextAtSize(displayTitle, tocItemPt);
            const artistPt = tocItemPt * 0.92;
            let displayArtist = artistStr;
            let artistW = displayArtist
              ? regularFont.widthOfTextAtSize(displayArtist, artistPt)
              : 0;

            // If combined text overflows column width, smoothly truncate via binary search
            if (titleW + artistW > maxTextW) {
              if (displayArtist) {
                const availForArtist = maxTextW - titleW;
                if (availForArtist > regularFont.widthOfTextAtSize('...', artistPt)) {
                  const res = truncateTextToWidth(displayArtist, availForArtist, regularFont, artistPt);
                  displayArtist = res.text;
                  artistW = res.width;
                } else {
                  displayArtist = '';
                  artistW = 0;
                }
              }
              if (titleW + artistW > maxTextW) {
                displayArtist = '';
                artistW = 0;
                const res = truncateTextToWidth(displayTitle, maxTextW, boldFont, tocItemPt);
                displayTitle = res.text;
                titleW = res.width;
              }
            }

            // Draw Title
            page.drawText(displayTitle, {
              x: titleStartX,
              y: rowY - tocItemPt,
              size: tocItemPt,
              font: boldFont,
              color: colToc,
            });

            // Draw Artist
            if (displayArtist) {
              page.drawText(displayArtist, {
                x: titleStartX + titleW,
                y: rowY - tocItemPt,
                size: artistPt,
                font: regularFont,
                color: colTocArtist,
              });
            }

            rowY -= tocLineHeight;
          }
        }
      }
    }

    // ----------------------------------------------------
    // 4. Song Pages (Exact parity with SongDisplay.tsx)
    // ----------------------------------------------------
    const layoutSettingsSignature = JSON.stringify([
      settings.pageFormat,
      settings.orientation,
      settings.sheetFormat,
      settings.sheetOrientation,
      settings.pagesPerSheet,
      settings.impositionMode,
      settings.columns,
      settings.smartFit,
      settings.smartSectionFilling,
      settings.maxLineHeight,
      settings.sectionMarginCap,
      settings.lineHeight,
      settings.sectionMargin,
      settings.maxScaleMultiplier,
      settings.maxAutoFontSize,
      settings.maxFontSizePx,
      settings.showChords,
      settings.showSongMeta !== false,
      settings.lyricsFontSize,
      settings.chordsFontSize,
      settings.titleFontSize,
      settings.artistFontSize,
      settings.pageMargin,
      settings.pageMarginTopBottom,
      settings.pageMarginLeftRight,
      settings.pageMarginTop,
      settings.pageMarginBottom,
      settings.pageMarginLeft,
      settings.pageMarginRight,
      settings.pageMarginInner,
      settings.pageMarginOuter,
      settings.bookMode,
      settings.showSectionLines,
      settings.lyricsItalic,
      settings.chordsItalic,
      pageMetrics.logicalWidthPt,
      pageMetrics.logicalHeightPt,
    ]);

    for (let sIdx = 0; sIdx < songs.length; sIdx++) {
      // Time-sliced yield keeps worker responsive & immediately aborts superseded jobs
      if (sIdx > 0 && !(await yieldIfNeeded())) return;

      const song = songs[sIdx];
      const songNum = sIdx + 1;

      const songText = song.text || song.content || song.lyrics || '';
      const sections: SongSection[] = getParsedSongCached(songText);

      const {
        title: titleStr,
        inlineSuffix,
        wrappedSubtitle,
        hasSubtitle,
      } = getSongHeadingParts(song, `Song ${songNum}`);

      const songMeta =
        settings.showSongMeta !== false
          ? getSongMetaInfo(song)
          : { key: '', capo: '', parts: [], label: '' };

      const lyricsFontToUse = settings.lyricsItalic && italicFont ? italicFont : regularFont;
      const chordsFontToUse = settings.chordsItalic && boldItalicFont ? boldItalicFont : boldFont;
      const pdfFontMetrics = createPdfFontMetricsProvider(
        {
          regular: regularFont,
          bold: boldFont,
          italic: italicFont || regularFont,
          boldItalic: boldItalicFont || boldFont,
        },
        ptPerPx,
        'pdf-inter',
      );

      // Standard song page margins for this song index, accounting for preceding cover/toc pages
      const songDocPageIndex = doc.getPageCount();

      // Unified solver computes exact heading wrap, scale, greedy column splits, and spacing
      const layoutBaseKey = `v2|${layoutSettingsSignature}|${titleStr}|${inlineSuffix}|${songMeta.label}|${songText}`;
      const cachedLayoutBase = songLayoutCache.get(layoutBaseKey);
      const solvedBase = cachedLayoutBase
        ? cachedLayoutBase.solved
        : solveSongLayout(sections, settings, {
            heading: {
              title: titleStr,
              inlineSuffix,
              metaLabel: songMeta.label,
              hasTitle: Boolean(titleStr),
              hasArtist: hasSubtitle,
            },
            metrics: pdfFontMetrics,
            docPageIndex: songDocPageIndex,
          });
      if (!cachedLayoutBase) {
        if (songLayoutCache.size >= MAX_SONG_LAYOUT_CACHE) {
          const oldestKey = songLayoutCache.keys().next().value;
          if (oldestKey !== undefined) songLayoutCache.delete(oldestKey);
        }
        songLayoutCache.set(layoutBaseKey, { solved: solvedBase });
      }

      const scale = solvedBase.scale;

      // Font sizes matching CSS preview variables exactly:
      // --title-size: settings.titleFontSize px
      // --artist-size: settings.artistFontSize px
      // --lyrics-size: (settings.lyricsFontSize * scale) px
      // --chords-size: (settings.chordsFontSize * scale) px
      const titlePt = (Number(settings.titleFontSize) || 16) * ptPerPx;
      const artistPt = (Number(settings.artistFontSize) || 16) * ptPerPx;
      let lyricsPt = (Number(settings.lyricsFontSize) || 12) * scale * ptPerPx;
      let chordsPt = (Number(settings.chordsFontSize) || 12) * scale * ptPerPx;
      const songMargins = getPageMargins(settings, songDocPageIndex);
      const songMarginPtLeft = songMargins.left * mmToPt;
      const songMarginPtRight = songMargins.right * mmToPt;
      const songMarginPtTop = songMargins.top * mmToPt;
      const songMarginPtBottom = songMargins.bottom * mmToPt;
      const printableWidth = pageWidth - songMarginPtLeft - songMarginPtRight;

      // Add fresh page
      let page = doc.addPage([pageWidth, pageHeight]);
      const currentSongPage = doc.getPageCount();
      estimatedTotalPages = Math.max(
        estimatedTotalPages,
        currentSongPage + (totalSongs - songNum) + (hasBackCover ? 1 : 0),
      );

      postProgress(
        {
          percent: Math.round(15 + (songNum / totalSongs) * 78),
          phase: 'songs',
          section: 'songs',
          message: `Rendering song ${songNum}/${totalSongs}: ${song.title}`,
          currentPage: currentSongPage,
          estimatedTotalPages,
          currentSongIndex: songNum,
          totalSongs,
          currentSongTitle: song.title,
        },
        sIdx === 0 || songNum === totalSongs,
      );
      let currentY = pageHeight - songMarginPtTop;

      // 4A. Song Number Badge (26px x 26px dark rounded box)
      const numPos = settings.pageNumberPosition || 'outer';
      if (numPos !== 'none') {
        const badgeSize = 26 * ptPerPx;
        let badgeX = songMarginPtLeft;
        if (numPos === 'left') {
          badgeX = songMarginPtLeft;
        } else if (numPos === 'right') {
          badgeX = pageWidth - songMarginPtRight - badgeSize;
        } else {
          // 'outer': in facing pages layout (Book Mode), odd physical pages (recto) have outer margin on the right,
          // even physical pages (verso) have outer margin on the left.
          // When Book Mode is off, page numbers are always on the right side of the page.
          const isRightSpread = songDocPageIndex % 2 === 0;
          const isRight = settings.bookMode ? isRightSpread : true;
          badgeX = isRight ? pageWidth - songMarginPtRight - badgeSize : songMarginPtLeft;
        }

        const badgeY = currentY - badgeSize;
        const badgeR = 5 * ptPerPx; // rounded-lg radius matching preview
        // Use relative SVG path (0 to badgeSize) and pass (x, y) to drawSvgPath so Y-inversion maps accurately
        const r = badgeR;
        const s = badgeSize;
        const badgePath =
          `M ${r} 0 ` +
          `L ${s - r} 0 ` +
          `A ${r} ${r} 0 0 1 ${s} ${r} ` +
          `L ${s} ${s - r} ` +
          `A ${r} ${r} 0 0 1 ${s - r} ${s} ` +
          `L ${r} ${s} ` +
          `A ${r} ${r} 0 0 1 0 ${s - r} ` +
          `L 0 ${r} ` +
          `A ${r} ${r} 0 0 1 ${r} 0 Z`;
        page.drawSvgPath(badgePath, {
          x: badgeX,
          y: badgeY + badgeSize,
          color: colBadgeBg,
        });

        const numStr = String(songNum);
        const numPt = 12 * ptPerPx;
        const numW = boldFont.widthOfTextAtSize(numStr, numPt);
        const numH = numPt * 0.72;
        page.drawText(numStr, {
          x: badgeX + (badgeSize - numW) / 2,
          y: badgeY + (badgeSize - numH) / 2,
          size: numPt,
          font: boldFont,
          color: colWhite,
        });
      }

      // 4B. Centered Song Title, Author & Key/Capo Block (matching preview)
      const metaPt = artistPt * 0.72;
      const metaGap = songMeta.label ? 8 * ptPerPx : 0;
      const wTitle = boldFont.widthOfTextAtSize(titleStr, titlePt);
      const wInlineSuffix = inlineSuffix
        ? boldFont.widthOfTextAtSize(inlineSuffix, artistPt)
        : 0;
      const wMeta = songMeta.label ? regularFont.widthOfTextAtSize(songMeta.label, metaPt) : 0;
      const totalHeaderW = wTitle + wInlineSuffix + (songMeta.label ? metaGap + wMeta : 0);
      const headerMaxW = printableWidth - 64 * ptPerPx;

      if (totalHeaderW <= headerMaxW) {
        // Fits comfortably on a single centered line
        const headerStartX = songMarginPtLeft + (printableWidth - totalHeaderW) / 2;
        page.drawText(titleStr, {
          x: headerStartX,
          y: currentY - titlePt,
          size: titlePt,
          font: boldFont,
          color: colTitle,
        });

        let cursorX = headerStartX + wTitle;
        if (inlineSuffix) {
          page.drawText(inlineSuffix, {
            x: cursorX,
            y: currentY - titlePt,
            size: artistPt,
            font: boldFont,
            color: colArtist,
          });
          cursorX += wInlineSuffix;
        }

        if (songMeta.label) {
          page.drawText(songMeta.label, {
            x: cursorX + metaGap,
            y: currentY - titlePt,
            size: metaPt,
            font: regularFont,
            color: colArtist,
          });
        }

        currentY -= Math.max(titlePt, artistPt) + 22 * ptPerPx;
      } else {
        // Wrap title onto line 1 and keep subtitle + key/capo together on line 2 when possible
        const titleX =
          songMarginPtLeft + (printableWidth - Math.min(printableWidth - 20, wTitle)) / 2;
        page.drawText(titleStr, {
          x: titleX,
          y: currentY - titlePt,
          size: titlePt,
          font: boldFont,
          color: colTitle,
        });
        currentY -= titlePt + 4 * ptPerPx;

        if (wrappedSubtitle) {
          const wWrapped = boldFont.widthOfTextAtSize(wrappedSubtitle, artistPt);
          const secondLineW = wWrapped + (songMeta.label ? metaGap + wMeta : 0);
          if (songMeta.label && secondLineW <= headerMaxW) {
            const lineStartX = songMarginPtLeft + (printableWidth - secondLineW) / 2;
            page.drawText(wrappedSubtitle, {
              x: lineStartX,
              y: currentY - artistPt,
              size: artistPt,
              font: boldFont,
              color: colArtist,
            });
            page.drawText(songMeta.label, {
              x: lineStartX + wWrapped + metaGap,
              y: currentY - artistPt,
              size: metaPt,
              font: regularFont,
              color: colArtist,
            });
            currentY -= artistPt + 20 * ptPerPx;
          } else {
            const artistX =
              songMarginPtLeft + (printableWidth - Math.min(printableWidth - 20, wWrapped)) / 2;
            page.drawText(wrappedSubtitle, {
              x: artistX,
              y: currentY - artistPt,
              size: artistPt,
              font: boldFont,
              color: colArtist,
            });
            currentY -= artistPt;
            if (songMeta.label) {
              const metaX =
                songMarginPtLeft + (printableWidth - Math.min(printableWidth - 20, wMeta)) / 2;
              currentY -= 4 * ptPerPx;
              page.drawText(songMeta.label, {
                x: metaX,
                y: currentY - metaPt,
                size: metaPt,
                font: regularFont,
                color: colArtist,
              });
              currentY -= metaPt + 16 * ptPerPx;
            } else {
              currentY -= 20 * ptPerPx;
            }
          }
        } else if (songMeta.label) {
          const metaX =
            songMarginPtLeft + (printableWidth - Math.min(printableWidth - 20, wMeta)) / 2;
          page.drawText(songMeta.label, {
            x: metaX,
            y: currentY - metaPt,
            size: metaPt,
            font: regularFont,
            color: colArtist,
          });
          currentY -= metaPt + 18 * ptPerPx;
        } else {
          currentY -= 20 * ptPerPx;
        }
      }

      // 4C. Columns and Smart Column Balancing (reuses unified solver result, refining only if actual header height differs)
      const availColHeightPt = currentY - songMarginPtBottom;
      const availColHeightPx = availColHeightPt / ptPerPx;
      const fullLayoutKey = `${layoutBaseKey}|${Math.round(availColHeightPx * 10)}`;
      let cachedFullLayout = songLayoutCache.get(fullLayoutKey);

      if (!cachedFullLayout) {
        const solvedExact =
          Math.abs(solvedBase.availColH - availColHeightPx) <= 2
            ? solvedBase
            : solveSongLayout(sections, settings, {
                heading: {
                  title: titleStr,
                  inlineSuffix,
                  metaLabel: songMeta.label,
                  hasTitle: Boolean(titleStr),
                  hasArtist: hasSubtitle,
                },
                metrics: pdfFontMetrics,
                availColHeightOverridePx: availColHeightPx,
                docPageIndex: songDocPageIndex,
              });
        cachedFullLayout = { solved: solvedExact };
        if (songLayoutCache.size >= MAX_SONG_LAYOUT_CACHE) {
          const oldestKey = songLayoutCache.keys().next().value;
          if (oldestKey !== undefined) songLayoutCache.delete(oldestKey);
        }
        songLayoutCache.set(fullLayoutKey, cachedFullLayout);
      }

      const solvedLayout = cachedFullLayout.solved;
      const finalScale = solvedLayout.scale;
      const effLyricsPt = (Number(settings.lyricsFontSize) || 12) * finalScale * ptPerPx;
      const effChordsPt = (Number(settings.chordsFontSize) || 12) * finalScale * ptPerPx;
      lyricsPt = effLyricsPt;
      chordsPt = effChordsPt;

      const colCount = Math.max(1, solvedLayout.columns.length || solvedLayout.colCount);
      const colGap = colCount > 1 ? 24 * ptPerPx : 0;
      const colWidth = (printableWidth - (colCount - 1) * colGap) / colCount;
      const columnPlan = solvedLayout.columnPlan;
      const sectionFillingPlan = solvedLayout.sectionFillingPlan;

      // Section markers column width calculation
      const hasAnyMarkers = sections.some((s) => Boolean(s.marker && s.marker.trim()));
      // Exactly matches .song-marker in SongbookPreview.tsx (font-size: calc(...) * 0.833)
      const markerPt = effLyricsPt * 0.833;
      let maxMarkerW = 0;
      if (hasAnyMarkers) {
        for (const s of sections) {
          if (s.marker) {
            const clean = s.marker.replace(/^\[(.*)\]$/, '$1').trim();
            const w = boldFont.widthOfTextAtSize(clean, markerPt);
            if (w > maxMarkerW) maxMarkerW = w;
          }
        }
      }
      // Guaranteed column width accommodating the widest marker plus spacing before lyrics
      const markerWidthPt = hasAnyMarkers
        ? Math.max(maxMarkerW + 4 * ptPerPx, solvedLayout.markerColEm * effLyricsPt)
        : 0;

      // Section lines setup (0.22em border, 0.20rem padding-left)
      const showSectionLines = settings.showSectionLines !== false;
      const sectionBorderW = Math.max(1.2, 0.22 * effLyricsPt);
      const sectionPaddingLeft = 0.2 * 16 * ptPerPx;
      const sectionLeftInset = showSectionLines
        ? sectionBorderW + sectionPaddingLeft
        : 0;

      // Vertical line dimensions aligned to unified solver
      const chordHeightPt = effChordsPt;
      const lyricHeightPt = effLyricsPt;
      const chordSpacingPt = 2 * ptPerPx;
      const pdfLineMarginPx = solvedLayout.lineMargin ?? solvedLayout.baseLineMargin;

      const colStartY = currentY;
      let currentCol = 0;
      let lastCol = -1;
      let colY = colStartY;

      // 4D. Render Sections Across Columns
      for (let secIdx = 0; secIdx < sections.length; secIdx++) {
        const section = sections[secIdx];
        const plan = columnPlan?.sections?.[secIdx];
        const isRefrain = section.isRefrain;
        const currentLineColor = isRefrain ? colRefrainLine : colSectionLine;

        // Break before column if requested by balancing plan
        if (plan?.breakBeforeColumn && currentCol < colCount - 1) {
          currentCol++;
          colY = colStartY;
        }

        const colFill = sectionFillingPlan?.columns?.[currentCol];
        const currentLineMarginPx = colFill?.lineMargin ?? pdfLineMarginPx;
        const currentSectionGapPx = colFill?.sectionGap ?? solvedLayout.baseSectionGap;
        const lineMarginBottomPt = currentLineMarginPx * ptPerPx;
        const colSectionGapPt = currentSectionGapPx * ptPerPx;

        // Calculate approximate section height without trailing line margin on last non-empty line
        let lastNonEmptyLineIdx = -1;
        for (let li = section.parsedLines.length - 1; li >= 0; li--) {
          if (!section.parsedLines[li].isEmpty) {
            lastNonEmptyLineIdx = li;
            break;
          }
        }
        let secEstimatedH = 0;
        for (let li = 0; li < section.parsedLines.length; li++) {
          const line = section.parsedLines[li];
          const isLastInSec = li === lastNonEmptyLineIdx;
          const lmPt = isLastInSec ? 0 : lineMarginBottomPt;
          if (line.isEmpty) {
            secEstimatedH += 12 * ptPerPx;
          } else if (line.isRepetitionLine) {
            secEstimatedH += chordHeightPt + 4 * ptPerPx;
          } else if (line.hasChords && settings.showChords) {
            secEstimatedH += chordHeightPt + chordSpacingPt + lyricHeightPt + lmPt;
          } else {
            secEstimatedH += lyricHeightPt + lmPt;
          }
        }

        const isFirstInThisColBeforeCheck =
          currentCol !== lastCol || Math.abs(colY - colStartY) <= 2;
        const precedingGapPt = isFirstInThisColBeforeCheck ? 0 : colSectionGapPt;

        // If plan says avoidBreakInside and section (after preceding gap) doesn't fit in current column, advance
        if (
          !isFirstInThisColBeforeCheck &&
          plan?.avoidBreakInside &&
          colY - precedingGapPt - secEstimatedH < songMarginPtBottom &&
          currentCol < colCount - 1
        ) {
          currentCol++;
          colY = colStartY;
        }

        const isFirstInThisCol = currentCol !== lastCol || Math.abs(colY - colStartY) <= 2;

        // Uniform section separation spacing (no dividers or ornaments)
        if (!isFirstInThisCol) {
          colY -= colSectionGapPt;
        }

        lastCol = currentCol;

        const firstNonEmptyIndex = section.parsedLines.findIndex((l) => !l.isEmpty);
        let secSegmentStartY = colY;

        // Render standalone marker if section has no non-empty lines
        if (section.marker && firstNonEmptyIndex === -1 && hasAnyMarkers) {
          const reqLineH = lyricHeightPt + lineMarginBottomPt;
          if (colY - reqLineH < songMarginPtBottom) {
            if (showSectionLines && secSegmentStartY > colY) {
              const borderColX =
                songMarginPtLeft + currentCol * (colWidth + colGap) + sectionBorderW / 2;
              page.drawLine({
                start: { x: borderColX, y: secSegmentStartY },
                end: { x: borderColX, y: colY },
                thickness: sectionBorderW,
                color: currentLineColor,
              });
            }
            if (currentCol < colCount - 1) {
              currentCol++;
              colY = colStartY;
              secSegmentStartY = colY;
            } else {
              page = doc.addPage([pageWidth, pageHeight]);
              const overflowPageNum = doc.getPageCount();
              estimatedTotalPages = Math.max(
                estimatedTotalPages,
                overflowPageNum + (totalSongs - songNum) + (hasBackCover ? 1 : 0),
              );
              postProgress({
                percent: Math.round(15 + (songNum / totalSongs) * 78),
                phase: 'songs',
                section: 'songs',
                message: `Rendering song ${songNum}/${totalSongs}: ${song.title}`,
                currentPage: overflowPageNum,
                estimatedTotalPages,
                currentSongIndex: songNum,
                totalSongs,
                currentSongTitle: song.title,
              });
              currentCol = 0;
              colY = pageHeight - songMarginPtTop - 20 * ptPerPx;
              secSegmentStartY = colY;
            }
          }
          const colBaseX = songMarginPtLeft + currentCol * (colWidth + colGap);
          const lineStartX = colBaseX + sectionLeftInset;
          const cleanMarker = section.marker.replace(/^\[(.*)\]$/, '$1').trim();
          const markerW = regularFont.widthOfTextAtSize(cleanMarker, markerPt);
          const markerDrawX = lineStartX + markerWidthPt - markerW - 4 * ptPerPx;
          const lyricBaseY = colY - lyricsPt;

          page.drawText(cleanMarker, {
            x: Math.max(lineStartX, markerDrawX),
            y: lyricBaseY,
            size: markerPt,
            font: regularFont,
            color: colMarker,
          });
          colY -= reqLineH;
        }

        // Render each line in section
        for (let lIdx = 0; lIdx < section.parsedLines.length; lIdx++) {
          const lineData = section.parsedLines[lIdx];
          const isFirstNonEmpty = lIdx === firstNonEmptyIndex;
          const isLastNonEmpty = lIdx === lastNonEmptyLineIdx;
          const effectiveLineMarginPt = isLastNonEmpty ? 0 : lineMarginBottomPt;

          const reqLineH = lineData.isEmpty
            ? 12 * ptPerPx
            : lineData.isRepetitionLine
              ? chordHeightPt + 4 * ptPerPx
              : lineData.hasChords && settings.showChords
                ? chordHeightPt + chordSpacingPt + lyricHeightPt + effectiveLineMarginPt
                : lyricHeightPt + effectiveLineMarginPt;

          // If line overflows column, advance to next column or continuation page
          if (colY - reqLineH < songMarginPtBottom) {
            // Finish section border line on current column before moving
            if (showSectionLines && secSegmentStartY > colY) {
              const borderColX =
                songMarginPtLeft + currentCol * (colWidth + colGap) + sectionBorderW / 2;
              page.drawLine({
                start: { x: borderColX, y: secSegmentStartY },
                end: { x: borderColX, y: colY },
                thickness: sectionBorderW,
                color: currentLineColor,
              });
            }

            if (currentCol < colCount - 1) {
              currentCol++;
              colY = colStartY;
              secSegmentStartY = colY;
            } else {
              page = doc.addPage([pageWidth, pageHeight]);
              const overflowPageNum = doc.getPageCount();
              estimatedTotalPages = Math.max(
                estimatedTotalPages,
                overflowPageNum + (totalSongs - songNum) + (hasBackCover ? 1 : 0),
              );
              postProgress({
                percent: Math.round(15 + (songNum / totalSongs) * 78),
                phase: 'songs',
                section: 'songs',
                message: `Rendering song ${songNum}/${totalSongs}: ${song.title}`,
                currentPage: overflowPageNum,
                estimatedTotalPages,
                currentSongIndex: songNum,
                totalSongs,
                currentSongTitle: song.title,
              });
              currentCol = 0;
              colY = pageHeight - songMarginPtTop - 22 * ptPerPx;
              page.drawText(`${titleStr} (continued)`, {
                x: songMarginPtLeft,
                y: colY + 4 * ptPerPx,
                size: Math.max(9, titlePt * 0.75),
                font: boldFont,
                color: colTitle,
              });
              secSegmentStartY = colY;
            }
          }

          const colBaseX = songMarginPtLeft + currentCol * (colWidth + colGap);
          const lineStartX = colBaseX + sectionLeftInset;

          // Case 1: Empty line spacer
          if (lineData.isEmpty) {
            colY -= 12 * ptPerPx;
            continue;
          }

          // Draw Section Marker on the first non-empty line (positioned to the left of lyrics in marker column)
          if (isFirstNonEmpty && section.marker && hasAnyMarkers) {
            const cleanMarker = section.marker.replace(/^\[(.*)\]$/, '$1').trim();
            const markerW = regularFont.widthOfTextAtSize(cleanMarker, markerPt);
            // Right-align marker with clean margin before lyrics
            const markerDrawX = lineStartX + markerWidthPt - markerW - 4 * ptPerPx;
            const lyricBaseY =
              lineData.hasChords && settings.showChords && !lineData.isRepetitionLine
                ? colY - chordHeightPt - chordSpacingPt - lyricsPt
                : colY - lyricsPt;

            page.drawText(cleanMarker, {
              x: Math.max(lineStartX, markerDrawX),
              y: lyricBaseY,
              size: markerPt,
              font: regularFont,
              color: colMarker,
            });
          }

          const chunksOriginX = lineStartX + markerWidthPt;

          // Case 2: Repetition line or chords-only line (e.g. Intro, Outro, Solo, [R:], etc.)
          if (
            lineData.isRepetitionLine ||
            !lineData.chunks.some((c) => c.text && c.text.trim().length > 0 && !c.isSectionRef)
          ) {
            let curX = chunksOriginX;
            for (const chunk of lineData.chunks) {
              if (chunk.isSectionRef) {
                const cleanRef = (chunk.text || '').replace(/^\[(.*)\]$/, '$1').trim();
                if (cleanRef) {
                  const textToDraw = `[${cleanRef}]`;
                  page.drawText(textToDraw, {
                    x: curX,
                    y: colY - lyricsPt,
                    size: lyricsPt,
                    font: regularFont,
                    color: colMarker,
                  });
                  curX += regularFont.widthOfTextAtSize(textToDraw, lyricsPt) + 6 * ptPerPx;
                }
              } else if (chunk.chord && settings.showChords) {
                // Chords rendered directly WITHOUT square brackets!
                const chordText = chunk.chord;
                page.drawText(chordText, {
                  x: curX,
                  y: colY - chordsPt,
                  size: chordsPt,
                  font: chordsFontToUse,
                  color: colChords,
                });
                curX += chordsFontToUse.widthOfTextAtSize(chordText, chordsPt) + 6 * ptPerPx;
              } else if (chunk.text && chunk.text.trim()) {
                page.drawText(chunk.text, {
                  x: curX,
                  y: colY - lyricsPt,
                  size: lyricsPt,
                  font: regularFont,
                  color: colLyrics,
                });
                curX += regularFont.widthOfTextAtSize(chunk.text, lyricsPt) + 4 * ptPerPx;
              }
            }
            colY -= Math.max(chordsPt, lyricsPt) + 5 * ptPerPx;
            continue;
          }

          // Case 3: Standard lyric line with chords placed directly above lyrics
          if (lineData.hasChords && settings.showChords) {
            const chordBaseY = colY - chordsPt;
            const lyricBaseY = colY - chordHeightPt - chordSpacingPt - lyricsPt;
            let curX = chunksOriginX;
            const wordGroups = groupWordChordChunks(lineData.chunks);
            const chordGapPt = Math.max(2.5 * ptPerPx, chordsPt * 0.28);

            for (let gIdx = 0; gIdx < wordGroups.length; gIdx++) {
              const group = wordGroups[gIdx];
              const isLastGroup = gIdx === wordGroups.length - 1;

              if (group.chunks.length === 1) {
                const chunk = group.chunks[0];
                const hasChord = Boolean(chunk.chord);
                const chordStr = chunk.chord || '';
                const isSectionRef = chunk.isSectionRef;
                const textStr = isSectionRef
                  ? `[${(chunk.text || '').replace(/^\[(.*)\]$/, '$1').trim()}]`
                  : chunk.text || '';

                // Compute widths: chords receive a small right padding unless it is the last chunk
                const chordW = hasChord
                  ? chordsFontToUse.widthOfTextAtSize(chordStr, chordsPt) +
                    (isLastGroup ? 0 : 2.5 * ptPerPx)
                  : 0;
                const textW = textStr ? lyricsFontToUse.widthOfTextAtSize(textStr, lyricsPt) : 0;

                // Chunk width is max(chordW, textW) so chords and lyrics never collide horizontally!
                const chunkW = Math.max(chordW, textW);

                if (hasChord) {
                  page.drawText(chordStr, {
                    x: curX,
                    y: chordBaseY,
                    size: chordsPt,
                    font: chordsFontToUse,
                    color: colChords,
                  });
                }

                if (textStr) {
                  page.drawText(textStr, {
                    x: curX,
                    y: lyricBaseY,
                    size: lyricsPt,
                    font: lyricsFontToUse,
                    color: isSectionRef ? colMarker : colLyrics,
                  });
                }

                curX += chunkW;
                continue;
              }

              // Multi-chunk word group: keep whole word intact and reserve extra space AFTER it if chords overflow
              let combinedText = '';
              let chordCursorX = curX;
              const chordIndices = group.chunks
                .map((c, idx) => (c.chord ? idx : -1))
                .filter((idx) => idx !== -1);
              const lastChordChunkIdx =
                chordIndices.length > 0 ? chordIndices[chordIndices.length - 1] : -1;

              for (let m = 0; m < group.chunks.length; m++) {
                const sub = group.chunks[m];
                const subText = sub.text || '';
                if (sub.chord) {
                  const prefixW = combinedText
                    ? lyricsFontToUse.widthOfTextAtSize(combinedText, lyricsPt)
                    : 0;
                  const desiredX = curX + prefixW;
                  const chordX = Math.max(desiredX, chordCursorX);
                  page.drawText(sub.chord, {
                    x: chordX,
                    y: chordBaseY,
                    size: chordsPt,
                    font: chordsFontToUse,
                    color: colChords,
                  });
                  const cW = chordsFontToUse.widthOfTextAtSize(sub.chord, chordsPt);
                  const isVeryLastChord = isLastGroup && m === lastChordChunkIdx;
                  chordCursorX = chordX + cW + (isVeryLastChord ? 0 : chordGapPt);
                }
                combinedText += subText;
              }

              const combinedTextW = combinedText
                ? lyricsFontToUse.widthOfTextAtSize(combinedText, lyricsPt)
                : 0;

              if (combinedText) {
                page.drawText(combinedText, {
                  x: curX,
                  y: lyricBaseY,
                  size: lyricsPt,
                  font: lyricsFontToUse,
                  color: colLyrics,
                });
              }

              curX += Math.max(combinedTextW, chordCursorX - curX);
            }

            colY -= chordHeightPt + chordSpacingPt + lyricHeightPt + effectiveLineMarginPt;
          } else {
            // Case 4: Lyrics only (no chords on line or chords hidden)
            const lyricBaseY = colY - lyricsPt;
            let curX = chunksOriginX;

            for (const chunk of lineData.chunks) {
              const isSectionRef = chunk.isSectionRef;
              const textStr = isSectionRef
                ? `[${(chunk.text || '').replace(/^\[(.*)\]$/, '$1').trim()}]`
                : chunk.text || '';
              if (textStr) {
                page.drawText(textStr, {
                  x: curX,
                  y: lyricBaseY,
                  size: lyricsPt,
                  font: lyricsFontToUse,
                  color: isSectionRef ? colMarker : colLyrics,
                });
                curX += lyricsFontToUse.widthOfTextAtSize(textStr, lyricsPt);
              }
            }

            colY -= lyricHeightPt + effectiveLineMarginPt;
          }
        }

        // Finish vertical section accent line for this column
        if (showSectionLines && secSegmentStartY > colY) {
          const borderColX =
            songMarginPtLeft + currentCol * (colWidth + colGap) + sectionBorderW / 2;
          page.drawLine({
            start: { x: borderColX, y: secSegmentStartY },
            end: { x: borderColX, y: colY },
            thickness: sectionBorderW,
            color: currentLineColor,
          });
        }
      }
    }

    // ----------------------------------------------------------------------
    // BACK COVER PAGE (OPTIONAL)
    // ----------------------------------------------------------------------
    if (settings.showBackCover !== false && songs.length > 0) {
      const backCoverPageNum = doc.getPageCount() + 1;
      estimatedTotalPages = backCoverPageNum;
      postProgress(
        {
          percent: 95,
          phase: 'finalizing',
          section: 'back-cover',
          message: 'Rendering Back Cover...',
          currentPage: backCoverPageNum,
          estimatedTotalPages: backCoverPageNum,
          totalSongs,
        },
        true,
      );
      const backCoverPageIndex = doc.getPageCount();
      const backMargins = getPageMargins(settings, backCoverPageIndex);
      const backPtLeft = backMargins.left * mmToPt;
      const backPtRight = backMargins.right * mmToPt;
      const backPtTop = backMargins.top * mmToPt;
      const backPtBottom = backMargins.bottom * mmToPt;

      await renderBackCoverPage(
        doc,
        songbookData,
        settings,
        boldFont,
        regularFont,
        pageWidth,
        pageHeight,
        backPtLeft,
        backPtRight,
        backPtTop,
        backPtBottom,
        colTitle,
        colArtist,
      );
    }

    // 5. Optional N-up / Booklet Imposition & Prepress Crop/Registration Marks Pass
    let finalDoc = doc;
    if (pageMetrics.isComposedSheet && doc.getPageCount() > 0) {
      // Flush subsetted font streams before copying logical pages into the imposed sheet document
      await doc.flush();
      const sheetDoc = await PDFDocument.create();
      const embeddedPages = await sheetDoc.embedPages(doc.getPages());
      const { sheets } = buildSheetAssignments(embeddedPages.length, settings, hasBackCover);
      const marks = computeSheetMarksGeometry(pageMetrics);
      const sheetW = pageMetrics.sheetWidthPt;
      const sheetH = pageMetrics.sheetHeightPt;

      postProgress(
        {
          percent: 96,
          phase: 'finalizing',
          section: 'imposition',
          message: `Imposing print sheets (${sheets.length} ${sheets.length === 1 ? 'sheet' : 'sheets'})...`,
          currentPage: 1,
          estimatedTotalPages: sheets.length,
          totalSongs,
        },
        true,
      );

      const colCrop = rgb(0.15, 0.15, 0.17);
      const colCut = rgb(0.63, 0.63, 0.67);
      const colFold = rgb(0.32, 0.32, 0.36);

      for (let sIdx = 0; sIdx < sheets.length; sIdx++) {
        if (sIdx > 0 && !(await yieldIfNeeded())) return;
        const sheet = sheets[sIdx];
        const sPage = sheetDoc.addPage([sheetW, sheetH]);
        postProgress(
          {
            percent: Math.round(96 + ((sIdx + 1) / Math.max(1, sheets.length)) * 2),
            phase: 'finalizing',
            section: 'imposition',
            message: `Imposing print sheet ${sIdx + 1}/${sheets.length}...`,
            currentPage: sIdx + 1,
            estimatedTotalPages: sheets.length,
            totalSongs,
          },
          sIdx === sheets.length - 1,
        );

        for (const cell of sheet.cells) {
          if (cell.logicalPageIndex !== null && embeddedPages[cell.logicalPageIndex]) {
            sPage.drawPage(embeddedPages[cell.logicalPageIndex], {
              x: cell.renderXMm * MM_TO_PT,
              y: sheetH - (cell.renderYMm + cell.renderHeightMm) * MM_TO_PT,
              width: cell.renderWidthMm * MM_TO_PT,
              height: cell.renderHeightMm * MM_TO_PT,
            });
          }
        }

        for (const line of marks.lines) {
          sPage.drawLine({
            start: { x: line.x1 * MM_TO_PT, y: sheetH - line.y1 * MM_TO_PT },
            end: { x: line.x2 * MM_TO_PT, y: sheetH - line.y2 * MM_TO_PT },
            thickness: line.kind === 'cut' ? 0.5 : 0.6,
            color: line.kind === 'cut' ? colCut : line.kind === 'fold' ? colFold : colCrop,
            dashArray: line.kind === 'cut' ? [5, 4] : line.kind === 'fold' ? [6, 4.5] : undefined,
          });
        }

        for (const target of marks.targets) {
          const cxPt = target.cx * MM_TO_PT;
          const cyPt = sheetH - target.cy * MM_TO_PT;
          const rPt = target.r * MM_TO_PT;
          const armPt = rPt * 1.45;
          sPage.drawCircle({
            x: cxPt,
            y: cyPt,
            size: rPt,
            borderWidth: 0.6,
            borderColor: colCrop,
          });
          sPage.drawCircle({
            x: cxPt,
            y: cyPt,
            size: rPt * 0.35,
            borderWidth: 0.5,
            borderColor: colCrop,
          });
          sPage.drawLine({
            start: { x: cxPt - armPt, y: cyPt },
            end: { x: cxPt + armPt, y: cyPt },
            thickness: 0.55,
            color: colCrop,
          });
          sPage.drawLine({
            start: { x: cxPt, y: cyPt - armPt },
            end: { x: cxPt, y: cyPt + armPt },
            thickness: 0.55,
            color: colCrop,
          });
        }
      }

      finalDoc = sheetDoc;
    }

    if (jobId !== activeJobId) return;

    const finalPageCount = finalDoc.getPageCount();

    postProgress(
      {
        percent: 98,
        phase: 'finalizing',
        section: 'compressing',
        message: 'Auto-compressing PDF for sharing...',
        currentPage: finalPageCount,
        estimatedTotalPages: finalPageCount,
        totalSongs,
      },
      true,
    );

    // 6. Automatic lossless compression pass (flush, stream deflate, orphan pruning, object streams)
    const compressionResult = await autoCompressPdfDocument(finalDoc, {
      useObjectStreams: HIGH_QUALITY_PDF_PROFILE.useObjectStreams,
    });
    const pdfBytes = compressionResult.pdfBytes;
    if (jobId !== activeJobId) return;

    const cleanBookTitle = bookTitle
      .trim()
      .replace(/[/\\?%*:|"<>]/g, '-')
      .replace(/\s+/g, '_');
    const filename = `${cleanBookTitle || 'Kytario_Songbook'}.pdf`;

    postProgress(
      {
        percent: 100,
        phase: 'finalizing',
        section: 'compressing',
        message: 'PDF completed!',
        currentPage: finalPageCount,
        estimatedTotalPages: finalPageCount,
        totalSongs,
      },
      true,
    );

    const totalPages = finalPageCount;

    // Post complete message with zero-copy transferable Uint8Array buffer
    (self as any).postMessage(
      {
        type: 'COMPLETE',
        payload: {
          jobId,
          pdfBytes,
          filename,
          pageCount: totalPages,
          sizeBytes: pdfBytes.byteLength,
        },
      } as WorkerOutMessage,
      [pdfBytes.buffer],
    );
  } catch (err: any) {
    if (jobId !== activeJobId) return;
    console.error('PDF Worker generation error:', err);
    self.postMessage({
      type: 'ERROR',
      payload: {
        jobId,
        message: err.message || 'An unexpected error occurred in the PDF generation worker.',
      },
    } as WorkerOutMessage);
  }
};
