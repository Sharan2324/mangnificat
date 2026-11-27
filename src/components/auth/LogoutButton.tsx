"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";

export function LogoutButton() {
  const hydrated = useHydrated();
  const [busy, setBusy] = useState(false);

  async function handleLogout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "X-Requested-With": "fetch" },
      });
      // Full document navigation flushes Next.js Client Router Cache on sign-out.
      window.location.replace("/login");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={!hydrated || busy}
      className="inline-flex min-h-11 items-center rounded-md border border-[#D6B477] bg-[#FDF8EE] px-3.5 text-sm font-semibold text-[#54182F] hover:bg-[#F7ECDC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0] disabled:opacity-60"
    >
      {busy ? "Signing out..." : "Sign out"}
    </button>
  );
}
