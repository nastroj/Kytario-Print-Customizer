import { ProgressBar as PrimerProgressBar, Spinner } from '@primer/react';
import { BookIcon } from '@primer/octicons-react';

interface ProgressBarProps {
  progress?: number;
  active: boolean;
  statusText?: string;
  subText?: string;
  variant?: 'top-bar' | 'toast' | 'overlay';
}

export function ProgressBar({
  progress,
  active,
  statusText = 'Processing...',
  subText,
  variant = 'top-bar',
}: ProgressBarProps) {
  if (!active) return null;

  if (variant === 'top-bar') {
    const isDeterminate = typeof progress === 'number';
    const clampedProgress = isDeterminate ? Math.min(100, Math.max(0, progress)) : 100;

    return (
      <div
        id="global-progress-bar"
        className="fixed top-0 left-0 right-0 z-50 pointer-events-none print:hidden h-1 bg-[#d0d7de] overflow-hidden"
      >
        <div
          className="h-full bg-[#1f883d] transition-all duration-150 ease-out"
          style={{ width: `${clampedProgress}%` }}
        />
      </div>
    );
  }

  if (variant === 'toast') {
    return (
      <div
        id="processing-toast"
        className="fixed top-4 right-4 z-40 print:hidden flex items-center gap-3 bg-white text-[#1f2328] px-4 py-2.5 rounded-md shadow-lg border border-[#d0d7de] transition-all duration-200 animate-in fade-in slide-in-from-top-2 text-xs"
      >
        <Spinner size="small" />
        <div className="flex flex-col">
          <span className="font-semibold text-[#1f2328]">{statusText}</span>
          {subText && <span className="text-[11px] text-[#656d76]">{subText}</span>}
        </div>
      </div>
    );
  }

  const isDeterminate = typeof progress === 'number';
  const clampedProgress = isDeterminate ? Math.min(100, Math.max(0, progress)) : null;

  return (
    <div
      id="loading-modal-overlay"
      role="status"
      aria-live="polite"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-[#1f2328]/40 backdrop-blur-xs flex items-center justify-center p-4 print:hidden animate-in fade-in duration-150 select-none pointer-events-auto"
    >
      <div className="bg-white rounded-xl shadow-2xl border border-[#d0d7de] max-w-sm w-full p-5 sm:p-6 text-[#1f2328] space-y-3.5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#ddf4ff] border border-[#54aeff]/40 text-[#0969da] flex items-center justify-center shrink-0">
            <BookIcon size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <h3
              id="loading-modal-title"
              className="text-sm sm:text-base font-semibold text-[#1f2328] truncate leading-tight"
            >
              {statusText}
            </h3>
            {subText && (
              <p className="text-xs text-[#656d76] truncate mt-0.5 leading-snug">
                {subText}
              </p>
            )}
          </div>
          <Spinner size="small" className="shrink-0 text-[#0969da]" />
        </div>

        <div className="space-y-1.5 pt-1">
          <PrimerProgressBar progress={clampedProgress !== null ? clampedProgress : 100} />

          {isDeterminate ? (
            <div className="flex items-center justify-between text-xs text-[#656d76] tabular-nums">
              <span className="font-medium">
                {clampedProgress === 100
                  ? 'Complete'
                  : clampedProgress >= 90
                    ? 'Almost ready...'
                    : 'Importing songbook...'}
              </span>
              <span className="font-semibold text-[#1f2328]">{clampedProgress}%</span>
            </div>
          ) : (
            <div className="text-right text-xs text-[#656d76]">
              <span>Processing...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
