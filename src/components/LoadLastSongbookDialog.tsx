import { useRef } from 'react';
import { History, Trash2, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface LoadLastSongbookDialogProps {
  isOpen: boolean;
  title: string;
  songCount: number;
  onLoad: () => void;
  onDismiss: () => void;
  onForget: () => void;
}

/**
 * Prompt shown after a page reload when the app remembers the last used
 * songbook. Lets the user load it back, dismiss (import something else),
 * or forget the remembered songbook entirely.
 */
export function LoadLastSongbookDialog({
  isOpen,
  title,
  songCount,
  onLoad,
  onDismiss,
  onForget,
}: LoadLastSongbookDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const loadRef = useRef<HTMLButtonElement>(null);

  useFocusTrap(dialogRef, {
    active: isOpen,
    onEscape: onDismiss,
    initialFocusRef: loadRef,
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
      <div
        className="fixed inset-0 bg-stone-950/45 backdrop-blur-xs animate-in fade-in duration-200"
        onClick={onDismiss}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="load-last-songbook-title"
        aria-describedby="load-last-songbook-description"
        className="relative bg-[#FAF8F5] text-stone-900 rounded-[28px] shadow-2xl border border-stone-200/80 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200 z-10"
      >
        <div className="flex items-start gap-3.5 pr-6">
          <div className="w-10 h-10 rounded-2xl bg-amber-100/80 text-amber-800 flex items-center justify-center shrink-0">
            <History className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 id="load-last-songbook-title" className="text-base font-semibold text-stone-900">
              Load Last Songbook?
            </h3>
            <p id="load-last-songbook-description" className="text-xs sm:text-sm text-stone-600 mt-1">
              The app remembers your last used songbook{' '}
              <span className="font-semibold text-stone-800 break-words">&ldquo;{title}&rdquo;</span>{' '}
              ({songCount} {songCount === 1 ? 'song' : 'songs'}). Would you like to continue where
              you left off?
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2">
          <button
            ref={loadRef}
            type="button"
            onClick={onLoad}
            className="flex-1 min-h-[42px] px-4 py-2 rounded-2xl text-xs font-semibold text-[#FAF8F5] bg-[#1C1917] hover:bg-stone-800 active:bg-stone-950 transition-colors cursor-pointer shadow-xs"
          >
            Yes, Load &ldquo;{title}&rdquo;
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="flex-1 min-h-[42px] px-4 py-2 rounded-2xl text-xs font-semibold text-stone-800 bg-[#EAE4D9] hover:bg-[#DFD7C8] transition-colors cursor-pointer"
          >
            Import Another
          </button>
          <button
            type="button"
            onClick={onForget}
            title="Forget the remembered songbook"
            className="min-h-[42px] px-3 py-2 rounded-2xl text-xs font-semibold text-stone-500 hover:text-stone-900 hover:bg-[#EAE4D9] transition-colors cursor-pointer flex items-center justify-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Forget
          </button>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close"
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full bg-[#F0ECE4] hover:bg-[#E6E0D4] text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
