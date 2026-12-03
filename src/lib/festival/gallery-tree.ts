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

  let rowCount = 0;
  let treeCapacity = 0;
  while (rowCount < PYRAMID_CAPACITIES.length && treeCapacity < treeSlice.length) {
    rowCount += 1;
    treeCapacity += rowCount;
  }

  // Distribute a partial final layer across the lower rows so the base never
  // becomes narrower than the row above it (for example, 13 photos become
  // 1, 2, 3, 3, 4 instead of 1, 2, 3, 4, 3).
  const rowCounts = Array.from({ length: rowCount }, (_, index) => index + 1);
  let unassignedSlots = treeCapacity - treeSlice.length;
  while (unassignedSlots > 0) {
    let removedSlot = false;
    for (let rowIdx = rowCounts.length - 1; rowIdx > 0; rowIdx -= 1) {
      if (rowCounts[rowIdx]! > rowCounts[rowIdx - 1]!) {
        rowCounts[rowIdx]! -= 1;
        unassignedSlots -= 1;
        removedSlot = true;
        if (unassignedSlots === 0) break;
      }
    }
    if (!removedSlot) break;
  }

  const treeRows: Array<Array<TreeFrameSlot<T>>> = [];
  let cursor = 0;

  for (let rowIdx = 0; rowIdx < rowCounts.length; rowIdx += 1) {
    if (cursor >= treeSlice.length) {
      break;
    }

    const rowCap = rowCounts[rowIdx]!;
    const remaining = treeSlice.length - cursor;

    // Small galleries keep their rows centered and grow down from the top:
    // 1 photo -> [1]; 2 -> [1],[1]; 3 -> [1],[2].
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
