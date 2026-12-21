// Banner configuration

export type BannerType =
  | "featured_resonator"
  | "featured_weapon"
  | "standard_resonator"
  | "standard_weapon"
  | "novice"
  | "beginner_choice"
  | "giveback"
  | "new_voyage_resonator"
  | "new_voyage_weapon"
  | "collab_resonator"
  | "collab_weapon"
  | "reverb_resonator"
  | "reverb_weapon";

export interface BannerConfig {
  type: BannerType;
  label: string;
  /** Kuro's `cardPoolType` IDs that map to this banner. */
  poolTypeIds: number[];
  hardPity: number;
  softPityStart: number;
  /** Whether 5★ pulls on this banner are subject to a 50/50. */
  has5050: boolean;
  /**
   * Tracked (imported, stored, counted in history) but not shown as a tab or
   * pity card: Novice, Beginner's Choice and Giveback.
   */
  hidden?: boolean;
}

export const BANNER_CONFIGS: Record<BannerType, BannerConfig> = {
  featured_resonator: {
    type: "featured_resonator",
    label: "Featured Resonator",
    poolTypeIds: [1],
    hardPity: 80,
    softPityStart: 65,
    has5050: true
  },
  featured_weapon: {
    type: "featured_weapon",
    label: "Featured Weapon",
    poolTypeIds: [2],
    hardPity: 80,
    softPityStart: 65,
    has5050: false
  },
  standard_resonator: {
    type: "standard_resonator",
    label: "Standard Resonator",
    poolTypeIds: [3],
    hardPity: 80,
    softPityStart: 65,
    has5050: false
  },
  standard_weapon: {
    type: "standard_weapon",
    label: "Standard Weapon",
    poolTypeIds: [4],
    hardPity: 80,
    softPityStart: 65,
    has5050: false
  },
  // Novice: one-time banner, 50-pull hard pity, no 50/50.
  novice: {
    type: "novice",
    label: "Novice Convene",
    poolTypeIds: [5],
    hardPity: 50,
    softPityStart: 40,
    has5050: false,
    hidden: true,
  },
  // Beginner's Choice: one-time banner, 80-pull hard pity, no 50/50.
  beginner_choice: {
    type: "beginner_choice",
    label: "Beginner's Choice Convene",
    poolTypeIds: [6],
    hardPity: 80,
    softPityStart: 65,
    has5050: false,
    hidden: true,
  },
  // Giveback: tracked but not shown in the UI.
  giveback: {
    type: "giveback",
    label: "Giveback Event Convene",
    poolTypeIds: [7],
    hardPity: 80,
    softPityStart: 65,
    has5050: false,
    hidden: true,
  },
  // New Voyage: tracked but not shown in the UI. Pity values are unconfirmed.
  new_voyage_resonator: {
    type: "new_voyage_resonator",
    label: "New Voyage Resonator Convene",
    poolTypeIds: [8],
    hardPity: 80,
    softPityStart: 65,
    has5050: false,
    hidden: true,
  },
  new_voyage_weapon: {
    type: "new_voyage_weapon",
    label: "New Voyage Weapon Convene",
    poolTypeIds: [9],
    hardPity: 80,
    softPityStart: 65,
    has5050: false,
    hidden: true,
  },
  collab_resonator: {
    type: "collab_resonator",
    label: "Collab Resonator",
    poolTypeIds: [10],
    hardPity: 80,
    softPityStart: 65,
    has5050: true
  },
  collab_weapon: {
    type: "collab_weapon",
    label: "Collab Weapon",
    poolTypeIds: [11],
    hardPity: 80,
    softPityStart: 65,
    has5050: false
  },
  reverb_resonator: {
    type: "reverb_resonator",
    label: "Reverb Resonator",
    poolTypeIds: [12],
    hardPity: 80,
    softPityStart: 65,
    has5050: true
  },
  reverb_weapon: {
    type: "reverb_weapon",
    label: "Reverb Weapon",
    poolTypeIds: [13],
    hardPity: 80,
    softPityStart: 65,
    has5050: false
  },
};

export const BANNER_TYPES: BannerType[] = [
  "featured_resonator",
  "featured_weapon",
  "standard_resonator",
  "standard_weapon",
  "novice",
  "beginner_choice",
  "giveback",
  "new_voyage_resonator",
  "new_voyage_weapon",
  "collab_resonator",
  "collab_weapon",
  "reverb_resonator",
  "reverb_weapon",
];

/**
 * Standard (non-featured) 5★ resonators available on featured banners.
 * Pulling one of these on a featured banner means you lost the 50/50.
 * Update whenever Kuro adds a new permanent standard character.
 */
export const STANDARD_5STAR_NAMES = new Set([
  "Verina", "Jianxin", "Calcharo", "Encore", "Lingyang",
]);

/** True for banners whose pulls are weapons rather than resonators. */
export function isWeaponBanner(bannerType: BannerType): boolean {
  return (
    bannerType === "featured_weapon" ||
    bannerType === "standard_weapon" ||
    bannerType === "new_voyage_weapon" ||
    bannerType === "collab_weapon" ||
    bannerType === "reverb_weapon"
  );
}

/**
 * Fallback for sources without Kuro's `resourceType`: weapon resourceIds are
 * 8 digits (21020043), resonator ids are 4 (1102).
 */
export function inferResourceType(resourceId: number | null | undefined): "Resonator" | "Weapon" | null {
  if (!resourceId) return null;
  return resourceId >= 10_000_000 ? "Weapon" : "Resonator";
}

// Pull / banner stats

export interface Pull {
  id: string;
  name: string;
  resourceType: string;
  qualityLevel: number;
  resourceId: number;
  time: string;
  pullNumber: number;
  pityNumber: number;
  bannerType: BannerType;
  /**
   * Kuro's within-batch position (1-10 for a 10-pull). Separates a genuine
   * same-batch duplicate from a repeated record. Undefined when the source
   * doesn't supply it, so dedup must not rely on it alone.
   */
  group?: number;
  /**
   * Only meaningful for 5★ pulls on banners with `has5050`.
   * - `true`  → won the 50/50 (got the featured unit)
   * - `false` → lost the 50/50 (got a standard unit)
   * - `undefined` → no 50/50 applies (guaranteed pull, or non-5050 banner)
   */
  wonFiftyFifty?: boolean;
}

export interface BannerStats {
  bannerType: BannerType;
  pulls: Pull[];
  currentPity: number;
  isGuaranteed: boolean;
  totalPulls: number;
  fiveStarCount: number;
  fourStarCount: number;
  avgPullsPer5Star: number | null;
  lastFiveStar: Pull | null;
}

export type BannerMap = Record<BannerType, BannerStats>;

export interface TrackerState {
  playerId: string | null;
  lastImported: string | null;
  banners: BannerMap;
}

// Raw record shape returned by Kuro's gacha API

export interface ConveneRecord {
  cardPoolType: string;
  resourceId: number;
  qualityLevel: number;
  resourceType: string;
  name: string;
  count: number;
  time: string;
  group?: number;
}

// Import status (shown in ImportModal)

export type ImportStatus =
  | { type: "idle" }
  | { type: "loading" }
  | { type: "success"; playerId: string }
  | { type: "error"; message: string };

// Third-party export formats this app can import

/** A single pull as stored by the WuwaTracker browser extension export. */
export interface WuwaTrackerPull {
  cardPoolType: number;
  resourceId: number | null;
  qualityLevel: number;
  name: string;
  time: string;
  group: number;
}

export interface WuwaTrackerExport {
  playerId: string;
  pulls: WuwaTrackerPull[];
}

/** A single pull as stored inside a WuwaPal banner entry. */
export interface WuwaPalItem {
  /** name */
  n: string;
  /** quality level (3-5) */
  q: number;
  /** ISO time */
  t: string;
  /** category: "r" = resonator, anything else = weapon */
  c: string;
}

export interface WuwaPalBanner {
  name: string;
  items: WuwaPalItem[];
}

export interface WuwaPalExport {
  active?: string;
  banners: WuwaPalBanner[];
}

/** This app's own compact backup format (produced by SettingsModal export). */
export interface ConveneBackupPull {
  name: string;
  qualityLevel: number;
  resourceId: number;
  time: string;
  bannerType: BannerType;
  /** Absent in backups made before v2; restore falls back to inference. */
  resourceType?: string;
}

export interface ConveneBackupExport {
  v: number;
  exportedAt: string;
  playerId: string | null;
  banners: Partial<Record<BannerType, { pulls: ConveneBackupPull[] }>>;
}