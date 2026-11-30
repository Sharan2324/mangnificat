import { describe, expect, it } from "vitest";
import { resolveHomepageTreeMode } from "@/server/services/public-site.service";

describe("Stage 5B-2 Milestone 1 — Homepage Mode Resolver", () => {
  it("resolves legacy, 2d, and 3d modes and falls back to legacy on missing or invalid values", () => {
    expect(resolveHomepageTreeMode(undefined)).toBe("legacy");
    expect(resolveHomepageTreeMode(null)).toBe("legacy");
    expect(resolveHomepageTreeMode("")).toBe("legacy");
    expect(resolveHomepageTreeMode("invalid")).toBe("legacy");
    expect(resolveHomepageTreeMode("legacy")).toBe("legacy");
    expect(resolveHomepageTreeMode({ mode: "legacy" })).toBe("legacy");
    expect(resolveHomepageTreeMode("2d")).toBe("2d");
    expect(resolveHomepageTreeMode({ mode: "2d" })).toBe("2d");
    expect(resolveHomepageTreeMode("3d")).toBe("3d");
    expect(resolveHomepageTreeMode(" 3D ")).toBe("3d");
    expect(resolveHomepageTreeMode({ mode: "3d" })).toBe("3d");
  });
});
