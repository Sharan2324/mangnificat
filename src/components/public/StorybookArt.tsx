import type { SantaPose, StorybookMotif } from "@/lib/festival/themes";

const SANTA_POSE_CLASS: Record<SantaPose, string> = {
  "sleigh-arrive": "santa-pose-sleigh-arrive",
  "lantern-wave": "santa-pose-lantern-wave",
  "mailbox-peek": "santa-pose-mailbox-peek",
  "scroll-read": "santa-pose-scroll-read",
  "compass-point": "santa-pose-compass-point",
  "ornament-hang": "santa-pose-ornament-hang",
  "bell-cheer": "santa-pose-bell-cheer",
};

const SANTA_POSE_LABEL: Record<SantaPose, string> = {
  "sleigh-arrive": "Santa gliding in with his festive red sleigh under winter stars",
  "lantern-wave": "Santa holding a warm golden lantern to light the campus path",
  "mailbox-peek": "Santa checking the red Christmas mailbox for holiday postcards",
  "scroll-read": "Santa unrolling the Dec 1–12 storybook scroll of festival chapters",
  "compass-point": "Santa consulting a brass star-compass along the journey map",
  "ornament-hang": "Santa hanging a crimson and gold ornament upon the spruce tree",
  "bell-cheer": "Santa ringing the golden festival bell to welcome visitors",
};

export function SantaCompanion({
  pose,
  accentHex = "#9B1C1C",
  size = "md",
}: {
  pose: SantaPose;
  accentHex?: string;
  size?: "sm" | "md" | "lg";
}) {
  const animClass = SANTA_POSE_CLASS[pose];
  const dims =
    size === "sm"
      ? "h-20 w-20"
      : size === "lg"
        ? "h-36 w-36"
        : "h-28 w-28";

  return (
    <figure className="inline-flex flex-col items-center gap-1.5">
      <div
        className={`relative flex items-center justify-center rounded-full border-2 border-[#C89D54] bg-[#FFF8EB] p-2 shadow-sm ${dims}`}
      >
        <svg
          role="img"
          aria-label={SANTA_POSE_LABEL[pose]}
          viewBox="0 0 120 120"
          className={`storybook-animate h-full w-full ${animClass}`}
        >
          {/* Powder blue twilight watercolor sky */}
          <circle cx="60" cy="60" r="54" fill="#E3EFF8" stroke="#C89D54" strokeWidth="2.5" />
          {/* Soft golden stars */}
          <circle cx="28" cy="30" r="2.2" fill="#D97706" />
          <circle cx="92" cy="28" r="2.5" fill="#D97706" />
          <circle cx="85" cy="46" r="1.6" fill="#B45309" />
          {/* Snowy ground */}
          <path d="M12 88 Q60 76 108 88 A52 52 0 0 1 12 88 Z" fill="#FFFFFF" />

          {/* Coat & silhouette */}
          <path
            d="M36 92 C36 69, 44 58, 60 58 C76 58, 84 69, 84 92 Z"
            fill={accentHex}
          />
          <rect x="37" y="75" width="46" height="6" rx="2" fill="#292524" />
          <rect x="55" y="74" width="10" height="8" rx="1.5" fill="#F59E0B" />

          {/* Rosy face */}
          <circle cx="60" cy="46" r="14" fill="#FDE2C8" />
          {/* Hat */}
          <path d="M44 41 C47 23, 73 21, 79 38 Z" fill={accentHex} />
          <ellipse cx="60" cy="41" rx="17" ry="4.5" fill="#FFFDF7" />
          <circle cx="81" cy="37" r="4.5" fill="#FFFDF7" />

          {/* Fluffy storybook beard */}
          <path
            d="M46 48 C46 66, 74 66, 74 48 C70 53, 50 53, 46 48 Z"
            fill="#FFFDF7"
          />
          {/* Eyes & cheeks */}
          <circle cx="55" cy="44" r="1.7" fill="#1E1B18" />
          <circle cx="65" cy="44" r="1.7" fill="#1E1B18" />
          <circle cx="51" cy="48" r="2.5" fill="#FCA5A5" opacity="0.7" />
          <circle cx="69" cy="48" r="2.5" fill="#FCA5A5" opacity="0.7" />

          {/* Pose-specific prop accent */}
          {pose === "lantern-wave" && (
            <g transform="translate(82, 46)">
              <rect x="2" y="8" width="12" height="16" rx="2" fill="#FEF3C7" stroke="#92400E" strokeWidth="2" />
              <circle cx="8" cy="16" r="3" fill="#F59E0B" />
              <path d="M2 8 L8 2 L14 8 Z" fill="#92400E" />
            </g>
          )}
          {pose === "mailbox-peek" && (
            <g transform="translate(80, 56)">
              <rect x="0" y="6" width="18" height="22" rx="4" fill="#9B1C1C" stroke="#78350F" strokeWidth="1.5" />
              <rect x="3" y="11" width="12" height="3" fill="#FFFDF7" />
              <rect x="8" y="28" width="4" height="10" fill="#78350F" />
            </g>
          )}
          {pose === "scroll-read" && (
            <g transform="translate(22, 62)">
              <rect x="0" y="2" width="22" height="18" rx="2" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.5" />
              <line x1="4" y1="8" x2="18" y2="8" stroke="#92400E" strokeWidth="1.5" />
              <line x1="4" y1="13" x2="16" y2="13" stroke="#92400E" strokeWidth="1.5" />
            </g>
          )}
          {pose === "compass-point" && (
            <g transform="translate(80, 52)">
              <circle cx="10" cy="10" r="9" fill="#FEF3C7" stroke="#92400E" strokeWidth="2" />
              <polygon points="10,3 12,10 10,17 8,10" fill="#9B1C1C" />
            </g>
          )}
          {pose === "ornament-hang" && (
            <g transform="translate(22, 48)">
              <line x1="9" y1="0" x2="9" y2="7" stroke="#92400E" strokeWidth="1.5" />
              <circle cx="9" cy="14" r="7" fill="#14532D" stroke="#F59E0B" strokeWidth="1.5" />
            </g>
          )}
          {pose === "bell-cheer" && (
            <g transform="translate(80, 48)">
              <path d="M10 3 C5 3, 3 8, 2 15 L18 15 C17 8, 15 3, 10 3 Z" fill="#F59E0B" stroke="#78350F" strokeWidth="1.5" />
              <circle cx="10" cy="17" r="2" fill="#78350F" />
            </g>
          )}
          {pose === "sleigh-arrive" && (
            <g transform="translate(18, 72)">
              <path d="M2 12 L24 12 L20 20 L6 20 Z" fill="#78350F" />
              <path d="M0 22 Q14 25 28 19" fill="none" stroke="#F59E0B" strokeWidth="2" />
            </g>
          )}
        </svg>
      </div>
      <figcaption className="sr-only">{SANTA_POSE_LABEL[pose]}</figcaption>
    </figure>
  );
}

export function EventThemeIllustration({
  motif,
  primaryHex,
  secondaryHex,
}: {
  motif: StorybookMotif;
  primaryHex: string;
  secondaryHex: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 80 80"
      className="h-14 w-14 shrink-0"
    >
      <circle
        cx="40"
        cy="40"
        r="36"
        fill="#FFFDF7"
        stroke={primaryHex}
        strokeWidth="2.5"
      />
      <circle
        cx="40"
        cy="40"
        r="30"
        fill="#E6F0F7"
        opacity="0.55"
      />
      {motif === "star" && (
        <polygon
          points="40,14 47,31 65,31 50,42 56,59 40,49 24,59 30,42 15,31 33,31"
          fill={secondaryHex}
          stroke={primaryHex}
          strokeWidth="2"
        />
      )}
      {(motif === "pine" || motif === "wreath") && (
        <g>
          <polygon points="40,14 58,42 22,42" fill={primaryHex} />
          <polygon points="40,26 62,56 18,56" fill={primaryHex} />
          <rect x="36" y="56" width="8" height="10" fill={secondaryHex} />
          <circle cx="40" cy="14" r="3.5" fill="#F59E0B" />
        </g>
      )}
      {(motif === "lantern" || motif === "candle") && (
        <g>
          <rect x="29" y="28" width="22" height="30" rx="3" fill="#FEF3C7" stroke={primaryHex} strokeWidth="2.5" />
          <path d="M27 28 L40 16 L53 28 Z" fill={primaryHex} />
          <circle cx="40" cy="42" r="5" fill="#F59E0B" />
        </g>
      )}
      {(motif === "mailbox" || motif === "scrapbook") && (
        <g>
          <rect x="22" y="24" width="36" height="32" rx="5" fill={primaryHex} />
          <rect x="28" y="32" width="24" height="5" rx="1.5" fill="#FFFDF7" />
          <circle cx="52" cy="46" r="4" fill="#F59E0B" />
        </g>
      )}
      {(motif === "bell" || motif === "telephone") && (
        <g>
          <path d="M40 18 C30 18, 26 28, 23 48 L57 48 C54 28, 50 18, 40 18 Z" fill="#F59E0B" stroke={primaryHex} strokeWidth="2" />
          <circle cx="40" cy="54" r="4.5" fill={primaryHex} />
        </g>
      )}
      {(motif === "compass" || motif === "sleigh" || motif === "gift") && (
        <g>
          <rect x="22" y="26" width="36" height="30" rx="4" fill={primaryHex} />
          <rect x="37" y="26" width="6" height="30" fill="#F59E0B" />
          <rect x="22" y="38" width="36" height="6" fill="#F59E0B" />
        </g>
      )}
    </svg>
  );
}
