"use client";

import { useEffect, useRef, useState } from "react";
import { projectClientCountdownSnapshot } from "@/lib/festival/countdown-journey";
import type { CountdownSnapshot } from "@/lib/festival/days";

/**
 * Synchronizes secondary countdown UI elements (such as Santa's storybook pose
 * and journey milestone progress) with `FestivalCountdown` via the exact same
 * server-time offset and `visibilitychange` resync behavior.
 */
export function useCountdownClock(
  initialSnapshot: CountdownSnapshot
): CountdownSnapshot {
  const [snapshot, setSnapshot] = useState<CountdownSnapshot>(initialSnapshot);
  const serverSkewOffsetRef = useRef<number>(0);

  useEffect(() => {
    serverSkewOffsetRef.current = initialSnapshot.serverNowMs - Date.now();

    const syncFromClock = () => {
      const skew = serverSkewOffsetRef.current ?? 0;
      const next = projectClientCountdownSnapshot(
        initialSnapshot,
        skew,
        Date.now()
      );
      setSnapshot((prev) => {
        if (
          prev.phase === next.phase &&
          prev.days === next.days &&
          prev.hours === next.hours &&
          prev.minutes === next.minutes &&
          prev.seconds === next.seconds
        ) {
          return prev;
        }
        return next;
      });
    };

    syncFromClock();

    if (initialSnapshot.phase !== "BEFORE") {
      return undefined;
    }

    const intervalId = window.setInterval(syncFromClock, 1000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        syncFromClock();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [initialSnapshot]);

  return snapshot;
}
