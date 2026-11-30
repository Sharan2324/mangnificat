import type { CountdownPhase } from "@/lib/festival/days";

/**
 * Painterly 2D retro storybook SVG illustration of a snow-dusted Christmas Eve
 * village at sunset. Uses separate intentional desktop/tablet panorama and
 * compact mobile framing so no key landmarks crop awkwardly on smaller screens.
 */
export function ChristmasEveVillageScene({
  phase,
  motionPaused = false,
}: {
  phase: CountdownPhase;
  motionPaused?: boolean;
}) {
  const isFestivalGlowing = phase === "LIVE";

  return (
    <figure
      data-scene-motion={motionPaused ? "paused" : "active"}
      className="relative overflow-hidden rounded-xl border border-[#C89D54] bg-[#FDF8EE] shadow-sm"
    >
      {/* Desktop & Tablet Panorama (aspect 1200 x 340) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 340"
        className="countdown-village-svg hidden h-auto w-full sm:block"
      >
        <defs>
          <linearGradient id="cd-sunset-sky" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1E3A5F" />
            <stop offset="38%" stopColor="#6D4456" />
            <stop offset="72%" stopColor="#D68B64" />
            <stop offset="100%" stopColor="#F8DEC0" />
          </linearGradient>
          <radialGradient id="cd-horizon-glow" cx="72%" cy="68%" r="42%">
            <stop
              offset="0%"
              stopColor={isFestivalGlowing ? "#FDE68A" : "#FCE7B2"}
              stopOpacity={isFestivalGlowing ? "0.9" : "0.68"}
            />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="cd-snow-hill-far" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#EAF2F8" />
            <stop offset="100%" stopColor="#CBDCEB" />
          </linearGradient>
          <linearGradient id="cd-snow-ground" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFDF7" />
            <stop offset="100%" stopColor="#EFE4CF" />
          </linearGradient>
        </defs>

        {/* Warm Twilight Sunset Sky & Horizon Wash */}
        <rect width="1200" height="340" fill="url(#cd-sunset-sky)" />
        <rect width="1200" height="340" fill="url(#cd-horizon-glow)" />

        {/* Storybook Stars */}
        <g className="countdown-village-stars">
          <circle cx="110" cy="48" r="2.5" fill="#FDE68A" />
          <circle cx="245" cy="74" r="2" fill="#FFFDF7" opacity="0.9" />
          <circle cx="420" cy="44" r="2.8" fill="#FDE68A" />
          <circle cx="565" cy="64" r="2" fill="#FFFDF7" opacity="0.85" />
          <circle cx="715" cy="40" r="2.4" fill="#FDE68A" />
          <circle cx="885" cy="52" r="3" fill="#FDE68A" />
          <circle cx="1040" cy="46" r="2.2" fill="#FFFDF7" opacity="0.9" />
        </g>

        {/* Distant Pine Ridge */}
        <path
          d="M0 240 Q180 185 380 215 T780 205 T1200 225 L1200 340 L0 340 Z"
          fill="#2B4257"
          opacity="0.72"
        />

        {/* Far Rolling Snow Hills */}
        <path
          d="M0 250 Q230 205 490 238 T940 225 T1200 245 L1200 340 L0 340 Z"
          fill="url(#cd-snow-hill-far)"
        />

        {/* Silhouette Evergreen Pine Grove */}
        <g fill="#1B4332">
          <polygon points="62,250 86,184 110,250" />
          <polygon points="88,255 118,170 148,255" />
          <polygon points="365,248 390,185 415,248" />
          <polygon points="402,252 434,174 466,252" />
          <polygon points="645,250 676,166 707,250" />
          <polygon points="688,255 718,184 748,255" />
          <polygon points="1032,248 1062,172 1092,248" />
          <polygon points="1076,252 1104,186 1132,252" />
        </g>

        {/* Snow Tips on Pines */}
        <g fill="#FFFDF7" opacity="0.92">
          <polygon points="118,170 108,196 128,196" />
          <polygon points="434,174 424,200 444,200" />
          <polygon points="676,166 666,194 686,194" />
          <polygon points="1062,172 1052,198 1072,198" />
        </g>

        {/* Cozy Village Cottages (Left & Center-Left) */}
        <g>
          {/* Cottage 1 */}
          <rect x="175" y="216" width="84" height="54" rx="2" fill="#8C5132" />
          <polygon points="167,218 217,178 267,218" fill="#7F1D1D" />
          <path d="M167 218 L217 178 L267 218 L256 218 L217 187 L178 218 Z" fill="#FFFDF7" />
          <rect x="234" y="182" width="11" height="22" fill="#5C3422" />
          <circle cx="242" cy="172" r="5" fill="#FDE68A" opacity="0.45" />
          <rect x="190" y="232" width="20" height="18" rx="2" fill="#FDE68A" stroke="#5C3422" strokeWidth="2" />
          <rect x="224" y="232" width="20" height="18" rx="2" fill="#FDE68A" stroke="#5C3422" strokeWidth="2" />
          <line x1="200" y1="232" x2="200" y2="250" stroke="#78350F" strokeWidth="1.5" />
          <line x1="190" y1="241" x2="210" y2="241" stroke="#78350F" strokeWidth="1.5" />

          {/* Cottage 2 */}
          <rect x="278" y="226" width="72" height="44" rx="2" fill="#A66B47" />
          <polygon points="270,228 314,194 358,228" fill="#14532D" />
          <path d="M270 228 L314 194 L358 228 L348 228 L314 202 L280 228 Z" fill="#FFFDF7" />
          <rect x="292" y="238" width="16" height="16" rx="1.5" fill="#FDE68A" stroke="#5C3422" strokeWidth="1.8" />
          <rect x="320" y="236" width="14" height="34" rx="1.5" fill="#7F1D1D" />
        </g>

        {/* Illuminated Magnificat Village Tree & Archway Destination (Right-Center) */}
        <g>
          {/* Warm glow behind destination tree */}
          <circle
            cx="890"
            cy="210"
            r={isFestivalGlowing ? 82 : 66}
            fill="#FDE68A"
            opacity={isFestivalGlowing ? 0.36 : 0.24}
          />
          {/* Village Christmas Tree */}
          <rect x="883" y="246" width="14" height="26" fill="#5C3422" />
          <polygon points="890,136 846,204 934,204" fill="#14532D" />
          <polygon points="890,164 838,234 942,234" fill="#1E5B3A" />
          <polygon points="890,192 830,256 950,256" fill="#14532D" />
          {/* Golden ornaments */}
          <circle cx="876" cy="196" r="3.5" fill="#FDE68A" />
          <circle cx="904" cy="210" r="3.8" fill="#F59E0B" />
          <circle cx="868" cy="236" r="3.8" fill="#DC2626" />
          <circle cx="912" cy="242" r="3.8" fill="#FDE68A" />
          {/* Bethlehem Star on Tree */}
          <polygon
            className="countdown-village-star-beacon"
            points="890,118 894,129 906,130 897,137 900,148 890,142 880,148 883,137 874,130 886,129"
            fill="#F59E0B"
            stroke="#FFFDF7"
            strokeWidth="1"
          />

          {/* Village Gathering Hall */}
          <rect x="945" y="210" width="90" height="60" rx="3" fill="#FFFDF7" stroke="#C89D54" strokeWidth="2" />
          <polygon points="938,212 990,174 1042,212" fill="#9B1C1C" />
          <path d="M938 212 L990 174 L1042 212 L1030 212 L990 183 L950 212 Z" fill="#FFFDF7" />
          <rect x="962" y="226" width="18" height="24" rx="9" fill="#FDE68A" stroke="#78350F" strokeWidth="1.5" />
          <rect x="1000" y="226" width="18" height="24" rx="9" fill="#FDE68A" stroke="#78350F" strokeWidth="1.5" />
        </g>

        {/* Foreground Snow Drift & Winding Village Trail */}
        <path
          d="M0 264 Q260 250 560 266 T1200 258 L1200 340 L0 340 Z"
          fill="url(#cd-snow-ground)"
        />
        <path
          d="M40 340 C260 302, 460 296, 650 308 C790 316, 855 282, 895 268 L926 268 C896 296, 822 332, 668 332 C495 332, 310 318, 130 340 Z"
          fill="#E8D8BE"
          opacity="0.88"
        />

        {/* Warm Lantern Posts along Trail */}
        {[515, 665, 795].map((x) => (
          <g key={x} transform={`translate(${x}, 244)`}>
            <rect x="5" y="14" width="4" height="32" fill="#5C3422" />
            <circle cx="7" cy="11" r="11" fill="#FDE68A" opacity="0.35" />
            <rect x="2" y="4" width="10" height="12" rx="2" fill="#FEF3C7" stroke="#78350F" strokeWidth="1.5" />
          </g>
        ))}
      </svg>

      {/* Mobile Compact Focal Scene (aspect 520 x 210) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 520 210"
        className="countdown-village-svg block h-auto w-full sm:hidden"
      >
        <defs>
          <linearGradient id="cd-mobile-sky" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1E3A5F" />
            <stop offset="46%" stopColor="#7A424E" />
            <stop offset="82%" stopColor="#D68B64" />
            <stop offset="100%" stopColor="#F8DEC0" />
          </linearGradient>
          <linearGradient id="cd-mobile-snow" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFDF7" />
            <stop offset="100%" stopColor="#EFE4CF" />
          </linearGradient>
        </defs>

        <rect width="520" height="210" fill="url(#cd-mobile-sky)" />
        <g className="countdown-village-stars">
          <circle cx="66" cy="36" r="2.2" fill="#FDE68A" />
          <circle cx="194" cy="28" r="2.5" fill="#FFFDF7" />
          <circle cx="348" cy="34" r="2.8" fill="#FDE68A" />
          <circle cx="445" cy="48" r="2" fill="#FFFDF7" />
        </g>

        <path
          d="M0 148 Q160 116 320 138 T520 136 L520 210 L0 210 Z"
          fill="#E2EDF7"
        />

        {/* Frosted Pines */}
        <g fill="#1B4332">
          <polygon points="32,158 58,92 84,158" />
          <polygon points="212,152 238,88 264,152" />
          <polygon points="444,156 470,94 496,156" />
        </g>

        {/* Cottage */}
        <rect x="86" y="122" width="76" height="44" rx="2" fill="#8C5132" />
        <polygon points="78,124 124,90 170,124" fill="#7F1D1D" />
        <path d="M78 124 L124 90 L170 124 L158 124 L124 98 L90 124 Z" fill="#FFFDF7" />
        <rect x="100" y="135" width="18" height="16" rx="2" fill="#FDE68A" stroke="#5C3422" strokeWidth="1.5" />
        <rect x="132" y="135" width="18" height="16" rx="2" fill="#FDE68A" stroke="#5C3422" strokeWidth="1.5" />

        {/* Illuminated Magnificat Tree */}
        <circle
          cx="355"
          cy="120"
          r={isFestivalGlowing ? 52 : 42}
          fill="#FDE68A"
          opacity={isFestivalGlowing ? 0.36 : 0.24}
        />
        <rect x="349" y="148" width="12" height="20" fill="#5C3422" />
        <polygon points="355,66 322,114 388,114" fill="#14532D" />
        <polygon points="355,88 314,136 396,136" fill="#1E5B3A" />
        <polygon points="355,108 308,154 402,154" fill="#14532D" />
        <polygon
          className="countdown-village-star-beacon"
          points="355,51 359,60 369,61 361,67 364,77 355,71 346,77 349,67 341,61 351,60"
          fill="#F59E0B"
          stroke="#FFFDF7"
          strokeWidth="1"
        />

        {/* Foreground Snow Trail */}
        <path
          d="M0 160 Q220 148 520 156 L520 210 L0 210 Z"
          fill="url(#cd-mobile-snow)"
        />
        <path
          d="M36 210 C150 182, 275 184, 345 162 L366 162 C310 192, 198 198, 95 210 Z"
          fill="#E8D8BE"
        />
      </svg>

      <figcaption className="sr-only">
        Illustrated retro storybook panorama of Santa&apos;s snow-covered Christmas
        Eve village glowing at twilight beneath evergreen pines, cottages, and
        the illuminated Magnificat tree leading into December 1–12, 2026.
      </figcaption>
    </figure>
  );
}
