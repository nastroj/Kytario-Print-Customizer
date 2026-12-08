import React, { useState, useEffect } from 'react';
import { Button, Spinner } from '@primer/react';
import {
  FileDirectoryIcon,
  BookIcon,
  CheckIcon,
  ChevronRightIcon,
  XIcon,
} from '@primer/octicons-react';
import type { ProjectSongbookChoice } from '../utils/api';

interface ProjectSongbookSelectModalProps {
  isOpen: boolean;
  projectTitle: string;
  projectSlug: string;
  songbooks: ProjectSongbookChoice[];
  onSelectSongbook: (songbook: ProjectSongbookChoice) => void;
  onCancel: () => void;
}

export const ProjectSongbookSelectModal: React.FC<ProjectSongbookSelectModalProps> = ({
  isOpen,
  projectTitle,
  projectSlug,
  songbooks,
  onSelectSongbook,
  onCancel,
}) => {
  const [selectedToken, setSelectedToken] = useState<string>(() => songbooks[0]?.token || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && songbooks.length > 0) {
      setIsSubmitting(false);
      setSelectedToken(songbooks[0].token);
    }
  }, [isOpen, songbooks]);

  const selectedSongbook =
    songbooks.find((sb) => sb.token === selectedToken) || songbooks[0] || null;

  const handleConfirm = (songbookToLoad?: ProjectSongbookChoice) => {
    if (isSubmitting) return;
    const target = songbookToLoad || selectedSongbook;
    if (!target) return;
    setIsSubmitting(true);
    onSelectSongbook(target);
  };

  const displayProjectLabel =
    projectTitle && projectTitle !== projectSlug ? projectTitle : `projects/${projectSlug}`;

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-songbook-modal-title"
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
              <FileDirectoryIcon size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span id="project-songbook-modal-title" className="text-base font-semibold text-[#1f2328]">
                  Choose Songbook to Import
                </span>
                <span className="text-xs font-normal text-[#656d76] tabular-nums">
                  · {songbooks.length} found
                </span>
              </div>
              <p className="text-xs font-normal text-[#656d76] mt-0.5">
                Project{' '}
                <span className="font-semibold text-[#1f2328] truncate inline-block max-w-[220px] sm:max-w-xs align-bottom">
                  {displayProjectLabel}
                </span>{' '}
                contains multiple songbooks. Select which one to load:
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
          {songbooks.map((sb) => {
            const isSelected = selectedToken === sb.token;
            const displayUrl = (sb.url || `https://kytario.com/${sb.token}`)
              .replace(/^https?:\/\//i, '')
              .replace(/^www\./i, '');

            return (
              <div
                key={sb.token}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (!isSubmitting) setSelectedToken(sb.token);
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !isSubmitting) {
                    e.preventDefault();
                    setSelectedToken(sb.token);
                  }
                }}
                onDoubleClick={() => handleConfirm(sb)}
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
                    <div className="text-sm font-semibold text-[#1f2328] truncate">
                      {sb.name || sb.token}
                    </div>
                    <div className="text-xs font-mono text-[11px] text-[#656d76] truncate mt-0.5">
                      {displayUrl}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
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
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-[#d0d7de] bg-white flex items-center justify-between gap-3">
          <p className="text-xs text-[#656d76] hidden sm:block">
            Tip: Double-click any item to import immediately
          </p>
          <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
            <Button variant="default" disabled={isSubmitting} onClick={onCancel}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={isSubmitting || !selectedSongbook}
              onClick={() => handleConfirm()}
              trailingVisual={isSubmitting ? () => <Spinner size="small" /> : () => <ChevronRightIcon size={14} />}
            >
              {isSubmitting
                ? 'Loading songbook...'
                : `Import "${selectedSongbook?.name || selectedSongbook?.token}"`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
