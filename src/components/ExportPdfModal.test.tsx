import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_PRINT_SETTINGS } from '../config/constants';

vi.mock('@primer/react', () => ({
  Button: ({ children, leadingVisual: LeadingVisual, ...props }: any) =>
    React.createElement(
      'button',
      props,
      LeadingVisual && (typeof LeadingVisual === 'function' ? React.createElement(LeadingVisual) : LeadingVisual),
      children,
    ),
  IconButton: ({ icon: Icon, ...props }: any) =>
    React.createElement('button', props, Icon && React.createElement(Icon)),
  Flash: ({ children, ...props }: any) => React.createElement('div', props, children),
  ToggleSwitch: (props: any) =>
    React.createElement('button', {
      type: 'button',
      role: 'switch',
      'aria-checked': props.checked ? 'true' : 'false',
      'aria-labelledby': props['aria-labelledby'],
    }),
}));

vi.mock('@primer/octicons-react', () => {
  const mkIcon = (name: string) => (props: any) =>
    React.createElement('span', { ...props, 'data-icon': name });
  return {
    __esModule: true,
    FileCodeIcon: mkIcon('FileCodeIcon'),
    DownloadIcon: mkIcon('DownloadIcon'),
    SyncIcon: mkIcon('SyncIcon'),
    RowsIcon: mkIcon('RowsIcon'),
    ColumnsIcon: mkIcon('ColumnsIcon'),
    ChevronDownIcon: mkIcon('ChevronDownIcon'),
    ChevronRightIcon: mkIcon('ChevronRightIcon'),
    CheckCircleIcon: mkIcon('CheckCircleIcon'),
    XIcon: mkIcon('XIcon'),
  };
});

import { ExportPdfModal } from './ExportPdfModal';

describe('ExportPdfModal mobile label readability', () => {
  it('stacks Crop marks and Registration marks on mobile portrait and shows readable labels without truncation', () => {
    const html = renderToStaticMarkup(
      <ExportPdfModal
        isOpen={true}
        onClose={vi.fn()}
        songbookTitle="Campfire Favorites"
        songCount={12}
        settings={DEFAULT_PRINT_SETTINGS}
        hasUnappliedSettings={false}
        isGenerating={false}
        hasCachedPdfMatch={() => false}
        onExport={vi.fn()}
      />,
    );

    expect(html).toContain('grid-cols-1 sm:grid-cols-2 gap-2');
    expect(html).toContain('Crop marks');
    expect(html).toContain('Corner trim and cut guides');
    expect(html).toContain('Registration marks');
    expect(html).toContain('Crosshairs and fold ticks');
    expect(html).not.toMatch(/id="export-crop-marks-label"[^>]*truncate/);
    expect(html).not.toMatch(/id="export-reg-marks-label"[^>]*truncate/);
  });
});
