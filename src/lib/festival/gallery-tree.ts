export interface TreeFrameSlot<T> {
  item: T;
  rowIndex: number;
  isApex: boolean;
  rotationDeg: number;
  globalIndex: number;
}

export interface GalleryTreeLayout<T> {
  treeRows: Array<Array<TreeFrameSlot<T>>>;
  overflowItems: Array<TreeFrameSlot<T>>;
}

const PYRAMID_CAPACITIES = [1, 2, 3, 4, 5] as const;

const ROTATION_PATTERN = [-4, 4, -5, 3, -3, 5, -2, 4, -4, 3, -5, 2, -3, 4, -2] as const;

/**
 * Arranges real approved public photographs into a Christmas tree pyramid silhouette
 * (up to 1 + 2 + 3 + 4 + 5 = 15 frames) without duplicating any photo, and places any
 * remaining photographs in an overflow Polaroid strip beneath the greeting.
 */
export function buildChristmasTreeLayout<T>(
  items: readonly T[]
): GalleryTreeLayout<T> {
  if (items.length === 0) {
    return { treeRows: [], overflowItems: [] };
  }

  const maxTreeItems = PYRAMID_CAPACITIES.reduce((acc, n) => acc + n, 0);
  const treeSlice = items.slice(0, maxTreeItems);
  const overflowSlice = items.slice(maxTreeItems);

  const treeRows: Array<Array<TreeFrameSlot<T>>> = [];
  let cursor = 0;

  for (let rowIdx = 0; rowIdx < PYRAMID_CAPACITIES.length; rowIdx += 1) {
    if (cursor >= treeSlice.length) {
      break;
    }

    const rowCap = PYRAMID_CAPACITIES[rowIdx]!;
    const remaining = treeSlice.length - cursor;

    // For very small galleries (e.g. 2 or 3 photos), avoid a broken trailing sparse wide base:
    // wait until earlier rows are filled cleanly. For 1 photo -> [1]; 2 -> [1],[1]; 3 -> [1],[2].
    const takeCount = Math.min(rowCap, remaining);
    const rowSlots: Array<TreeFrameSlot<T>> = [];

    for (let colIdx = 0; colIdx < takeCount; colIdx += 1) {
      const globalIndex = cursor + colIdx;
      const rotationDeg =
        globalIndex === 0
          ? -1.5
          : ROTATION_PATTERN[globalIndex % ROTATION_PATTERN.length] ?? 0;

      rowSlots.push({
        item: treeSlice[globalIndex]!,
        rowIndex: rowIdx,
        isApex: globalIndex === 0,
        rotationDeg,
        globalIndex,
      });
    }

    treeRows.push(rowSlots);
    cursor += takeCount;
  }

  const overflowItems: Array<TreeFrameSlot<T>> = overflowSlice.map(
    (item, idx) => {
      const globalIndex = maxTreeItems + idx;
      return {
        item,
        rowIndex: PYRAMID_CAPACITIES.length + Math.floor(idx / 4),
        isApex: false,
        rotationDeg: ROTATION_PATTERN[globalIndex % ROTATION_PATTERN.length] ?? 0,
        globalIndex,
      };
    }
  );

  return { treeRows, overflowItems };
}
