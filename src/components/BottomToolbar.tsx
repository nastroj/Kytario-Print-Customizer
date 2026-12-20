import React from 'react';
import { Spinner } from '@primer/react';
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
  EyeIcon,
  GearIcon,
  BookIcon,
  FilterIcon,
  FileCodeIcon,
  DownloadIcon,
  KebabHorizontalIcon,
} from '@primer/octicons-react';
import type { PreviewViewMode, ZoomMode } from '../types';
import type { SongNavigationState } from './SongbookPreview';
import {
  READING_FONT_SIZE_MAX,
  READING_FONT_SIZE_MIN,
} from '../config/constants';

export interface BottomToolbarProps {
  viewMode: PreviewViewMode;
  onToggleViewMode: () => void;
  isCompactToolbar: boolean;
  onToggleCompactToolbar: (compact: boolean) => void;
  readingFontSize: number;
  onReadingFontDecrease: () => void;
  onReadingFontIncrease: () => void;
  zoomMode: ZoomMode;
  onToggleFitZoomMode: () => void;
  customZoom: number;
  activeScale: number;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onZoomIn: () => void;
  onScrollToTop: () => void;
  songNavigation: SongNavigationState | null;
  onOpenImport: () => void;
  onOpenSettings: () => void;
  isMobileSidebarOpen: boolean;
  hasUnappliedSettings: boolean;
  unappliedChangesCount: number;
  isSongNavOpen: boolean;
  onToggleSongNav: () => void;
  isSongSelectionOpen: boolean;
  onOpenSongSelection: () => void;
  selectedSongCount: number;
  totalSongCount: number;
  isExportModalOpen: boolean;
  onOpenExportModal: () => void;
  isGeneratingPdf: boolean;
  isPdfReady: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function BottomToolbar({
  viewMode,
  onToggleViewMode,
  isCompactToolbar,
  onToggleCompactToolbar,
  readingFontSize,
  onReadingFontDecrease,
  onReadingFontIncrease,
  zoomMode,
  onToggleFitZoomMode,
  customZoom,
  activeScale,
  onZoomOut,
  onResetZoom,
  onZoomIn,
  onScrollToTop,
  songNavigation,
  onOpenImport,
  onOpenSettings,
  isMobileSidebarOpen,
  hasUnappliedSettings,
  unappliedChangesCount,
  isSongNavOpen,
  onToggleSongNav,
  isSongSelectionOpen,
  onOpenSongSelection,
  selectedSongCount,
  totalSongCount,
  isExportModalOpen,
  onOpenExportModal,
  isGeneratingPdf,
  isPdfReady,
  isFullscreen,
  onToggleFullscreen,
}: BottomToolbarProps) {
  const isReading = viewMode === 'reading';
  const navUnit = isReading ? 'Song' : 'Page';
  const renderModeToggleButton = (compact: boolean) => (
    <button
      id="floating-view-mode-toggle-btn"
      type="button"
      onClick={onToggleViewMode}
      aria-label={isReading ? 'Switch to Print layout' : 'Switch to Reading mode'}
      aria-pressed={isReading}
      title={isReading ? 'Switch to Print layout (fixed sheet pages)' : 'Switch to Reading mode (single-column & compact toolbar)'}
      className={`flex shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da] ${
        isReading
          ? 'text-[#0969da] font-semibold bg-[#ddf4ff] hover:bg-[#cae8ff] active:bg-[#b6e3ff]'
          : 'text-[#424a53] hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2]'
      } ${
        compact
          ? 'h-11 min-w-[44px] px-1.5'
          : 'h-10 min-w-[38px] px-1 sm:min-w-[42px] sm:px-1.5'
      }`}
    >
      <EyeIcon size={16} aria-hidden="true" />
      <span className="h-3 text-[9px] font-semibold leading-3 sm:text-[10px] whitespace-nowrap">
        Read
      </span>
    </button>
  );

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-40 w-full max-w-[calc(100vw-1rem)] flex items-center justify-center print:hidden select-none pointer-events-none"
      style={{ bottom: 'max(0.75rem, calc(0.5rem + env(safe-area-inset-bottom, 0px)))' }}
    >
      <div
        role="toolbar"
        aria-label={isCompactToolbar ? 'Songbook compact stage controls' : 'Songbook controls'}
        className="pointer-events-auto flex w-full max-w-full flex-col items-center gap-1.5 sm:gap-2 md:w-auto md:flex-row md:flex-wrap md:justify-center"
      >
        {isCompactToolbar ? (
          /* Compact Stage Bar: Target Mode Toggle, Prev, Next, ToC, Expand (...) */
          <div className="flex w-fit max-w-full flex-wrap items-center justify-center gap-1 rounded-xl border border-[#d0d7de] bg-white/95 shadow-lg p-1 backdrop-blur-md">
            {renderModeToggleButton(true)}

            <span className="h-5 w-px bg-[#d0d7de] mx-0.5 shrink-0" aria-hidden="true" />

            <button
              type="button"
              onClick={songNavigation?.onPrevSong}
              disabled={!songNavigation?.canPrevSong}
              className="flex h-11 w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
              title={
                songNavigation
                  ? `Previous ${navUnit} (${Math.max(1, songNavigation.currentSongNumber - 1)} of ${songNavigation.totalSongs})`
                  : `Previous ${navUnit}`
              }
              aria-label={`Previous ${navUnit}`}
            >
              <ChevronLeftIcon size={16} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={songNavigation?.onNextSong}
              disabled={!songNavigation?.canNextSong}
              className="flex h-11 w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
              title={
                songNavigation
                  ? `Next ${navUnit} (${Math.min(songNavigation.totalSongs, songNavigation.currentSongNumber + 1)} of ${songNavigation.totalSongs})`
                  : `Next ${navUnit}`
              }
              aria-label={`Next ${navUnit}`}
            >
              <ChevronRightIcon size={16} aria-hidden="true" />
            </button>

            <button
              id="floating-nav-btn"
              type="button"
              onClick={onToggleSongNav}
              className={`flex h-11 w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da] ${
                isSongNavOpen
                  ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                  : 'text-[#424a53] hover:text-[#1f2328] hover:bg-[#f6f8fa] active:bg-[#eaeef2]'
              }`}
              title="Table of Contents & Jump to Song"
              aria-label="Table of contents and jump to song"
            >
              <BookIcon size={16} aria-hidden="true" />
              <span className="h-3 text-[9px] font-semibold leading-3 sm:text-[10px]">ToC</span>
            </button>

            <button
              id="floating-read-mode-btn"
              type="button"
              onClick={() => onToggleCompactToolbar(false)}
              className="flex h-11 w-11 shrink-0 cursor-pointer flex-col items-center justify-center rounded-md text-[#0969da] bg-[#ddf4ff] transition-colors duration-150 hover:bg-[#cae8ff] active:bg-[#b6e3ff] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
              title="Show all toolbar controls"
              aria-label="Show all toolbar controls"
              aria-pressed={true}
            >
              <KebabHorizontalIcon size={16} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <>
            {/* Row 1: Mode Toggle, Zoom / Reading Font, & Song Navigation */}
            <div className="flex w-fit max-w-full flex-wrap items-center justify-center gap-0.5 sm:gap-1 rounded-xl border border-[#d0d7de] bg-white/95 shadow-lg p-1 backdrop-blur-md">
              {renderModeToggleButton(false)}

              <span className="h-5 w-px bg-[#d0d7de] mx-0.5 shrink-0" aria-hidden="true" />

              {viewMode === 'reading' ? (
                <>
                  <button
                    id="floating-reading-font-dec-btn"
                    type="button"
                    onClick={onReadingFontDecrease}
                    disabled={readingFontSize <= READING_FONT_SIZE_MIN}
                    className="flex h-10 w-9 sm:w-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-xs font-semibold text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
                    title={`Decrease reading font size (${readingFontSize}px)`}
                    aria-label="Decrease reading font size"
                  >
                    A-
                  </button>
                  <span
                    id="floating-reading-font-size-label"
                    className="px-1 text-xs font-medium text-[#424a53] tabular-nums select-none whitespace-nowrap shrink-0"
                    title="Current reading font size"
                  >
                    {readingFontSize}px
                  </span>
                  <button
                    id="floating-reading-font-inc-btn"
                    type="button"
                    onClick={onReadingFontIncrease}
                    disabled={readingFontSize >= READING_FONT_SIZE_MAX}
                    className="flex h-10 w-9 sm:w-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-xs font-semibold text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
                    title={`Increase reading font size (${readingFontSize}px)`}
                    aria-label="Increase reading font size"
                  >
                    A+
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onZoomOut}
                    disabled={customZoom <= 0.25}
                    className="flex h-10 w-9 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
                    title="Zoom Out"
                    aria-label="Zoom Out"
                  >
                    <ZoomOutIcon size={16} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={onResetZoom}
                    className="flex h-10 w-9 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
                    title="Reset Zoom to 100%"
                    aria-label={`Reset zoom from ${Math.round(activeScale * 100)}% to 100%`}
                  >
                    <SyncIcon size={16} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={onToggleFitZoomMode}
                    className={`flex h-10 w-9 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da] ${
                      zoomMode === 'fit-width' || zoomMode === 'fit-page'
                        ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                        : 'text-[#424a53] hover:text-[#1f2328] hover:bg-[#f6f8fa] active:bg-[#eaeef2]'
                    }`}
                    title={zoomMode === 'fit-width' ? 'Switch to Fit Page' : 'Switch to Fit Width'}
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
                    onClick={onZoomIn}
                    disabled={customZoom >= 3.0}
                    className="flex h-10 w-9 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
                    title="Zoom In"
                    aria-label="Zoom In"
                  >
                    <ZoomInIcon size={16} aria-hidden="true" />
                  </button>
                </>
              )}

              <span className="h-5 w-px bg-[#d0d7de] mx-0.5 shrink-0" aria-hidden="true" />

              <button
                type="button"
                onClick={onScrollToTop}
                className="flex h-10 w-9 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
                title="Scroll to top"
                aria-label="Scroll to top"
              >
                <ChevronUpIcon size={16} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={songNavigation?.onPrevSong}
                disabled={!songNavigation?.canPrevSong}
                className="flex h-10 w-9 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
                title={
                  songNavigation
                    ? `Previous ${navUnit} (${Math.max(1, songNavigation.currentSongNumber - 1)} of ${songNavigation.totalSongs})`
                    : `Previous ${navUnit}`
                }
                aria-label={`Previous ${navUnit}`}
              >
                <ChevronLeftIcon size={16} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={songNavigation?.onNextSong}
                disabled={!songNavigation?.canNextSong}
                className="flex h-10 w-9 sm:w-10 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
                title={
                  songNavigation
                    ? `Next ${navUnit} (${Math.min(songNavigation.totalSongs, songNavigation.currentSongNumber + 1)} of ${songNavigation.totalSongs})`
                    : `Next ${navUnit}`
                }
                aria-label={`Next ${navUnit}`}
              >
                <ChevronRightIcon size={16} aria-hidden="true" />
              </button>
            </div>

            {/* Row 2: Actions Bar */}
            <div className="flex w-fit max-w-full flex-wrap items-center justify-center gap-0.5 sm:gap-1 rounded-xl border border-[#d0d7de] bg-white/95 shadow-lg p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={onOpenImport}
                className="flex h-10 w-[40px] sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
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
                onClick={onOpenSettings}
                className={`relative flex h-10 w-[40px] sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da] ${
                  isMobileSidebarOpen
                    ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                    : 'text-[#424a53] hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2]'
                }`}
                title={
                  hasUnappliedSettings
                    ? `Settings (${unappliedChangesCount} unapplied changes pending)`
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
                onClick={onToggleSongNav}
                className={`flex h-10 w-[40px] sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da] ${
                  isSongNavOpen
                    ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                    : 'text-[#424a53] hover:text-[#1f2328] hover:bg-[#f6f8fa] active:bg-[#eaeef2]'
                }`}
                title="Table of Contents & Jump to Song"
                aria-label="Table of contents and jump to song"
              >
                <BookIcon size={16} aria-hidden="true" />
                <span className="h-3 text-[9px] font-semibold leading-3 sm:text-[10px]">ToC</span>
              </button>

              <button
                id="floating-manage-songs-btn"
                type="button"
                onClick={onOpenSongSelection}
                className={`relative flex h-10 w-[40px] sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da] ${
                  isSongSelectionOpen
                    ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                    : 'text-[#424a53] hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2]'
                }`}
                title={`Manage songs (${selectedSongCount} of ${totalSongCount} visible)`}
              >
                <div className="relative flex items-center justify-center">
                  <FilterIcon size={16} aria-hidden="true" />
                  {selectedSongCount < totalSongCount && (
                    <span className="absolute -top-1 -right-2 text-[8px] font-semibold tabular-nums bg-[#0969da] text-white px-1 rounded leading-none py-0.5">
                      {selectedSongCount}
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
                onClick={onOpenExportModal}
                disabled={isGeneratingPdf}
                className={`relative flex h-10 w-[40px] sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-all duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da] ${
                  isExportModalOpen
                    ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                    : isPdfReady
                      ? 'text-[#1f883d] font-semibold bg-[#dafbe1] hover:bg-[#c2f4cc]'
                      : 'text-[#424a53] hover:text-[#1f2328] hover:bg-[#f6f8fa] active:bg-[#eaeef2]'
                }`}
                title={
                  isPdfReady
                    ? 'Configure press options or download ready PDF'
                    : 'Configure press options and export PDF'
                }
              >
                {isGeneratingPdf ? (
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
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleFullscreen();
                }}
                className={`flex h-10 w-[40px] sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da] ${
                  isFullscreen
                    ? 'text-[#0969da] font-semibold bg-[#ddf4ff]'
                    : 'text-[#424a53] hover:text-[#1f2328] hover:bg-[#f6f8fa] active:bg-[#eaeef2]'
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
                onClick={() => onToggleCompactToolbar(true)}
                className="flex h-10 w-[40px] sm:h-11 sm:w-11 shrink-0 cursor-pointer flex-col items-center justify-center rounded-md text-[#424a53] transition-colors duration-150 hover:bg-[#f6f8fa] hover:text-[#1f2328] active:bg-[#eaeef2] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0969da]"
                title="Compact toolbar (hide extra controls, keep Prev/Next & ToC)"
                aria-label="Collapse extra toolbar controls"
                aria-pressed={false}
              >
                <KebabHorizontalIcon size={16} aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
