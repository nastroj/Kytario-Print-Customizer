import React from 'react';
import {
  CachedPdfSnapshot,
  getThumbnailSheetGeometry,
} from '../utils/pdfProgressTypes';

interface PdfCacheThumbnailProps {
  snapshot: CachedPdfSnapshot;
  isOutdated?: boolean;
}

export const PdfCacheThumbnail: React.FC<PdfCacheThumbnailProps> = ({
  snapshot,
  isOutdated = false,
}) => {
  const { aspectRatio, cols, rows, sheetLabel } = getThumbnailSheetGeometry(snapshot);

  // Fit miniature sheet cleanly inside a 64x76 bounding box while preserving real aspect ratio
  const maxW = 64;
  const maxH = 74;
  let widthPx = maxW;
  let heightPx = Math.round(maxW / aspectRatio);
  if (heightPx > maxH) {
    heightPx = maxH;
    widthPx = Math.max(36, Math.round(maxH * aspectRatio));
  }

  const totalCells = cols * rows;
  const hasMarks = snapshot.showCropMarks || snapshot.showRegistrationMarks;
  const isBooklet = snapshot.pagesPerSheet === 2 && snapshot.impositionMode === 'booklet';
  const showImageCover = Boolean(snapshot.showFrontCover && snapshot.frontCoverImageDataUrl);

  return (
    <div
      data-testid="cached-pdf-thumbnail"
      className="shrink-0 flex flex-col items-center gap-1 select-none"
      aria-label={`Cached PDF thumbnail: ${snapshot.pageFormat} ${snapshot.orientation}, ${sheetLabel}, ${snapshot.pdfResolution} resolution`}
    >
      <div
        className={`relative rounded-[4px] bg-white border shadow-xs overflow-hidden flex items-center justify-center transition-opacity ${
          isOutdated ? 'border-amber-400/70 opacity-85' : 'border-zinc-300'
        }`}
        style={{ width: `${widthPx}px`, height: `${heightPx}px` }}
      >
        {/* Corner crop marks when enabled */}
        {hasMarks && (
          <div className="pointer-events-none absolute inset-[2px] z-20" aria-hidden="true">
            <span className="absolute top-0 left-0 w-1.5 h-1.5 border-t border-l border-zinc-500/70" />
            <span className="absolute top-0 right-0 w-1.5 h-1.5 border-t border-r border-zinc-500/70" />
            <span className="absolute bottom-0 left-0 w-1.5 h-1.5 border-b border-l border-zinc-500/70" />
            <span className="absolute bottom-0 right-0 w-1.5 h-1.5 border-b border-r border-zinc-500/70" />
          </div>
        )}

        {/* Single-page or N-up grid cells */}
        <div
          className={`w-full h-full grid ${hasMarks ? 'p-[4px]' : 'p-[3px]'} gap-[2px]`}
          style={{
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: totalCells }).map((_, idx) => {
            const isPrimaryCell = idx === 0;
            return (
              <div
                key={idx}
                className={`relative rounded-[2px] overflow-hidden flex flex-col justify-between bg-zinc-50/70 ${
                  totalCells > 1 ? 'border border-zinc-200/80' : ''
                }`}
              >
                {isPrimaryCell && showImageCover ? (
                  <img
                    src={snapshot.frontCoverImageDataUrl}
                    alt={snapshot.bookTitle || 'Cover thumbnail'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : isPrimaryCell && snapshot.showFrontCover ? (
                  <div className="w-full h-full flex flex-col items-center justify-center px-1 py-1 gap-1 bg-white">
                    <div
                      className="w-4/5 h-[3px] rounded-full"
                      style={{ backgroundColor: snapshot.titleColor }}
                    />
                    <div
                      className="w-3/5 h-[1.5px] rounded-full opacity-70"
                      style={{ backgroundColor: snapshot.artistColor }}
                    />
                    <div
                      className="w-3 h-3 mt-0.5 rounded-[1.5px] border opacity-75"
                      style={{ borderColor: snapshot.chordsColor }}
                    />
                    <div
                      className="w-2/5 h-[1.5px] rounded-full opacity-50"
                      style={{ backgroundColor: snapshot.lyricsColor }}
                    />
                  </div>
                ) : (
                  <div className="w-full h-full flex flex-col justify-start p-1 gap-[2px] bg-white">
                    <div
                      className="w-3/4 h-[2px] rounded-full"
                      style={{ backgroundColor: snapshot.titleColor }}
                    />
                    {snapshot.showChords && (
                      <div
                        className="w-1/2 h-[1.5px] rounded-full opacity-80"
                        style={{ backgroundColor: snapshot.chordsColor }}
                      />
                    )}
                    <div
                      className="w-full h-[1.5px] rounded-full opacity-60"
                      style={{ backgroundColor: snapshot.lyricsColor }}
                    />
                    <div
                      className="w-5/6 h-[1.5px] rounded-full opacity-60"
                      style={{ backgroundColor: snapshot.lyricsColor }}
                    />
                    {snapshot.showChords && (
                      <div
                        className="w-2/5 h-[1.5px] rounded-full opacity-80 mt-[1px]"
                        style={{ backgroundColor: snapshot.chordsColor }}
                      />
                    )}
                    <div
                      className="w-4/5 h-[1.5px] rounded-full opacity-60"
                      style={{ backgroundColor: snapshot.lyricsColor }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Center fold indicator for 2-up saddle-stitch booklet */}
        {isBooklet && (
          <div
            className="pointer-events-none absolute inset-y-1 left-1/2 -translate-x-1/2 border-l border-dashed border-zinc-400/80 z-20"
            aria-hidden="true"
          />
        )}

        {/* Format tag in bottom corner */}
        <span className="pointer-events-none absolute bottom-0.5 right-0.5 z-20 bg-zinc-900/80 text-white text-[8px] font-mono leading-none px-1 py-0.5 rounded-[2px]">
          {snapshot.pageFormat}
        </span>
      </div>

      <span className="text-[10px] font-mono tabular-nums text-zinc-500 leading-none">
        {snapshot.pdfResolution === 'low' ? 'Compact' : 'High'} · {sheetLabel}
      </span>
    </div>
  );
};
