export type Region = "america" | "europe" | "asia" | "hmt" | "sea";

export interface RegionConfig {
  id: Region;
  label: string;
  /** UTC offset in hours, e.g. Europe is +1, America is -5. */
  utcOffset: number;
}

export const REGIONS: Record<Region, RegionConfig> = {
  america: { id: "america", label: "America", utcOffset: -5 },
  europe: { id: "europe", label: "Europe", utcOffset: 1 },
  asia: { id: "asia", label: "Asia", utcOffset: 8 },
  hmt: { id: "hmt", label: "HMT", utcOffset: 8 },
  sea: { id: "sea", label: "SEA", utcOffset: 8 },
};

export const REGION_LIST: RegionConfig[] = [
  REGIONS.america,
  REGIONS.europe,
  REGIONS.asia,
  REGIONS.hmt,
  REGIONS.sea,
];

const DEFAULT_REGION: Region = "asia";

/**
 * Server reset is at 4:00 AM local server time. In UTC that's `4 - utcOffset`
 * wrapped into 0-23 (Asia UTC+8 -> 20:00 UTC the previous day).
 */
export function getResetHourUtc(region: Region): number {
  return ((4 - REGIONS[region].utcOffset) % 24 + 24) % 24;
}

/** Next daily reset (4:00 server time) after `now`, or the next weekly one (Monday 4:00 server time). */
export function getNextReset(region: Region, weekly: boolean, now: Date = new Date()): Date {
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), getResetHourUtc(region))
  );
  if (next <= now) next.setUTCDate(next.getUTCDate() + 1);

  if (weekly) {
    const serverDay = new Date(next.getTime() + REGIONS[region].utcOffset * 3_600_000).getUTCDay();
    next.setUTCDate(next.getUTCDate() + ((1 - serverDay + 7) % 7));
  }

  return next;
}

/**
 * The manifest stores one Asia (UTC+8) timestamp per phase boundary. Each
 * region hands off at its own boundary, offset from Asia by the gap between
 * UTC offsets (EU runs 7h behind, NA 13h behind). Both helpers apply that.
 */
function applyRegionalOffset(iso: string, region: Region): string {
  const ASIA_OFFSET = REGIONS.asia.utcOffset; // 8 — the manifest's anchor
  const deltaHours = ASIA_OFFSET - REGIONS[region].utcOffset;
  const base = new Date(iso).getTime();
  return new Date(base + deltaHours * 3_600_000).toISOString();
}

/** Derives a phase's regional start from the manifest's Asia-anchored value. */
export function getRegionalBannerStart(globalStartIso: string, region: Region): string {
  return applyRegionalOffset(globalStartIso, region);
}

/** Derives a phase's regional end from the manifest's Asia-anchored value. */
export function getRegionalBannerEnd(globalEndIso: string, region: Region): string {
  return applyRegionalOffset(globalEndIso, region);
}

/**
 * Detects region from a WuWa UID's leading digit:
 * 5 = America, 6 = Europe, 7 = Asia, 8 = HMT, 9 = SEA.
 * Returns null if the UID doesn't match any known prefix.
 */
export function detectRegionFromUid(uid: string | null | undefined): Region | null {
  if (!uid) return null;
  const first = uid.trim().charAt(0);
  switch (first) {
    case "5": return "america";
    case "6": return "europe";
    case "7": return "asia";
    case "8": return "hmt";
    case "9": return "sea";
    default: return null;
  }
}

const REGION_KEY = "wuwa_tracker_region";
// Whether the region was ever set (UID auto-detect or manual), so an import
// can auto-set it once without overriding the user's choice.
const REGION_SOURCE_KEY = "wuwa_tracker_region_source";

function isRegion(value: string | null): value is Region {
  return value === "america" || value === "europe" || value === "asia" || value === "hmt" || value === "sea";
}

export function loadRegion(): Region {
  if (typeof window === "undefined") return DEFAULT_REGION;
  const raw = localStorage.getItem(REGION_KEY);
  return isRegion(raw) ? raw : DEFAULT_REGION;
}

export function saveRegion(region: Region, source: "auto" | "manual"): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(REGION_KEY, region);
  localStorage.setItem(REGION_SOURCE_KEY, source);
}

export function followRegion(uid: string | null): Region {
  const detected = detectRegionFromUid(uid);
  if (detected && localStorage.getItem(REGION_SOURCE_KEY) !== "manual") saveRegion(detected, "auto");
  return loadRegion();
}

/** True if the region has never been set (default is still in effect). */
export function isRegionUnset(): boolean {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(REGION_SOURCE_KEY) === null;
}