import React, { useState, useEffect, useRef } from 'react';
import { Archive, Music, Check, Layers, ChevronRight, X, Loader2 } from 'lucide-react';
import type { ExtractedProject } from '../utils/zipParser';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface ZipProjectSelectModalProps {
  isOpen: boolean;
  fileName: string;
  projects: ExtractedProject[];
  totalSongs: number;
  onSelectProject: (projectSlug: string | 'all', onlyPublic: boolean) => void;
  onCancel: () => void;
}

export const ZipProjectSelectModal: React.FC<ZipProjectSelectModalProps> = ({
  isOpen,
  fileName,
  projects,
  totalSongs,
  onSelectProject,
  onCancel,
}) => {
  const [selectedSlug, setSelectedSlug] = useState<string>(() => {
    return projects[0]?.slug || 'all';
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [importOnlyPublic, setImportOnlyPublic] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  // Trap focus inside the modal while it is open; Escape cancels unless a
  // project import is already in flight.
  useFocusTrap(modalRef, {
    active: isOpen,
    onEscape: () => {
      if (!isSubmitting) onCancel();
    },
  });

  // Sync selected slug whenever new projects are passed in or modal opens
  useEffect(() => {
    if (isOpen && projects.length > 0) {
      setIsSubmitting(false);
      setSelectedSlug(projects[0].slug);
    }
  }, [isOpen, projects]);

  if (!isOpen) return null;

  const currentSelectedProject = projects.find((p) => p.slug === selectedSlug);
  const isAllSelected = selectedSlug === 'all';

  const handleConfirm = (slugToUse?: string | 'all') => {
    if (isSubmitting) return;
    const target = slugToUse || selectedSlug || projects[0]?.slug || 'all';
    setIsSubmitting(true);
    onSelectProject(target, importOnlyPublic);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zip-project-modal-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-stone-950/45 backdrop-blur-xs animate-in fade-in duration-200"
        onClick={() => {
          if (!isSubmitting) onCancel();
        }}
      />

      {/* Modal Dialog Card */}
      <div
        ref={modalRef}
        className="relative bg-[#FAF8F5] text-stone-900 rounded-[28px] shadow-2xl border border-stone-200/80 max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 z-10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between p-5 pb-4 border-b border-stone-200/80 bg-[#F4F0E8]/90">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100/85 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <h3 id="zip-project-modal-title" className="text-base font-semibold text-stone-900">
                  Select Project to Import
                </h3>
                <span className="text-xs font-medium text-stone-500 tabular-nums">
                  · {projects.length} found
                </span>
              </div>
              <p className="text-xs text-stone-600 mt-0.5">
                <span className="font-medium text-stone-800 truncate inline-block max-w-[240px] sm:max-w-xs align-bottom">
                  {fileName}
                </span>{' '}
                contains multiple songbooks. Choose which one to load:
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="w-8 h-8 rounded-full bg-[#EAE4D9] hover:bg-[#DFD7C8] text-stone-600 hover:text-stone-900 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            title="Cancel"
            aria-label="Cancel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Project List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 min-h-0">
          {projects.map((proj, idx) => {
            const isSelected = selectedSlug === proj.slug;
            return (
              <div
                key={proj.slug}
                onClick={() => {
                  if (!isSubmitting) setSelectedSlug(proj.slug);
                }}
                onDoubleClick={() => handleConfirm(proj.slug)}
                className={`group relative p-3.5 rounded-2xl border transition-all cursor-pointer select-none flex items-center justify-between gap-3 ${
                  isSubmitting ? 'pointer-events-none opacity-70' : ''
                } ${
                  isSelected
                    ? 'border-amber-500/80 bg-amber-100/45 shadow-2xs'
                    : 'border-stone-200/80 hover:border-stone-300 hover:bg-[#F4F0E8] bg-[#FAF8F5]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-amber-600 text-white'
                        : 'bg-[#EAE4D9] text-stone-600 group-hover:bg-[#DFD7C8]'
                    }`}
                  >
                    <Music className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-semibold text-stone-900 truncate">
                        {proj.name}
                      </span>
                      {idx === 0 && (
                        <span className="text-[11px] font-semibold text-amber-800 shrink-0">
                          · Primary
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-stone-500 mt-0.5">
                      <span className="font-mono text-[11px] text-stone-400">/{proj.slug}</span>
                      {proj.description && (
                        <>
                          <span>·</span>
                          <span className="truncate max-w-[180px] sm:max-w-xs">
                            {proj.description}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`text-xs font-medium tabular-nums ${
                      isSelected ? 'text-amber-950 font-semibold' : 'text-stone-500'
                    }`}
                  >
                    {proj.songCount} {proj.songCount === 1 ? 'song' : 'songs'}
                  </span>
                  <div
                    className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                      isSelected
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-stone-300 bg-[#FAF8F5]'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Option: Combine all projects */}
          {projects.length > 1 && (
            <div
              onClick={() => {
                if (!isSubmitting) setSelectedSlug('all');
              }}
              onDoubleClick={() => handleConfirm('all')}
              className={`group relative p-3.5 rounded-2xl border border-dashed transition-all cursor-pointer select-none flex items-center justify-between gap-3 mt-3 ${
                isSubmitting ? 'pointer-events-none opacity-70' : ''
              } ${
                isAllSelected
                  ? 'border-amber-500/80 bg-amber-100/45 shadow-2xs'
                  : 'border-stone-300 hover:border-stone-400 hover:bg-[#F4F0E8] bg-[#F4F0E8]/40'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    isAllSelected ? 'bg-amber-600 text-white' : 'bg-[#EAE4D9] text-stone-700'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold text-stone-900">
                      Combine All Projects
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-700">· Merged</span>
                  </div>
                  <p className="text-xs text-stone-600 mt-0.5">
                    Merge all {projects.length} songbooks into a single combined collection
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span
                  className={`text-xs font-medium tabular-nums ${
                    isAllSelected ? 'text-amber-950 font-semibold' : 'text-stone-500'
                  }`}
                >
                  {totalSongs} songs
                </span>
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                    isAllSelected
                      ? 'border-amber-600 bg-amber-600 text-white'
                      : 'border-stone-300 bg-[#FAF8F5]'
                  }`}
                >
                  {isAllSelected && <Check className="w-3 h-3 stroke-[3]" />}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-stone-200/80 bg-[#F4F0E8]/90 space-y-4">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-stone-700">
            <input
              type="checkbox"
              checked={importOnlyPublic}
              onChange={(e) => setImportOnlyPublic(e.target.checked)}
              className="w-4 h-4 rounded border-stone-300 accent-amber-600"
            />
            <span>Import only public songs</span>
          </label>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-stone-500 hidden sm:block">
              Tip: Double-click any item to import immediately
            </p>
            <div className="flex items-center justify-end gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onCancel}
                className="min-h-[42px] px-4 py-2 rounded-2xl text-xs font-semibold text-stone-800 bg-[#EAE4D9] hover:bg-[#DFD7C8] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleConfirm()}
                className="min-h-[42px] px-5 py-2 rounded-2xl text-xs font-semibold text-[#FAF8F5] bg-[#1C1917] hover:bg-stone-800 active:scale-98 transition-all flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-75 disabled:cursor-wait"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Loading songbook...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {isAllSelected
                        ? `Import All (${totalSongs} songs)`
                        : `Import "${currentSelectedProject?.name || 'Selected'}" (${currentSelectedProject?.songCount || 0} songs)`}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
