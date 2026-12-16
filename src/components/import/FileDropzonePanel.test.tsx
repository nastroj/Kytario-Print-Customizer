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
  Spinner: () => React.createElement('span', { 'data-spinner': 'true' }),
}));

vi.mock('@primer/octicons-react', () => ({
  __esModule: true,
  UploadIcon: (props: any) => React.createElement('span', { ...props, 'data-icon': 'UploadIcon' }),
}));

import { FileDropzonePanel } from './FileDropzonePanel';

describe('FileDropzonePanel', () => {
  it('renders a clean dropzone without decorative background icons', () => {
    const html = renderToStaticMarkup(
      <FileDropzonePanel onFilesAccepted={vi.fn()} isProcessing={false} />,
    );

    expect(html).toContain('Upload Kytario .json or export .zip');
    expect(html).toContain('Browse File(s)');
    expect(html).toContain('data-icon="UploadIcon"');
    expect(html).not.toContain('aria-hidden="true"');
  });
});
