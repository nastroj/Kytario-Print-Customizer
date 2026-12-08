import React, { useState, useEffect } from 'react';
import { Button, Spinner } from '@primer/react';
import {
  FileZipIcon,
  BookIcon,
  CheckIcon,
  StackIcon,
  ChevronRightIcon,
  XIcon,
} from '@primer/octicons-react';
import type { ExtractedProject } from '../utils/zipParser';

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
  const [selectedSlug, setSelectedSlug] = useState<string>(() => projects[0]?.slug || 'all');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [importOnlyPublic, setImportOnlyPublic] = useState(false);

  useEffect(() => {
    if (isOpen && projects.length > 0) {
      setIsSubmitting(false);
      setSelectedSlug(projects[0].slug);
    }
  }, [isOpen, projects]);

  const currentSelectedProject = projects.find((p) => p.slug === selectedSlug);
  const isAllSelected = selectedSlug === 'all';

  const handleConfirm = (slugToUse?: string | 'all') => {
    if (isSubmitting) return;
    const target = slugToUse || selectedSlug || projects[0]?.slug || 'all';
    setIsSubmitting(true);
    onSelectProject(target, importOnlyPublic);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="zip-project-modal-title"
      className="fixed inset-0 z-50 bg-[#1f2328]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:hidden animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[95vw] max-w-lg rounded-xl bg-white text-[#1f2328] border border-[#d0d7de] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#d0d7de] bg-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-[#ddf4ff] text-[#0969da] border border-[#54aeff]/40 flex items-center justify-center shrink-0 mt-0.5">
              <FileZipIcon size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span id="zip-project-modal-title" className="text-base font-semibold text-[#1f2328]">
                  Select Project to Import
                </span>
                <span className="text-xs font-normal text-[#656d76] tabular-nums">
                  · {projects.length} found
                </span>
              </div>
              <p className="text-xs font-normal text-[#656d76] mt-0.5">
                <span className="font-semibold text-[#1f2328] truncate inline-block max-w-[220px] sm:max-w-xs align-bottom">
                  {fileName}
                </span>{' '}
                contains multiple songbooks. Choose which one to load:
              </p>
            </div>
          </div>

          <Button
            variant="invisible"
            size="small"
            disabled={isSubmitting}
            leadingVisual={() => <XIcon size={16} />}
            aria-label="Cancel"
            onClick={onCancel}
          />
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 bg-[#f6f8fa] min-h-0">
          {projects.map((proj, idx) => {
            const isSelected = selectedSlug === proj.slug;
            return (
              <div
                key={proj.slug}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (!isSubmitting) setSelectedSlug(proj.slug);
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !isSubmitting) {
                    e.preventDefault();
                    setSelectedSlug(proj.slug);
                  }
                }}
                onDoubleClick={() => handleConfirm(proj.slug)}
                className={`group relative p-3.5 rounded-lg border transition-all cursor-pointer select-none flex items-center justify-between gap-3 ${
                  isSubmitting ? 'pointer-events-none opacity-70' : ''
                } ${
                  isSelected
                    ? 'border-[#0969da] bg-[#ddf4ff]/70 shadow-xs'
                    : 'border-[#d0d7de] hover:border-[#8c959f] bg-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[#0969da] text-white'
                        : 'bg-[#f6f8fa] text-[#656d76] border border-[#d0d7de]'
                    }`}
                  >
                    <BookIcon size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-semibold text-[#1f2328] truncate">
                        {proj.name}
                      </span>
                      {idx === 0 && (
                        <span className="text-[11px] font-semibold text-[#0969da] shrink-0">
                          · Primary
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[#656d76] mt-0.5">
                      <span className="font-mono text-[11px] text-[#656d76]">/{proj.slug}</span>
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
                      isSelected ? 'text-[#0969da] font-semibold' : 'text-[#656d76]'
                    }`}
                  >
                    {proj.songCount} {proj.songCount === 1 ? 'song' : 'songs'}
                  </span>
                  <div
                    className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                      isSelected
                        ? 'border-[#0969da] bg-[#0969da] text-white'
                        : 'border-[#d0d7de] bg-white'
                    }`}
                  >
                    {isSelected && <CheckIcon size={12} />}
                  </div>
                </div>
              </div>
            );
          })}

          {projects.length > 1 && (
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                if (!isSubmitting) setSelectedSlug('all');
              }}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isSubmitting) {
                  e.preventDefault();
                  setSelectedSlug('all');
                }
              }}
              onDoubleClick={() => handleConfirm('all')}
              className={`group relative p-3.5 rounded-lg border border-dashed transition-all cursor-pointer select-none flex items-center justify-between gap-3 mt-3 ${
                isSubmitting ? 'pointer-events-none opacity-70' : ''
              } ${
                isAllSelected
                  ? 'border-[#0969da] bg-[#ddf4ff]/70 shadow-xs'
                  : 'border-[#d0d7de] hover:border-[#0969da] bg-white'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                    isAllSelected
                      ? 'bg-[#0969da] text-white'
                      : 'bg-[#f6f8fa] text-[#656d76] border border-[#d0d7de]'
                  }`}
                >
                  <StackIcon size={18} />
                </div>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold text-[#1f2328]">
                      Combine All Projects
                    </span>
                    <span className="text-[11px] font-semibold text-[#1f883d]">· Merged</span>
                  </div>
                  <p className="text-xs text-[#656d76] mt-0.5">
                    Merge all {projects.length} songbooks into a single combined collection
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span
                  className={`text-xs font-medium tabular-nums ${
                    isAllSelected ? 'text-[#0969da] font-semibold' : 'text-[#656d76]'
                  }`}
                >
                  {totalSongs} songs
                </span>
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                    isAllSelected
                      ? 'border-[#0969da] bg-[#0969da] text-white'
                      : 'border-[#d0d7de] bg-white'
                  }`}
                >
                  {isAllSelected && <CheckIcon size={12} />}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-[#d0d7de] bg-white flex flex-col items-stretch gap-3">
          <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-[#1f2328]">
            <input
              type="checkbox"
              checked={importOnlyPublic}
              onChange={(e) => setImportOnlyPublic(e.target.checked)}
              className="rounded border-[#d0d7de] text-[#0969da] focus:ring-[#0969da]"
            />
            <span>Import only public songs</span>
          </label>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[#656d76] hidden sm:block">
              Tip: Double-click any item to import immediately
            </p>
            <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
              <Button
                variant="default"
                disabled={isSubmitting}
                onClick={onCancel}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={isSubmitting}
                onClick={() => handleConfirm()}
                trailingVisual={isSubmitting ? () => <Spinner size="small" /> : () => <ChevronRightIcon size={14} />}
              >
                {isSubmitting
                  ? 'Loading songbook...'
                  : isAllSelected
                    ? `Import All (${totalSongs} songs)`
                    : `Import "${currentSelectedProject?.name || 'Selected'}" (${currentSelectedProject?.songCount || 0} songs)`}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
