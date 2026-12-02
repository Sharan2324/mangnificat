import { describe, expect, it } from "vitest";
import { BadRequestError } from "@/lib/errors/app-error";
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
} from "@/lib/permissions/catalog";
import { buildCsvDocument, sanitizeCsvCell } from "@/lib/security/csv";
import {
  createScheduleItemSchema,
  parseUuidParam,
  upsertPlatformSettingSchema,
} from "@/lib/validation/admin-schemas";

describe("Phase 2 Admin Unit Tests", () => {
  it("neutralizes spreadsheet formula injection in CSV export cells", () => {
    expect(sanitizeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(sanitizeCsvCell("+1+1")).toBe("'+1+1");
    expect(sanitizeCsvCell("-10")).toBe("'-10");
    expect(sanitizeCsvCell("-SUM(1,2)")).toBe("\"\'-SUM(1,2)\"");
    expect(sanitizeCsvCell("@IMPORTXML")).toBe("'@IMPORTXML");
    expect(sanitizeCsvCell("\t=evil")).toBe("'\t=evil");
    expect(sanitizeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');

    const doc = buildCsvDocument(
      ["Name", "Formula"],
      [["Alice", "=1+1"]]
    );
    expect(doc).toContain("Name,Formula\r\nAlice,'=1+1\r\n");
  });

  it("validates Phase 2 admin schemas and UUID params", () => {
    expect(() => parseUuidParam("not-a-uuid", "eventId")).toThrow(
      BadRequestError
    );

    expect(
      createScheduleItemSchema.safeParse({
        title: "Opening Carols",
        dayDate: "2026-12-01",
        startTime: "18:00",
        endTime: "17:00",
      }).success
    ).toBe(false);

    expect(
      createScheduleItemSchema.safeParse({
        title: "Opening Carols",
        dayDate: "2026-12-01",
        startTime: "17:00",
        endTime: "19:00",
      }).success
    ).toBe(true);

    expect(
      upsertPlatformSettingSchema.safeParse({
        key: "oversized.key",
        category: "test",
        value: { huge: "x".repeat(17_000) },
      }).success
    ).toBe(false);
  });

  it("ensures non-admin roles never receive Phase 2 moderation or management permissions", () => {
    const adminPerms = new Set(DEFAULT_ROLE_PERMISSIONS.ADMIN);
    expect(adminPerms.has(PERMISSIONS.SCHEDULE_MANAGE)).toBe(true);
    expect(adminPerms.has(PERMISSIONS.CONTENT_MANAGE)).toBe(true);

    const privilegedPerms = [
      PERMISSIONS.SCHEDULE_MANAGE,
      PERMISSIONS.GALLERY_MODERATE,
      PERMISSIONS.MEMORIES_MODERATE,
      PERMISSIONS.CONTENT_MANAGE,
      PERMISSIONS.PARTICIPATION_READ,
    ];

    for (const perm of privilegedPerms) {
      expect(DEFAULT_ROLE_PERMISSIONS.STUDENT).not.toContain(perm);
      expect(DEFAULT_ROLE_PERMISSIONS.CLUB_MEMBER).not.toContain(perm);
    }
  });
});
