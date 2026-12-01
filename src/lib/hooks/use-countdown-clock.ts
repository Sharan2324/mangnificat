"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createCountdownClockController } from "@/lib/festival/countdown-sync";
import type { CountdownSnapshot } from "@/lib/festival/days";

export interface UseCountdownClockOptions {
  enableServerRefresh?: boolean;
}

/**
 * Synchronizes countdown UI elements across `/` and `/countdown` with a
 * single anchored server-to-client clock offset, 1s updates during `BEFORE`,
 * IST-midnight / phase-boundary scheduling during `LIVE`, wake/reconnect
 * resynchronization (`visibilitychange`, `focus`, `pageshow`, `online`), and
 * at most one jittered `router.refresh()` per meaningful boundary transition.
 */
export function useCountdownClock(
  initialSnapshot: CountdownSnapshot,
  options?: UseCountdownClockOptions
): CountdownSnapshot {
  const router = useRouter();
  const enableServerRefresh = options?.enableServerRefresh ?? false;

  const [trackedInitial, setTrackedInitial] =
    useState<CountdownSnapshot>(initialSnapshot);
  const [snapshot, setSnapshot] = useState<CountdownSnapshot>(initialSnapshot);

  if (trackedInitial !== initialSnapshot) {
    setTrackedInitial(initialSnapshot);
    setSnapshot(initialSnapshot);
  }

  useEffect(() => {
    const controller = createCountdownClockController({
      initialSnapshot,
      onSnapshotChange: (next) => {
        setSnapshot(next);
      },
      onRefresh: router ? () => router.refresh() : undefined,
      enableServerRefresh: enableServerRefresh && Boolean(router),
      isVisible: () =>
        typeof document === "undefined" ||
        document.visibilityState === "visible",
      isOnline: () =>
        typeof navigator === "undefined" || navigator.onLine !== false,
    });

    controller.start();

    if (
      initialSnapshot.phase !== "BEFORE" &&
      initialSnapshot.phase !== "LIVE"
    ) {
      return () => {
        controller.destroy();
      };
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        controller.handleExternalWake();
      }
    };
    const handleExternalWake = () => {
      controller.handleExternalWake();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleExternalWake);
    window.addEventListener("pageshow", handleExternalWake);
    window.addEventListener("online", handleExternalWake);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleExternalWake);
      window.removeEventListener("pageshow", handleExternalWake);
      window.removeEventListener("online", handleExternalWake);
      controller.destroy();
    };
  }, [initialSnapshot, enableServerRefresh, router]);

  return snapshot;
}
