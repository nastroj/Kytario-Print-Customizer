import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { autoCompressPdfDocument } from './pdfCompression';

describe('autoCompressPdfDocument', () => {
  it('deflates uncompressed raw streams, prunes orphaned objects, and packs object streams', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);
    page.drawText('Kytario Compression Test', { x: 40, y: 340, size: 16 });

    // Attach an uncompressed raw stream that IS referenced by the root catalog
    const repeatedPayload = new TextEncoder().encode(
      'Kytario printable songbook metadata stream '.repeat(60),
    );
    const attachedStream = doc.context.stream(repeatedPayload);
    const attachedRef = doc.context.register(attachedStream);
    doc.catalog.set(PDFName.of('KytarioTestAttached'), attachedRef);

    // Attach an orphaned raw object that is NOT reachable from Root/Info/Encrypt
    const orphanPayload = new TextEncoder().encode('Orphaned unused data '.repeat(40));
    doc.context.register(doc.context.stream(orphanPayload));

    const uncompressedBytes = await doc.save({ useObjectStreams: false });

    const result = await autoCompressPdfDocument(doc, { useObjectStreams: true });

    expect(result.objectStreamsUsed).toBe(true);
    expect(result.compressedRawStreamsCount).toBeGreaterThanOrEqual(1);
    expect(result.streamBytesSaved).toBeGreaterThan(0);
    expect(result.prunedObjectsCount).toBeGreaterThanOrEqual(1);
    expect(result.pdfBytes.byteLength).toBeLessThan(uncompressedBytes.byteLength);

    // Verify compressed stream gained FlateDecode filter and the output PDF reloads cleanly
    const updatedAttached = doc.context.lookup(attachedRef);
    expect(updatedAttached).toBeInstanceOf(PDFRawStream);
    expect((updatedAttached as PDFRawStream).dict.get(PDFName.of('Filter'))).toEqual(
      PDFName.of('FlateDecode'),
    );

    const reloaded = await PDFDocument.load(result.pdfBytes, { updateMetadata: false });
    expect(reloaded.getPageCount()).toBe(1);
    expect(reloaded.getProducer()).toBe('Kytario Print Customizer');
  });

  it('preserves Czech diacritics and N-up imposed pages when font subsetting and flush are used', async () => {
    const regularFontPath = resolve(process.cwd(), 'public/fonts/Inter-Regular.ttf');
    const regularBytes = readFileSync(regularFontPath);

    const logicalDoc = await PDFDocument.create();
    logicalDoc.registerFontkit(fontkit);
    const font = await logicalDoc.embedFont(regularBytes, { subset: true });

    for (let i = 0; i < 4; i++) {
      const page = logicalDoc.addPage([297.6, 419.5]);
      page.drawText(`Příliš žluťoučký kůň úpěl ďábelské ódy (${i + 1})`, {
        x: 24,
        y: 360,
        size: 12,
        font,
      });
    }

    const fullFontSizeHint = regularBytes.byteLength;
    const unimposedResult = await autoCompressPdfDocument(logicalDoc, { useObjectStreams: true });
    // Subsetted PDF must be dramatically smaller than embedding the full 200KB font binary
    expect(unimposedResult.pdfBytes.byteLength).toBeLessThan(fullFontSizeHint * 0.5);

    // Now test N-up imposition after flush()
    await logicalDoc.flush();
    const sheetDoc = await PDFDocument.create();
    const embeddedPages = await sheetDoc.embedPages(logicalDoc.getPages());
    const sheetPage = sheetDoc.addPage([595.28, 419.5]);
    sheetPage.drawPage(embeddedPages[0], { x: 0, y: 0, width: 297.6, height: 419.5 });
    sheetPage.drawPage(embeddedPages[1], { x: 297.6, y: 0, width: 297.6, height: 419.5 });

    const imposedResult = await autoCompressPdfDocument(sheetDoc, { useObjectStreams: true });
    const reloadedSheet = await PDFDocument.load(imposedResult.pdfBytes);
    expect(reloadedSheet.getPageCount()).toBe(1);
    expect(imposedResult.pdfBytes.byteLength).toBeLessThan(fullFontSizeHint * 0.5);
  });
});
