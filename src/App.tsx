import React, {
  useState,
  useEffect,
  useDeferredValue,
  useTransition,
  useRef,
  useCallback,
  useMemo,
  startTransition,
} from 'react';
import { Sidebar } from './components/Sidebar';
import { SongbookPreview, type SongNavigationState } from './components/SongbookPreview';
import { ProgressBar } from './components/ProgressBar';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { KytarioLogo } from './components/KytarioLogo';
import { getChangedSettingsList } from './components/UnappliedSettingsBanner';
import { Song, SongbookData, PrintSettings, ZoomMode } from './types';
import {
  Button,
  Flash,
  Spinner,
} from '@primer/react';
import {
  ZoomOutIcon,
  ZoomInIcon,
  SyncIcon,
  ScreenFullIcon,
  ScreenNormalIcon,
  ArrowBothIcon,
  UnfoldIcon,
  ChevronUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FileDirectoryIcon,
  GearIcon,
  BookIcon,
  FilterIcon,
  FileCodeIcon,
  DownloadIcon,
  HistoryIcon,
  TrashIcon,
  XIcon,
  CheckCircleFillIcon,
  AlertFillIcon,
  KebabHorizontalIcon,
} from '@primer/octicons-react';
import { normalizeSongbookData, formatCoverDisplayUrl } from './utils';
import {
  peekCachedSongbookFromLocalStorage,
  getCachedSongbookMeta,
  loadCachedSongbookFromStorage,
  saveCachedSongbookToStorage,
  resetCachedSongbookMetaCache,
  forgetCachedSongbook,
  saveSongbookToOfflineLibrary,
  listOfflineSongbooks,
  loadOfflineSongbookById,
  findOfflineSongbookByQuery,
  removeOfflineSongbook,
  type OfflineSongbookSummary,
} from './utils/storage';
import type { ZipParseResult } from './utils/zipParser';
import { isZipFile, readFileAsText } from './utils/fileIO';
import {
  fetchSongbookFromKytario,
  cleanKytarioUrl,
  extractKytarioSlug,
  extractPlaylistToken,
  KytarioErrorDetails,
  ProjectSongbookChoice,
  ProjectSongbookSelectionResult,
  isProjectSongbookSelection,
  getStoredProxyUrl,
  setStoredProxyUrl,
} from './utils/api';
import { APP_CONFIG } from './config';
import { DEFAULT_PRINT_SETTINGS, STORAGE_KEYS } from './config/constants';
import {
  DRAFT_AUTO_SAVE_INTERVAL_MS,
  arePrintSettingsEqual,
  clearDraftSettingsFromStorage,
  loadDraftSettingsFromStorage,
  sanitizePrintSettings,
  saveDraftSettingsToStorage,
} from './utils/draftSettingsStorage';
import { useBackgroundPdfGenerator } from './hooks/useBackgroundPdfGenerator';
import { useImportWorker } from './hooks/useImportWorker';
import { BackgroundPdfProgressModal } from './components/BackgroundPdfProgressModal';
import { SongSelectionModal } from './components/SongSelectionModal';
import { ZipProjectSelectModal } from './components/ZipProjectSelectModal';
import { ProjectSongbookSelectModal } from './components/ProjectSongbookSelectModal';
import { ImportTabs, type ImportTabId } from './components/import/ImportTabs';
import { UrlImportPanel } from './components/import/UrlImportPanel';
import { PasteImportPanel } from './components/import/PasteImportPanel';
import { FileDropzonePanel } from './components/import/FileDropzonePanel';
import { ResetSongbookDialog } from './components/ResetSongbookDialog';
import { LoadLastSongbookDialog } from './components/LoadLastSongbookDialog';
import { ExportPdfModal, type PressExportSettings } from './components/ExportPdfModal';

const defaultSettings: PrintSettings = DEFAULT_PRINT_SETTINGS;
/** Stable empty array so memoized children keep identity when no songbook is loaded. */
const EMPTY_SONGS: Song[] = [];

/** Migrate & sanitize persisted settings; falls back to defaults on any error. */
function getInitialSettings(): PrintSettings {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!saved) return defaultSettings;
    return sanitizePrintSettings(JSON.parse(saved));
  } catch {
    return defaultSettings;
  }
}

export default function App() {
  // The last used songbook is remembered, but NOT auto-loaded on reload.
  // It stays pending until the user confirms via the "Load Last Songbook?" prompt.
  const [pendingCachedSongbook, setPendingCachedSongbook] = useState<any>(() => {
    try {
      return peekCachedSongbookFromLocalStorage();
    } catch {
      return null;
    }
  });
  const [showLoadLastPrompt, setShowLoadLastPrompt] = useState(false);
  const [lastSongbookMeta, setLastSongbookMeta] = useState<{
    title: string;
    songCount: number;
  } | null>(null);
  const loadPromptDecisionRef = useRef(false);
  const forgotCacheOnMountRef = useRef(false);

  const [offlineSongbooks, setOfflineSongbooks] = useState<OfflineSongbookSummary[]>([]);
  const [songbookData, setSongbookData] = useState<SongbookData | null>(null);

  // Resolve the remembered songbook metadata (including large songbooks in IndexedDB)
  // and populate the offline library of previously opened songbooks on mount.
  useEffect(() => {
    let mounted = true;
    getCachedSongbookMeta()
      .then((meta) => {
        if (mounted && !forgotCacheOnMountRef.current && meta) {
          setLastSongbookMeta(meta);
        }
      })
      .catch(() => {});
    listOfflineSongbooks()
      .then((list) => {
        if (mounted && !forgotCacheOnMountRef.current) {
          setOfflineSongbooks(list);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const [pastedJson, setPastedJson] = useState('');
  const [kytarioUrl, setKytarioUrl] = useState('');
  const [activeTab, setActiveTab] = useState<ImportTabId>('url');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [kytarioFetchDetails, setKytarioFetchDetails] = useState<KytarioErrorDetails | null>(null);
  const [showProxyConfig, setShowProxyConfig] = useState(false);
  const [customProxyInput, setCustomProxyInput] = useState(() => getStoredProxyUrl());
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [pendingZipResult, setPendingZipResult] = useState<{
    result: ZipParseResult;
    fileName: string;
  } | null>(null);
  const [pendingProjectSelection, setPendingProjectSelection] =
    useState<ProjectSongbookSelectionResult | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isSongNavOpen, setIsSongNavOpen] = useState(false);
  const [isSongSelectionOpen, setIsSongSelectionOpen] = useState(false);
  const [isReadMode, setIsReadMode] = useState(false);
  const [scrollToTopAction, setScrollToTopAction] = useState<(() => void) | null>(null);
  const [songNavigation, setSongNavigation] = useState<SongNavigationState | null>(null);
  const [selectedSongIds, setSelectedSongIds] = useState<Set<string | number>>(new Set());
  const [, startSongSelectionTransition] = useTransition();

  const handleScrollToTopActionChange = useCallback((action: (() => void) | null) => {
    setScrollToTopAction(() => action);
  }, []);

  const handleSongNavigationChange = useCallback((nav: SongNavigationState | null) => {
    setSongNavigation(nav);
  }, []);

  // Debounce timer ref to handle high-frequency selection toggles gracefully
  const songSelectionDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Automatically initialize selectedSongIds when songbook songs load
  useEffect(() => {
    if (songbookData?.songs && songbookData.songs.length > 0) {
      setSelectedSongIds((prev) => {
        if (prev.size === 0) {
          return new Set(
            songbookData.songs!.map((s, idx) =>
              s.id !== undefined && s.id !== null ? s.id : idx + 1,
            ),
          );
        }
        return prev;
      });
    }
  }, [songbookData]);

  // Transition-wrapped and debounced state updater for selectedSongIds
  const updateSelectedSongIds = useCallback(
    (
      updater: Set<string | number> | ((prev: Set<string | number>) => Set<string | number>),
      debounceMs = 0,
    ) => {
      if (debounceMs > 0) {
        if (songSelectionDebounceTimerRef.current) {
          clearTimeout(songSelectionDebounceTimerRef.current);
        }
        songSelectionDebounceTimerRef.current = setTimeout(() => {
          startSongSelectionTransition(() => {
            setSelectedSongIds(updater);
          });
        }, debounceMs);
      } else {
        startSongSelectionTransition(() => {
          setSelectedSongIds(updater);
        });
      }
    },
    [],
  );

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (songSelectionDebounceTimerRef.current) {
        clearTimeout(songSelectionDebounceTimerRef.current);
      }
    };
  }, []);

  // Use deferred value for the expensive PDF preview calculation to keep the UI fluid during rapid toggling
  const deferredSelectedSongIds = useDeferredValue(selectedSongIds);

  // Memoized visible songs based on deferredSelectedSongIds
  const songbookSongs = songbookData?.songs;
  const previewSongs = useMemo(() => {
    if (!songbookSongs) return [];
    if (deferredSelectedSongIds.size === 0) return songbookSongs;
    return songbookSongs.filter((s, idx) => {
      const id = s.id !== undefined && s.id !== null ? s.id : idx + 1;
      return deferredSelectedSongIds.has(id);
    });
  }, [songbookSongs, deferredSelectedSongIds]);

  // Memoized songbook data object for SongbookPreview to avoid unnecessary layout recalculations
  const previewData = useMemo(() => {
    if (!songbookData) return null;
    return {
      ...songbookData,
      songs: previewSongs,
    };
  }, [songbookData, previewSongs]);

  // Export data reflects immediate selectedSongIds so background PDF matches selected visible songs
  const exportData = useMemo(() => {
    if (!songbookData) return null;
    if (!songbookSongs || selectedSongIds.size === 0 || selectedSongIds.size === songbookSongs.length) {
      return songbookData;
    }
    const filtered = songbookSongs.filter((s, idx) => {
      const id = s.id !== undefined && s.id !== null ? s.id : idx + 1;
      return selectedSongIds.has(id);
    });
    return {
      ...songbookData,
      songs: filtered,
    };
  }, [songbookData, songbookSongs, selectedSongIds]);

  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit-page');
  const [customZoom, setCustomZoom] = useState<number>(1.0);
  const [activeScale, setActiveScale] = useState<number>(1.0);

  const handleZoomIn = useCallback(() => {
    // Step zoom relative to currently rendered activeScale to prevent sudden jumps on fit modes
    const baseScale = Math.round(activeScale * 10) / 10;
    const nextScale = Math.min(3.0, baseScale + 0.1);
    setCustomZoom(Math.round(nextScale * 100) / 100);
    setZoomMode('custom');
  }, [activeScale]);

  const handleZoomOut = useCallback(() => {
    // Step zoom relative to currently rendered activeScale to prevent sudden jumps on fit modes
    const baseScale = Math.round(activeScale * 10) / 10;
    const nextScale = Math.max(0.25, baseScale - 0.1);
    setCustomZoom(Math.round(nextScale * 100) / 100);
    setZoomMode('custom');
  }, [activeScale]);

  const handleResetZoom = useCallback(() => {
    setCustomZoom(1.0);
    setZoomMode('custom');
  }, []);

  const [isLoadingJson, setIsLoadingJson] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clean up any stale legacy auto-save localStorage items
  useEffect(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.LEGACY_SONGBBOOK);
      localStorage.removeItem(STORAGE_KEYS.LEGACY_LAST_SAVED);
      localStorage.removeItem(STORAGE_KEYS.LEGACY_DRAFT_SETTINGS);
    } catch {
      // Ignore storage cleanup errors
    }
  }, []);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setToast({ message, type });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3500);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return Boolean(document.fullscreenElement);
  });

  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else if (root.requestFullscreen) {
        await root.requestFullscreen();
      } else if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen();
      } else {
        showToast('Fullscreen is not supported in this browser', 'info');
      }
    } catch {
      showToast('Fullscreen is blocked or unavailable here', 'info');
    }
  }, [showToast]);

  useEffect(() => {
    if (!songbookData && lastSongbookMeta && !loadPromptDecisionRef.current) {
      setShowLoadLastPrompt(true);
    }
  }, [songbookData, lastSongbookMeta]);

  // Load the remembered songbook when the user confirms the prompt (supports both localStorage and IndexedDB)
  const handleLoadLastSongbook = useCallback(async () => {
    loadPromptDecisionRef.current = true;
    setShowLoadLastPrompt(false);
    let cached = pendingCachedSongbook || (await loadCachedSongbookFromStorage());
    if (!cached && offlineSongbooks.length > 0) {
      cached = await loadOfflineSongbookById(offlineSongbooks[0].id);
    }
    if (cached) {
      const normalized = normalizeSongbookData(cached);
      setSelectedSongIds(new Set());
      setSongbookData(normalized);
      showToast('Loaded last used songbook', 'success');
    } else {
      showToast('Saved songbook could not be loaded from cache', 'error');
    }
  }, [pendingCachedSongbook, offlineSongbooks, showToast]);

  // Keep the prompt open on the import screen without loading the old songbook
  const handleDismissLoadLastPrompt = useCallback(() => {
    loadPromptDecisionRef.current = true;
    setShowLoadLastPrompt(false);
  }, []);

  // Forget the remembered songbook entirely (clear localStorage, IndexedDB, PDF, and offline library caches)
  const handleForgetLastSongbook = useCallback(async () => {
    loadPromptDecisionRef.current = true;
    forgotCacheOnMountRef.current = true;
    const cachedSnapshot = pendingCachedSongbook;
    const metaSnapshot = lastSongbookMeta;
    setShowLoadLastPrompt(false);
    setPendingCachedSongbook(null);
    setLastSongbookMeta(null);
    try {
      const nextOffline = await forgetCachedSongbook(cachedSnapshot, metaSnapshot);
      setOfflineSongbooks(nextOffline);
    } catch {}
    showToast('Remembered songbook deleted from cache', 'info');
  }, [lastSongbookMeta, pendingCachedSongbook, showToast]);

  const handleOpenOfflineSongbook = useCallback(
    async (id: string) => {
      try {
        const cached = await loadOfflineSongbookById(id);
        if (cached) {
          const normalized = normalizeSongbookData(cached);
          loadPromptDecisionRef.current = true;
          setShowLoadLastPrompt(false);
          setSelectedSongIds(new Set());
          setSongbookData(normalized);
          showToast('Opened cached songbook for offline use', 'success');
        } else {
          showToast('Cached songbook could not be loaded', 'error');
        }
      } catch {
        showToast('Failed to open cached songbook', 'error');
      }
    },
    [showToast],
  );

  const handleRemoveOfflineSongbook = useCallback(
    async (id: string) => {
      try {
        const next = await removeOfflineSongbook(id);
        setOfflineSongbooks(next);
        showToast('Removed songbook from offline cache', 'info');
      } catch {}
    },
    [showToast],
  );

  // Persist songbook changes to both IndexedDB and localStorage safely.
  // Only clear the remembered songbook cache when transitioning from a loaded
  // songbook back to `null` (reset), never during initial mount / StrictMode re-runs.
  const hasLoadedSongbookRef = useRef(false);
  useEffect(() => {
    if (songbookData === null) {
      if (!hasLoadedSongbookRef.current) {
        return;
      }
      hasLoadedSongbookRef.current = false;
      saveCachedSongbookToStorage(null).catch(() => {});
      resetCachedSongbookMetaCache();
      return;
    }

    hasLoadedSongbookRef.current = true;
    saveCachedSongbookToStorage(songbookData)
      .then((ok) => {
        // If the new songbook could not be persisted at all (e.g. QuotaExceeded),
        // make sure the stale previous songbook cache is dropped so the next
        // reload never resurrects the wrong data.
        if (!ok) {
          saveCachedSongbookToStorage(null).catch(() => {});
        }
      })
      .catch(() => {});
    saveSongbookToOfflineLibrary(songbookData)
      .then((list) => setOfflineSongbooks(list))
      .catch(() => {});
    resetCachedSongbookMetaCache();
  }, [songbookData]);

  const [loadingStatus, setLoadingStatus] = useState<{
    title: string;
    subtitle?: string;
    progress?: number;
  }>({
    title: 'Loading songbook...',
    subtitle: 'Processing songs and Table of Contents...',
  });

  const [settings, setSettings] = useState<PrintSettings>(getInitialSettings);
  // Load any unapplied draft from a previous session once, on mount.
  const [recoveredDraftInfo] = useState<ReturnType<typeof loadDraftSettingsFromStorage>>(() =>
    loadDraftSettingsFromStorage(settings),
  );
  const [draftSettings, setDraftSettings] = useState<PrintSettings>(
    () => recoveredDraftInfo?.draft ?? settings,
  );

  // Surface a recovery notice if an unapplied settings draft was restored after a crash/reload
  useEffect(() => {
    const recovered = recoveredDraftInfo;
    if (!recovered) return;
    const savedLabel =
      recovered.savedAt > 0
        ? new Date(recovered.savedAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : null;
    setRecoveryNotice(
      savedLabel
        ? `Recovered unsaved print settings draft (auto-saved at ${savedLabel}). Open Settings to review or apply changes.`
        : 'Recovered unsaved print settings draft from your previous session. Open Settings to review or apply changes.',
    );
  }, [recoveredDraftInfo]);

  const settingsRef = useRef(settings);
  const draftSettingsRef = useRef(draftSettings);
  useEffect(() => {
    settingsRef.current = settings;
    draftSettingsRef.current = draftSettings;
  }, [settings, draftSettings]);
  const lastPersistedDraftJsonRef = useRef<string | null>(
    recoveredDraftInfo ? JSON.stringify(recoveredDraftInfo.draft) : null,
  );

  // Periodic auto-save of unapplied print settings draft (every 5s + on tab hide/unload)
  const flushDraftAutoSave = useCallback(() => {
    const currentDraft = draftSettingsRef.current;
    const currentApplied = settingsRef.current;

    if (arePrintSettingsEqual(currentDraft, currentApplied)) {
      if (lastPersistedDraftJsonRef.current !== null) {
        clearDraftSettingsFromStorage();
        lastPersistedDraftJsonRef.current = null;
      }
      return;
    }

    const serialized = JSON.stringify(currentDraft);
    if (serialized === lastPersistedDraftJsonRef.current) {
      return;
    }

    if (saveDraftSettingsToStorage(currentDraft)) {
      lastPersistedDraftJsonRef.current = serialized;
    }
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(flushDraftAutoSave, DRAFT_AUTO_SAVE_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushDraftAutoSave();
      }
    };

    window.addEventListener('pagehide', flushDraftAutoSave);
    window.addEventListener('beforeunload', flushDraftAutoSave);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('pagehide', flushDraftAutoSave);
      window.removeEventListener('beforeunload', flushDraftAutoSave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [flushDraftAutoSave]);

  const unappliedChanges = useMemo(() => {
    return getChangedSettingsList(draftSettings, settings);
  }, [draftSettings, settings]);

  const hasUnappliedSettings = unappliedChanges.length > 0;

  const handleDiscardDraftSettings = useCallback(() => {
    setDraftSettings(settings);
    clearDraftSettingsFromStorage();
    lastPersistedDraftJsonRef.current = null;
    setRecoveryNotice(null);
    showToast('Pending settings changes discarded', 'info');
  }, [settings, showToast]);

  // Instant settings updates with clear visual feedback
  const [isUpdatingLayout, setIsUpdatingLayout] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isConfirmResetOpen, setIsConfirmResetOpen] = useState(false);

  const handleResetToDefaults = useCallback(() => {
    const key = STORAGE_KEYS.SETTINGS;
    try {
      localStorage.removeItem(key);
    } catch {}
    clearDraftSettingsFromStorage();
    lastPersistedDraftJsonRef.current = null;

    setSettings(defaultSettings);
    setDraftSettings(defaultSettings);
    setRecoveryNotice(null);
    showToast('Settings reset to defaults', 'info');
  }, [showToast]);

  const updateApplyTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (updateApplyTimerRef.current) clearTimeout(updateApplyTimerRef.current);
    };
  }, []);

  /**
   * Paints the updating overlay first (via rAF), runs a heavy layout change,
   * then dismisses the overlay once the new layout has painted.
   */
  const runWithLayoutOverlay = useCallback((applyChange: () => void) => {
    if (updateApplyTimerRef.current) {
      clearTimeout(updateApplyTimerRef.current);
      updateApplyTimerRef.current = undefined;
    }
    setToast(null);
    setIsUpdatingLayout(true);

    let applied = false;
    const applyNow = () => {
      if (applied) return;
      applied = true;
      if (updateApplyTimerRef.current) {
        clearTimeout(updateApplyTimerRef.current);
        updateApplyTimerRef.current = undefined;
      }
      applyChange();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => setIsUpdatingLayout(false));
      } else {
        setIsUpdatingLayout(false);
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(applyNow);
    } else {
      applyNow();
    }

    // Safety fallback: guarantee the change is applied even if rAF never fires.
    updateApplyTimerRef.current = setTimeout(applyNow, 60);
  }, []);

  // Background Web Worker PDF Generation Engine
  const {
    isGenerating: isGeneratingWorkerPdf,
    isPreRendering: isPreRenderingWorkerPdf,
    progress: workerPdfProgress,
    error: workerPdfError,
    lastGenerated: workerPdfLastGenerated,
    cachedPdf: workerCachedPdf,
    generatePdf: generateWorkerPdf,
    preRenderPdf: preRenderWorkerPdf,
    downloadCachedPdf: downloadWorkerCachedPdf,
    invalidateCachedPdf: invalidateWorkerCachedPdf,
    cancelPdfGeneration: cancelWorkerPdf,
    cancelSilentPreRender: cancelSilentWorkerPreRender,
    clearError: clearWorkerPdfError,
    clearLastGenerated: clearWorkerPdfLastGenerated,
  } = useBackgroundPdfGenerator();

  // Off-main-thread parsing for large imports (ZIP archives, multi-file, pasted JSON).
  const { parseJson: parseImportedJson, parseZip: parseImportedZip, parseFiles: parseImportedFiles } =
    useImportWorker();

  const lastPreRenderFingerprintRef = useRef<string>('');

  // Compute a stable fingerprint of the songbook data & applied settings
  const computeFingerprint = useCallback(
    (data: SongbookData | null, appliedSettings: PrintSettings): string => {
      if (!data) return '';
      return JSON.stringify({
        title: data.title,
        name: data.name,
        urlToken: data.urlToken,
        url: data.url,
        songCount: data.songs?.length,
        songSigs: data.songs?.map(
          (s) => `${s.id ?? ''}:${s.title ?? ''}:${(s.content || s.lyrics || s.text || '').length}`,
        ),
        appliedSettings,
      });
    },
    [],
  );

  const currentFingerprint = useMemo(() => {
    return computeFingerprint(exportData, settings);
  }, [exportData, settings, computeFingerprint]);

  // Invalidate cache & cancel stale pre-render only when an active songbook changes or settings differ
  useEffect(() => {
    if (!exportData || !currentFingerprint) return;
    if (workerCachedPdf && workerCachedPdf.fingerprint !== currentFingerprint) {
      invalidateWorkerCachedPdf();
    }
    if (isPreRenderingWorkerPdf && lastPreRenderFingerprintRef.current !== currentFingerprint) {
      cancelSilentWorkerPreRender();
    }
  }, [
    exportData,
    currentFingerprint,
    workerCachedPdf,
    invalidateWorkerCachedPdf,
    isPreRenderingWorkerPdf,
    cancelSilentWorkerPreRender,
  ]);

  // Silent idle background pre-rendering: compiles PDF after preview settles so Export is instant
  useEffect(() => {
    if (
      !exportData ||
      !exportData.songs ||
      exportData.songs.length === 0 ||
      !currentFingerprint ||
      isLoadingJson ||
      isUpdatingLayout ||
      hasUnappliedSettings ||
      isGeneratingWorkerPdf ||
      isPreRenderingWorkerPdf
    ) {
      return;
    }

    if (
      workerCachedPdf?.fingerprint === currentFingerprint ||
      lastPreRenderFingerprintRef.current === currentFingerprint
    ) {
      return;
    }

    let idleHandle: number | null = null;
    const timer = window.setTimeout(() => {
      const start = () => {
        lastPreRenderFingerprintRef.current = currentFingerprint;
        preRenderWorkerPdf(exportData, settings, currentFingerprint);
      };

      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
      if (typeof ric === 'function') {
        idleHandle = ric(start, { timeout: 1000 });
      } else {
        start();
      }
    }, 1100);

    return () => {
      window.clearTimeout(timer);
      if (idleHandle !== null) {
        const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
        if (typeof cic === 'function') {
          cic(idleHandle);
        }
      }
    };
  }, [
    exportData,
    settings,
    currentFingerprint,
    isLoadingJson,
    isUpdatingLayout,
    hasUnappliedSettings,
    isGeneratingWorkerPdf,
    isPreRenderingWorkerPdf,
    workerCachedPdf,
    preRenderWorkerPdf,
  ]);

  // PDF is ready for instant download when we have a valid cached PDF matching the current songbook + settings,
  // and there are no unapplied draft settings pending
  const isPdfReady = Boolean(
    workerCachedPdf &&
    !isGeneratingWorkerPdf &&
    !hasUnappliedSettings &&
    workerCachedPdf.fingerprint === currentFingerprint,
  );

  // Background Web Worker PDF Download (or instant cached re-download)
  const handleDownloadPdf = useCallback(
    async (forceRegenerate: boolean = false) => {
      if (!exportData) return;

      // If PDF is already ready and no forced regeneration requested, download cached blob instantly
      if (!forceRegenerate && isPdfReady && downloadWorkerCachedPdf()) {
        showToast(`Downloading ready PDF (${workerCachedPdf?.filename || 'Songbook'})`, 'success');
        return;
      }

      // Otherwise, generate (or promote active pre-render) via Web Worker with current state fingerprint
      try {
        lastPreRenderFingerprintRef.current = currentFingerprint;
        showToast(
          isPreRenderingWorkerPdf && !forceRegenerate
            ? 'Finishing background PDF build...'
            : 'Starting PDF generation... compiling pages in background thread.',
          'info',
        );
        await generateWorkerPdf(exportData, settings, currentFingerprint);
      } catch (err: any) {
        showToast(err?.message || 'Background PDF generation failed', 'error');
      }
    },
    [
      exportData,
      settings,
      isPdfReady,
      isPreRenderingWorkerPdf,
      downloadWorkerCachedPdf,
      workerCachedPdf,
      generateWorkerPdf,
      currentFingerprint,
      showToast,
    ],
  );

  const hasCachedPdfMatch = useCallback(
    (candidate: PrintSettings): boolean => {
      if (!exportData || !workerCachedPdf) return false;
      return workerCachedPdf.fingerprint === computeFingerprint(exportData, candidate);
    },
    [exportData, workerCachedPdf, computeFingerprint],
  );

  const handlePressSettingsChange = useCallback((pressSettings: PressExportSettings) => {
    const current = settingsRef.current;
    const pressChanged =
      current.pageFormat !== pressSettings.pageFormat ||
      current.orientation !== pressSettings.orientation ||
      (current.sheetFormat ?? current.pageFormat) !==
        (pressSettings.sheetFormat ?? pressSettings.pageFormat) ||
      (current.sheetOrientation ?? current.orientation) !==
        (pressSettings.sheetOrientation ?? pressSettings.orientation) ||
      (current.sheetAuto !== false) !== (pressSettings.sheetAuto !== false) ||
      (current.pagesPerSheet ?? 1) !== (pressSettings.pagesPerSheet ?? 1) ||
      (current.impositionMode ?? 'sequential') !==
        (pressSettings.impositionMode ?? 'sequential') ||
      (current.sheetGapMm ?? 0) !== (pressSettings.sheetGapMm ?? 0) ||
      Boolean(current.showCropMarks) !== Boolean(pressSettings.showCropMarks) ||
      Boolean(current.showRegistrationMarks) !== Boolean(pressSettings.showRegistrationMarks) ||
      (current.cropMarkMarginMm ?? 6) !== (pressSettings.cropMarkMarginMm ?? 6);

    if (!pressChanged) return;

    const nextSettings: PrintSettings = {
      ...current,
      ...pressSettings,
    };

    settingsRef.current = nextSettings;
    setSettings(nextSettings);
    setDraftSettings((prev) => ({
      ...prev,
      ...pressSettings,
    }));

    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(nextSettings));
    } catch (err) {
      console.warn('Auto-save press settings error:', err);
    }
  }, []);

  const handleConfirmExportFromModal = useCallback(
    async (pressSettings: PressExportSettings, forceRegenerate: boolean = false) => {
      if (!exportData) return;

      const nextSettings: PrintSettings = {
        ...settings,
        ...pressSettings,
      };

      const pressChanged =
        settings.pageFormat !== pressSettings.pageFormat ||
        settings.orientation !== pressSettings.orientation ||
        (settings.sheetFormat ?? settings.pageFormat) !==
          (pressSettings.sheetFormat ?? pressSettings.pageFormat) ||
        (settings.sheetOrientation ?? settings.orientation) !==
          (pressSettings.sheetOrientation ?? pressSettings.orientation) ||
        (settings.sheetAuto !== false) !== (pressSettings.sheetAuto !== false) ||
        (settings.pagesPerSheet ?? 1) !== (pressSettings.pagesPerSheet ?? 1) ||
        (settings.impositionMode ?? 'sequential') !==
          (pressSettings.impositionMode ?? 'sequential') ||
        (settings.sheetGapMm ?? 0) !== (pressSettings.sheetGapMm ?? 0) ||
        Boolean(settings.showCropMarks) !== Boolean(pressSettings.showCropMarks) ||
        Boolean(settings.showRegistrationMarks) !== Boolean(pressSettings.showRegistrationMarks) ||
        (settings.cropMarkMarginMm ?? 6) !== (pressSettings.cropMarkMarginMm ?? 6);

      if (pressChanged) {
        setSettings(nextSettings);
        setDraftSettings((prev) => ({
          ...prev,
          ...pressSettings,
        }));
        try {
          localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(nextSettings));
        } catch (err) {
          console.warn('Auto-save press settings error:', err);
        }
      }

      const targetFingerprint = computeFingerprint(exportData, nextSettings);
      setIsExportModalOpen(false);

      if (
        !forceRegenerate &&
        !hasUnappliedSettings &&
        workerCachedPdf?.fingerprint === targetFingerprint &&
        downloadWorkerCachedPdf()
      ) {
        showToast(
          `Downloading ready PDF (${workerCachedPdf?.filename || 'Songbook'})`,
          'success',
        );
        return;
      }

      try {
        lastPreRenderFingerprintRef.current = targetFingerprint;
        showToast(
          isPreRenderingWorkerPdf && !forceRegenerate && !pressChanged
            ? 'Finishing background PDF build...'
            : 'Starting PDF generation... compiling pages in background thread.',
          'info',
        );
        await generateWorkerPdf(exportData, nextSettings, targetFingerprint);
      } catch (err: any) {
        showToast(err?.message || 'Background PDF generation failed', 'error');
      }
    },
    [
      exportData,
      settings,
      hasUnappliedSettings,
      workerCachedPdf,
      downloadWorkerCachedPdf,
      computeFingerprint,
      isPreRenderingWorkerPdf,
      generateWorkerPdf,
      showToast,
    ],
  );

  const handleCloseResetModal = useCallback(() => {
    setIsConfirmResetOpen(false);
  }, []);

  const handleCloseMobileSidebar = useCallback(() => {
    setIsMobileSidebarOpen(false);
  }, []);

  const handleOpenMobileSidebar = useCallback(() => {
    setIsMobileSidebarOpen(true);
  }, []);

  const handleOpenSettings = useCallback(() => {
    setIsMobileSidebarOpen(true);
  }, []);

  // Close Settings/ToC/Songs sheets and Reset dialog cleanly via UnifiedBottomSheet / useFocusTrap

  // Stable identity keeps the memoized Sidebar from re-rendering on unrelated App updates.
  const handleApplySettings = useCallback(
    (newSettings: any) => {
      if (!newSettings || typeof newSettings !== 'object' || 'nativeEvent' in newSettings) {
        return;
      }
      const safeSettings: PrintSettings = {
        ...defaultSettings,
        ...newSettings,
        columns: 2,
      };

      runWithLayoutOverlay(() => {
        setSettings(safeSettings);
        setDraftSettings(safeSettings);

        // Automatically save settings to local storage on update/apply and clear draft snapshot
        const key = STORAGE_KEYS.SETTINGS;
        try {
          localStorage.setItem(key, JSON.stringify(safeSettings));
        } catch (err) {
          console.warn('Auto-save settings error:', err);
        }
        clearDraftSettingsFromStorage();
        lastPersistedDraftJsonRef.current = null;
        setRecoveryNotice(null);
        showToast('Settings successfully applied!', 'success');
      });
    },
    [runWithLayoutOverlay, showToast],
  );

  // Stable callbacks for memoized modals/preview. Reading the draft from a ref keeps
  // the callback identity constant while sidebar sliders are being dragged.
  const handleCloseExportModal = useCallback(() => {
    setIsExportModalOpen(false);
  }, []);

  const handleApplyPendingSettings = useCallback(() => {
    handleApplySettings(draftSettingsRef.current);
  }, [handleApplySettings]);

  const handleOpenManageSongs = useCallback(() => {
    setIsSongSelectionOpen(true);
  }, []);

  const handleApplySongSelection = useCallback(
    (newSelectedIds: Set<string | number>) => {
      setIsSongSelectionOpen(false);
      runWithLayoutOverlay(() => {
        updateSelectedSongIds(newSelectedIds);
        showToast(
          `Showing ${newSelectedIds.size} visible song${newSelectedIds.size === 1 ? '' : 's'}`,
          'success',
        );
      });
    },
    [runWithLayoutOverlay, updateSelectedSongIds, showToast],
  );

  const handleCancelSongSelection = useCallback(() => {
    setIsSongSelectionOpen(false);
  }, []);

  const pendingPreviewFinalizeRef = useRef<(() => void) | null>(null);
  const loadRunIdRef = useRef(0);
  useEffect(() => {
    return () => {
      loadRunIdRef.current += 1;
      pendingPreviewFinalizeRef.current = null;
    };
  }, []);

  const handlePreviewReady = useCallback(() => {
    const fn = pendingPreviewFinalizeRef.current;
    if (fn) {
      pendingPreviewFinalizeRef.current = null;
      fn();
    }
  }, []);

  const animateSongbookLoad = useCallback(
    (
      data: SongbookData,
      options: {
        startProgress?: number;
        isRepaired?: boolean;
        recoveredCount?: number;
        sourceType: 'file' | 'url' | 'paste';
        sourceLabel?: string;
      },
    ) => {
      const runId = ++loadRunIdRef.current;
      pendingPreviewFinalizeRef.current = null;
      setIsLoadingJson(true);

      const songs = data.songs || data.items || [];
      if (songs.length === 0) {
        setIsLoadingJson(false);
        setErrorMessage(
          options.sourceType === 'url'
            ? 'No songs found in the Kytario response. The songbook might be private or the URL might be incorrect.'
            : 'No songs found in the provided JSON.',
        );
        return;
      }

      // Explicitly verify the presence and format of the urlToken field
      const candidateToken = data.urlToken || data.slug || data.shortUrl;
      if (!candidateToken || !String(candidateToken).trim()) {
        setWarningMessage(
          'Warning: The "urlToken" field is missing or empty. Generated covers or QR codes might be incomplete.',
        );
      } else if (!/^[a-zA-Z0-9_\-\./]+$/.test(String(candidateToken).trim())) {
        setWarningMessage(
          'Warning: The "urlToken" field format appears invalid (contains unsupported characters). Generated covers or QR codes might be incomplete.',
        );
      }

      const startProgress = options.startProgress ?? 20;
      const targetSongProgress = 90; // Formatting songs advances progress to 90%
      const progressRange = targetSongProgress - startProgress;

      let currentSong = 0;
      const totalSongs = songs.length;
      const steps = Math.min(3, totalSongs);
      const chunkSize = Math.max(1, Math.ceil(totalSongs / steps));

      const stepProgress = () => {
        if (loadRunIdRef.current !== runId) return;
        currentSong = Math.min(currentSong + chunkSize, totalSongs);
        const ratio = currentSong / totalSongs;
        const percent = Math.round(startProgress + ratio * progressRange);
        const currentTitle = songs[currentSong - 1]?.title;
        const songSuffix = currentTitle ? `: ${currentTitle}` : '';

        setLoadingStatus({
          title: 'Processing songs...',
          subtitle: `Formatting song ${currentSong} of ${totalSongs}${songSuffix}`,
          progress: percent,
        });

        if (currentSong < totalSongs) {
          requestAnimationFrame(stepProgress);
        } else {
          // Song formatting done — mount initial preview pages immediately
          setLoadingStatus({
            title: 'Almost ready...',
            subtitle: 'Preparing preview & page layouts...',
            progress: 95,
          });

          let didFinalize = false;
          const safetyTimer = setTimeout(() => {
            if (!didFinalize) {
              pendingPreviewFinalizeRef.current = null;
              finalize();
            }
          }, 1200);

          const finalize = () => {
            if (didFinalize || loadRunIdRef.current !== runId) {
              clearTimeout(safetyTimer);
              return;
            }
            didFinalize = true;
            clearTimeout(safetyTimer);
            setLoadingStatus({
              title: 'Ready!',
              subtitle: 'Opening songbook preview...',
              progress: 100,
            });

            setTimeout(() => {
              if (loadRunIdRef.current !== runId) return;
              setIsLoadingJson(false);
              const songCount = songs.length;
              const songsWithContent = songs.filter(
                (s) => s.content && s.content.trim().length > 0,
              ).length;
              const bookTitle = data.title || options.sourceLabel || 'Songbook';

              if (options.sourceType === 'url') {
                if (songsWithContent === 0 && songCount > 0) {
                  showToast(
                    `Imported ${songCount} titles, but lyrics were not found. Try a different URL?`,
                    'info',
                  );
                } else {
                  showToast(
                    `Successfully imported "${bookTitle}" from Kytario (${songsWithContent}/${songCount} songs with lyrics)!`,
                  );
                }
              } else {
                showToast(
                  `Successfully loaded "${bookTitle}" (${songCount} song${songCount === 1 ? '' : 's'})!`,
                );
              }
            }, 45);
          };

          pendingPreviewFinalizeRef.current = finalize;
          setSelectedSongIds(
            new Set(songs.map((s, idx) => (s.id !== undefined && s.id !== null ? s.id : idx + 1))),
          );
          setSongbookData(data);
          if (options.sourceType === 'url') {
            setDraftSettings((prev) => ({
              ...prev,
              frontCoverTitle: undefined,
              backCoverTitle: undefined,
            }));
            setSettings((prev) => ({
              ...prev,
              frontCoverTitle: undefined,
              backCoverTitle: undefined,
            }));
          }
          if (options.isRepaired) {
            setRecoveryNotice(
              `Successfully parsed and recovered ${options.recoveredCount} songs from formatted/truncated JSON data.`,
            );
          }
        }
      };

      requestAnimationFrame(() => setTimeout(stepProgress, 40));
    },
    [showToast],
  );

  const processJsonString = useCallback(
    async (rawString: string, fileName?: string) => {
      setErrorMessage(null);
      setRecoveryNotice(null);
      setWarningMessage(null);
      setIsLoadingJson(true);
      setLoadingStatus({
        title: 'Reading JSON file...',
        subtitle: fileName ? `Extracting songs from ${fileName}...` : 'Analyzing structure...',
        progress: 10,
      });

      // Parsing/repair/normalization runs in a worker so the spinner keeps animating and
      // the UI thread stays responsive even for multi-megabyte songbooks.
      try {
        const { data, isRepaired, recoveredCount } = await parseImportedJson(rawString);
        animateSongbookLoad(data, {
          startProgress: 20,
          isRepaired,
          recoveredCount,
          sourceType: fileName ? 'file' : 'paste',
          sourceLabel: fileName,
        });
      } catch (err: any) {
        console.error('JSON parse error:', err);
        setIsLoadingJson(false);
        setErrorMessage(
          err?.message ||
            'Could not parse JSON. Please check that it is valid Kytario songbook data.',
        );
      }
    },
    [animateSongbookLoad, parseImportedJson],
  );

  const processUploadedFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      // 1. Check if any file is a ZIP archive (e.g. Kytario export ZIP)
      const zipFile = files.find((f) => isZipFile(f));
      if (zipFile) {
        setIsLoadingJson(true);
        setLoadingStatus({
          title: 'Extracting Kytario export archive...',
          subtitle: `Analyzing ${zipFile.name}...`,
          progress: 25,
        });

        try {
          const result = await parseImportedZip(await zipFile.arrayBuffer());
          if (result.projects.length > 1) {
            setIsLoadingJson(false);
            setPendingZipResult({
              result,
              fileName: zipFile.name,
            });
          } else {
            animateSongbookLoad(result.songbook, {
              startProgress: 50,
              sourceType: 'file',
              sourceLabel: zipFile.name,
            });
            showToast(`Successfully extracted ${result.totalSongs} songs from "${zipFile.name}"!`);
          }
        } catch (err: any) {
          console.error('ZIP extraction error:', err);
          setIsLoadingJson(false);
          setErrorMessage(err.message || 'Could not extract Kytario export ZIP.');
        }
        return;
      }

      // 2. Multiple JSON files (e.g. user selected multiple songs from projects/bodg/songs/)
      if (files.length > 1) {
        setIsLoadingJson(true);
        setLoadingStatus({
          title: 'Reading multiple song files...',
          subtitle: `Loading ${files.length} JSON files...`,
          progress: 20,
        });

        try {
          // Read asynchronously, then normalize/parse off the main thread in the import worker.
          const fileTexts = await Promise.all(
            files.map(async (file) => {
              try {
                return { name: file.name, text: await readFileAsText(file) };
              } catch {
                return { name: file.name, text: '' };
              }
            }),
          );
          const { songs: combinedSongs, unreadableFiles } = await parseImportedFiles(fileTexts);

          if (unreadableFiles.length > 0) {
            setWarningMessage(
              `${unreadableFiles.length} file${unreadableFiles.length === 1 ? '' : 's'} could not be read as valid song JSON and ${unreadableFiles.length === 1 ? 'was' : 'were'} skipped: ${unreadableFiles.slice(0, 5).join(', ')}${unreadableFiles.length > 5 ? '…' : ''}`,
            );
          }

          if (combinedSongs.length > 0) {
            const loadedSongbook: SongbookData = {
              title: 'Imported Songbook',
              name: 'Imported Songbook',
              songs: combinedSongs,
            };
            animateSongbookLoad(loadedSongbook, {
              startProgress: 50,
              sourceType: 'file',
              sourceLabel: `${files.length} files`,
            });
            return;
          }

          setIsLoadingJson(false);
          setErrorMessage('None of the selected files contained recognizable Kytario song JSON.');
        } catch (err: any) {
          console.error('Multi-file read error:', err);
          setIsLoadingJson(false);
          setErrorMessage(err?.message || 'Failed to read the selected files.');
        }
        return;
      }

      // 3. Single JSON file — async, non-blocking read instead of callback FileReader
      const file = files[0];
      setIsLoadingJson(true);
      setLoadingStatus({
        title: 'Reading file...',
        subtitle: file.name,
      });

      try {
        const content = await readFileAsText(file);
        processJsonString(content, file.name);
      } catch (err: any) {
        setIsLoadingJson(false);
        setErrorMessage(err?.message || 'Failed to read file.');
      }
    },
    [animateSongbookLoad, processJsonString, parseImportedZip, parseImportedFiles, showToast],
  );

  const handleAcceptedFiles = useCallback(
    (files: File[]) => {
      setErrorMessage(null);
      setRecoveryNotice(null);
      setWarningMessage(null);
      processUploadedFiles(files);
    },
    [processUploadedFiles],
  );

  const handleUploadValidationErrors = useCallback(
    (errors: { fileName: string; reason: string }[]) => {
      const summary = errors.map((e) => `${e.fileName}: ${e.reason}`).join(' ');
      setErrorMessage(`Some files were rejected. ${summary}`);
    },
    [],
  );

  const handlePasteSubmit = () => {
    if (!pastedJson.trim()) {
      setErrorMessage('Please paste JSON content first.');
      return;
    }
    setIsLoadingJson(true);
    setLoadingStatus({
      title: 'Processing pasted JSON...',
      subtitle: 'Analyzing songbook payload...',
    });
    processJsonString(pastedJson);
  };

  const handleSelectZipProject = (selectedSlug: string | 'all', onlyPublic: boolean) => {
    if (!pendingZipResult) return;
    const { result, fileName } = pendingZipResult;

    // Close modal immediately to allow UI to update
    setPendingZipResult(null);

    // Defer heavy processing to allow React to paint the modal closure
    setTimeout(() => {
      setIsLoadingJson(true);
      setLoadingStatus({
        title: 'Preparing songbook...',
        subtitle: `Extracting ${selectedSlug === 'all' ? 'all projects' : selectedSlug}...`,
        progress: 30,
      });

      let targetSongbook: SongbookData;

      if (selectedSlug === 'all') {
        const allSongs: Song[] = [];
        result.projects.forEach((p) => {
          p.songs.forEach((s) => {
            if (onlyPublic && s.isPrivate) return;
            allSongs.push({
              ...s,
              id: allSongs.length + 1,
            });
          });
        });

        targetSongbook = {
          title: `${fileName.replace(/\.zip$/i, '')} (All Projects)`,
          name: `${fileName.replace(/\.zip$/i, '')} (All Projects)`,
          songs: allSongs,
        };
      } else {
        const selectedProject =
          result.projects.find((p) => p.slug === selectedSlug) || result.projects[0];
        if (!selectedProject) {
          setIsLoadingJson(false);
          return;
        }

        const songs = selectedProject.songs.filter((s) => !onlyPublic || !s.isPrivate);

        targetSongbook = {
          title: selectedProject.name,
          name: selectedProject.name,
          urlToken: selectedProject.slug,
          slug: selectedProject.slug,
          songs: songs,
        };
      }

      animateSongbookLoad(targetSongbook, {
        startProgress: 35,
        sourceType: 'file',
        sourceLabel: `${targetSongbook.title} (${fileName})`,
      });
    }, 50);
  };

  const handleKytarioUrlSubmit = async (overrideUrl?: string | unknown) => {
    const rawInputUrl = typeof overrideUrl === 'string' ? overrideUrl : kytarioUrl;
    const cleanUrl = cleanKytarioUrl(rawInputUrl);
    if (!cleanUrl) {
      setErrorMessage('Please enter a Kytario URL first.');
      setKytarioFetchDetails(null);
      return;
    }

    const hasPlaylist = /[?&]playlist=/i.test(rawInputUrl);
    if (typeof overrideUrl === 'string') {
      setKytarioUrl(hasPlaylist ? rawInputUrl : cleanUrl);
    } else if (!hasPlaylist && cleanUrl !== kytarioUrl) {
      setKytarioUrl(cleanUrl);
    }

    setErrorMessage(null);
    setKytarioFetchDetails(null);
    setRecoveryNotice(null);
    setWarningMessage(null);
    setIsLoadingJson(true);

    const targetUrl = rawInputUrl.trim() || cleanUrl;

    // Initial Stage 1: Connecting
    setLoadingStatus({
      title: 'Connecting to Kytario...',
      subtitle: targetUrl,
      progress: 8,
    });

    // Progressive Ticker during asynchronous fetching (8% -> 34%)
    let currentFetchProgress = 8;
    let fetchTickerStopped = false;
    const fetchProgressInterval = setInterval(() => {
      if (fetchTickerStopped) return;
      currentFetchProgress = Math.min(34, currentFetchProgress + 3);
      let stageTitle = 'Connecting to Kytario...';
      let stageSubtitle = targetUrl;

      if (currentFetchProgress >= 14 && currentFetchProgress < 22) {
        stageTitle = 'Fetching songbook payload...';
        stageSubtitle = 'Requesting sections & songs from Kytario API...';
      } else if (currentFetchProgress >= 22 && currentFetchProgress < 28) {
        stageTitle = 'Reading webpage metadata...';
        stageSubtitle = 'Extracting songbook name & details...';
      } else if (currentFetchProgress >= 28) {
        stageTitle = 'Receiving JSON data...';
        stageSubtitle = 'Parsing song structures & chords...';
      }

      setLoadingStatus({
        title: stageTitle,
        subtitle: stageSubtitle,
        progress: currentFetchProgress,
      });
    }, 280);

    const stopFetchTicker = () => {
      fetchTickerStopped = true;
      clearInterval(fetchProgressInterval);
    };

    // Offline check: serve immediately from the IndexedDB offline library if available
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      stopFetchTicker();
      const cachedOffline = await findOfflineSongbookByQuery(targetUrl);
      if (cachedOffline) {
        const normalized = normalizeSongbookData(cachedOffline);
        setKytarioFetchDetails(null);
        animateSongbookLoad(normalized, {
          startProgress: 42,
          sourceType: 'url',
          sourceLabel: cleanUrl,
        });
        showToast('Offline Mode: loaded cached songbook', 'info');
        return;
      }
      setErrorMessage(
        'You are currently offline and this songbook is not in your local cache. Open a previously cached songbook below or upload a local JSON/ZIP file.',
      );
      setIsLoadingJson(false);
      return;
    }

    try {
      const rawData = await fetchSongbookFromKytario(targetUrl, (stage) => {
        stopFetchTicker();
        currentFetchProgress = Math.max(currentFetchProgress, 34);
        setLoadingStatus({
          title: stage.title,
          subtitle: stage.subtitle,
          progress: currentFetchProgress,
        });
      });
      stopFetchTicker();

      if (isProjectSongbookSelection(rawData)) {
        setIsLoadingJson(false);
        setPendingProjectSelection(rawData);
        return;
      }

      // Keep the token resolved by the proxy (e.g. project -> songbook) over the
      // token from the original link, which may refer to a different route.
      const requestedSlug = extractKytarioSlug(targetUrl) || extractKytarioSlug(cleanUrl);
      const canonicalSlug =
        (typeof rawData.urlToken === 'string' && rawData.urlToken.trim()) ||
        (typeof rawData.slug === 'string' && rawData.slug.trim()) ||
        requestedSlug;
      if (canonicalSlug) {
        const playlistToken = extractPlaylistToken(targetUrl);
        const songbookUrl = `https://kytario.com/${canonicalSlug}${
          playlistToken ? `?playlist=${encodeURIComponent(playlistToken)}` : ''
        }`;
        rawData.urlToken = canonicalSlug;
        rawData.slug = canonicalSlug;
        rawData.url = songbookUrl;
        rawData.shortUrl = formatCoverDisplayUrl(songbookUrl);
      }

      const data = normalizeSongbookData(rawData);
      setKytarioFetchDetails(null);

      const songCount = (data.songs || []).length;
      const songbookName = data.title || 'Songbook';

      // Informative Transition Stage 2: Payload Received & Name Confirmed (38%)
      setLoadingStatus({
        title: 'Songbook Received!',
        subtitle: `Found ${songCount} song${songCount === 1 ? '' : 's'} in "${songbookName}"`,
        progress: 38,
      });

      // Brief frame paint so user clearly reads the confirmed songbook name and song count
      setTimeout(() => {
        setLoadingStatus({
          title: 'Parsing & Validating...',
          subtitle: 'Extracting song sections, chords, and Table of Contents...',
          progress: 42,
        });

        setTimeout(() => {
          animateSongbookLoad(data, {
            startProgress: 42,
            sourceType: 'url',
            sourceLabel: cleanUrl,
          });
        }, 150);
      }, 280);
    } catch (err: any) {
      stopFetchTicker();
      const cachedOffline = await findOfflineSongbookByQuery(targetUrl);
      if (cachedOffline) {
        const normalized = normalizeSongbookData(cachedOffline);
        setKytarioFetchDetails(null);
        animateSongbookLoad(normalized, {
          startProgress: 42,
          sourceType: 'url',
          sourceLabel: cleanUrl,
        });
        showToast('Network unavailable — opened cached offline copy', 'info');
        return;
      }
      console.warn('Kytario import:', err?.message || err);
      setErrorMessage(err.message || 'Failed to import from Kytario.');
      if (err.details) {
        setKytarioFetchDetails(err.details);
      }
      setIsLoadingJson(false);
    }
  };

  const resetSongbook = () => {
    loadRunIdRef.current += 1;
    pendingPreviewFinalizeRef.current = null;
    // 1. Close the confirmation dialog and paint one frame immediately so the
    //    button press feels instantly responsive.
    setIsConfirmResetOpen(false);

    // 2. Defer all heavy teardown work (unmounting the large preview tree,
    //    clearing caches) to the next frames so the click handler never blocks.
    startTransition(() => {
      setSongbookData(null);
    });

    setPastedJson('');
    setErrorMessage(null);
    setRecoveryNotice(null);
    setIsLoadingJson(false);
    setIsMobileSidebarOpen(false);
    setIsExportModalOpen(false);

    // The previous songbook cache is cleared asynchronously by the persist
    // effect when `songbookData` becomes null — no synchronous localStorage
    // removal needed here (that previously duplicated work on the critical path).

    lastPreRenderFingerprintRef.current = '';

    // 3. Drop any cached generated PDF of the old songbook off the critical path.
    setTimeout(() => {
      try {
        if (isGeneratingWorkerPdf) {
          cancelWorkerPdf();
        } else {
          cancelSilentWorkerPreRender();
        }
        invalidateWorkerCachedPdf();
        clearWorkerPdfLastGenerated();
      } catch {}
    }, 0);

    showToast('Songbook reset', 'info');
  };

  if (!songbookData) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] flex items-center justify-center p-3 sm:p-6 md:p-8 relative font-sans text-[#242424]">
        {/* Prompt: Load the last used songbook after a page reload */}
        <LoadLastSongbookDialog
          isOpen={showLoadLastPrompt}
          title={lastSongbookMeta?.title || 'Untitled Songbook'}
          songCount={lastSongbookMeta?.songCount || 0}
          onLoad={handleLoadLastSongbook}
          onDismiss={handleDismissLoadLastPrompt}
          onForget={handleForgetLastSongbook}
        />

        {/* Project Selection Modal for Multi-Project ZIP Archives */}
        {pendingZipResult !== null && (
          <ZipProjectSelectModal
            isOpen
            fileName={pendingZipResult.fileName}
            projects={pendingZipResult.result.projects || []}
            totalSongs={pendingZipResult.result.totalSongs || 0}
            onSelectProject={(slug, onlyPublic) => handleSelectZipProject(slug, onlyPublic)}
            onCancel={() => {
              setPendingZipResult(null);
              setIsLoadingJson(false);
            }}
          />
        )}

        {/* Songbook Selection Modal for Multi-Songbook Kytario Projects */}
        {pendingProjectSelection !== null && (
          <ProjectSongbookSelectModal
            isOpen
            projectTitle={pendingProjectSelection.projectTitle || ''}
            projectSlug={pendingProjectSelection.projectSlug || ''}
            songbooks={pendingProjectSelection.songbooks || []}
            onSelectSongbook={(songbook: ProjectSongbookChoice) => {
              const nextUrl = songbook.url || `https://kytario.com/${songbook.token}`;
              setPendingProjectSelection(null);
              void handleKytarioUrlSubmit(nextUrl);
            }}
            onCancel={() => {
              setPendingProjectSelection(null);
              setIsLoadingJson(false);
            }}
          />
        )}

        {/* Full-screen Loading Spinner Overlay while parsing and preparing songbook */}
        <ProgressBar
          active={isLoadingJson}
          statusText={loadingStatus.title}
          subText={loadingStatus.subtitle}
          progress={loadingStatus.progress}
          variant="overlay"
        />

        <main className="max-w-xl w-full bg-white rounded-xl shadow-lg border border-[#E0E0E0] p-6 sm:p-8 space-y-6 relative z-10">
          <div className="text-center space-y-3">
            <div className="flex items-center justify-center mx-auto">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[#EBF3FC] border border-[#CFE4FA] shadow-xs flex items-center justify-center text-[#0F6CBD] p-2.5">
                <KytarioLogo className="w-full h-full" />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#242424]">
                Kytario Print Customizer
              </h1>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#F5F5F5] text-[#424242] border border-[#E0E0E0] tabular-nums">
                v{APP_CONFIG.APP_VERSION}
              </span>
            </div>
            <p className="text-[#616161] text-xs sm:text-sm max-w-md mx-auto leading-relaxed">
              Transform your Kytario songbook into professional print-ready PDF pages with automatic
              Table of Contents, chords, and clean formatting.
            </p>
            <div className="pt-1 flex justify-center">
              <PWAInstallButton variant="primary" />
            </div>
          </div>

          <div className="bg-[#FAFAFA] p-1 rounded-lg border border-[#E0E0E0]">
            <ImportTabs
              activeTab={activeTab}
              onTabChange={(tab) => {
                setActiveTab(tab);
                setErrorMessage(null);
                setKytarioFetchDetails(null);
              }}
            />
          </div>

          {/* Global import error live region for screen readers */}
          {errorMessage && (
            <Flash variant="danger">
              {errorMessage}
            </Flash>
          )}

          <div
            role="tabpanel"
            id={`import-panel-${activeTab}`}
            aria-labelledby={`import-tab-${activeTab}`}
            tabIndex={0}
            className="focus:outline-none"
          >
            {activeTab === 'upload' && (
              <FileDropzonePanel
                onFilesAccepted={handleAcceptedFiles}
                onValidationErrors={handleUploadValidationErrors}
                isProcessing={isLoadingJson}
              />
            )}

            {activeTab === 'url' && (
              <UrlImportPanel
                url={kytarioUrl}
                onUrlChange={(v) => {
                  setKytarioUrl(v);
                  if (kytarioFetchDetails) setKytarioFetchDetails(null);
                }}
                onSubmit={handleKytarioUrlSubmit}
                onBlurNormalize={() => {
                  const cleaned = cleanKytarioUrl(kytarioUrl);
                  if (cleaned && cleaned !== kytarioUrl) setKytarioUrl(cleaned);
                }}
                isProcessing={isLoadingJson}
                fetchDetails={kytarioFetchDetails}
                showProxyConfig={showProxyConfig}
                onToggleProxyConfig={() => setShowProxyConfig((p) => !p)}
                proxyInput={customProxyInput}
                onProxyInputChange={setCustomProxyInput}
                onSaveProxyAndRetry={() => {
                  setStoredProxyUrl(customProxyInput);
                  showToast('Proxy URL saved! Retrying import...', 'info');
                  handleKytarioUrlSubmit();
                }}
                onClearProxy={() => {
                  setStoredProxyUrl('');
                  setCustomProxyInput('');
                  showToast('Custom proxy cleared', 'info');
                }}
                onSwitchToPasteTab={() => {
                  setActiveTab('paste');
                  setKytarioFetchDetails(null);
                }}
              />
            )}

            {activeTab === 'paste' && (
              <PasteImportPanel
                value={pastedJson}
                onChange={setPastedJson}
                onSubmit={handlePasteSubmit}
                isProcessing={isLoadingJson}
              />
            )}
          </div>

          {offlineSongbooks.length > 0 && (
            <div className="pt-5 border-t border-[#d0d7de] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#1f2328] flex items-center gap-1.5">
                  <HistoryIcon size={16} className="text-[#0969da]" aria-hidden="true" />
                  <span>Saved Offline Songbooks</span>
                </h2>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#f6f8fa] border border-[#d0d7de] text-[#1f2328] tabular-nums">
                  {offlineSongbooks.length} cached
                </span>
              </div>
              <ul className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {offlineSongbooks.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#f6f8fa] border border-[#d0d7de] hover:border-[#0969da] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenOfflineSongbook(entry.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer group"
                    >
                      <div className="text-xs sm:text-sm font-semibold text-[#1f2328] truncate group-hover:text-[#0969da] transition-colors">
                        {entry.title}
                      </div>
                      <div className="text-[11px] text-[#656d76] truncate mt-0.5">
                        {entry.songCount} {entry.songCount === 1 ? 'song' : 'songs'}
                        {entry.shortUrl ? ` • ${entry.shortUrl}` : ''}
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="primary"
                        size="small"
                        onClick={() => handleOpenOfflineSongbook(entry.id)}
                      >
                        Open
                      </Button>
                      <Button
                        variant="invisible"
                        size="small"
                        leadingVisual={() => <TrashIcon size={14} />}
                        onClick={() => handleRemoveOfflineSongbook(entry.id)}
                        title={`Remove "${entry.title}" from offline cache`}
                        aria-label={`Remove "${entry.title}" from offline cache`}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </main>

        <OfflineIndicator />
      </div>
    );
  }

  const songCount = (songbookData.songs || songbookData.items || []).length;

  return (
    <div className="flex h-screen h-[100dvh] min-h-[100dvh] bg-[#F5F5F5] text-[#242424] overflow-hidden font-sans relative print:h-auto print:min-h-0 print:overflow-visible print:block print:bg-white print:text-black print:p-0 print:m-0">
      {/* Keyboard users can jump straight to the songbook preview, skipping the sidebar controls */}
      <a
        href="#main-preview"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:bg-white focus:text-[#242424] focus:rounded-lg focus:shadow-lg focus:text-sm focus:font-semibold print:hidden"
      >
        Skip to songbook preview
      </a>

      {/* Full-screen Loading Spinner Overlay while parsing or loading a new songbook */}
      <ProgressBar
        active={isLoadingJson}
        statusText={loadingStatus.title}
        subText={loadingStatus.subtitle}
        progress={loadingStatus.progress}
        variant="overlay"
      />

      {/* Sidebar Component */}
      <Sidebar
        settings={settings}
        draftSettings={draftSettings}
        onDraftSettingsChange={setDraftSettings}
        onDiscardSettings={handleDiscardDraftSettings}
        hasUnappliedChanges={hasUnappliedSettings}
        changes={unappliedChanges}
        onApplySettings={handleApplySettings}
        onResetToDefaults={handleResetToDefaults}
        onNotify={showToast}
        isMobileOpen={isMobileSidebarOpen}
        onMobileClose={handleCloseMobileSidebar}
        isUpdatingLayout={isUpdatingLayout}
      />

      <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden print:h-auto print:min-h-0 print:overflow-visible print:block print:p-0 print:m-0">
        {/* Confirmation Dialog for Changing Songbook */}
        <ResetSongbookDialog
          isOpen={isConfirmResetOpen}
          onCancel={handleCloseResetModal}
          onConfirm={resetSongbook}
        />

        {/* Fluent 2 Export PDF Modal (hosts Professional Print & Press settings) */}
        <ExportPdfModal
          isOpen={isExportModalOpen}
          onClose={handleCloseExportModal}
          songbookTitle={songbookData.title || songbookData.name || 'Songbook'}
          songCount={exportData?.songs?.length ?? songCount}
          settings={settings}
          hasUnappliedSettings={hasUnappliedSettings}
          isGenerating={isDownloadingPdf || isGeneratingWorkerPdf}
          hasCachedPdfMatch={hasCachedPdfMatch}
          onApplyPendingSettings={handleApplyPendingSettings}
          onPressSettingsChange={handlePressSettingsChange}
          onExport={handleConfirmExportFromModal}
        />

        {recoveryNotice && (
          <div className="border-b border-[#d4a72c] px-3 sm:px-6 py-2 bg-[#fff8c5] text-[#9a6700] print:hidden shrink-0 flex items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="leading-relaxed whitespace-normal break-words flex-1">
              {recoveryNotice}
            </div>
            <Button
              variant="invisible"
              size="small"
              leadingVisual={() => <XIcon size={14} />}
              onClick={() => setRecoveryNotice(null)}
              aria-label="Dismiss recovery notice"
            />
          </div>
        )}

        {warningMessage && (
          <div className="border-b border-[#d4a72c] px-3 sm:px-6 py-2 bg-[#fff8c5] text-[#9a6700] print:hidden shrink-0 flex items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="leading-relaxed whitespace-normal break-words flex-1">
              {warningMessage}
            </div>
            <Button
              variant="invisible"
              size="small"
              leadingVisual={() => <XIcon size={14} />}
              onClick={() => setWarningMessage(null)}
              aria-label="Dismiss warning"
            />
          </div>
        )}

        <main
          id="main-preview"
          tabIndex={-1}
          className="flex-1 flex flex-col min-h-0 print:block print:h-auto print:min-h-0 print:overflow-visible"
        >
          <SongbookPreview
            data={previewData}
            settings={settings}
            isUpdatingLayout={isUpdatingLayout}
            isDeferringSelection={selectedSongIds !== deferredSelectedSongIds}
            onDownloadStatusChange={setIsDownloadingPdf}
            onOpenSettings={handleOpenSettings}
            zoomMode={zoomMode}
            setZoomMode={setZoomMode}
            customZoom={customZoom}
            setCustomZoom={setCustomZoom}
            onScaleChange={setActiveScale}
            isSongNavOpen={isSongNavOpen}
            setIsSongNavOpen={setIsSongNavOpen}
            onScrollToTopActionChange={handleScrollToTopActionChange}
            onSongNavigationChange={handleSongNavigationChange}
            onOpenManageSongs={handleOpenManageSongs}
            onPreviewReady={handlePreviewReady}
          />

          {/* Project Selection Modal for Multi-Project ZIP Archives */}
          {pendingZipResult !== null && (
            <ZipProjectSelectModal
              isOpen
              fileName={pendingZipResult.fileName}
              projects={pendingZipResult.result.projects || []}
              totalSongs={pendingZipResult.result.totalSongs || 0}
              onSelectProject={(slug, onlyPublic) => handleSelectZipProject(slug, onlyPublic)}
              onCancel={() => {
                setPendingZipResult(null);
                setIsLoadingJson(false);
              }}
            />
          )}

          <SongSelectionModal
            isOpen={isSongSelectionOpen}
            songs={songbookData?.songs ?? EMPTY_SONGS}
            selectedSongIds={selectedSongIds}
            onApply={handleApplySongSelection}
            onCancel={handleCancelSongSelection}
          />
        </main>

        {/* Floating Bottom Menu - GitHub Primer Light Toolbars */}
        <div
          className="fixed left-1/2 -translate-x-1/2 z-40 w-fit max-w-[calc(100vw-1rem)] flex items-center justify-center print:hidden select-none pointer-events-none"
          style={{ bottom: 'max(0.75rem, calc(0.5rem + env(safe-area-inset-bottom, 0px)))' }}
        >
          <div className="pointer-events-auto w-max max-w-full overflow-x-auto overscroll-x-contain touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div
              role="toolbar"
              aria-label={isReadMode ? 'Songbook read mode controls' : 'Songbook controls'}
              className="flex w-max flex-col items-center gap-2 md:flex-row md:items-center"
            >
              {isReadMode ? (
                /* Minimal Read Mode Bar: Prev, Next, ToC, Toggle (...) */
                <div className="flex w-max flex-nowrap items-center gap-1 rounded-xl border border-[#d0d7de] bg-white/95 shadow-lg p-1 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={songNavigation?.onPrevSong}
                    disabled={!songNavigation?.canPrevSong}
                    className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#656d76] transition-colors hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
                    title={
                      songNavigation
                        ? `Previous Song (${Math.max(1, songNavigation.currentSongNumber - 1)} of ${songNavigation.totalSongs})`
                        : 'Previous Song'
                    }
                    aria-label="Previous Song"
                  >
                    <ChevronLeftIcon size={16} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={songNavigation?.onNextSong}
                    disabled={!songNavigation?.canNextSong}
                    className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#656d76] transition-colors hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
                    title={
                      songNavigation
                        ? `Next Song (${Math.min(songNavigation.totalSongs, songNavigation.currentSongNumber + 1)} of ${songNavigation.totalSongs})`
                        : 'Next Song'
                    }
                    aria-label="Next Song"
                  >
                    <ChevronRightIcon size={16} aria-hidden="true" />
                  </button>

                  <button
                    id="floating-nav-btn"
                    type="button"
                    onClick={() => setIsSongNavOpen((prev) => !prev)}
                    className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-colors ${
                      isSongNavOpen
                        ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                        : 'text-[#656d76] hover:text-[#1f2328] hover:bg-[#f6f8fa] active:bg-[#eaeef2]'
                    }`}
                    title="Table of Contents & Jump to Song"
                    aria-label="Table of contents and jump to song"
                  >
                    <BookIcon size={16} aria-hidden="true" />
                    <span className="h-3 text-[9px] font-semibold leading-3 sm:text-[10px]">
                      ToC
                    </span>
                  </button>

                  <button
                    id="floating-read-mode-btn"
                    type="button"
                    onClick={() => setIsReadMode(false)}
                    className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center rounded-md text-[#0969da] bg-[#ddf4ff] transition-colors hover:bg-[#cae8ff] active:bg-[#b6e3ff]"
                    title="Show all toolbar controls"
                    aria-label="Show all toolbar controls"
                    aria-pressed={true}
                  >
                    <KebabHorizontalIcon size={16} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <>
                  {/* Navigation & Zoom Bar */}
                  <div className="flex w-max flex-nowrap items-center gap-1 rounded-xl border border-[#d0d7de] bg-white/95 shadow-lg p-1 backdrop-blur-md">
                    <button
                      type="button"
                      onClick={handleZoomOut}
                      disabled={customZoom <= 0.25}
                      className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#656d76] transition-colors hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
                      title="Zoom Out"
                      aria-label="Zoom Out"
                    >
                      <ZoomOutIcon size={16} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={handleResetZoom}
                      className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#656d76] transition-colors hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2]"
                      title="Reset Zoom to 100%"
                      aria-label={`Reset zoom from ${Math.round(activeScale * 100)}% to 100%`}
                    >
                      <SyncIcon size={16} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setZoomMode((prev) => (prev === 'fit-width' ? 'fit-page' : 'fit-width'))
                      }
                      className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md transition-colors ${
                        zoomMode === 'fit-width' || zoomMode === 'fit-page'
                          ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                          : 'text-[#656d76] hover:text-[#1f2328] hover:bg-[#f6f8fa] active:bg-[#eaeef2]'
                      }`}
                      title={
                        zoomMode === 'fit-width' ? 'Switch to Fit Page' : 'Switch to Fit Width'
                      }
                      aria-label={
                        zoomMode === 'fit-width' ? 'Switch to Fit Page' : 'Switch to Fit Width'
                      }
                    >
                      {zoomMode === 'fit-width' ? (
                        <ArrowBothIcon size={16} aria-hidden="true" />
                      ) : (
                        <UnfoldIcon size={16} aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleZoomIn}
                      disabled={customZoom >= 3.0}
                      className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#656d76] transition-colors hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
                      title="Zoom In"
                      aria-label="Zoom In"
                    >
                      <ZoomInIcon size={16} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (scrollToTopAction) {
                          scrollToTopAction();
                        } else {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#656d76] transition-colors hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2]"
                      title="Scroll to top"
                      aria-label="Scroll to top"
                    >
                      <ChevronUpIcon size={16} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={songNavigation?.onPrevSong}
                      disabled={!songNavigation?.canPrevSong}
                      className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#656d76] transition-colors hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
                      title={
                        songNavigation
                          ? `Previous Song (${Math.max(1, songNavigation.currentSongNumber - 1)} of ${songNavigation.totalSongs})`
                          : 'Previous Song'
                      }
                      aria-label="Previous Song"
                    >
                      <ChevronLeftIcon size={16} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={songNavigation?.onNextSong}
                      disabled={!songNavigation?.canNextSong}
                      className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#656d76] transition-colors hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
                      title={
                        songNavigation
                          ? `Next Song (${Math.min(songNavigation.totalSongs, songNavigation.currentSongNumber + 1)} of ${songNavigation.totalSongs})`
                          : 'Next Song'
                      }
                      aria-label="Next Song"
                    >
                      <ChevronRightIcon size={16} aria-hidden="true" />
                    </button>
                  </div>

                  {/* Actions Bar (Centered) */}
                  <div className="flex w-max flex-nowrap items-center justify-center gap-1 rounded-xl border border-[#d0d7de] bg-white/95 shadow-lg p-1 backdrop-blur-md mx-auto md:mx-0">
                    <button
                      type="button"
                      onClick={() => setIsConfirmResetOpen(true)}
                      className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md text-[#656d76] transition-colors hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2]"
                      title="Import Songbook (load different JSON)"
                    >
                      <FileDirectoryIcon size={16} aria-hidden="true" />
                      <span className="h-3 text-[9px] font-semibold leading-3 sm:text-[10px]">
                        Import
                      </span>
                    </button>

                    <button
                      id="floating-settings-btn"
                      type="button"
                      onClick={handleOpenMobileSidebar}
                      className={`relative flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-colors ${
                        isMobileSidebarOpen
                          ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                          : 'text-[#656d76] hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2]'
                      }`}
                      title={
                        hasUnappliedSettings
                          ? `Settings (${unappliedChanges.length} unapplied changes pending)`
                          : 'Open Settings'
                      }
                    >
                      <GearIcon size={16} aria-hidden="true" />
                      <span className="h-3 text-[9px] font-semibold leading-3 sm:text-[10px]">
                        Settings
                      </span>
                      {hasUnappliedSettings && (
                        <span
                          className="absolute top-1 right-1.5 inline-flex rounded-full h-2 w-2 bg-[#0969da] ring-2 ring-white"
                          aria-hidden="true"
                        />
                      )}
                    </button>

                    <button
                      id="floating-nav-btn"
                      type="button"
                      onClick={() => setIsSongNavOpen((prev) => !prev)}
                      className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-colors ${
                        isSongNavOpen
                          ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                          : 'text-[#656d76] hover:text-[#1f2328] hover:bg-[#f6f8fa] active:bg-[#eaeef2]'
                      }`}
                      title="Table of Contents & Jump to Song"
                      aria-label="Table of contents and jump to song"
                    >
                      <BookIcon size={16} aria-hidden="true" />
                      <span className="h-3 text-[9px] font-semibold leading-3 sm:text-[10px]">
                        ToC
                      </span>
                    </button>

                    <button
                      id="floating-manage-songs-btn"
                      type="button"
                      onClick={() => setIsSongSelectionOpen(true)}
                      className={`relative flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-colors ${
                        isSongSelectionOpen
                          ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                          : 'text-[#656d76] hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2]'
                      }`}
                      title={`Manage songs (${selectedSongIds.size} of ${songCount} visible)`}
                    >
                      <div className="relative flex items-center justify-center">
                        <FilterIcon size={16} aria-hidden="true" />
                        {selectedSongIds.size < songCount && (
                          <span className="absolute -top-1 -right-2 text-[8px] font-semibold tabular-nums bg-[#0969da] text-white px-1 rounded leading-none py-0.5">
                            {selectedSongIds.size}
                          </span>
                        )}
                      </div>
                      <span className="h-3 text-[9px] font-semibold leading-3 sm:text-[10px]">
                        Songs
                      </span>
                    </button>

                    <button
                      id="floating-export-pdf-btn"
                      type="button"
                      onClick={() => setIsExportModalOpen(true)}
                      disabled={isDownloadingPdf || isGeneratingWorkerPdf}
                      className={`relative flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-all ${
                        isExportModalOpen
                          ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                          : isPdfReady
                            ? 'text-[#1f883d] font-semibold bg-[#dafbe1] hover:bg-[#c2f4cc]'
                            : 'text-[#656d76] hover:text-[#1f2328] hover:bg-[#f6f8fa] active:bg-[#eaeef2]'
                      }`}
                      title={
                        isPdfReady
                          ? 'Configure press options or download ready PDF'
                          : 'Configure press options and export PDF'
                      }
                    >
                      {isDownloadingPdf || isGeneratingWorkerPdf ? (
                        <Spinner size="small" />
                      ) : (
                        <div className="relative flex items-center justify-center">
                          {isPdfReady ? (
                            <DownloadIcon size={16} aria-hidden="true" />
                          ) : (
                            <FileCodeIcon size={16} aria-hidden="true" />
                          )}
                          {isPdfReady && (
                            <span className="absolute -top-0.5 -right-0.5 flex h-1.5 w-1.5">
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#1f883d]" />
                            </span>
                          )}
                        </div>
                      )}
                      <span className="h-3 whitespace-nowrap text-[9px] font-semibold leading-3 sm:text-[10px]">
                        {isPdfReady ? 'Save' : 'PDF'}
                      </span>
                    </button>

                    <button
                      id="floating-fullscreen-btn"
                      type="button"
                      onClick={handleToggleFullscreen}
                      className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-colors ${
                        isFullscreen
                          ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                          : 'text-[#656d76] hover:text-[#1f2328] hover:bg-[#f6f8fa] active:bg-[#eaeef2]'
                      }`}
                      title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                      aria-pressed={isFullscreen}
                    >
                      {isFullscreen ? (
                        <ScreenNormalIcon size={16} aria-hidden="true" />
                      ) : (
                        <ScreenFullIcon size={16} aria-hidden="true" />
                      )}
                      <span className="h-3 text-[9px] font-semibold leading-3 sm:text-[10px]">
                        {isFullscreen ? 'Exit' : 'Full'}
                      </span>
                    </button>

                    <button
                      id="floating-read-mode-btn"
                      type="button"
                      onClick={() => setIsReadMode(true)}
                      className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center rounded-md text-[#656d76] transition-colors hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2]"
                      title="Read mode (hide extra controls, keep Prev/Next & ToC)"
                      aria-label="Enter read mode"
                      aria-pressed={false}
                    >
                      <KebabHorizontalIcon size={16} aria-hidden="true" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Offline Indicator */}
        <OfflineIndicator />

        {/* Coordinated Top-Right Non-Blocking Overlay Rail (Toast + PDF Generation Chip/Dock) */}
        <div className="fixed top-4 right-4 z-[60] pointer-events-none flex flex-col items-end gap-2 w-[calc(100vw-2rem)] sm:w-[25rem] max-w-md print:hidden">
          <div className="w-full flex justify-end" role="status" aria-live="polite">
            {toast && (
              <div className="pointer-events-auto animate-in fade-in slide-in-from-top-3 duration-300">
                <div
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-md shadow-lg border text-xs sm:text-sm font-medium bg-white text-[#1f2328] ${
                    toast.type === 'error' ? 'border-[#ff8182]/50' : 'border-[#d0d7de]'
                  }`}
                >
                  {toast.type === 'error' ? (
                    <AlertFillIcon size={16} className="text-[#cf222e] shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircleFillIcon
                      size={16}
                      className="text-[#0969da] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span>{toast.message}</span>
                  <Button
                    variant="invisible"
                    size="small"
                    leadingVisual={() => <XIcon size={14} />}
                    onClick={() => setToast(null)}
                    aria-label="Dismiss notification"
                    title="Dismiss"
                  />
                </div>
              </div>
            )}
          </div>

          <BackgroundPdfProgressModal
            isGenerating={isGeneratingWorkerPdf}
            progress={workerPdfProgress}
            error={workerPdfError}
            lastGenerated={workerPdfLastGenerated}
            cachedPdf={workerCachedPdf}
            currentSettings={settings}
            isPdfReady={isPdfReady}
            onDownloadAgain={() => handleDownloadPdf(false)}
            onRegenerate={() => handleDownloadPdf(true)}
            onCancel={cancelWorkerPdf}
            onClearError={clearWorkerPdfError}
            onClearLastGenerated={clearWorkerPdfLastGenerated}
          />
        </div>
      </div>
    </div>
  );
}
