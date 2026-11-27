"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/**
 * Returns `false` during SSR and the initial hydration pass, then `true` once
 * client event handlers are bound. Disabling interactive form submit controls
 * until hydrated prevents native browser `GET` form submissions if clicked
 * before React attaches `onSubmit`.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}
