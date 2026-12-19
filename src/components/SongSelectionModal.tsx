import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Button, Flash, Select, TextInput } from '@primer/react';
import {
  FilterIcon,
  SearchIcon,
  XCircleFillIcon,
  CheckIcon,
  ReplyIcon,
  AlertIcon,
  EyeIcon,
  EyeClosedIcon,
} from '@primer/octicons-react';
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

export const SongSelectionModal = React.memo(function SongSelectionModal({
  isOpen,
  songs,
  selectedSongIds,
  onApply,
  onCancel,
}: SongSelectionModalProps) {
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

  const handleToggleFiltered = useCallback(() => {
    const filteredIds = filteredSongs.map((s) => s.id);
    const allSelected = filteredIds.every((id) => draftSelectedIds.has(id));

    setDraftSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        filteredIds.forEach((id) => next.delete(id));
      } else {
        filteredIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }, [filteredSongs, draftSelectedIds]);

  const handleApply = useCallback(() => {
    if (draftSelectedIds.size > 0) {
      onApply(draftSelectedIds);
    }
  }, [draftSelectedIds, onApply]);

  const handleDiscard = useCallback(() => {
    setDraftSelectedIds(new Set(selectedSongIds));
  }, [selectedSongIds]);

  const allFilteredSelected = useMemo(() => {
    if (filteredSongs.length === 0) return false;
    return filteredSongs.every((s) => draftSelectedIds.has(s.id));
  }, [filteredSongs, draftSelectedIds]);

  const hasChanges = useMemo(() => {
    if (draftSelectedIds.size !== selectedSongIds.size) return true;
    for (const id of draftSelectedIds) {
      if (!selectedSongIds.has(id)) return true;
    }
    return false;
  }, [draftSelectedIds, selectedSongIds]);

  const changedCount = useMemo(() => {
    let diff = 0;
    for (const id of draftSelectedIds) {
      if (!selectedSongIds.has(id)) diff++;
    }
    for (const id of selectedSongIds) {
      if (!draftSelectedIds.has(id)) diff++;
    }
    return diff;
  }, [draftSelectedIds, selectedSongIds]);

  const emptyWarningBanner =
    draftSelectedIds.size === 0 ? (
      <Flash
        variant="warning"
        className="!border-x-0 !border-t-0 !rounded-none px-4 sm:px-6 py-2.5 shrink-0 text-xs"
      >
        Songbook cannot be empty. Select at least one song to continue.
      </Flash>
    ) : null;

  const toolbarContent = (
    <div className="px-4 sm:px-6 py-3 bg-[#f6f8fa] border-b border-[#d0d7de] flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <TextInput
          leadingVisual={SearchIcon}
          trailingAction={
            searchTerm ? (
              <TextInput.Action
                icon={XCircleFillIcon}
                aria-label="Clear search"
                onClick={() => setSearchTerm('')}
              />
            ) : undefined
          }
          placeholder="Search songs or artists..."
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            if (containerRef.current) {
              containerRef.current.scrollTop = 0;
            }
          }}
          aria-label="Search visible songs"
          block
          className="[&_input]:text-base sm:[&_input]:text-sm"
        />

        <Select
          value={sortOption}
          onChange={(e) => setSortOption(e.target.value as SortOption)}
          aria-label="Sort songs by"
          className="w-28 sm:w-32 shrink-0"
        >
          <Select.Option value="original">Original</Select.Option>
          <Select.Option value="title">By Title</Select.Option>
          <Select.Option value="artist">By Artist</Select.Option>
        </Select>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {searchTerm ? (
          <Button
            variant="default"
            size="medium"
            onClick={handleToggleFiltered}
            leadingVisual={allFilteredSelected ? EyeClosedIcon : EyeIcon}
            className="flex-1 sm:flex-initial"
          >
            {allFilteredSelected ? 'Hide Filtered' : 'Show Filtered'}
          </Button>
        ) : (
          <>
            <Button
              variant="default"
              size="medium"
              onClick={handleSelectAll}
              leadingVisual={CheckIcon}
              title="Include all songs"
              className="flex-1 sm:flex-initial"
            >
              All
            </Button>
            <Button
              variant="default"
              size="medium"
              onClick={handleDeselectAll}
              leadingVisual={XCircleFillIcon}
              title="Hide all songs"
              className="flex-1 sm:flex-initial"
            >
              None
            </Button>
          </>
        )}
      </div>
    </div>
  );

  const pendingFooter = hasChanges ? (
    <div
      role="status"
      aria-live="polite"
      className="w-full rounded-md bg-[#fff8c5] border border-[#d4a72c] px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertIcon className="text-[#9a6700] shrink-0" />
        <div className="min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-5">
          <span className="text-xs sm:text-sm font-semibold text-[#1f2328] tabular-nums">
            {changedCount} {changedCount === 1 ? 'change' : 'changes'} pending
          </span>
          <span className="text-xs font-medium text-[#656d76] tabular-nums">
            · {draftSelectedIds.size} of {songs.length} selected
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
        <Button
          size="medium"
          variant="default"
          leadingVisual={ReplyIcon}
          onClick={handleDiscard}
          className="w-full sm:w-auto"
        >
          Discard
        </Button>
        <Button
          id="songs-apply-btn-bottom-sheet"
          size="medium"
          variant="primary"
          leadingVisual={CheckIcon}
          onClick={handleApply}
          disabled={draftSelectedIds.size === 0}
          className="w-full sm:w-auto"
        >
          Apply Selection
        </Button>
      </div>
    </div>
  ) : undefined;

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
          <span className="font-medium text-[#1f2328]">{draftSelectedIds.size} included</span>
          {hasChanges ? ' · Unsaved changes' : ''}
        </span>
      }
      icon={<FilterIcon size={24} />}
      banner={emptyWarningBanner}
      toolbar={toolbarContent}
      footer={pendingFooter}
      bodyRef={containerRef}
      bodyClassName="space-y-1.5 select-none"
      fillHeightOnMobile
      closeLabel="Close Song Visibility"
    >
      {filteredSongs.length === 0 ? (
        <div className="text-center py-14 text-[#656d76] text-sm">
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
              className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#54aeff] bg-[#ddf4ff]/50 hover:bg-[#ddf4ff]'
                  : 'border-[#d0d7de] bg-white hover:bg-[#f6f8fa]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span
                  className={`w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0 ${
                    isSelected
                      ? 'bg-[#0969da] border-[#0969da] text-white'
                      : 'border-[#d0d7de] bg-white text-transparent'
                  }`}
                >
                  <CheckIcon size={12} />
                </span>
                <span className="text-xs font-mono tabular-nums text-[#656d76] shrink-0 w-7">
                  #{song.originalIndex}
                </span>
                <div className="min-w-0 flex-1">
                  <span
                    className={`font-semibold text-sm truncate block ${
                      isSelected ? 'text-[#1f2328]' : 'text-[#656d76]'
                    }`}
                  >
                    {song.title}
                  </span>
                  {song.artist && (
                    <span className="text-xs text-[#656d76] truncate block mt-0.5">
                      {song.artist}
                    </span>
                  )}
                </div>
              </div>
              <span
                className={`text-xs font-medium shrink-0 ml-3 ${
                  isSelected ? 'text-[#0969da]' : 'text-[#656d76]'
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
});
