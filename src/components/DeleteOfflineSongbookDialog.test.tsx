import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@primer/react', () => ({
  Button: ({ children, variant, ...props }: any) =>
    React.createElement('button', { ...props, 'data-variant': variant }, children),
}));

vi.mock('@primer/octicons-react', () => ({
  __esModule: true,
  TrashIcon: (props: any) => React.createElement('span', { ...props, 'data-icon': 'TrashIcon' }),
}));

import { DeleteOfflineSongbookDialog } from './DeleteOfflineSongbookDialog';

describe('DeleteOfflineSongbookDialog', () => {
  it('renders nothing when no songbook is pending deletion', () => {
    const html = renderToStaticMarkup(
      <DeleteOfflineSongbookDialog
        songbook={null}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(html).toBe('');
  });

  it('renders Primer alertdialog with songbook title, song count, and Cancel/Remove buttons', () => {
    const html = renderToStaticMarkup(
      <DeleteOfflineSongbookDialog
        songbook={{
          id: 'sb-1',
          title: 'Sunday Worship',
          songCount: 42,
          shortUrl: 'abc123',
          lastOpenedAt: Date.now(),
        }}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('Remove Offline Songbook?');
    expect(html).toContain('Sunday Worship');
    expect(html).toContain('42 songs');
    expect(html).toContain('Cancel');
    expect(html).toContain('Yes, Remove');
    expect(html).toContain('data-variant="danger"');
  });
});
