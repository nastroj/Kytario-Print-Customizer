/**
 * Shared Table of Contents column-balancing helpers used by both the
 * on-screen preview (`SongbookPreview.tsx`) and the PDF worker (`pdfWorker.ts`).
 */

export function balanceColumns<T extends { groupLetter?: string }>(items: T[], numCols: number): T[][] {
  if (numCols <= 1 || items.length <= 1) {
    return [items];
  }

  const total = items.length;
  const base = Math.floor(total / numCols);
  const remainder = total % numCols;

  // Initial balanced target counts across columns
  const counts = Array.from({ length: numCols }, (_, c) => base + (c < remainder ? 1 : 0));

  // If a column ends with a group header (an orphan header where subsequent items in that group
  // are in the next column), move that single item to start the next column, avoiding
  // stranded/clipped group headers at column bottoms.
  for (let c = 0; c < numCols - 1; c++) {
    if (counts[c] > 1) {
      let colStartIndex = 0;
      for (let i = 0; i < c; i++) {
        colStartIndex += counts[i];
      }
      const lastItemIndex = colStartIndex + counts[c] - 1;
      const lastItem = items[lastItemIndex];

      if (lastItem && lastItem.groupLetter && lastItemIndex + 1 < items.length) {
        counts[c]--;
        counts[c + 1]++;
      }
    }
  }

  // Slice items into balanced columns
  const columns: T[][] = [];
  let offset = 0;
  for (let c = 0; c < numCols; c++) {
    const colCount = counts[c];
    columns.push(items.slice(offset, offset + colCount));
    offset += colCount;
  }

  return columns;
}

export function getColumnHeight<T extends { groupLetter?: string }>(
  colItems: T[],
  showDividers: boolean,
  singleItemHeight: number,
  dividerTotalHeight: number,
): number {
  let h = 0;
  for (let i = 0; i < colItems.length; i++) {
    const item = colItems[i];
    if (showDividers && item.groupLetter && i > 0) {
      h += dividerTotalHeight;
    }
    h += singleItemHeight;
  }
  return h;
}

/** Measures balanced columns within an item range without allocating slices. */
export function getBalancedColumnsHeight<T extends { groupLetter?: string }>(
  items: T[],
  start: number,
  count: number,
  numCols: number,
  showDividers: boolean,
  singleItemHeight: number,
  dividerTotalHeight: number,
): number {
  if (count <= 0) return 0;
  if (numCols <= 1 || count === 1) {
    let height = 0;
    for (let i = 0; i < count; i++) {
      if (showDividers && i > 0 && items[start + i].groupLetter) height += dividerTotalHeight;
      height += singleItemHeight;
    }
    return height;
  }

  const base = Math.floor(count / numCols);
  const remainder = count % numCols;
  const counts = Array.from({ length: numCols }, (_, col) => base + (col < remainder ? 1 : 0));
  let colStart = 0;
  for (let col = 0; col < numCols - 1; col++) {
    const lastIndex = start + colStart + counts[col] - 1;
    if (counts[col] > 1 && lastIndex + 1 < start + count && items[lastIndex].groupLetter) {
      counts[col]--;
      counts[col + 1]++;
    }
    colStart += counts[col];
  }

  let maxHeight = 0;
  let offset = start;
  for (const colCount of counts) {
    let height = 0;
    for (let i = 0; i < colCount; i++) {
      const item = items[offset + i];
      if (showDividers && item.groupLetter && i > 0) height += dividerTotalHeight;
      height += singleItemHeight;
    }
    maxHeight = Math.max(maxHeight, height);
    offset += colCount;
  }
  return maxHeight;
}
