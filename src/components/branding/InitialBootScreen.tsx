"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { BrandLoadingScreen, type BrandLoadingPhase } from "./BrandLoadingScreen";

export const BOOT_SEEN_STORAGE_KEY = "magnificate:boot-seen";
export const BOOT_FAILSAFE_TIMEOUT_MS = 4500;
export const BOOT_EXIT_DURATION_MS = 150;

const NON_PUBLIC_BOOT_PREFIXES = [
  "/admin",
  "/member",
  "/account",
  "/login",
  "/invite",
] as const;

export function shouldRenderBootScreenForPath(pathname: string | null): boolean {
  if (!pathname) return true;
  return !NON_PUBLIC_BOOT_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

const EMPTY_SUBSCRIBE = () => () => {};

function readBootSeen(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  if (document.documentElement.dataset.bootSeen === "1") {
    return true;
  }
  try {
    return window.sessionStorage.getItem(BOOT_SEEN_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function markBootSeen(): void {
  if (typeof window === "undefined") {
    return;
  }
  document.documentElement.dataset.bootSeen = "1";
  try {
    window.sessionStorage.setItem(BOOT_SEEN_STORAGE_KEY, "1");
  } catch {
    // Ignore storage quota/security blocks cleanly
  }
}

function waitForRouteLoadingToFinish(): Promise<void> {
  if (typeof document === "undefined") {
    return Promise.resolve();
  }
  const hasActiveRouteLoader = () =>
    document.querySelector('[data-route-loading-screen="true"]') !== null;

  if (!hasActiveRouteLoader()) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (!hasActiveRouteLoader()) {
        observer.disconnect();
        resolve();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    window.setTimeout(() => {
      observer.disconnect();
      resolve();
    }, BOOT_FAILSAFE_TIMEOUT_MS);
  });
}

/**
 * Coordinates the initial Christmas storybook boot-up experience on first
 * entry into the website. Renders immediately in SSR HTML (unless a prior
 * load in the same tab session already set `data-boot-seen="1"`), holds until
 * browser readiness (with a bounded failsafe), smoothly dissolves, and never
 * replays during client-side internal navigation.
 */
export function InitialBootScreen({
  label = "Preparing your Christmas journey...",
}: {
  label?: string;
}) {
  const pathname = usePathname();
  const isPublicBootRoute = shouldRenderBootScreenForPath(pathname);
  const alreadySeen = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    readBootSeen,
    () => false
  );
  const [phase, setPhase] = useState<BrandLoadingPhase | "dismissed">("active");

  useEffect(() => {
    if (!isPublicBootRoute) {
      return;
    }

    if (alreadySeen || readBootSeen()) {
      markBootSeen();
      return;
    }

    let cancelled = false;
    let exitTimer: number | undefined;
    let startedExit = false;

    const beginExit = () => {
      if (cancelled || startedExit) return;
      startedExit = true;
      window.clearTimeout(failsafeTimer);

      const reducedMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (reducedMotion) {
        markBootSeen();
        setPhase("dismissed");
        return;
      }

      try {
        window.sessionStorage.setItem(BOOT_SEEN_STORAGE_KEY, "1");
      } catch {
        // Ignore storage quota/security blocks cleanly
      }
      setPhase("exiting");
      exitTimer = window.setTimeout(() => {
        if (!cancelled) {
          markBootSeen();
          setPhase("dismissed");
        }
      }, BOOT_EXIT_DURATION_MS);
    };

    const failsafeTimer = window.setTimeout(beginExit, BOOT_FAILSAFE_TIMEOUT_MS);

    async function awaitInitialReadiness() {
      if (document.readyState !== "complete") {
        await new Promise<void>((resolve) => {
          window.addEventListener("load", () => resolve(), { once: true });
        });
      }

      if (document.querySelector('[data-route-loading-screen="true"]') !== null) {
        await waitForRouteLoadingToFinish();
      }

      await Promise.resolve();
      beginExit();
    }

    void awaitInitialReadiness();

    return () => {
      cancelled = true;
      window.clearTimeout(failsafeTimer);
      if (exitTimer !== undefined) window.clearTimeout(exitTimer);
    };
  }, [alreadySeen, isPublicBootRoute]);

  if (!isPublicBootRoute || alreadySeen || phase === "dismissed") {
    return null;
  }

  return (
    <BrandLoadingScreen
      kind="boot"
      phase={phase}
      label={label}
      fullscreen
    />
  );
}
