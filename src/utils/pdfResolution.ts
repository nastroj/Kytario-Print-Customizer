import type { PdfResolution } from '../types';

export interface PdfResolutionProfile {
  resolution: PdfResolution;
  /** Max pixel dimension for embedded cover artwork when re-encoding */
  maxCoverImagePx: number;
  /** JPEG compression quality (0..1) when re-encoding cover artwork */
  coverImageJpegQuality: number;
  /** Whether to downsample/re-encode cover artwork as JPEG to reduce PDF size */
  reencodeCoverImagesAsJpeg: boolean;
  /** Integer nearest-neighbor pixel scale for QR PNG encoding (4x sharp vs 1x compact) */
  qrPixelScale: number;
  /** Whether to embed separate Italic & BoldItalic font subsets (4 faces vs 2 base faces) */
  embedItalicFonts: boolean;
  /** Whether to pack PDF cross-references & dictionaries into compressed object streams */
  useObjectStreams: boolean;
}

export function getPdfResolutionProfile(resolution?: PdfResolution): PdfResolutionProfile {
  if (resolution === 'low') {
    return {
      resolution: 'low',
      maxCoverImagePx: 480,
      coverImageJpegQuality: 0.62,
      reencodeCoverImagesAsJpeg: true,
      qrPixelScale: 1,
      embedItalicFonts: false,
      useObjectStreams: true,
    };
  }

  return {
    resolution: 'high',
    maxCoverImagePx: 1600,
    coverImageJpegQuality: 0.9,
    reencodeCoverImagesAsJpeg: false,
    qrPixelScale: 4,
    embedItalicFonts: true,
    useObjectStreams: true,
  };
}

/**
 * Minimal uncompressed PNG encoder for QR matrices with configurable nearest-neighbor upscaling.
 * High-res uses 4x modules for crisp viewer rendering; low-res uses 1x for minimal byte size.
 */
export function encodeQrMatrixToPng(
  matrix: Uint8Array,
  size: number,
  pixelScale: number = 1,
): Uint8Array {
  const scale = Math.max(1, Math.floor(pixelScale));
  const outSize = size * scale;
  const stride = outSize + 1;
  const raw = new Uint8Array(outSize * stride);

  let off = 0;
  for (let r = 0; r < size; r++) {
    const rowStart = off;
    raw[off++] = 0; // PNG filter type 0 (None)
    for (let c = 0; c < size; c++) {
      const val = matrix[r * size + c] ? 0 : 255;
      for (let sx = 0; sx < scale; sx++) {
        raw[off++] = val;
      }
    }
    // Repeat the identical scanline (scale - 1) times vertically
    for (let sy = 1; sy < scale; sy++) {
      raw.copyWithin(off, rowStart, rowStart + stride);
      off += stride;
    }
  }

  const MAX = 65535;
  const blocks: Uint8Array[] = [];
  for (let p = 0; p < raw.length; p += MAX) {
    const chunk = raw.subarray(p, Math.min(p + MAX, raw.length));
    const last = p + MAX >= raw.length;
    const hdr = new Uint8Array(5);
    hdr[0] = last ? 1 : 0;
    const len = chunk.length;
    hdr[1] = len & 0xff;
    hdr[2] = (len >>> 8) & 0xff;
    hdr[3] = ~len & 0xff;
    hdr[4] = (~len >>> 8) & 0xff;
    blocks.push(hdr, new Uint8Array(chunk));
  }

  let a = 1;
  let b = 0;
  for (let i = 0; i < raw.length; i++) {
    a = (a + raw[i]) % 65521;
    b = (b + a) % 65521;
  }
  const adler = new Uint8Array([(b >>> 8) & 0xff, b & 0xff, (a >>> 8) & 0xff, a & 0xff]);

  const idatParts: Uint8Array[] = [new Uint8Array([0x78, 0x01]), ...blocks, adler];
  let idatLen = 0;
  for (const p of idatParts) idatLen += p.length;
  const idat = new Uint8Array(idatLen);
  off = 0;
  for (const p of idatParts) {
    idat.set(p, off);
    off += p.length;
  }

  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[i] = c;
  }
  const crc32 = (buf: Uint8Array) => {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    return crc ^ 0xffffffff;
  };

  const makeChunk = (type: string, data: Uint8Array): Uint8Array => {
    const t = new Uint8Array(4);
    for (let i = 0; i < 4; i++) t[i] = type.charCodeAt(i);
    const dlen = data.length;
    const len = new Uint8Array([
      (dlen >>> 24) & 0xff,
      (dlen >>> 16) & 0xff,
      (dlen >>> 8) & 0xff,
      dlen & 0xff,
    ]);
    const crcInput = new Uint8Array(4 + dlen);
    crcInput.set(t);
    crcInput.set(data, 4);
    const crc = crc32(crcInput);
    const crcBuf = new Uint8Array([
      (crc >>> 24) & 0xff,
      (crc >>> 16) & 0xff,
      (crc >>> 8) & 0xff,
      crc & 0xff,
    ]);
    const out = new Uint8Array(12 + dlen);
    out.set(len);
    out.set(t, 4);
    out.set(data, 8);
    out.set(crcBuf, 8 + dlen);
    return out;
  };

  const ihdr = new Uint8Array(13);
  ihdr[0] = (outSize >>> 24) & 0xff;
  ihdr[1] = (outSize >>> 16) & 0xff;
  ihdr[2] = (outSize >>> 8) & 0xff;
  ihdr[3] = outSize & 0xff;
  ihdr[4] = (outSize >>> 24) & 0xff;
  ihdr[5] = (outSize >>> 16) & 0xff;
  ihdr[6] = (outSize >>> 8) & 0xff;
  ihdr[7] = outSize & 0xff;
  ihdr[8] = 8; // 8-bit grayscale
  ihdr[9] = 0; // Color type 0
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const iend = makeChunk('IEND', new Uint8Array(0));

  const parts: Uint8Array[] = [sig, makeChunk('IHDR', ihdr), makeChunk('IDAT', idat), iend];
  let total = 0;
  for (const p of parts) total += p.length;
  const png = new Uint8Array(total);
  off = 0;
  for (const p of parts) {
    png.set(p, off);
    off += p.length;
  }
  return png;
}
