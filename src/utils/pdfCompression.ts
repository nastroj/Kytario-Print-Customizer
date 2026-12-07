import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream } from 'pdf-lib';

export interface PdfCompressionResult {
  pdfBytes: Uint8Array;
  prunedObjectsCount: number;
  compressedRawStreamsCount: number;
  streamBytesSaved: number;
  objectStreamsUsed: boolean;
}

async function deflateWithWebStream(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined' || input.byteLength < 64) {
    return null;
  }
  try {
    const cs = new CompressionStream('deflate');
    const writer = cs.writable.getWriter();
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    await writer.write(copy);
    await writer.close();
    const compressedBuffer = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(compressedBuffer);
  } catch {
    return null;
  }
}

function collectReachablePdfRefs(doc: PDFDocument): Set<string> {
  const context = doc.context;
  const visited = new Set<string>();
  const stack: unknown[] = [];

  if (context.trailerInfo?.Root) stack.push(context.trailerInfo.Root);
  if (context.trailerInfo?.Info) stack.push(context.trailerInfo.Info);
  if (context.trailerInfo?.Encrypt) stack.push(context.trailerInfo.Encrypt);

  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur) continue;

    if (cur instanceof PDFRef) {
      const key = cur.toString();
      if (visited.has(key)) continue;
      visited.add(key);
      const resolved = context.lookup(cur);
      if (resolved) stack.push(resolved);
    } else if (cur instanceof PDFArray) {
      for (let i = 0; i < cur.size(); i++) {
        stack.push(cur.get(i));
      }
    } else if (cur instanceof PDFDict) {
      for (const [, val] of cur.entries()) {
        stack.push(val);
      }
    } else if (cur instanceof PDFStream) {
      stack.push(cur.dict);
    }
  }

  return visited;
}

/**
 * Lossless post-generation PDF compression step designed for background Web Workers:
 * 1. Flushes all pending font/image embedders into the PDF context.
 * 2. Deflates any uncompressed PDFRawStream objects when smaller.
 * 3. Prunes orphaned/unreferenced indirect objects from the PDF graph.
 * 4. Serializes with PDF object streams enabled for compact cross-reference & dictionary packing.
 */
export async function autoCompressPdfDocument(
  doc: PDFDocument,
  options: { useObjectStreams?: boolean } = {},
): Promise<PdfCompressionResult> {
  const useObjectStreams = options.useObjectStreams ?? true;

  // Materialize subsetted font streams and embedded assets before inspecting the object graph
  await doc.flush();

  // Replace default verbose pdf-lib producer string with a compact producer tag
  const producer = doc.getProducer();
  if (!producer || producer.startsWith('pdf-lib')) {
    doc.setProducer('Kytario Print Customizer');
  }

  let compressedRawStreamsCount = 0;
  let streamBytesSaved = 0;

  const indirectObjects = doc.context.enumerateIndirectObjects();
  for (const [ref, obj] of indirectObjects) {
    if (obj instanceof PDFRawStream) {
      const existingFilter = obj.dict.get(PDFName.of('Filter'));
      if (!existingFilter) {
        const rawBytes = obj.contents;
        const deflated = await deflateWithWebStream(rawBytes);
        if (deflated && deflated.byteLength < rawBytes.byteLength) {
          const clonedDict = obj.dict.clone(doc.context);
          clonedDict.set(PDFName.of('Filter'), PDFName.of('FlateDecode'));
          clonedDict.set(PDFName.of('Length'), PDFNumber.of(deflated.byteLength));
          const compressedStream = PDFRawStream.of(clonedDict, deflated);
          doc.context.assign(ref, compressedStream);
          compressedRawStreamsCount++;
          streamBytesSaved += rawBytes.byteLength - deflated.byteLength;
        }
      }
    }
  }

  // Prune any unreferenced indirect objects left over from composition or embedded assets
  const reachableRefs = collectReachablePdfRefs(doc);
  let prunedObjectsCount = 0;
  for (const [ref] of doc.context.enumerateIndirectObjects()) {
    if (!reachableRefs.has(ref.toString())) {
      doc.context.delete(ref);
      prunedObjectsCount++;
    }
  }

  const pdfBytes = await doc.save({
    useObjectStreams,
    addDefaultPage: false,
  });

  return {
    pdfBytes,
    prunedObjectsCount,
    compressedRawStreamsCount,
    streamBytesSaved,
    objectStreamsUsed: useObjectStreams,
  };
}
