import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@primer/react', () => ({
  Button: ({ children, leadingVisual: LeadingVisual, ...props }: any) =>
    React.createElement(
      'button',
      props,
      LeadingVisual && (typeof LeadingVisual === 'function' ? React.createElement(LeadingVisual) : LeadingVisual),
      children,
    ),
  ProgressBar: ({ progress }: any) =>
    React.createElement('div', { 'data-progressbar': progress }),
  Spinner: () => React.createElement('span', { 'data-spinner': 'true' }),
}));

vi.mock('@primer/octicons-react', () => {
  const mkIcon = (name: string) => (props: any) =>
    React.createElement('span', { ...props, 'data-icon': name });
  return {
    __esModule: true,
    CheckCircleIcon: mkIcon('CheckCircleIcon'),
    CheckCircleFillIcon: mkIcon('CheckCircleFillIcon'),
    AlertIcon: mkIcon('AlertIcon'),
    XIcon: mkIcon('XIcon'),
    ChevronDownIcon: mkIcon('ChevronDownIcon'),
    ChevronUpIcon: mkIcon('ChevronUpIcon'),
    DownloadIcon: mkIcon('DownloadIcon'),
    SyncIcon: mkIcon('SyncIcon'),
    CheckIcon: mkIcon('CheckIcon'),
  };
});

import { BackgroundPdfProgressModal, getMinimizedProgressLabel } from './BackgroundPdfProgressModal';

describe('BackgroundPdfProgressModal', () => {
  it('renders clean progress card without page-by-page rendering strip', () => {
    const html = renderToStaticMarkup(
      <BackgroundPdfProgressModal
        isGenerating={true}
        progress={{
          phase: 'songs',
          section: 'songs',
          percent: 55,
          currentSongIndex: 12,
          currentPage: 14,
          totalSongs: 20,
          estimatedTotalPages: 24,
          message: 'Rendering song 12/20: Sound of Silence',
        }}
        error={null}
        lastGenerated={null}
        onCancel={vi.fn()}
        onClearError={vi.fn()}
        onClearLastGenerated={vi.fn()}
      />,
    );

    expect(html).toContain('Generating PDF');
    expect(html).toContain('Rendering song 12/20: Sound of Silence');
    expect(html).toContain('55%');
    expect(html).toContain('Song 12/20');
    expect(html).toContain('Page 14/24');
    // Ensure "Song pages" text is removed from header, keeping only counters
    expect(html).not.toContain('Song pages');
    expect(html).toContain('data-testid="pdf-section-pipeline"');
    // Ensure "Page-by-page rendering" strip is removed
    expect(html).not.toContain('Page-by-page rendering');
    expect(html).not.toContain('data-testid="pdf-page-render-strip"');
  });

  it('renders minimized chip with unambiguous song count, page count, and stable width', () => {
    const html = renderToStaticMarkup(
      <BackgroundPdfProgressModal
        isGenerating={true}
        initialMinimized={true}
        progress={{
          phase: 'songs',
          section: 'songs',
          percent: 60,
          currentSongIndex: 12,
          currentPage: 14,
          totalSongs: 20,
          estimatedTotalPages: 24,
          message: 'Rendering song 12/20: Hallelujah',
        }}
        error={null}
        lastGenerated={null}
        onCancel={vi.fn()}
        onClearError={vi.fn()}
        onClearLastGenerated={vi.fn()}
      />,
    );

    // Should render minimized chip with stable width and clear distinction
    expect(html).toContain('id="bg-pdf-minimized-chip"');
    expect(html).toContain('w-[300px]');
    expect(html).toContain('Song 12/20 · Page 14/24');
    // Should NOT render ambiguous "Songs · 14/24" or "Songs 14/24"
    expect(html).not.toContain('Songs · 14/24');
  });

  describe('getMinimizedProgressLabel helper', () => {
    it('formats song and page counters distinctly when both are available', () => {
      const label = getMinimizedProgressLabel(
        'songs',
        {
          percent: 50,
          phase: 'songs',
          section: 'songs',
          message: 'Rendering song 5/10',
          currentSongIndex: 5,
          totalSongs: 10,
        },
        7,
        14,
      );
      expect(label).toBe('Song 5/10 · Page 7/14');
    });

    it('falls back to explicit "Page" label if only page count is available in songs phase', () => {
      const label = getMinimizedProgressLabel(
        'songs',
        {
          percent: 50,
          phase: 'songs',
          section: 'songs',
          message: 'Rendering page 7',
        },
        7,
        14,
      );
      expect(label).toBe('Songs · Page 7/14');
    });

    it('formats imposition with sheet numbers', () => {
      const label = getMinimizedProgressLabel(
        'imposition',
        {
          percent: 90,
          phase: 'finalizing',
          section: 'imposition',
          message: 'Imposing sheets',
        },
        3,
        6,
      );
      expect(label).toBe('Sheet 3/6');
    });

    it('formats cover page with Page prefix', () => {
      const label = getMinimizedProgressLabel(
        'front-cover',
        {
          percent: 5,
          phase: 'cover',
          section: 'front-cover',
          message: 'Front cover',
        },
        1,
        12,
      );
      expect(label).toBe('Cover · Page 1/12');
    });
  });
});
