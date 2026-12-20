import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@primer/react', () => ({
  Spinner: () => React.createElement('span', { 'data-testid': 'spinner' }, 'spinner'),
}));

vi.mock('@primer/octicons-react', () => {
  const mkIcon = (name: string) => (props: any) =>
    React.createElement('span', { ...props, 'data-icon': name });
  return {
    __esModule: true,
    ZoomOutIcon: mkIcon('ZoomOutIcon'),
    ZoomInIcon: mkIcon('ZoomInIcon'),
    SyncIcon: mkIcon('SyncIcon'),
    ScreenFullIcon: mkIcon('ScreenFullIcon'),
    ScreenNormalIcon: mkIcon('ScreenNormalIcon'),
    ArrowBothIcon: mkIcon('ArrowBothIcon'),
    UnfoldIcon: mkIcon('UnfoldIcon'),
    ChevronUpIcon: mkIcon('ChevronUpIcon'),
    ChevronLeftIcon: mkIcon('ChevronLeftIcon'),
    ChevronRightIcon: mkIcon('ChevronRightIcon'),
    FileDirectoryIcon: mkIcon('FileDirectoryIcon'),
    EyeIcon: mkIcon('EyeIcon'),
    FileIcon: mkIcon('FileIcon'),
    RowsIcon: mkIcon('RowsIcon'),
    GearIcon: mkIcon('GearIcon'),
    BookIcon: mkIcon('BookIcon'),
    FilterIcon: mkIcon('FilterIcon'),
    FileCodeIcon: mkIcon('FileCodeIcon'),
    DownloadIcon: mkIcon('DownloadIcon'),
    KebabHorizontalIcon: mkIcon('KebabHorizontalIcon'),
  };
});

import { BottomToolbar, type BottomToolbarProps } from './BottomToolbar';

function createBaseProps(overrides: Partial<BottomToolbarProps> = {}): BottomToolbarProps {
  return {
    viewMode: 'print',
    onToggleViewMode: vi.fn(),
    isCompactToolbar: false,
    onToggleCompactToolbar: vi.fn(),
    readingFontSize: 18,
    onReadingFontDecrease: vi.fn(),
    onReadingFontIncrease: vi.fn(),
    zoomMode: 'fit-width',
    onToggleFitZoomMode: vi.fn(),
    customZoom: 1,
    activeScale: 1,
    onZoomOut: vi.fn(),
    onResetZoom: vi.fn(),
    onZoomIn: vi.fn(),
    onScrollToTop: vi.fn(),
    songNavigation: {
      onPrevSong: vi.fn(),
      onNextSong: vi.fn(),
      canPrevSong: true,
      canNextSong: true,
      currentSongNumber: 2,
      totalSongs: 10,
    },
    onOpenImport: vi.fn(),
    onOpenSettings: vi.fn(),
    isMobileSidebarOpen: false,
    hasUnappliedSettings: false,
    unappliedChangesCount: 0,
    isSongNavOpen: false,
    onToggleSongNav: vi.fn(),
    isSongSelectionOpen: false,
    onOpenSongSelection: vi.fn(),
    selectedSongCount: 10,
    totalSongCount: 10,
    isExportModalOpen: false,
    onOpenExportModal: vi.fn(),
    isGeneratingPdf: false,
    isPdfReady: false,
    isFullscreen: false,
    onToggleFullscreen: vi.fn(),
    ...overrides,
  };
}

describe('BottomToolbar', () => {
  it('renders single target-mode Read button and two wrapping non-scrolling rows in Print mode', () => {
    const html = renderToStaticMarkup(<BottomToolbar {...createBaseProps()} />);

    expect(html).not.toContain('overflow-x-auto');
    expect(html).not.toContain('#656d76');
    expect(html).toContain('text-[#424a53]');
    expect(html).not.toContain('floating-view-mode-print-btn');
    expect(html).not.toContain('floating-view-mode-reading-btn');
    expect(html).toContain('floating-view-mode-toggle-btn');
    expect(html).toContain('aria-label="Switch to Reading mode"');
    expect(html).toContain('data-icon="EyeIcon"');
    expect(html).toContain('>Read<');

    expect(html).toContain('flex-wrap items-center justify-center');
    expect(html).toContain('aria-label="Zoom Out"');
    expect(html).toContain('aria-label="Zoom In"');
    expect(html).toContain('aria-label="Previous Page"');
    expect(html).toContain('title="Previous Page (1 of 10)"');
    expect(html).toContain('aria-label="Next Page"');
    expect(html).toContain('title="Next Page (3 of 10)"');
    expect(html).toContain('>Import<');
    expect(html).toContain('>Settings<');
    expect(html).toContain('>ToC<');
    expect(html).toContain('>Songs<');
    expect(html).toContain('>PDF<');
    expect(html).toContain('>Full<');
    expect(html).toContain('floating-read-mode-btn');
  });

  it('renders compact stage bar with Print target toggle, Prev, Next, ToC, and expand button in compact Reading mode', () => {
    const html = renderToStaticMarkup(
      <BottomToolbar
        {...createBaseProps({
          viewMode: 'reading',
          isCompactToolbar: true,
        })}
      />,
    );

    expect(html).not.toContain('overflow-x-auto');
    expect(html).toContain('aria-label="Songbook compact stage controls"');
    expect(html).toContain('aria-label="Switch to Print layout"');
    expect(html).toContain('data-icon="EyeIcon"');
    expect(html).toContain('>Read<');
    expect(html).toContain('aria-label="Previous Song"');
    expect(html).toContain('aria-label="Next Song"');
    expect(html).toContain('floating-nav-btn');
    expect(html).toContain('aria-label="Show all toolbar controls"');

    // Extra controls are hidden in compact stage mode
    expect(html).not.toContain('floating-reading-font-dec-btn');
    expect(html).not.toContain('>Import<');
    expect(html).not.toContain('>Settings<');
    expect(html).not.toContain('>Songs<');
    expect(html).not.toContain('>PDF<');
    expect(html).not.toContain('>Full<');
  });

  it('allows expanding full controls (including A-/A+) while staying in Reading mode', () => {
    const html = renderToStaticMarkup(
      <BottomToolbar
        {...createBaseProps({
          viewMode: 'reading',
          isCompactToolbar: false,
          readingFontSize: 22,
        })}
      />,
    );

    expect(html).toContain('aria-label="Switch to Print layout"');
    expect(html).toContain('data-icon="EyeIcon"');
    expect(html).toContain('>Read<');
    expect(html).toContain('floating-reading-font-dec-btn');
    expect(html).toContain('>22px<');
    expect(html).toContain('floating-reading-font-inc-btn');
    expect(html).toContain('>Settings<');
    expect(html).toContain('>Full<');
    expect(html).toContain('aria-label="Collapse extra toolbar controls"');
  });

  it('shows Read target toggle inside compact toolbar when collapsed manually in Print mode', () => {
    const html = renderToStaticMarkup(
      <BottomToolbar
        {...createBaseProps({
          viewMode: 'print',
          isCompactToolbar: true,
        })}
      />,
    );

    expect(html).toContain('aria-label="Switch to Reading mode"');
    expect(html).toContain('>Read<');
    expect(html).toContain('aria-label="Show all toolbar controls"');
  });

  it('renders Fullscreen button inactive when not in fullscreen and active Exit when fullscreen', () => {
    const inactiveHtml = renderToStaticMarkup(
      <BottomToolbar {...createBaseProps({ isFullscreen: false })} />,
    );
    expect(inactiveHtml).toContain('aria-label="Enter fullscreen"');
    expect(inactiveHtml).toContain('aria-pressed="false"');
    expect(inactiveHtml).toContain('>Full<');

    const activeHtml = renderToStaticMarkup(
      <BottomToolbar {...createBaseProps({ isFullscreen: true })} />,
    );
    expect(activeHtml).toContain('aria-label="Exit fullscreen"');
    expect(activeHtml).toContain('aria-pressed="true"');
    expect(activeHtml).toContain('>Exit<');
  });
});
