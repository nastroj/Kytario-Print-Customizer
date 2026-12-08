import React from 'react';
import { Button } from '@primer/react';
import { HistoryIcon, TrashIcon, XIcon } from '@primer/octicons-react';

interface LoadLastSongbookDialogProps {
  isOpen: boolean;
  title: string;
  songCount: number;
  onLoad: () => void;
  onDismiss: () => void;
  onForget: () => void;
}

/**
 * GitHub Primer modal shown after reload when the app remembers the last used songbook.
 */
export function LoadLastSongbookDialog({
  isOpen,
  title,
  songCount,
  onLoad,
  onDismiss,
  onForget,
}: LoadLastSongbookDialogProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="load-last-songbook-title"
      aria-describedby="load-last-songbook-description"
      className="fixed inset-0 z-50 bg-[#1f2328]/50 backdrop-blur-xs flex items-center justify-center p-4 print:hidden animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[94vw] max-w-md p-5 sm:p-6 rounded-xl bg-white text-[#1f2328] border border-[#d0d7de] shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-md bg-[#ddf4ff] text-[#0969da] border border-[#54aeff]/40 flex items-center justify-center shrink-0">
              <HistoryIcon size={20} />
            </div>
            <h3 id="load-last-songbook-title" className="text-base font-semibold text-[#1f2328]">
              Load Last Songbook?
            </h3>
          </div>
          <Button
            variant="invisible"
            size="small"
            leadingVisual={() => <XIcon size={16} />}
            aria-label="Close"
            onClick={onDismiss}
          />
        </div>

        <p id="load-last-songbook-description" className="text-sm text-[#656d76]">
          The app remembers your last used songbook{' '}
          <span className="font-semibold text-[#1f2328] break-words">&ldquo;{title}&rdquo;</span>{' '}
          ({songCount} {songCount === 1 ? 'song' : 'songs'}). Would you like to continue where you
          left off?
        </p>

        <div className="pt-3 border-t border-[#d0d7de] flex flex-col sm:flex-row sm:items-center gap-2">
          <Button variant="primary" onClick={onLoad} className="w-full sm:flex-1">
            Yes, Load &ldquo;{title}&rdquo;
          </Button>
          <Button variant="default" onClick={onDismiss} className="w-full sm:flex-1">
            Import Another
          </Button>
          <Button
            variant="invisible"
            leadingVisual={() => <TrashIcon size={14} />}
            onClick={onForget}
            title="Forget the remembered songbook"
            className="w-full sm:w-auto"
          >
            Forget
          </Button>
        </div>
      </div>
    </div>
  );
}
