import type { Song, SongbookData } from '../types';
import type { ZipParseResult } from '../utils/zipParser';
import { normalizeImportedFileTexts } from '../utils/importNormalization';
import { safeParseSongbookJson } from '../utils/safeParseSongbook';
import { parseKytarioZip } from '../utils/zipParser';

export type ImportWorkerInMessage =
  | { type: 'PARSE_JSON'; payload: { id: number; rawString: string } }
  | { type: 'PARSE_ZIP'; payload: { id: number; buffer: ArrayBuffer } }
  | {
      type: 'PARSE_FILES';
      payload: { id: number; files: { name: string; text: string }[] };
    };

export type ImportWorkerOutMessage =
  | {
      type: 'JSON_PARSED';
      payload: {
        id: number;
        data: SongbookData;
        isRepaired: boolean;
        recoveredCount: number;
      };
    }
  | { type: 'ZIP_PARSED'; payload: { id: number; result: ZipParseResult } }
  | {
      type: 'FILES_PARSED';
      payload: { id: number; songs: Song[]; unreadableFiles: string[] };
    }
  | { type: 'IMPORT_ERROR'; payload: { id: number; message: string } };

/**
 * Pure request handler shared by the worker runtime and unit tests. The heavy lifting
 * lives in DOM-free utilities (`safeParseSongbook`, `zipParser`, `normalizeSong`) so this
 * module stays a thin adapter.
 */
export async function handleImportMessage(
  message: ImportWorkerInMessage,
): Promise<ImportWorkerOutMessage | null> {
  if (!message || typeof message !== 'object') return null;

  try {
    switch (message.type) {
      case 'PARSE_JSON': {
        const { id, rawString } = message.payload;
        const { data, isRepaired, recoveredCount } = safeParseSongbookJson(rawString);
        return {
          type: 'JSON_PARSED',
          payload: { id, data, isRepaired, recoveredCount },
        };
      }
      case 'PARSE_ZIP': {
        const { id, buffer } = message.payload;
        const result = await parseKytarioZip(buffer);
        return { type: 'ZIP_PARSED', payload: { id, result } };
      }
      case 'PARSE_FILES': {
        const { id, files } = message.payload;
        const { songs, unreadableFiles } = normalizeImportedFileTexts(files);
        return { type: 'FILES_PARSED', payload: { id, songs, unreadableFiles } };
      }
      default:
        return null;
    }
  } catch (err: unknown) {
    const id = (message as { payload?: { id?: number } }).payload?.id ?? 0;
    return {
      type: 'IMPORT_ERROR',
      payload: {
        id,
        message: err instanceof Error ? err.message : 'Failed to parse imported data.',
      },
    };
  }
}

if (
  typeof self !== 'undefined' &&
  typeof (self as { postMessage?: unknown }).postMessage === 'function'
) {
  self.onmessage = async (event: MessageEvent<ImportWorkerInMessage>) => {
    const reply = await handleImportMessage(event.data);
    if (reply) {
      self.postMessage(reply);
    }
  };
}
