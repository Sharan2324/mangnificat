import type { OrnamentType } from "@/lib/validation/tree-wish-schemas";

export interface OrnamentMetadata {
  type: OrnamentType;
  label: string;
  shortLabel: string;
  symbol: string;
  colorHex: string;
  accentHex: string;
  description: string;
}

export const ORNAMENT_METADATA: Record<OrnamentType, OrnamentMetadata> = {
  CLASSIC_BAUBLE: {
    type: "CLASSIC_BAUBLE",
    label: "Classic Bauble",
    shortLabel: "Bauble",
    symbol: "●",
    colorHex: "#9b1c2c",
    accentHex: "#f3d9a4",
    description: "Traditional crimson glass sphere with gold cap",
  },
  HEART: {
    type: "HEART",
    label: "Crimson Heart",
    shortLabel: "Heart",
    symbol: "♥",
    colorHex: "#b91c1c",
    accentHex: "#fecdd3",
    description: "Warm heart keepsake of fellowship",
  },
  GIFT: {
    type: "GIFT",
    label: "Wrapped Gift",
    shortLabel: "Gift",
    symbol: "❖",
    colorHex: "#0f766e",
    accentHex: "#fde68a",
    description: "Festive gift box tied with gold ribbon",
  },
  STAR: {
    type: "STAR",
    label: "Bethlehem Star",
    shortLabel: "Star",
    symbol: "★",
    colorHex: "#b45309",
    accentHex: "#fef08a",
    description: "Shining five-point golden star",
  },
  BOW: {
    type: "BOW",
    label: "Velvet Bow",
    shortLabel: "Bow",
    symbol: "⋈",
    colorHex: "#881337",
    accentHex: "#f5d0fe",
    description: "Burgundy velvet ribbon bow",
  },
  SNOWFLAKE: {
    type: "SNOWFLAKE",
    label: "Frost Snowflake",
    shortLabel: "Snowflake",
    symbol: "❄",
    colorHex: "#0369a1",
    accentHex: "#e0f2fe",
    description: "Six-fold winter crystal",
  },
  BELL: {
    type: "BELL",
    label: "Choir Bell",
    shortLabel: "Bell",
    symbol: "🔔",
    colorHex: "#a16207",
    accentHex: "#fef3c7",
    description: "Brass Christmas bell",
  },
  CANDY_CANE: {
    type: "CANDY_CANE",
    label: "Candy Cane",
    shortLabel: "Candy Cane",
    symbol: "J",
    colorHex: "#be123c",
    accentHex: "#ffffff",
    description: "Peppermint-striped holiday cane",
  },
  PINECONE: {
    type: "PINECONE",
    label: "Woodland Pinecone",
    shortLabel: "Pinecone",
    symbol: "♠",
    colorHex: "#78350f",
    accentHex: "#fde68a",
    description: "Frosted evergreen pinecone",
  },
  MUG: {
    type: "MUG",
    label: "Cocoa Mug",
    shortLabel: "Mug",
    symbol: "☕",
    colorHex: "#7c2d12",
    accentHex: "#fed7aa",
    description: "Warm spiced cocoa mug",
  },
  ROCKING_HORSE: {
    type: "ROCKING_HORSE",
    label: "Rocking Horse",
    shortLabel: "Horse",
    symbol: "♞",
    colorHex: "#92400e",
    accentHex: "#fef3c7",
    description: "Carved wooden storybook horse",
  },
  CMS_LOGO: {
    type: "CMS_LOGO",
    label: "CMS Crest",
    shortLabel: "CMS",
    symbol: "✦",
    colorHex: "#54182f",
    accentHex: "#d6b477",
    description: "Official CMS crest medallion",
  },
  CHOIR_WINDOW: {
    type: "CHOIR_WINDOW",
    label: "Choir Window",
    shortLabel: "Choir",
    symbol: "⛪",
    colorHex: "#1e3a8a",
    accentHex: "#fde68a",
    description: "Stained-glass carolers' arch",
  },
  MAGNIFICAT: {
    type: "MAGNIFICAT",
    label: "Magnificat Seal",
    shortLabel: "Magnificat",
    symbol: "✧",
    colorHex: "#6b1d3a",
    accentHex: "#e8cea0",
    description: "Magnificat 2026 commemorative seal",
  },
};
