"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function GlobalSegmentError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest =
    error instanceof Error &&
    "digest" in error &&
    typeof error.digest === "string"
      ? error.digest
      : null;

  useEffect(() => {
    console.error("Route error boundary triggered", digest ?? "no-digest");
  }, [digest]);

  return (
    <section
      role="alert"
      aria-labelledby="route-error-heading"
      className="mx-auto my-8 max-w-xl rounded-2xl border border-[#D6B477] bg-[#FDF8EE] p-8 text-center text-[#2B151D] shadow-sm"
    >
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#7A3E50]">
        Magnificat 2026
      </p>
      <h1
        id="route-error-heading"
        className="mt-2 text-2xl font-bold text-[#54182F]"
      >
        Something went wrong
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[#4A2634]">
        We hit an unexpected issue loading this page. Please try again or return
        to the Magnificat homepage.
      </p>
      {digest && (
        <p className="mt-2 font-mono text-xs text-[#7A3E50]">
          Reference: {digest}
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-[#54182F] bg-[#54182F] px-5 py-2.5 text-sm font-semibold text-[#FDF8EE] hover:bg-[#6B1D3A]"
        >
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-[#D6B477] bg-white px-5 py-2.5 text-sm font-semibold text-[#54182F] hover:bg-[#F7ECDC]"
        >
          Return Home
        </Link>
      </div>
    </section>
  );
}
