import { memo, useMemo, useRef, useState } from 'react';
import { Button, IconButton, TextInput } from '@primer/react';
import {
  BookIcon,
  ChevronRightIcon,
  SearchIcon,
  XCircleFillIcon,
} from '@primer/octicons-react';
import { PrintSettings, Song } from '../types';
import { UnifiedBottomSheet } from './UnifiedBottomSheet';

export interface TocBottomSheetProps {
  songs: Song[];
  settings: PrintSettings;
  isOpen: boolean;
  isReadingMode?: boolean;
  onScrollTo: (id: string) => void;
  onClose: () => void;
}

export const TocBottomSheet = memo(function TocBottomSheet({
  songs,
  settings,
  isOpen,
  isReadingMode = false,
  onScrollTo,
  onClose,
}: TocBottomSheetProps) {
  const [search, setSearch] = useState('');
  const [pageInput, setPageInput] = useState('1');
  const bodyRef = useRef<HTMLDivElement>(null);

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

  const showTocJump =
    !isReadingMode &&
    settings.showTableOfContents !== false &&
    settings.showToc !== false &&
    settings.showIndex !== false;

  const toolbarContent = (
    <div className="px-4 sm:px-6 py-2.5 bg-white border-b border-[#d0d7de] shrink-0">
      <TextInput
        leadingVisual={SearchIcon}
        trailingAction={
          search ? (
            <TextInput.Action
              icon={XCircleFillIcon}
              aria-label="Clear search"
              onClick={() => setSearch('')}
            />
          ) : undefined
        }
        placeholder={
          isReadingMode
            ? 'Search song, artist, or song number...'
            : 'Search song, artist, or page number...'
        }
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          if (bodyRef.current) {
            bodyRef.current.scrollTop = 0;
          }
        }}
        aria-label="Search songs in Table of Contents"
        block
        className="[&_input]:text-base sm:[&_input]:text-sm"
      />
    </div>
  );

  const footerContent = (
    <div className="flex items-center gap-2 bg-[#f6f8fa] border border-[#d0d7de] rounded-md px-3 py-1.5 w-full justify-between">
      <label
        htmlFor="toc-goto-page-input"
        className="text-xs font-medium text-[#1f2328] whitespace-nowrap"
      >
        {isReadingMode ? 'Go to song' : 'Go to page'}{' '}
        <span className="text-[#656d76] tabular-nums">(1–{totalPages})</span>
      </label>
      <div className="flex items-center gap-1.5">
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
          className="w-16 px-2 py-1 text-xs border border-[#d0d7de] rounded-md font-mono tabular-nums bg-white text-[#1f2328] focus:border-[#0969da] focus:outline-none"
          title={`Enter ${isReadingMode ? 'song' : 'song page'} number (1 to ${totalPages})`}
        />
        <Button
          variant="primary"
          size="small"
          onClick={handleGoToPage}
          disabled={songs.length === 0}
        >
          Go
        </Button>

        {showTocJump && (
          <Button
            variant="default"
            size="small"
            leadingVisual={BookIcon}
            onClick={() => {
              onScrollTo('toc-page');
              onClose();
            }}
            title="Jump to Table of Contents page"
          >
            ToC
          </Button>
        )}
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
          {songs.length} {songs.length === 1 ? 'song' : 'songs'} ·{' '}
          {isReadingMode
            ? 'Reading mode'
            : `${totalPages} ${totalPages === 1 ? 'page' : 'pages'}`}
        </span>
      }
      icon={<BookIcon size={24} />}
      toolbar={toolbarContent}
      footer={footerContent}
      bodyRef={bodyRef}
      bodyClassName="space-y-1"
      fillHeightOnMobile
      closeLabel="Close Table of Contents"
    >
      {songs.length === 0 ? (
        <div className="py-12 text-center text-[#656d76] text-sm">
          No visible songs in this songbook.
        </div>
      ) : indexedSongs.length === 0 ? (
        <div className="py-12 text-center text-[#656d76] text-sm">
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
            className="w-full min-h-[44px] px-3 py-2 rounded-md text-left text-[#1f2328] bg-white border border-[#d0d7de]/50 hover:border-[#d0d7de] hover:bg-[#f6f8fa] active:bg-[#eaeef2] transition-colors flex items-center justify-between gap-3 cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-8 h-8 rounded-md bg-[#f6f8fa] border border-[#d0d7de] group-hover:bg-[#ddf4ff] group-hover:border-[#54aeff]/40 text-[#656d76] group-hover:text-[#0969da] font-mono tabular-nums text-xs font-semibold flex items-center justify-center shrink-0 transition-colors">
                {item.originalIndex}
              </span>
              <div className="min-w-0 flex-1">
                <span className="font-semibold text-sm text-[#1f2328] truncate block leading-snug">
                  {item.title}
                </span>
                {item.artist && (
                  <span className="text-xs text-[#656d76] truncate block mt-0.5">
                    {item.artist}
                  </span>
                )}
              </div>
            </div>
            <ChevronRightIcon className="text-[#8c959f] group-hover:text-[#0969da] shrink-0 transition-colors" />
          </button>
        ))
      )}
    </UnifiedBottomSheet>
  );
});
