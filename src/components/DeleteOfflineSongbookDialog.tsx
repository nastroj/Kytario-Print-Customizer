import React, { useEffect } from 'react';
import { Button } from '@primer/react';
import { TrashIcon } from '@primer/octicons-react';
import type { OfflineSongbookSummary } from '../utils/storage';

interface DeleteOfflineSongbookDialogProps {
  songbook: OfflineSongbookSummary | null;
  onCancel: () => void;
  onConfirm: (id: string) => void;
}

/**
 * GitHub Primer alert confirmation dialog before removing a cached offline songbook.
 */
export function DeleteOfflineSongbookDialog({
  songbook,
  onCancel,
  onConfirm,
}: DeleteOfflineSongbookDialogProps) {
  useEffect(() => {
    if (!songbook) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [songbook, onCancel]);

  if (!songbook) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="delete-offline-songbook-title"
      aria-describedby="delete-offline-songbook-description"
      onClick={onCancel}
      className="fixed inset-0 z-50 bg-[#1f2328]/50 backdrop-blur-xs flex items-center justify-center p-4 print:hidden animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[94vw] max-w-md p-4 sm:p-5 rounded-xl bg-white text-[#1f2328] border border-[#d0d7de] shadow-2xl space-y-3"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-md bg-[#ffebe9] text-[#cf222e] border border-[#ff8182]/50 flex items-center justify-center shrink-0">
            <TrashIcon size={18} />
          </div>
          <h3 id="delete-offline-songbook-title" className="text-base font-semibold text-[#1f2328]">
            Remove Offline Songbook?
          </h3>
        </div>

        <p id="delete-offline-songbook-description" className="text-sm text-[#656d76] leading-relaxed">
          Are you sure you want to remove{' '}
          <span className="font-semibold text-[#1f2328] break-words">
            &ldquo;{songbook.title}&rdquo;
          </span>{' '}
          ({songbook.songCount} {songbook.songCount === 1 ? 'song' : 'songs'}) from your offline
          cache? You can still re-import it later from Kytario or a local file.
        </p>

        <div className="pt-3 border-t border-[#d0d7de] flex items-center justify-end gap-2">
          <Button variant="default" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => onConfirm(songbook.id)}>
            Yes, Remove
          </Button>
        </div>
      </div>
    </div>
  );
}
