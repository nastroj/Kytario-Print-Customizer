import { useCallback, useEffect, useRef } from 'react';
import type { Song, SongbookData } from '../types';
import type { ZipParseResult } from '../utils/zipParser';
import { normalizeImportedFileTexts } from '../utils/importNormalization';
import type { ImportWorkerInMessage, ImportWorkerOutMessage } from '../workers/importWorker';

export interface ParseJsonResult {
  data: SongbookData;
  isRepaired: boolean;
  recoveredCount: number;
}

export interface ParseFilesResult {
  songs: Song[];
  unreadableFiles: string[];
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
}

type ImportPayload =
  | { data: SongbookData; isRepaired: boolean; recoveredCount: number }
  | { result: ZipParseResult }
  | { songs: Song[]; unreadableFiles: string[] };

/**
 * Lazily creates a single import worker and multiplexes requests over it.
 * Falls back to main-thread parsing when Web Workers are unavailable.
 */
export function useImportWorker() {
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef<Map<number, PendingRequest>>(new Map());
  const nextIdRef = useRef(1);

  const ensureWorker = useCallback((): Worker => {
    if (workerRef.current) return workerRef.current;

    const worker = new Worker(new URL('../workers/importWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<ImportWorkerOutMessage>) => {
      const message = event.data;
      const id = message?.payload?.id;
      if (typeof id !== 'number') return;

      const pending = pendingRef.current.get(id);
      if (!pending) return;
      pendingRef.current.delete(id);

      if (message.type === 'IMPORT_ERROR') {
        pending.reject(new Error(message.payload.message));
      } else {
        pending.resolve(message.payload);
      }
    };

    worker.onerror = (event) => {
      const error = new Error(event.message || 'Import worker crashed.');
      for (const pending of pendingRef.current.values()) {
        pending.reject(error);
      }
      pendingRef.current.clear();
      worker.terminate();
      workerRef.current = null;
    };

    workerRef.current = worker;
    return worker;
  }, []);

  const send = useCallback(
    <T>(
      buildMessage: (id: number) => ImportWorkerInMessage,
      transfer?: Transferable[],
    ): Promise<T> => {
      const worker = ensureWorker();
      const id = nextIdRef.current++;
      return new Promise<T>((resolve, reject) => {
        pendingRef.current.set(id, {
          resolve: resolve as (value: unknown) => void,
          reject,
        });
        worker.postMessage(buildMessage(id), transfer ?? []);
      });
    },
    [ensureWorker],
  );

  useEffect(() => {
    return () => {
      const worker = workerRef.current;
      workerRef.current = null;
      const error = new Error('Import worker disposed.');
      for (const pending of pendingRef.current.values()) {
        pending.reject(error);
      }
      pendingRef.current.clear();
      worker?.terminate();
    };
  }, []);

  const parseJson = useCallback(
    async (rawString: string): Promise<ParseJsonResult> => {
      if (typeof Worker === 'undefined') {
        const { safeParseSongbookJson } = await import('../utils/safeParseSongbook');
        return safeParseSongbookJson(rawString);
      }
      const { data, isRepaired, recoveredCount } = await send<{
        data: SongbookData;
        isRepaired: boolean;
        recoveredCount: number;
      }>((id) => ({ type: 'PARSE_JSON', payload: { id, rawString } }));
      return { data, isRepaired, recoveredCount };
    },
    [send],
  );

  const parseZip = useCallback(
    async (buffer: ArrayBuffer): Promise<ZipParseResult> => {
      if (typeof Worker === 'undefined') {
        const { parseKytarioZip } = await import('../utils/zipParser');
        return parseKytarioZip(buffer);
      }
      const { result } = await send<{ result: ZipParseResult }>(
        (id) => ({
          type: 'PARSE_ZIP',
          payload: { id, buffer },
        }),
        [buffer],
      );
      return result;
    },
    [send],
  );

  const parseFiles = useCallback(
    async (files: { name: string; text: string }[]): Promise<ParseFilesResult> => {
      if (typeof Worker === 'undefined') {
        return normalizeImportedFileTexts(files);
      }
      return send<ImportPayload>((id) => ({
        type: 'PARSE_FILES',
        payload: { id, files },
      })) as Promise<ParseFilesResult>;
    },
    [send],
  );

  return { parseJson, parseZip, parseFiles };
}
