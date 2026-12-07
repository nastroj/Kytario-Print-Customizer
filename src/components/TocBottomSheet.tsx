import React, { memo, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronRight, Search, X } from 'lucide-react';
import { PrintSettings, Song } from '../types';
import { UnifiedBottomSheet } from './UnifiedBottomSheet';

export interface TocBottomSheetProps {
  songs: Song[];
  settings: PrintSettings;
  isOpen: boolean;
  onScrollTo: (id: string) => void;
  onClose: () => void;
}

export const TocBottomSheet = memo(function TocBottomSheet({
  songs,
  settings,
  isOpen,
  onScrollTo,
  onClose,
}: TocBottomSheetProps) {
  const [search, setSearch] = useState('');
  const [pageInput, setPageInput] = useState('1');
  const bodyRef = useRef<HTMLDivElement>(null);

  // Song pages are numbered starting from 1 (matching the page number printed on each song page)
  const totalPages = Math.max(1, songs.length);

  const handleGoToPage = () => {
    const p = parseInt(pageInput, 10);
    if (Number.isNaN(p) || songs.length === 0) return;

    const targetPage = Math.max(1, Math.min(songs.length, p));
    onScrollTo(`song-${targetPage - 1}`);
    onClose();
  };

  const indexedSongs = useMemo(() => {
    const q = search.toLowerCase().trim();
    const mapped = songs.map((song, idx) => ({
      song,
      originalIndex: idx + 1,
      title: song.title || song.name || `Song #${idx + 1}`,
      artist: song.artist || song.author || song.authorLabel || '',
    }));

    if (!q) return mapped;
    return mapped.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.artist.toLowerCase().includes(q) ||
        String(item.originalIndex) === q,
    );
  }, [songs, search]);

  const showTocJump = settings.showTableOfContents !== false && settings.showToc !== false && settings.showIndex !== false;

  const footerContent = (
    <div className="space-y-2 w-full">
      {/* Search Filter */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400 pointer-events-none" />
        <input
          type="text"
          placeholder="Search song, artist, or page number..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            if (bodyRef.current) {
              bodyRef.current.scrollTop = 0;
            }
          }}
          aria-label="Search songs in Table of Contents"
          className="w-full h-11 bg-[#FAF8F5] border border-stone-300/80 rounded-2xl pl-10 pr-9 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-transparent transition-shadow"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 flex items-center justify-center cursor-pointer transition-colors"
            aria-label="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Go to Page bar incorporating Jump to ToC button */}
      <div className="flex items-center gap-2 bg-[#FAF8F5] border border-stone-300/80 rounded-2xl px-3 py-2 w-full justify-between">
        <label
          htmlFor="toc-goto-page-input"
          className="text-xs font-medium text-stone-700 whitespace-nowrap"
        >
          Go to page <span className="text-stone-400 tabular-nums">(1–{totalPages})</span>
        </label>
        <div className="flex items-center gap-2">
          <input
            id="toc-goto-page-input"
            type="number"
            min={1}
            max={totalPages}
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleGoToPage();
              }
            }}
            className="w-14 h-9 bg-[#F0ECE4] border border-stone-300/70 rounded-xl px-2 text-center font-mono tabular-nums text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600"
            title={`Enter song page number (1 to ${totalPages})`}
          />
          <button
            type="button"
            onClick={handleGoToPage}
            disabled={songs.length === 0}
            className="h-9 px-3.5 rounded-xl bg-[#1C1917] hover:bg-stone-800 active:bg-stone-950 text-[#FAF8F5] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
          >
            Go
          </button>

          {showTocJump && (
            <button
              type="button"
              onClick={() => {
                onScrollTo('toc-page');
                onClose();
              }}
              className="h-9 px-3 rounded-xl bg-amber-100/90 hover:bg-amber-200/80 active:bg-amber-200 text-amber-950 border border-amber-300/60 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
              title="Jump to Table of Contents page"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-800 shrink-0" />
              <span>ToC</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <UnifiedBottomSheet
      id="song-nav-modal"
      titleId="toc-sheet-title"
      isOpen={isOpen}
      onClose={onClose}
      title="Table of Contents & Jump"
      subtitle={
        <span className="tabular-nums">
          {songs.length} {songs.length === 1 ? 'song' : 'songs'} · {totalPages}{' '}
          {totalPages === 1 ? 'page' : 'pages'}
        </span>
      }
      icon={<BookOpen className="w-4.5 h-4.5" />}
      footer={footerContent}
      bodyRef={bodyRef}
      bodyClassName="space-y-1"
      closeLabel="Close Table of Contents"
    >
      {songs.length === 0 ? (
        <div className="py-12 text-center text-stone-500 text-sm">
          No visible songs in this songbook.
        </div>
      ) : indexedSongs.length === 0 ? (
        <div className="py-12 text-center text-stone-500 text-sm">
          No songs found matching &ldquo;{search}&rdquo;
        </div>
      ) : (
        indexedSongs.map((item, idx) => (
          <button
            key={item.song.id !== undefined && item.song.id !== null ? `${item.song.id}-${idx}` : idx}
            type="button"
            onClick={() => {
              onScrollTo(`song-${item.originalIndex - 1}`);
              onClose();
            }}
            className="w-full min-h-[48px] px-3 py-2 rounded-2xl text-left text-stone-800 hover:bg-[#F0ECE4] active:bg-[#E7E0D4] transition-colors flex items-center justify-between gap-3 cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-8 h-8 rounded-xl bg-[#F0ECE4] group-hover:bg-amber-100/80 text-stone-600 group-hover:text-amber-900 font-mono tabular-nums text-xs font-semibold flex items-center justify-center shrink-0 transition-colors">
                {item.originalIndex}
              </span>
              <div className="min-w-0 flex-1">
                <span className="font-semibold text-sm text-stone-900 truncate block leading-snug">
                  {item.title}
                </span>
                {item.artist && (
                  <span className="text-xs text-stone-500 truncate block mt-0.5">
                    {item.artist}
                  </span>
                )}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-stone-300 group-hover:text-stone-600 shrink-0 transition-colors" />
          </button>
        ))
      )}
    </UnifiedBottomSheet>
  );
});
