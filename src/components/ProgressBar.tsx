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
      className="fixed inset-0 z-50 bg-[#1f2328]/50 backdrop-blur-xs flex items-center justify-center p-4 print:hidden animate-in fade-in duration-200 select-none pointer-events-auto"
    >
      <div className="bg-white rounded-xl shadow-2xl border border-[#d0d7de] max-w-sm w-full p-6 sm:p-7 text-center space-y-5 relative overflow-hidden text-[#1f2328]">
        <div className="absolute top-0 left-0 right-0 h-1 bg-[#0969da]" />

        <div className="w-14 h-14 mx-auto rounded-xl bg-[#ddf4ff] border border-[#54aeff]/40 flex items-center justify-center text-[#0969da] relative">
          <BookIcon size={28} />
        </div>

        <div className="space-y-1">
          <h3 className="text-base sm:text-lg font-semibold text-[#1f2328] tracking-tight">
            {statusText}
          </h3>
          {subText && <p className="text-xs text-[#656d76]">{subText}</p>}
        </div>

        <div className="space-y-2.5 pt-1">
          <PrimerProgressBar progress={clampedProgress !== null ? clampedProgress : 100} />

          {isDeterminate && (
            <div className="flex items-center justify-between text-xs font-semibold text-[#0969da] tabular-nums">
              <span className="text-[11px] font-medium text-[#656d76]">
                {clampedProgress === 100
                  ? 'Complete'
                  : clampedProgress! >= 92
                    ? 'Almost ready'
                    : 'Progress'}
              </span>
              <span>{clampedProgress}%</span>
            </div>
          )}

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#ddf4ff] border border-[#54aeff]/40 text-[#0969da] text-xs font-medium">
            <Spinner size="small" />
            <span>
              {clampedProgress === 100
                ? statusText || 'Ready!'
                : statusText || 'Processing songbook data...'}
            </span>
          </div>
        </div>

        <p className="text-[11px] text-[#656d76] pt-0.5 leading-relaxed">
          {clampedProgress !== null && clampedProgress >= 92
            ? 'Finalizing songbook preview...'
            : 'Please wait while the file is processed and formatted.'}
        </p>
      </div>
    </div>
  );
}
