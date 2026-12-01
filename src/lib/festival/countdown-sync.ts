import { projectClientCountdownSnapshot } from "@/lib/festival/countdown-journey";
import {
  getNextCountdownBoundaryMs,
  type CountdownSnapshot,
} from "@/lib/festival/days";

export const MAX_BROWSER_TIMEOUT_MS = 2_147_483_647;
export const BOUNDARY_WAKE_BUFFER_MS = 50;
export const DEFAULT_REFRESH_JITTER_MIN_MS = 1_000;
export const DEFAULT_REFRESH_JITTER_MAX_MS = 5_000;

export function areCountdownSnapshotsEqual(
  a: CountdownSnapshot,
  b: CountdownSnapshot
): boolean {
  return (
    a.phase === b.phase &&
    a.configStatus === b.configStatus &&
    a.days === b.days &&
    a.hours === b.hours &&
    a.minutes === b.minutes &&
    a.seconds === b.seconds &&
    a.activeDayNumber === b.activeDayNumber &&
    a.currentIstDate === b.currentIstDate &&
    a.targetIso === b.targetIso
  );
}

export function getCountdownBoundaryKey(
  snapshot: CountdownSnapshot
): string | null {
  switch (snapshot.phase) {
    case "UNAVAILABLE":
      return null;
    case "BEFORE":
      return "BEFORE";
    case "LIVE":
      return `LIVE:${snapshot.currentIstDate}`;
    case "ENDED":
      return "ENDED";
  }
}

export interface CountdownClockControllerOptions {
  initialSnapshot: CountdownSnapshot;
  onSnapshotChange: (snapshot: CountdownSnapshot) => void;
  onRefresh?: () => void;
  enableServerRefresh?: boolean;
  now?: () => number;
  setTimeoutFn?: (
    fn: () => void,
    delayMs: number
  ) => ReturnType<typeof setTimeout>;
  clearTimeoutFn?: (handle: ReturnType<typeof setTimeout>) => void;
  setIntervalFn?: (
    fn: () => void,
    delayMs: number
  ) => ReturnType<typeof setInterval>;
  clearIntervalFn?: (handle: ReturnType<typeof setInterval>) => void;
  isVisible?: () => boolean;
  isOnline?: () => boolean;
  random?: () => number;
  refreshJitterMinMs?: number;
  refreshJitterMaxMs?: number;
}

export interface CountdownClockController {
  start: () => void;
  sync: (forceReschedule?: boolean) => void;
  handleExternalWake: () => void;
  destroy: () => void;
  getCurrentSnapshot: () => CountdownSnapshot;
}

/**
 * Pure synchronization and scheduling controller for the festival countdown.
 * Anchors clock skew once per initial server snapshot (preventing backward
 * jumps across BEFORE -> LIVE), runs 1s ticks only during BEFORE, schedules
 * targeted IST boundary wakes during LIVE, and triggers at most one jittered
 * server refresh per meaningful phase/date transition when visible and online.
 */
export function createCountdownClockController(
  options: CountdownClockControllerOptions
): CountdownClockController {
  const {
    initialSnapshot,
    onSnapshotChange,
    onRefresh,
    enableServerRefresh = false,
    now = () => Date.now(),
    setTimeoutFn = (fn, delay) => setTimeout(fn, delay),
    clearTimeoutFn = (handle) => clearTimeout(handle),
    setIntervalFn = (fn, delay) => setInterval(fn, delay),
    clearIntervalFn = (handle) => clearInterval(handle),
    isVisible = () => true,
    isOnline = () => true,
    random = () => Math.random(),
    refreshJitterMinMs = DEFAULT_REFRESH_JITTER_MIN_MS,
    refreshJitterMaxMs = DEFAULT_REFRESH_JITTER_MAX_MS,
  } = options;

  // Anchor skew once from the server snapshot creation point; never recompute
  // against an aging initialSnapshot.serverNowMs when crossing phases.
  const serverSkewMs = initialSnapshot.serverNowMs - now();
  const initialKey = getCountdownBoundaryKey(initialSnapshot);

  let currentSnapshot: CountdownSnapshot = initialSnapshot;
  const refreshedKeys = new Set<string>(initialKey ? [initialKey] : []);
  let pendingRefreshKey: string | null = null;
  let deferredRefreshKey: string | null = null;

  let intervalHandle: ReturnType<typeof setInterval> | null = null;
  let boundaryTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
  let refreshTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
  let destroyed = false;

  function stopTickInterval() {
    if (intervalHandle !== null) {
      clearIntervalFn(intervalHandle);
      intervalHandle = null;
    }
  }

  function stopBoundaryTimeout() {
    if (boundaryTimeoutHandle !== null) {
      clearTimeoutFn(boundaryTimeoutHandle);
      boundaryTimeoutHandle = null;
    }
  }

  function stopRefreshTimeout() {
    if (refreshTimeoutHandle !== null) {
      clearTimeoutFn(refreshTimeoutHandle);
      refreshTimeoutHandle = null;
    }
    pendingRefreshKey = null;
  }

  function scheduleBoundaryRefresh(key: string) {
    if (!enableServerRefresh || !onRefresh || refreshedKeys.has(key)) {
      return;
    }

    if (!isVisible() || !isOnline()) {
      deferredRefreshKey = key;
      stopRefreshTimeout();
      return;
    }

    if (pendingRefreshKey === key) {
      return;
    }

    stopRefreshTimeout();
    pendingRefreshKey = key;
    deferredRefreshKey = null;

    const minMs = Math.max(0, refreshJitterMinMs);
    const maxMs = Math.max(minMs, refreshJitterMaxMs);
    const delayMs = Math.round(minMs + random() * (maxMs - minMs));

    refreshTimeoutHandle = setTimeoutFn(() => {
      refreshTimeoutHandle = null;
      pendingRefreshKey = null;
      if (destroyed) {
        return;
      }
      if (!isVisible() || !isOnline()) {
        deferredRefreshKey = key;
        return;
      }
      if (refreshedKeys.has(key)) {
        return;
      }
      refreshedKeys.add(key);
      try {
        onRefresh();
      } catch {
        // Countdown display and future boundaries must remain functional even if refresh fails.
      }
    }, delayMs);
  }

  function scheduleLiveBoundaryTimeout() {
    stopBoundaryTimeout();
    const nextBoundaryMs = getNextCountdownBoundaryMs(currentSnapshot);
    if (nextBoundaryMs === null) {
      return;
    }
    const adjustedNowMs = now() + serverSkewMs;
    const rawDelayMs = nextBoundaryMs - adjustedNowMs + BOUNDARY_WAKE_BUFFER_MS;
    const clampedDelayMs = Math.min(
      Math.max(rawDelayMs, BOUNDARY_WAKE_BUFFER_MS),
      MAX_BROWSER_TIMEOUT_MS
    );

    boundaryTimeoutHandle = setTimeoutFn(() => {
      boundaryTimeoutHandle = null;
      sync(true);
    }, clampedDelayMs);
  }

  function sync(forceReschedule = false) {
    if (destroyed) {
      return;
    }

    const prevSnapshot = currentSnapshot;
    const next = projectClientCountdownSnapshot(
      initialSnapshot,
      serverSkewMs,
      now()
    );

    if (!areCountdownSnapshotsEqual(prevSnapshot, next)) {
      currentSnapshot = next;
      onSnapshotChange(next);
    }

    const key = getCountdownBoundaryKey(currentSnapshot);
    if (key && !refreshedKeys.has(key)) {
      scheduleBoundaryRefresh(key);
    } else if (
      deferredRefreshKey &&
      !refreshedKeys.has(deferredRefreshKey) &&
      isVisible() &&
      isOnline()
    ) {
      scheduleBoundaryRefresh(deferredRefreshKey);
    }

    if (
      currentSnapshot.phase === "UNAVAILABLE" ||
      currentSnapshot.phase === "ENDED"
    ) {
      stopTickInterval();
      stopBoundaryTimeout();
      return;
    }

    if (currentSnapshot.phase === "BEFORE") {
      stopBoundaryTimeout();
      if (intervalHandle === null) {
        intervalHandle = setIntervalFn(() => {
          sync(false);
        }, 1000);
      }
      return;
    }

    // LIVE phase: zero 1-second interval; arm boundary timer for midnight / ENDED.
    stopTickInterval();
    const boundaryChanged =
      prevSnapshot.phase !== "LIVE" ||
      prevSnapshot.currentIstDate !== currentSnapshot.currentIstDate;

    if (forceReschedule || boundaryChanged || boundaryTimeoutHandle === null) {
      scheduleLiveBoundaryTimeout();
    }
  }

  return {
    start() {
      sync(true);
    },
    sync,
    handleExternalWake() {
      sync(true);
    },
    destroy() {
      destroyed = true;
      stopTickInterval();
      stopBoundaryTimeout();
      stopRefreshTimeout();
    },
    getCurrentSnapshot() {
      return currentSnapshot;
    },
  };
}
