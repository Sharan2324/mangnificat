import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  TREE_VIEW_MODE_STORAGE_KEY,
  parseStoredTreeViewMode,
  readPersistedTreeViewMode,
  resolveEffectiveTreeView,
  writePersistedTreeViewMode,
} from "@/lib/festival/homepage-tree-controller";

describe("Stage 5B-2 Milestone 3 — Mode Controller & Dynamic Integration", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("validates stored view-mode preferences strictly", () => {
    expect(parseStoredTreeViewMode("3d")).toBe("3d");
    expect(parseStoredTreeViewMode(" 2D ")).toBe("2d");
    expect(parseStoredTreeViewMode("list")).toBe("list");
    expect(parseStoredTreeViewMode("invalid")).toBeNull();
    expect(parseStoredTreeViewMode("")).toBeNull();
    expect(parseStoredTreeViewMode(null)).toBeNull();
    expect(parseStoredTreeViewMode(123)).toBeNull();
  });

  it("handles localStorage reads/writes safely when storage is unavailable or throws", () => {
    expect(readPersistedTreeViewMode()).toBeNull();
    expect(() => writePersistedTreeViewMode("2d")).not.toThrow();

    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("Storage disabled");
        },
        setItem: () => {
          throw new Error("Quota exceeded");
        },
      },
    });

    expect(readPersistedTreeViewMode()).toBeNull();
    expect(() => writePersistedTreeViewMode("list")).not.toThrow();

    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });
    writePersistedTreeViewMode("list");
    expect(store.get(TREE_VIEW_MODE_STORAGE_KEY)).toBe("list");
    expect(readPersistedTreeViewMode()).toBe("list");
  });

  it("prevents stored user preferences from overriding server legacy or 2d flags", () => {
    expect(
      resolveEffectiveTreeView({
        serverMode: "legacy",
        hydrated: true,
        webglAvailable: true,
        hasFatal3DError: false,
        preferredView: "3d",
      })
    ).toBeNull();

    expect(
      resolveEffectiveTreeView({
        serverMode: "2d",
        hydrated: true,
        webglAvailable: true,
        hasFatal3DError: false,
        preferredView: "3d",
      })
    ).toBe("2d");

    expect(
      resolveEffectiveTreeView({
        serverMode: "2d",
        hydrated: true,
        webglAvailable: true,
        hasFatal3DError: false,
        preferredView: "list",
      })
    ).toBe("list");
  });

  it("enforces SSR safety, WebGL fallback, fatal 3D error latch, and manual mode switching in 3d mode", () => {
    // SSR / pre-hydration stays on lightweight 2D shell
    expect(
      resolveEffectiveTreeView({
        serverMode: "3d",
        hydrated: false,
        webglAvailable: true,
        hasFatal3DError: false,
        preferredView: "3d",
      })
    ).toBe("2d");

    // WebGL supported + no error -> 3d
    expect(
      resolveEffectiveTreeView({
        serverMode: "3d",
        hydrated: true,
        webglAvailable: true,
        hasFatal3DError: false,
        preferredView: null,
      })
    ).toBe("3d");

    // WebGL unavailable -> automatic 2d fallback
    expect(
      resolveEffectiveTreeView({
        serverMode: "3d",
        hydrated: true,
        webglAvailable: false,
        hasFatal3DError: false,
        preferredView: "3d",
      })
    ).toBe("2d");

    // Fatal 3D error latched -> automatic 2d fallback (no infinite retry)
    expect(
      resolveEffectiveTreeView({
        serverMode: "3d",
        hydrated: true,
        webglAvailable: true,
        hasFatal3DError: true,
        preferredView: "3d",
      })
    ).toBe("2d");

    // User switches to semantic list even if WebGL failed
    expect(
      resolveEffectiveTreeView({
        serverMode: "3d",
        hydrated: true,
        webglAvailable: false,
        hasFatal3DError: true,
        preferredView: "list",
      })
    ).toBe("list");
  });

  it("loads HomepageTree3DCanvas strictly via next/dynamic with ssr: false", () => {
    const source = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "src/components/tree/HomepageWishTreeSection.tsx"
      ),
      "utf8"
    );
    expect(source).toMatch(/dynamic\(\(\)\s*=>\s*import\(["']\.\/HomepageTree3DCanvas["']\)/);
    expect(source).toMatch(/ssr:\s*false/);
    expect(source).not.toMatch(/from\s+["']three["']/);
    expect(source).not.toMatch(/@react-three/);
  });
});
