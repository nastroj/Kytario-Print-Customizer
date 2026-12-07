import { useRef } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface ResetSongbookDialogProps {
  isOpen: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Accessible confirmation dialog (role="alertdialog", aria-modal) using the
 * shared focus-trap hook: Tab cycling, Escape-to-close, initial focus on the
 * Cancel button and focus restoration to the trigger on close.
 */
export function ResetSongbookDialog({ isOpen, onCancel, onConfirm }: ResetSongbookDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useFocusTrap(dialogRef, {
    active: isOpen,
    onEscape: onCancel,
    initialFocusRef: cancelRef,
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
      <div
        className="fixed inset-0 bg-stone-950/45 backdrop-blur-xs animate-in fade-in duration-200"
        onClick={onCancel}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="reset-songbook-title"
        aria-describedby="reset-songbook-description"
        className="relative bg-[#FAF8F5] text-stone-900 rounded-[28px] shadow-2xl border border-stone-200/80 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200 z-10"
      >
        <h3 id="reset-songbook-title" className="text-base font-semibold text-stone-900">
          Change Songbook?
        </h3>
        <p id="reset-songbook-description" className="text-xs sm:text-sm text-stone-600">
          Are you sure you want to change the songbook? Any unsaved layout adjustments or current
          songbook data will be cleared and you will return to the upload screen.
        </p>
        <div className="flex justify-end gap-2.5 pt-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="min-h-[42px] px-4 py-2 rounded-2xl text-xs font-semibold text-stone-800 bg-[#EAE4D9] hover:bg-[#DFD7C8] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[42px] px-4 py-2 rounded-2xl text-xs font-semibold text-white bg-[#b40b24] hover:bg-[#9b091f] active:bg-[#82071a] transition-colors cursor-pointer shadow-xs"
          >
            Yes, Change Songbook
          </button>
        </div>
      </div>
    </div>
  );
}
