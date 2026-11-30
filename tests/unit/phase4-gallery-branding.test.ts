import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BrandLoadingScreen } from "@/components/branding/BrandLoadingScreen";
import { resolveSectionHomeHref } from "@/components/branding/CmsLogoMark";
import {
  buildEventUpdateEmailTemplate,
  buildInvitationEmailTemplate,
} from "@/lib/email/templates";
import { buildChristmasTreeLayout } from "@/lib/festival/gallery-tree";

describe("Christmas Tree Gallery Layout & CMS Branding Components", () => {
  it("arranges 0, 1, 4, 15, and 20 photos dynamically without duplication", () => {
    expect(buildChristmasTreeLayout([])).toEqual({
      treeRows: [],
      overflowItems: [],
    });

    const one = buildChristmasTreeLayout([{ id: "1" }]);
    expect(one.treeRows.map((r) => r.length)).toEqual([1]);
    expect(one.treeRows[0]![0]!.isApex).toBe(true);
    expect(one.overflowItems).toHaveLength(0);

    const four = buildChristmasTreeLayout([{ id: "1" }, { id: "2" }, { id: "3" }, { id: "4" }]);
    expect(four.treeRows.map((r) => r.length)).toEqual([1, 2, 1]);
    expect(four.overflowItems).toHaveLength(0);

    const fifteen = buildChristmasTreeLayout(
      Array.from({ length: 15 }, (_, i) => ({ id: String(i + 1) }))
    );
    expect(fifteen.treeRows.map((r) => r.length)).toEqual([1, 2, 3, 4, 5]);
    expect(fifteen.overflowItems).toHaveLength(0);

    const twenty = buildChristmasTreeLayout(
      Array.from({ length: 20 }, (_, i) => ({ id: String(i + 1) }))
    );
    expect(twenty.treeRows.map((r) => r.length)).toEqual([1, 2, 3, 4, 5]);
    expect(twenty.overflowItems).toHaveLength(5);

    const allIds = [
      ...twenty.treeRows.flat().map((s) => s.item.id),
      ...twenty.overflowItems.map((s) => s.item.id),
    ];
    expect(allIds).toHaveLength(20);
    expect(new Set(allIds).size).toBe(20);
  });

  it("links the header CMS crest to the appropriate landing page per application section", () => {
    expect(resolveSectionHomeHref("/admin/events", ["ADMIN"]).href).toBe("/admin");
    expect(resolveSectionHomeHref("/member/tasks", ["CLUB_MEMBER"]).href).toBe("/member");
    expect(resolveSectionHomeHref("/student", ["STUDENT"]).href).toBe("/");
    expect(resolveSectionHomeHref("/gallery").label).toContain("Magnificat");
    expect(resolveSectionHomeHref("/gallery").label).not.toContain("Magnificate");
    expect(resolveSectionHomeHref("/events/starlight").href).toBe("/");
    expect(resolveSectionHomeHref("/login").href).toBe("/");
    // Non-admin visiting /admin falls back cleanly
    expect(resolveSectionHomeHref("/admin", ["STUDENT"]).href).toBe("/");
  });

  it("renders accessible Deep Wine Burgundy BrandLoadingScreen with official CMS emblem and no spinner", () => {
    const html = renderToStaticMarkup(
      createElement(BrandLoadingScreen, {
        label: "Preparing your festive correspondence...",
      })
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('src="/branding/cms-logo-animated.svg"');
    expect(html).toContain("magnificat-loader-surface");
    expect(html).toContain("Magnificat 2026");
    expect(html).not.toContain("Magnificate");
    expect(html).toContain("Letters from Christmas");
    expect(html).toContain("Preparing your festive correspondence...");
    expect(html).not.toContain("animate-spin");
  });

  it("preserves original cms-logo-animated.svg animations and reduced-motion rules on disk", () => {
    const svgPath = path.resolve(
      process.cwd(),
      "public",
      "branding",
      "cms-logo-animated.svg"
    );
    const svg = fs.readFileSync(svgPath, "utf8");
    expect(svg).toContain('viewBox="6 12 426 432"');
    expect(svg).toContain("@keyframes cms-violin");
    expect(svg).toContain("@keyframes cms-bar");
    expect(svg).toContain("@media (prefers-reduced-motion:reduce)");
  });

  it("renders official Magnificat branding (and never Magnificate) across transactional email templates", () => {
    const invite = buildInvitationEmailTemplate({
      recipientName: "Asha",
      roleLabel: "Club Member",
      clubName: "Christ Music Society",
      acceptUrl: "https://example.org/invite?token=abc",
      expiresAtIso: "2026-12-01T12:00:00+05:30",
    });
    const update = buildEventUpdateEmailTemplate({
      eventTitle: "Starlight Choir",
      subject: "Magnificat Rehearsal Update",
      message: "Rehearsal starts at 5 PM.",
      startsAtIso: "2026-12-01T17:00:00+05:30",
    });

    for (const rendered of [invite, update]) {
      expect(rendered.subject).toContain("Magnificat");
      expect(rendered.html).toContain("Magnificat");
      expect(rendered.text).toContain("Magnificat");
      expect(rendered.subject).not.toContain("Magnificate");
      expect(rendered.html).not.toContain("Magnificate");
      expect(rendered.text).not.toContain("Magnificate");
    }
  });
});
