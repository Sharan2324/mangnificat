import {
  calculateRemainingBreakdown,
  type CountdownPhase,
  type CountdownSnapshot,
  FESTIVAL_TIMEZONE,
} from "@/lib/festival/days";
import type { SantaPose } from "@/lib/festival/themes";

export type JourneyMilestoneIcon =
  | "sleigh"
  | "village"
  | "pines"
  | "lantern-tree"
  | "festival-bell";

export interface ChristmasJourneyMilestone {
  id: string;
  stepNumber: number;
  title: string;
  subtitle: string;
  iconKind: JourneyMilestoneIcon;
}

/**
 * Pure storybook visual milestones charting Santa's Christmas Eve trail toward
 * Magnificat 2026 (Dec 1–12, 2026 IST). Contains zero fabricated venues,
 * rehearsal hours, or unconfirmed schedule claims.
 */
export const CHRISTMAS_JOURNEY_MILESTONES: readonly ChristmasJourneyMilestone[] =
  [
    {
      id: "prepare-sleigh",
      stepNumber: 1,
      title: "Santa Prepares the Sleigh",
      subtitle:
        "Lanterns, sheet music, and storybook keepsakes are packed for the winter journey.",
      iconKind: "sleigh",
    },
    {
      id: "village-awakens",
      stepNumber: 2,
      title: "Christmas Village Awakens",
      subtitle:
        "Warm golden cottage windows begin to glow beneath snow-dusted village eaves.",
      iconKind: "village",
    },
    {
      id: "snowy-trail",
      stepNumber: 3,
      title: "Across Snowy Pine Woods",
      subtitle:
        "Quiet evergreen hills guide the sleigh onward through a calm twilight hush.",
      iconKind: "pines",
    },
    {
      id: "destination-lights",
      stepNumber: 4,
      title: "Destination Lights Up",
      subtitle:
        "Soft gold stars and pine garlands brighten the gathering archway ahead.",
      iconKind: "lantern-tree",
    },
    {
      id: "festival-begins",
      stepNumber: 5,
      title: "Magnificat Begins",
      subtitle:
        "Twelve festive days of music and community across December 1–12, 2026 (IST).",
      iconKind: "festival-bell",
    },
  ];

/**
 * Maps an authoritative countdown snapshot to the current narrative chapter index (0..4),
 * or -1 when configuration is temporarily awaiting confirmation.
 */
export function resolveJourneyStageIndex(snapshot: CountdownSnapshot): number {
  if (snapshot.phase === "UNAVAILABLE") {
    return -1;
  }
  if (snapshot.phase === "LIVE" || snapshot.phase === "ENDED") {
    return 4;
  }
  if (snapshot.days >= 14) return 0;
  if (snapshot.days >= 7) return 1;
  if (snapshot.days >= 2) return 2;
  return 3;
}

export function resolveCountdownSantaPose(phase: CountdownPhase): SantaPose {
  switch (phase) {
    case "LIVE":
      return "bell-cheer";
    case "ENDED":
      return "scroll-read";
    case "UNAVAILABLE":
      return "compass-point";
    case "BEFORE":
    default:
      return "sleigh-arrive";
  }
}

export function resolveJourneyStatusLabel(snapshot: CountdownSnapshot): string {
  switch (snapshot.phase) {
    case "LIVE":
      return snapshot.activeDayNumber
        ? `Festival Live · Day ${snapshot.activeDayNumber} of 12`
        : "Magnificat 2026 Is Live";
    case "ENDED":
      return "December 2026 Archive";
    case "UNAVAILABLE":
      return "Schedule Confirmation Pending";
    case "BEFORE":
    default:
      return snapshot.days <= 1
        ? "Final Approach · Almost Time"
        : "En Route to Magnificat 2026";
  }
}

/**
 * Projects a server-anchored countdown snapshot forward on the client using
 * the immutable target timestamp and initial server-to-client clock offset,
 * preserving zero divergence from homepage `FestivalCountdown`.
 */
export function projectClientCountdownSnapshot(
  initialSnapshot: CountdownSnapshot,
  serverSkewMs: number,
  clientNowMs: number
): CountdownSnapshot {
  if (
    initialSnapshot.phase === "UNAVAILABLE" ||
    !initialSnapshot.targetIso ||
    !initialSnapshot.openingAtIso
  ) {
    return initialSnapshot;
  }

  const adjustedNowMs = clientNowMs + serverSkewMs;
  const openingMs = Date.parse(initialSnapshot.openingAtIso);
  const endMs = Date.parse(`${initialSnapshot.endDateIst}T23:59:59.999+05:30`);

  if (!Number.isFinite(openingMs) || !Number.isFinite(endMs)) {
    return initialSnapshot;
  }

  if (adjustedNowMs < openingMs) {
    const remaining = calculateRemainingBreakdown(openingMs - adjustedNowMs);
    return {
      ...initialSnapshot,
      phase: "BEFORE",
      days: remaining.days,
      hours: remaining.hours,
      minutes: remaining.minutes,
      seconds: remaining.seconds,
    };
  }

  if (adjustedNowMs <= endMs) {
    const currentIstDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: FESTIVAL_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(adjustedNowMs));

    return {
      ...initialSnapshot,
      phase: "LIVE",
      currentIstDate,
      activeDayNumber: initialSnapshot.activeDayNumber ?? 1,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }

  return {
    ...initialSnapshot,
    phase: "ENDED",
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  };
}
