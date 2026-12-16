import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@primer/octicons-react', () => {
  const mkIcon = (name: string) => (props: any) =>
    React.createElement('span', { ...props, 'data-icon': name });
  return {
    __esModule: true,
    GlobeIcon: mkIcon('GlobeIcon'),
    PasteIcon: mkIcon('PasteIcon'),
    FileZipIcon: mkIcon('FileZipIcon'),
  };
});

import { ImportTabs } from './ImportTabs';

describe('ImportTabs', () => {
  it('renders clean Primer underline tabs with accessible tablist roles and mobile-safe flex items', () => {
    const html = renderToStaticMarkup(
      <ImportTabs activeTab="url" onTabChange={vi.fn()} />,
    );

    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('id="import-tab-url"');
    expect(html).toContain('id="import-tab-paste"');
    expect(html).toContain('id="import-tab-upload"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('flex-1 min-w-0');
    expect(html).toContain('bg-[#fd8c73]');
    expect(html).toContain('Kytario URL');
    expect(html).toContain('Paste JSON');
    expect(html).toContain('File / ZIP');
  });

  it('highlights the selected tab accurately across tab switches', () => {
    const html = renderToStaticMarkup(
      <ImportTabs activeTab="upload" onTabChange={vi.fn()} />,
    );

    expect(html).toMatch(/id="import-tab-upload"[^>]*aria-selected="true"/);
    expect(html).toMatch(/id="import-tab-url"[^>]*aria-selected="false"/);
  });
});
