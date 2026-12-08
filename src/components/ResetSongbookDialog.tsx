import React from 'react';
import { Button } from '@primer/react';
import { AlertIcon } from '@primer/octicons-react';

interface ResetSongbookDialogProps {
  isOpen: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * GitHub Primer alert confirmation dialog for changing the active songbook.
 */
export function ResetSongbookDialog({ isOpen, onCancel, onConfirm }: ResetSongbookDialogProps) {
  if (!isOpen) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="reset-songbook-title"
      aria-describedby="reset-songbook-description"
      className="fixed inset-0 z-50 bg-[#1f2328]/50 backdrop-blur-xs flex items-center justify-center p-4 print:hidden animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[94vw] max-w-md p-5 sm:p-6 rounded-xl bg-white text-[#1f2328] border border-[#d0d7de] shadow-2xl space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-md bg-[#ffebe9] text-[#cf222e] border border-[#ff8182]/50 flex items-center justify-center shrink-0">
            <AlertIcon size={20} />
          </div>
          <h3 id="reset-songbook-title" className="text-base font-semibold text-[#1f2328]">
            Change Songbook?
          </h3>
        </div>

        <p id="reset-songbook-description" className="text-sm text-[#656d76]">
          Are you sure you want to change the songbook? Any unsaved layout adjustments or current
          songbook data will be cleared and you will return to the upload screen.
        </p>

        <div className="pt-3 border-t border-[#d0d7de] flex items-center justify-end gap-2">
          <Button variant="default" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            Yes, Change Songbook
          </Button>
        </div>
      </div>
    </div>
  );
}
