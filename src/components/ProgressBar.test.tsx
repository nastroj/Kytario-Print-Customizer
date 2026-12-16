import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@primer/react', () => ({
  ProgressBar: ({ progress }: any) =>
    React.createElement('div', { 'data-progressbar': progress }),
  Spinner: () => React.createElement('span', { 'data-spinner': 'true' }),
}));

vi.mock('@primer/octicons-react', () => ({
  __esModule: true,
  BookIcon: (props: any) => React.createElement('span', { ...props, 'data-icon': 'BookIcon' }),
}));

import { ProgressBar } from './ProgressBar';

describe('ProgressBar', () => {
  it('renders a clean, simple overlay modal without redundant info box or filler paragraphs', () => {
    const html = renderToStaticMarkup(
      <ProgressBar
        active={true}
        variant="overlay"
        statusText="Processing songs..."
        subText="Formatting song 12 of 24: Yesterday"
        progress={50}
      />,
    );

    expect(html).toContain('id="loading-modal-overlay"');
    expect(html).toContain('Processing songs...');
    expect(html).toContain('Formatting song 12 of 24: Yesterday');
    expect(html).toContain('50%');
    expect(html).toContain('data-progressbar="50"');
    expect(html).toContain('data-spinner="true"');
    // Ensure the redundant blue info box with duplicated text is removed
    expect(html).not.toContain('Processing songbook data...');
    expect(html).not.toContain('Please wait while the file is processed');
  });

  it('renders top-bar variant when specified', () => {
    const html = renderToStaticMarkup(
      <ProgressBar active={true} variant="top-bar" progress={75} />,
    );
    expect(html).toContain('id="global-progress-bar"');
    expect(html).toContain('width:75%');
  });
});
