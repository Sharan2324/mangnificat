import { describe, expect, it } from "vitest";
import {
  formatIstDate,
  formatIstDateTime,
  formatIstDatetimeLocal,
  parseIstDatetimeLocalToIso,
} from "@/lib/format/date";
import { sanitizeInternalRedirectPath } from "@/lib/security/redirect";

describe("Phase 3 Blocker Remediation Unit Guards", () => {
  it("blocks open redirects including backslash, protocol-relative, encoded slashes, and external URLs", () => {
    const blocked = [
      undefined,
      null,
      "",
      "   ",
      "/\\evil.com",
      "//evil.com",
      "///evil.com",
      "/%2f/evil.com",
      "/%2Fevil.com",
      "/%5cevil.com",
      "https://evil.com",
      "http://127.0.0.1:3100/admin",
      "javascript:alert(1)",
      "\\evil.com",
      "/admin\\..\\evil",
      "/admin\nLocation: https://evil.com",
      "/admin\t/foo",
      `/${"a".repeat(2100)}`,
    ];

    for (const candidate of blocked) {
      expect(sanitizeInternalRedirectPath(candidate)).toBeUndefined();
    }

    expect(sanitizeInternalRedirectPath("/admin")).toBe("/admin");
    expect(sanitizeInternalRedirectPath("/member/tasks?tab=1#main")).toBe(
      "/member/tasks?tab=1#main"
    );
    expect(sanitizeInternalRedirectPath("/invite?token=abc%2Fdef")).toBe(
      "/invite?token=abc%2Fdef"
    );
  });

  it("formats IST timestamps and dates deterministically across timezone boundaries", () => {
    // 2026-11-30T18:30:00.000Z === 2026-12-01 00:00:00 IST
    expect(formatIstDate("2026-11-30T18:30:00.000Z")).toBe("2026-12-01");
    expect(formatIstDatetimeLocal("2026-11-30T18:30:00.000Z")).toBe(
      "2026-12-01T00:00"
    );
    expect(parseIstDatetimeLocalToIso("2026-12-01T00:00")).toBe(
      "2026-11-30T18:30:00.000Z"
    );
    expect(formatIstDateTime("2026-12-01T10:30:00.000+05:30")).toContain("IST");
  });
});
