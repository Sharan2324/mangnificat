"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";

export const ANIMATION_PREFERENCE_STORAGE_KEY =
  "magnificate:animations-enabled";

export interface AnimationPreferenceContextValue {
  /** Shared user preference (default true); ready for future footer play/pause control. */
  animationsEnabled: boolean;
  /** OS/browser `prefers-reduced-motion: reduce` live media state. */
  prefersReducedMotion: boolean;
  /** Effective state after respecting reduced motion. */
  effectiveAnimationsEnabled: boolean;
  setAnimationsEnabled: (enabled: boolean) => void;
  toggleAnimations: () => void;
}

const DEFAULT_PREFERENCE_CONTEXT: AnimationPreferenceContextValue = {
  animationsEnabled: true,
  prefersReducedMotion: false,
  effectiveAnimationsEnabled: true,
  setAnimationsEnabled: () => {},
  toggleAnimations: () => {},
};

const AnimationPreferenceContext =
  createContext<AnimationPreferenceContextValue>(DEFAULT_PREFERENCE_CONTEXT);

let inMemoryAnimationsEnabled = true;
const preferenceListeners = new Set<() => void>();

function notifyPreferenceListeners() {
  for (const listener of preferenceListeners) {
    listener();
  }
}

function readStoredAnimationsEnabled(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  try {
    const raw = window.localStorage.getItem(ANIMATION_PREFERENCE_STORAGE_KEY);
    if (raw === "false") {
      inMemoryAnimationsEnabled = false;
      return false;
    }
    if (raw === "true") {
      inMemoryAnimationsEnabled = true;
      return true;
    }
  } catch {
    // Restricted storage falls back to in-memory state cleanly.
  }
  return inMemoryAnimationsEnabled;
}

function writeStoredAnimationsEnabled(enabled: boolean): void {
  inMemoryAnimationsEnabled = enabled;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        ANIMATION_PREFERENCE_STORAGE_KEY,
        String(enabled)
      );
    } catch {
      // Ignore storage quota/security errors; in-memory preference still updates.
    }
  }
  notifyPreferenceListeners();
}

function subscribeStoredPreference(listener: () => void): () => void {
  preferenceListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      preferenceListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === ANIMATION_PREFERENCE_STORAGE_KEY || event.key === null) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    preferenceListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function subscribeReducedMotion(listener: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (typeof mediaQuery.addEventListener === "function") {
    mediaQuery.addEventListener("change", listener);
    return () => mediaQuery.removeEventListener("change", listener);
  }
  return () => {};
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Provides a shared global animation preference across every route segment.
 * Designed so future footer play/pause controls toggle ambient site animations
 * (including falling snow) without altering per-page components.
 */
export function AnimationPreferenceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const hydrated = useHydrated();

  const storedEnabled = useSyncExternalStore(
    subscribeStoredPreference,
    readStoredAnimationsEnabled,
    () => true
  );

  const reducedMotionSnapshot = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false
  );

  const animationsEnabled = hydrated ? storedEnabled : true;
  const prefersReducedMotion = hydrated ? reducedMotionSnapshot : false;
  const effectiveAnimationsEnabled = animationsEnabled && !prefersReducedMotion;

  const setAnimationsEnabled = useCallback((enabled: boolean) => {
    writeStoredAnimationsEnabled(enabled);
  }, []);

  const toggleAnimations = useCallback(() => {
    writeStoredAnimationsEnabled(!readStoredAnimationsEnabled());
  }, []);

  const value = useMemo<AnimationPreferenceContextValue>(
    () => ({
      animationsEnabled,
      prefersReducedMotion,
      effectiveAnimationsEnabled,
      setAnimationsEnabled,
      toggleAnimations,
    }),
    [
      animationsEnabled,
      prefersReducedMotion,
      effectiveAnimationsEnabled,
      setAnimationsEnabled,
      toggleAnimations,
    ]
  );

  return (
    <AnimationPreferenceContext.Provider value={value}>
      {children}
    </AnimationPreferenceContext.Provider>
  );
}

export function useAnimationPreference(): AnimationPreferenceContextValue {
  return useContext(AnimationPreferenceContext);
}
