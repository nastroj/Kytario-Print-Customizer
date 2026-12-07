import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Check,
  X,
  ListFilter,
  Search,
  Eye,
  EyeOff,
  CheckCheck,
  XCircle,
  AlertCircle,
  ArrowDownWideNarrow,
} from 'lucide-react';
import { Song } from '../types';
import { UnifiedBottomSheet } from './UnifiedBottomSheet';

interface SongSelectionModalProps {
  isOpen: boolean;
  songs: Song[];
  selectedSongIds: Set<string | number>;
  onApply: (selectedSongIds: Set<string | number>) => void;
  onCancel: () => void;
}

type SortOption = 'title' | 'artist' | 'original';

export const SongSelectionModal: React.FC<SongSelectionModalProps> = ({
  isOpen,
  songs,
  selectedSongIds,
  onApply,
  onCancel,
}) => {
  const [draftSelectedIds, setDraftSelectedIds] = useState<Set<string | number>>(
    () => new Set(selectedSongIds),
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<SortOption>('original');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setDraftSelectedIds(new Set(selectedSongIds));
      setSearchTerm('');
      setSortOption('original');
      if (containerRef.current) {
        containerRef.current.scrollTop = 0;
      }
    }
  }, [isOpen, selectedSongIds]);

  const lightSongs = useMemo(() => {
    return (songs || []).map((s, idx) => {
      const id = s.id !== undefined && s.id !== null ? s.id : idx + 1;
      return {
        id,
        title: s.title || s.name || `Song ${idx + 1}`,
        artist: s.artist || s.author || '',
        originalIndex: idx + 1,
      };
    });
  }, [songs]);

  const filteredSongs = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    let result = lightSongs;
    if (term) {
      result = result.filter(
        (s) =>
          s.title.toLowerCase().includes(term) ||
          s.artist.toLowerCase().includes(term) ||
          String(s.originalIndex) === term,
      );
    }

    return [...result].sort((a, b) => {
      if (sortOption === 'title') return a.title.localeCompare(b.title);
      if (sortOption === 'artist') return a.artist.localeCompare(b.artist);
      return a.originalIndex - b.originalIndex;
    });
  }, [lightSongs, searchTerm, sortOption]);

  const handleToggleSong = useCallback((id: string | number) => {
    setDraftSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSelectAll = useCallback(() => {
    setDraftSelectedIds(new Set(lightSongs.map((s) => s.id)));
  }, [lightSongs]);

  const handleDeselectAll = useCallback(() => {
    setDraftSelectedIds(new Set());
  }, []);

  const allFilteredSelected =
    filteredSongs.length > 0 && filteredSongs.every((s) => draftSelectedIds.has(s.id));

  const handleToggleFiltered = useCallback(() => {
    setDraftSelectedIds((prev) => {
      const next = new Set(prev);
      const shouldSelect = !allFilteredSelected;
      filteredSongs.forEach((s) => {
        if (shouldSelect) next.add(s.id);
        else next.delete(s.id);
      });
      return next;
    });
  }, [allFilteredSelected, filteredSongs]);

  const handleApply = useCallback(() => {
    if (draftSelectedIds.size === 0) return;
    onApply(draftSelectedIds);
  }, [onApply, draftSelectedIds]);

  const hasChanges = useMemo(() => {
    if (draftSelectedIds.size !== selectedSongIds.size) return true;
    for (const id of draftSelectedIds) {
      if (!selectedSongIds.has(id)) return true;
    }
    return false;
  }, [draftSelectedIds, selectedSongIds]);

  const emptyWarningBanner =
    draftSelectedIds.size === 0 ? (
      <div className="bg-red-50/90 border-b border-red-200/80 px-4 sm:px-6 py-2.5 flex items-center gap-2 text-red-800 text-xs font-medium shrink-0">
        <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
        <span>Songbook cannot be empty. Select at least one song to continue.</span>
      </div>
    ) : null;

  const toolbarContent = (
    <div className="px-4 sm:px-6 py-3 bg-[#F4F0E8]/75 border-b border-stone-200/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search songs or artists..."
            className="w-full h-10 bg-[#FAF8F5] border border-stone-300/80 rounded-2xl pl-10 pr-9 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-transparent transition-shadow"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              if (containerRef.current) {
                containerRef.current.scrollTop = 0;
              }
            }}
            aria-label="Search visible songs"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="relative w-28 sm:w-32 shrink-0">
          <select
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value as SortOption)}
            aria-label="Sort songs by"
            className="w-full h-10 bg-[#FAF8F5] border border-stone-300/80 rounded-2xl pl-8 pr-2.5 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-600 transition-shadow cursor-pointer appearance-none"
          >
            <option value="original">Original</option>
            <option value="title">By Title</option>
            <option value="artist">By Artist</option>
          </select>
          <ArrowDownWideNarrow className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-stone-500 pointer-events-none" />
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {searchTerm ? (
          <button
            type="button"
            onClick={handleToggleFiltered}
            className="flex-1 sm:flex-initial h-10 flex items-center justify-center gap-1.5 text-xs font-semibold px-3.5 rounded-2xl bg-[#EAE4D9] hover:bg-[#DFD7C8] active:bg-[#D5CCB9] transition-colors text-stone-800 cursor-pointer"
          >
            {allFilteredSelected ? (
              <>
                <EyeOff className="w-3.5 h-3.5 text-stone-600" />
                <span>Hide Filtered</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 text-stone-600" />
                <span>Show Filtered</span>
              </>
            )}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleSelectAll}
              className="flex-1 sm:flex-initial h-10 flex items-center justify-center gap-1.5 text-xs font-semibold px-3.5 rounded-2xl bg-[#EAE4D9] hover:bg-[#DFD7C8] active:bg-[#D5CCB9] transition-colors text-stone-800 cursor-pointer"
              title="Include all songs"
            >
              <CheckCheck className="w-3.5 h-3.5 text-stone-600" />
              <span>All</span>
            </button>
            <button
              type="button"
              onClick={handleDeselectAll}
              className="flex-1 sm:flex-initial h-10 flex items-center justify-center gap-1.5 text-xs font-semibold px-3.5 rounded-2xl bg-[#EAE4D9] hover:bg-[#DFD7C8] active:bg-[#D5CCB9] transition-colors text-stone-800 cursor-pointer"
              title="Hide all songs"
            >
              <XCircle className="w-3.5 h-3.5 text-stone-600" />
              <span>None</span>
            </button>
          </>
        )}
      </div>
    </div>
  );

  const footerContent = (
    <div className="flex items-center justify-between gap-2.5 w-full">
      <div className="text-xs text-stone-600 min-w-0 truncate tabular-nums">
        <span
          className={`font-semibold ${draftSelectedIds.size === 0 ? 'text-red-700' : 'text-stone-900'}`}
        >
          {draftSelectedIds.size}
        </span>{' '}
        of {songs.length} selected
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onCancel}
          className="hidden md:inline-flex items-center justify-center px-4 min-h-[44px] text-xs font-semibold text-stone-700 bg-[#EAE4D9] hover:bg-[#DFD7C8] rounded-2xl transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleApply}
          disabled={draftSelectedIds.size === 0}
          className={`px-4 sm:px-5 min-h-[44px] text-xs sm:text-sm font-semibold rounded-2xl transition-colors flex items-center justify-center gap-1.5 shrink-0 ${
            draftSelectedIds.size === 0
              ? 'bg-stone-300 text-stone-500 cursor-not-allowed'
              : 'bg-[#1C1917] hover:bg-stone-800 active:bg-stone-950 text-[#FAF8F5] cursor-pointer shadow-xs'
          }`}
        >
          <Check className="w-4 h-4 stroke-[2.5]" />
          <span>Apply Selection</span>
        </button>
      </div>
    </div>
  );

  return (
    <UnifiedBottomSheet
      id="song-selection-sheet"
      titleId="song-manager-title"
      isOpen={isOpen}
      onClose={onCancel}
      title="Manage Song Visibility"
      subtitle={
        <span className="tabular-nums">
          Showing {filteredSongs.length} of {songs.length} ·{' '}
          <span className="font-medium text-stone-700">{draftSelectedIds.size} included</span>
          {hasChanges ? ' · Unsaved changes' : ''}
        </span>
      }
      icon={<ListFilter className="w-4.5 h-4.5" />}
      banner={emptyWarningBanner}
      toolbar={toolbarContent}
      footer={footerContent}
      bodyRef={containerRef}
      bodyClassName="space-y-1.5 select-none"
      closeLabel="Close Song Visibility"
    >
      {filteredSongs.length === 0 ? (
        <div className="text-center py-14 text-stone-500 text-sm">
          No songs found matching &ldquo;{searchTerm}&rdquo;
        </div>
      ) : (
        filteredSongs.map((song, idx) => {
          const isSelected = draftSelectedIds.has(song.id);
          return (
            <button
              key={`${song.id}-${idx}`}
              type="button"
              onClick={() => handleToggleSong(song.id)}
              aria-pressed={isSelected}
              className={`w-full min-h-[50px] flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'border-amber-400/70 bg-amber-50/75 hover:bg-amber-100/60'
                  : 'border-stone-200/80 bg-[#F4F0E8]/60 hover:bg-[#EFEAE0] opacity-75 hover:opacity-100'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span
                  className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
                    isSelected
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'border-stone-300 bg-[#FAF8F5]'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
                <span className="text-xs font-mono tabular-nums text-stone-400 shrink-0 w-7">
                  #{song.originalIndex}
                </span>
                <div className="min-w-0 flex-1">
                  <span
                    className={`font-semibold text-sm truncate block ${
                      isSelected ? 'text-stone-900' : 'text-stone-600'
                    }`}
                  >
                    {song.title}
                  </span>
                  {song.artist && (
                    <span className="text-xs text-stone-500 truncate block mt-0.5">
                      {song.artist}
                    </span>
                  )}
                </div>
              </div>
              <span
                className={`text-xs font-medium shrink-0 ml-3 ${
                  isSelected ? 'text-amber-800' : 'text-stone-400'
                }`}
              >
                {isSelected ? 'Included' : 'Hidden'}
              </span>
            </button>
          );
        })
      )}
    </UnifiedBottomSheet>
  );
};
