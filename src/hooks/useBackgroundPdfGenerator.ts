import { useState, useRef, useCallback, useEffect } from 'react';
import { SongbookData, PrintSettings } from '../types';
import { WorkerInMessage, WorkerOutMessage } from '../workers/pdfWorker';
import { saveGeneratedPdfToStorage, loadGeneratedPdfFromStorage } from '../utils/storage';
import { getEncodedSongbook, type EncodedSongbookCache } from '../utils/songbookEncoding';
import {
  CachedPdfSnapshot,
  createCachedPdfSnapshot,
  SongbookRenderSection,
} from '../utils/pdfProgressTypes';

export interface GenerationProgress {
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
}

export interface GeneratedFileInfo {
  filename: string;
  pageCount: number;
  sizeFormatted: string;
  generatedAt?: number;
  snapshot?: CachedPdfSnapshot;
}

export interface CachedPdfInfo {
  blob: Blob;
  filename: string;
  pageCount: number;
  sizeFormatted: string;
  generatedAt: number;
  fingerprint: string;
  snapshot?: CachedPdfSnapshot;
}

interface ActivePdfJob {
  jobId: number;
  fingerprint: string;
  snapshot: CachedPdfSnapshot;
  silent: boolean;
  waiters: Array<{ resolve: () => void; reject: (err: Error) => void }>;
}

function getAbsoluteAssetUrl(path: string): string {
  const loc = window.location;
  let basePath = loc.pathname;
  if (!basePath.endsWith('/')) {
    basePath = basePath.substring(0, basePath.lastIndexOf('/') + 1);
  }
  return loc.origin + basePath + path;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const downloadLink = document.createElement('a');
  downloadLink.href = blobUrl;
  downloadLink.download = filename;
  downloadLink.target = '_blank';
  downloadLink.rel = 'noopener noreferrer';
  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);
  setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 15000);
}

export function useBackgroundPdfGenerator() {
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPreRendering, setIsPreRendering] = useState(false);
  const [progress, setProgress] = useState<GenerationProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastGenerated, setLastGenerated] = useState<GeneratedFileInfo | null>(null);
  const [cachedPdf, setCachedPdf] = useState<CachedPdfInfo | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const nextJobIdRef = useRef<number>(1);
  const activeJobRef = useRef<ActivePdfJob | null>(null);
  const latestProgressRef = useRef<GenerationProgress | null>(null);
  const cachedPdfRef = useRef<CachedPdfInfo | null>(null);
  // Encoded songbook payload keyed by object identity. Settings-only rebuilds reuse the
  // bytes instead of re-stringifying the whole songbook on the main thread for every job.
  const encodedSongbookCacheRef = useRef<EncodedSongbookCache | null>(null);

  useEffect(() => {
    cachedPdfRef.current = cachedPdf;
  }, [cachedPdf]);

  // Load persisted cached PDF from IndexedDB on mount and clean up worker on unmount
  useEffect(() => {
    loadGeneratedPdfFromStorage().then((stored) => {
      if (stored) {
        cachedPdfRef.current = stored;
        setCachedPdf(stored);
      }
    });

    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      activeJobRef.current = null;
      encodedSongbookCacheRef.current = null;
    };
  }, []);

  const ensureWorker = useCallback((): Worker => {
    if (workerRef.current) {
      return workerRef.current;
    }

    const worker = new Worker(new URL('../workers/pdfWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
      const data = event.data;
      const activeJob = activeJobRef.current;
      const msgJobId = data.payload?.jobId;

      if (!activeJob || (msgJobId !== undefined && msgJobId !== activeJob.jobId)) {
        return;
      }

      if (data.type === 'PROGRESS') {
        const { jobId: _ignoredJobId, ...progressPayload } = data.payload;
        latestProgressRef.current = progressPayload;
        if (!activeJob.silent) {
          setProgress(progressPayload);
        }
      } else if (data.type === 'COMPLETE') {
        const { pdfBytes, filename, pageCount, sizeBytes } = data.payload;
        const sizeInKb = sizeBytes / 1024;
        const sizeFormatted =
          sizeInKb > 1024 ? `${(sizeInKb / 1024).toFixed(1)} MB` : `${Math.round(sizeInKb)} KB`;

        const generatedAt = Date.now();
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const newCachedPdf: CachedPdfInfo = {
          blob,
          filename,
          pageCount,
          sizeFormatted,
          generatedAt,
          fingerprint: activeJob.fingerprint,
          snapshot: activeJob.snapshot,
        };

        cachedPdfRef.current = newCachedPdf;
        setCachedPdf(newCachedPdf);
        saveGeneratedPdfToStorage(newCachedPdf);

        const wasSilent = activeJob.silent;
        const waiters = activeJob.waiters;
        activeJobRef.current = null;
        latestProgressRef.current = null;

        if (!wasSilent) {
          triggerBlobDownload(blob, filename);
          setLastGenerated({
            filename,
            pageCount,
            sizeFormatted,
            generatedAt,
            snapshot: newCachedPdf.snapshot,
          });
          setIsGenerating(false);
          setProgress(null);
        } else {
          setIsPreRendering(false);
        }

        // Keep worker warm & alive for instant subsequent runs
        for (const w of waiters) {
          w.resolve();
        }
      } else if (data.type === 'ERROR') {
        const errMsg = data.payload.message || 'Error occurred during PDF generation.';
        const wasSilent = activeJob.silent;
        const waiters = activeJob.waiters;
        activeJobRef.current = null;
        latestProgressRef.current = null;

        if (!wasSilent) {
          setError(errMsg);
          setIsGenerating(false);
          setProgress(null);
          for (const w of waiters) {
            w.reject(new Error(errMsg));
          }
        } else {
          console.warn('Background PDF pre-render skipped:', errMsg);
          setIsPreRendering(false);
          for (const w of waiters) {
            w.resolve();
          }
        }
      }
    };

    worker.onerror = (err) => {
      const errMsg = err.message || 'Web Worker script execution failed.';
      console.error('PDF Worker runtime error:', err);
      const activeJob = activeJobRef.current;
      activeJobRef.current = null;
      latestProgressRef.current = null;

      worker.terminate();
      if (workerRef.current === worker) {
        workerRef.current = null;
      }

      if (activeJob && !activeJob.silent) {
        setError(errMsg);
        setIsGenerating(false);
        setProgress(null);
        for (const w of activeJob.waiters) {
          w.reject(new Error(errMsg));
        }
      } else {
        setIsPreRendering(false);
        if (activeJob) {
          for (const w of activeJob.waiters) {
            w.resolve();
          }
        }
      }
    };

    workerRef.current = worker;
    return worker;
  }, []);

  const cancelPdfGeneration = useCallback(() => {
    const activeJob = activeJobRef.current;
    activeJobRef.current = null;
    latestProgressRef.current = null;

    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }

    setIsGenerating(false);
    setIsPreRendering(false);
    setProgress(null);

    if (activeJob) {
      for (const w of activeJob.waiters) {
        w.resolve();
      }
    }
  }, []);

  const cancelSilentPreRender = useCallback(() => {
    const activeJob = activeJobRef.current;
    if (!activeJob || !activeJob.silent) return;
    activeJobRef.current = null;
    latestProgressRef.current = null;
    setIsPreRendering(false);
    if (workerRef.current) {
      workerRef.current.postMessage({
        type: 'CANCEL',
        payload: { jobId: activeJob.jobId },
      } as WorkerInMessage);
    }
    for (const w of activeJob.waiters) {
      w.resolve();
    }
  }, []);

  const downloadCachedPdf = useCallback((): boolean => {
    const target = cachedPdfRef.current || cachedPdf;
    if (!target) return false;
    triggerBlobDownload(target.blob, target.filename);
    setLastGenerated({
      filename: target.filename,
      pageCount: target.pageCount,
      sizeFormatted: target.sizeFormatted,
      generatedAt: target.generatedAt,
      snapshot: target.snapshot,
    });
    return true;
  }, [cachedPdf]);

  const inspectCachedPdf = useCallback((): boolean => {
    const target = cachedPdfRef.current || cachedPdf;
    if (!target) return false;
    setLastGenerated({
      filename: target.filename,
      pageCount: target.pageCount,
      sizeFormatted: target.sizeFormatted,
      generatedAt: target.generatedAt,
      snapshot: target.snapshot,
    });
    return true;
  }, [cachedPdf]);

  const invalidateCachedPdf = useCallback(() => {
    cachedPdfRef.current = null;
    setCachedPdf(null);
    saveGeneratedPdfToStorage(null);
  }, []);

  const dispatchWorkerJob = useCallback(
    (
      songbookData: SongbookData,
      settings: PrintSettings,
      fingerprint: string,
      silent: boolean,
    ): Promise<void> => {
      // If a matching job is already running in the warm worker:
      const existing = activeJobRef.current;
      if (existing && existing.fingerprint === fingerprint) {
        if (!silent && existing.silent) {
          // Promote silent pre-render seamlessly into an active user download
          existing.silent = false;
          setIsPreRendering(false);
          setIsGenerating(true);
          setError(null);
          setProgress(
            latestProgressRef.current || {
              percent: 10,
              phase: 'fonts',
              message: 'Finishing background PDF build...',
            },
          );
        }
        if (silent) {
          return Promise.resolve();
        }
        return new Promise<void>((resolve, reject) => {
          existing.waiters.push({ resolve, reject });
        });
      }

      // Cancel any superseded job cleanly inside the warm worker
      if (existing) {
        if (workerRef.current) {
          workerRef.current.postMessage({
            type: 'CANCEL',
            payload: { jobId: existing.jobId },
          } as WorkerInMessage);
        }
        for (const w of existing.waiters) {
          w.resolve();
        }
        activeJobRef.current = null;
      }

      const jobId = ++nextJobIdRef.current;
      latestProgressRef.current = null;

      if (silent) {
        setIsPreRendering(true);
      } else {
        setIsPreRendering(false);
        setIsGenerating(true);
        setError(null);
        setProgress({
          percent: 0,
          phase: 'fonts',
          message: 'Starting background Web Worker...',
        });
      }

      return new Promise<void>((resolve, reject) => {
        try {
          const worker = ensureWorker();
          const snapshot = createCachedPdfSnapshot(songbookData, settings);
          const job: ActivePdfJob = {
            jobId,
            fingerprint,
            snapshot,
            silent,
            waiters: [{ resolve, reject }],
          };
          activeJobRef.current = job;

          const fontRegularUrl = getAbsoluteAssetUrl('fonts/Inter-Regular.ttf');
          const fontBoldUrl = getAbsoluteAssetUrl('fonts/Inter-Bold.ttf');
          const fontItalicUrl = getAbsoluteAssetUrl('fonts/Inter-Italic.ttf');
          const fontBoldItalicUrl = getAbsoluteAssetUrl('fonts/Inter-BoldItalic.ttf');

          // Encode once per songbook version, then reuse the bytes for every settings-only
          // rebuild. The message is posted without transferring the buffer so the cached
          // copy stays usable; the browser's structured clone is a fast memcpy compared to
          // re-running JSON.stringify + TextEncoder.encode on the main thread.
          const encoding = getEncodedSongbook(encodedSongbookCacheRef.current, songbookData);
          const encodedData = encoding.encoded;
          encodedSongbookCacheRef.current = encoding.cache;

          const inMessage: WorkerInMessage = {
            type: 'GENERATE_PDF',
            payload: {
              jobId,
              songbookDataTransferred: encodedData,
              settings,
              fontRegularUrl,
              fontBoldUrl,
              fontItalicUrl,
              fontBoldItalicUrl,
            },
          };

          worker.postMessage(inMessage);
        } catch (err: any) {
          activeJobRef.current = null;
          const errMsg = err?.message || 'Failed to initialize PDF worker.';
          if (!silent) {
            setError(errMsg);
            setIsGenerating(false);
            setProgress(null);
            reject(err);
          } else {
            setIsPreRendering(false);
            resolve();
          }
        }
      });
    },
    [ensureWorker],
  );

  const preRenderPdf = useCallback(
    async (
      songbookData: SongbookData,
      settings: PrintSettings,
      fingerprint: string = '',
    ): Promise<void> => {
      if (cachedPdfRef.current && cachedPdfRef.current.fingerprint === fingerprint) {
        return;
      }
      return dispatchWorkerJob(songbookData, settings, fingerprint, true);
    },
    [dispatchWorkerJob],
  );

  const generatePdf = useCallback(
    async (
      songbookData: SongbookData,
      settings: PrintSettings,
      fingerprint: string = '',
    ): Promise<void> => {
      return dispatchWorkerJob(songbookData, settings, fingerprint, false);
    },
    [dispatchWorkerJob],
  );

  const clearError = useCallback(() => setError(null), []);
  const clearLastGenerated = useCallback(() => setLastGenerated(null), []);

  return {
    isGenerating,
    isPreRendering,
    progress,
    error,
    lastGenerated,
    cachedPdf,
    generatePdf,
    preRenderPdf,
    downloadCachedPdf,
    inspectCachedPdf,
    invalidateCachedPdf,
    cancelPdfGeneration,
    cancelSilentPreRender,
    clearError,
    clearLastGenerated,
  };
}
