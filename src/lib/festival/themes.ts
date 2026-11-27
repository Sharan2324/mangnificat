export type SantaPose =
  | "sleigh-arrive"
  | "lantern-wave"
  | "mailbox-peek"
  | "scroll-read"
  | "compass-point"
  | "ornament-hang"
  | "bell-cheer";

export type StorybookMotif =
  | "star"
  | "pine"
  | "lantern"
  | "mailbox"
  | "bell"
  | "sleigh"
  | "compass"
  | "wreath"
  | "candle"
  | "gift"
  | "scrapbook"
  | "telephone";

export interface EventVisualTheme {
  themeKey: string;
  dayNumber: number;
  chapterLabel: string;
  motif: StorybookMotif;
  santaPose: SantaPose;
  primaryAccentHex: string;
  secondaryAccentHex: string;
  surfaceClass: string;
  borderClass: string;
  badgeClass: string;
  accentTextClass: string;
  buttonClass: string;
}

export const FESTIVAL_EVENT_THEMES: readonly EventVisualTheme[] = [
  {
    themeKey: "crimson-hearth",
    dayNumber: 1,
    chapterLabel: "Day 1 · Dec 1",
    motif: "star",
    santaPose: "sleigh-arrive",
    primaryAccentHex: "#9B1C1C",
    secondaryAccentHex: "#B45309",
    surfaceClass: "bg-[#FFF8F0]",
    borderClass: "border-[#C87D55]",
    badgeClass: "bg-[#9B1C1C] text-white",
    accentTextClass: "text-[#881313]",
    buttonClass: "bg-[#9B1C1C] text-white hover:bg-[#7F1D1D]",
  },
  {
    themeKey: "spruce-garland",
    dayNumber: 2,
    chapterLabel: "Day 2 · Dec 2",
    motif: "pine",
    santaPose: "ornament-hang",
    primaryAccentHex: "#14532D",
    secondaryAccentHex: "#92400E",
    surfaceClass: "bg-[#F4FAF6]",
    borderClass: "border-[#3B7A57]",
    badgeClass: "bg-[#14532D] text-white",
    accentTextClass: "text-[#14532D]",
    buttonClass: "bg-[#14532D] text-white hover:bg-[#0F3F22]",
  },
  {
    themeKey: "powder-twilight",
    dayNumber: 3,
    chapterLabel: "Day 3 · Dec 3",
    motif: "lantern",
    santaPose: "lantern-wave",
    primaryAccentHex: "#1E3A5F",
    secondaryAccentHex: "#92400E",
    surfaceClass: "bg-[#F1F7FB]",
    borderClass: "border-[#5B87AD]",
    badgeClass: "bg-[#1E3A5F] text-white",
    accentTextClass: "text-[#1E3A5F]",
    buttonClass: "bg-[#1E3A5F] text-white hover:bg-[#162C49]",
  },
  {
    themeKey: "postbox-postcards",
    dayNumber: 4,
    chapterLabel: "Day 4 · Dec 4",
    motif: "mailbox",
    santaPose: "mailbox-peek",
    primaryAccentHex: "#991B1B",
    secondaryAccentHex: "#1E3A5F",
    surfaceClass: "bg-[#FFF7F5]",
    borderClass: "border-[#C26A5A]",
    badgeClass: "bg-[#991B1B] text-white",
    accentTextClass: "text-[#8B1A1A]",
    buttonClass: "bg-[#991B1B] text-white hover:bg-[#7F1D1D]",
  },
  {
    themeKey: "golden-carillon",
    dayNumber: 5,
    chapterLabel: "Day 5 · Dec 5",
    motif: "bell",
    santaPose: "bell-cheer",
    primaryAccentHex: "#78350F",
    secondaryAccentHex: "#991B1B",
    surfaceClass: "bg-[#FFFBEB]",
    borderClass: "border-[#B7883E]",
    badgeClass: "bg-[#78350F] text-white",
    accentTextClass: "text-[#78350F]",
    buttonClass: "bg-[#78350F] text-white hover:bg-[#5F290B]",
  },
  {
    themeKey: "sleigh-express",
    dayNumber: 6,
    chapterLabel: "Day 6 · Dec 6",
    motif: "sleigh",
    santaPose: "sleigh-arrive",
    primaryAccentHex: "#9B1C1C",
    secondaryAccentHex: "#14532D",
    surfaceClass: "bg-[#FDF6EE]",
    borderClass: "border-[#B86E4B]",
    badgeClass: "bg-[#9B1C1C] text-white",
    accentTextClass: "text-[#881313]",
    buttonClass: "bg-[#9B1C1C] text-white hover:bg-[#7F1D1D]",
  },
  {
    themeKey: "northern-compass",
    dayNumber: 7,
    chapterLabel: "Day 7 · Dec 7",
    motif: "compass",
    santaPose: "compass-point",
    primaryAccentHex: "#164E63",
    secondaryAccentHex: "#92400E",
    surfaceClass: "bg-[#F0F8FA]",
    borderClass: "border-[#4A8A9C]",
    badgeClass: "bg-[#164E63] text-white",
    accentTextClass: "text-[#164E63]",
    buttonClass: "bg-[#164E63] text-white hover:bg-[#113D4E]",
  },
  {
    themeKey: "holly-courtyard",
    dayNumber: 8,
    chapterLabel: "Day 8 · Dec 8",
    motif: "wreath",
    santaPose: "ornament-hang",
    primaryAccentHex: "#166534",
    secondaryAccentHex: "#9B1C1C",
    surfaceClass: "bg-[#F5FAF5]",
    borderClass: "border-[#4E8B5B]",
    badgeClass: "bg-[#166534] text-white",
    accentTextClass: "text-[#14532D]",
    buttonClass: "bg-[#166534] text-white hover:bg-[#14532D]",
  },
  {
    themeKey: "candlelit-choir",
    dayNumber: 9,
    chapterLabel: "Day 9 · Dec 9",
    motif: "candle",
    santaPose: "lantern-wave",
    primaryAccentHex: "#854D0E",
    secondaryAccentHex: "#1E3A5F",
    surfaceClass: "bg-[#FFF9ED]",
    borderClass: "border-[#B3873C]",
    badgeClass: "bg-[#854D0E] text-white",
    accentTextClass: "text-[#713F12]",
    buttonClass: "bg-[#854D0E] text-white hover:bg-[#713F12]",
  },
  {
    themeKey: "ribbons-parcel",
    dayNumber: 10,
    chapterLabel: "Day 10 · Dec 10",
    motif: "gift",
    santaPose: "scroll-read",
    primaryAccentHex: "#9F1239",
    secondaryAccentHex: "#14532D",
    surfaceClass: "bg-[#FFF5F7]",
    borderClass: "border-[#BF6B7D]",
    badgeClass: "bg-[#9F1239] text-white",
    accentTextClass: "text-[#881337]",
    buttonClass: "bg-[#9F1239] text-white hover:bg-[#881337]",
  },
  {
    themeKey: "winter-scrapbook",
    dayNumber: 11,
    chapterLabel: "Day 11 · Dec 11",
    motif: "scrapbook",
    santaPose: "mailbox-peek",
    primaryAccentHex: "#1E40AF",
    secondaryAccentHex: "#92400E",
    surfaceClass: "bg-[#F3F6FC]",
    borderClass: "border-[#5D7BB8]",
    badgeClass: "bg-[#1E40AF] text-white",
    accentTextClass: "text-[#1E3A8A]",
    buttonClass: "bg-[#1E40AF] text-white hover:bg-[#1E3A8A]",
  },
  {
    themeKey: "grand-finale-bell",
    dayNumber: 12,
    chapterLabel: "Day 12 · Dec 12",
    motif: "telephone",
    santaPose: "bell-cheer",
    primaryAccentHex: "#991B1B",
    secondaryAccentHex: "#78350F",
    surfaceClass: "bg-[#FFF8F3]",
    borderClass: "border-[#B7794B]",
    badgeClass: "bg-[#991B1B] text-white",
    accentTextClass: "text-[#7F1D1D]",
    buttonClass: "bg-[#991B1B] text-white hover:bg-[#7F1D1D]",
  },
];

export function resolveEventTheme(
  input: {
    slug?: string;
    startsAt?: Date | string;
    metadata?: unknown;
  },
  fallbackIndex = 0
): EventVisualTheme {
  const meta =
    input.metadata && typeof input.metadata === "object"
      ? (input.metadata as Record<string, unknown>)
      : null;
  if (meta && typeof meta.themeKey === "string") {
    const byKey = FESTIVAL_EVENT_THEMES.find((t) => t.themeKey === meta.themeKey);
    if (byKey) return byKey;
  }
  if (meta && typeof meta.dayNumber === "number") {
    const idx = Math.max(0, Math.min(11, Math.floor(meta.dayNumber) - 1));
    return FESTIVAL_EVENT_THEMES[idx]!;
  }
  if (input.startsAt) {
    const dt =
      input.startsAt instanceof Date ? input.startsAt : new Date(input.startsAt);
    if (!Number.isNaN(dt.getTime())) {
      const istStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(dt);
      const match = istStr.match(/^2026-12-(\d{2})$/);
      if (match?.[1]) {
        const dayNum = Number(match[1]);
        if (dayNum >= 1 && dayNum <= 12) {
          return FESTIVAL_EVENT_THEMES[dayNum - 1]!;
        }
      }
    }
  }
  if (input.slug) {
    let hash = 0;
    for (let i = 0; i < input.slug.length; i += 1) {
      hash = (hash * 31 + input.slug.charCodeAt(i)) >>> 0;
    }
    return FESTIVAL_EVENT_THEMES[hash % FESTIVAL_EVENT_THEMES.length]!;
  }
  const safeIndex = Math.abs(fallbackIndex) % FESTIVAL_EVENT_THEMES.length;
  return FESTIVAL_EVENT_THEMES[safeIndex]!;
}

export interface InteractiveStoryObject {
  id:
    | "tree"
    | "ornaments"
    | "mailbox"
    | "scrapbook"
    | "telephone"
    | "gift-box"
    | "treasure-map";
  label: string;
  tagline: string;
  storyNote: string;
  href: string;
  ctaLabel: string;
  santaPose: SantaPose;
}

export const INTERACTIVE_CHRISTMAS_OBJECTS: readonly InteractiveStoryObject[] = [
  {
    id: "tree",
    label: "Christmas Tree",
    tagline: "Festival Countdown & Chapter Tree",
    storyNote:
      "Each branch holds a festival chapter from December 1 to 12, lighting up in Asia/Kolkata time as approved events unfold.",
    href: "/events",
    ctaLabel: "Explore Events",
    santaPose: "ornament-hang",
  },
  {
    id: "ornaments",
    label: "Ornaments",
    tagline: "12 Painted Chapter Keepsakes",
    storyNote:
      "Discover the twelve distinct color palettes and hand-crafted visual motifs paired with Magnificate's twelve festival chapters.",
    href: "/events",
    ctaLabel: "View All Chapters",
    santaPose: "lantern-wave",
  },
  {
    id: "mailbox",
    label: "Mailbox",
    tagline: "Public Notices & Postcards",
    storyNote:
      "Read official public announcements, pinned schedule alerts, and festive community notices approved for campus visitors.",
    href: "/announcements",
    ctaLabel: "Open Mailbox",
    santaPose: "mailbox-peek",
  },
  {
    id: "scrapbook",
    label: "Scrapbook",
    tagline: "Curated Photo Gallery & Memories",
    storyNote:
      "Browse explicitly approved public photographs and cherished campus stories preserved by the organizing team.",
    href: "/gallery",
    ctaLabel: "Flip Through Gallery",
    santaPose: "scroll-read",
  },
  {
    id: "telephone",
    label: "Telephone",
    tagline: "Holiday Audio Corner",
    storyNote:
      "Toggle optional festival background music on demand (never autoplayed) and watch upcoming holiday voice-note updates.",
    href: "/announcements",
    ctaLabel: "See Notices & Audio",
    santaPose: "bell-cheer",
  },
  {
    id: "gift-box",
    label: "Gift Box",
    tagline: "Featured Event Highlights",
    storyNote:
      "Unwrap published campus highlights, featured festival moments, and community updates released by the organizing committee.",
    href: "/announcements#highlights",
    ctaLabel: "Unwrap Highlights",
    santaPose: "sleigh-arrive",
  },
  {
    id: "treasure-map",
    label: "Treasure Map",
    tagline: "Dec 1–12 Schedule & Day Archive",
    storyNote:
      "Navigate every published schedule slot across December 1–12 and revisit archived past festival days anytime.",
    href: "/schedule",
    ctaLabel: "Open Daily Map",
    santaPose: "compass-point",
  },
];
