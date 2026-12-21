import {
  BANNER_TYPES,
  BannerMap,
  BannerStats,
  BannerType,
  ConveneBackupExport,
  ConveneRecord,
  TrackerState,
  WuwaPalExport,
  WuwaTrackerExport,
  WuwaTrackerPull,
  isWeaponBanner,
  inferResourceType,
} from "../domain/types";
import { processRecords } from "../domain/wuwa";
import { appendPullsToBanner } from "../domain/merge";

/** Maps Kuro's `cardPoolType` (used by both the live API and WuwaTracker) to our banner types. */
const POOL_TYPE_TO_BANNER: Record<number, BannerType> = {
  1: "featured_resonator",
  2: "featured_weapon",
  3: "standard_resonator",
  4: "standard_weapon",
  5: "novice",
  6: "beginner_choice",
  7: "giveback",
  8: "new_voyage_resonator",
  9: "new_voyage_weapon",
  10: "collab_resonator",
  11: "collab_weapon",
  12: "reverb_resonator",
  13: "reverb_weapon",
};

/** Maps WuWaPal's banner name strings to our banner types. */
const WUWAPAL_BANNER_MAP: Record<string, BannerType> = {
  featured_resonator: "featured_resonator",
  featured_weapon: "featured_weapon",
  standard_resonator: "standard_resonator",
  standard_weapon: "standard_weapon",
  novice: "novice",
  beginner: "beginner_choice",
  beginner_choice: "beginner_choice",
  giveback_event: "giveback",
  giveback: "giveback",
  collab_resonator: "collab_resonator",
  collab_weapon: "collab_weapon",
  reverb_resonator: "reverb_resonator",
  reverb_weapon: "reverb_weapon",
};

export interface ParsedImport {
  playerId: string | null;
  /** Freshly-computed per-banner stats from only the imported file. */
  banners: BannerMap;
}

export interface ImportResult {
  ok: true;
  state: TrackerState;
  /** Number of pulls added beyond what was already stored. */
  added: number;
}

function emptyBannerMap(): BannerMap {
  const banners = {} as BannerMap;
  for (const type of BANNER_TYPES) {
    banners[type] = processRecords([], type);
  }
  return banners;
}

// Parsers run on user-picked files: an unexpected shape means "not this
// format" (return null so the caller can try the next one), never a crash.
function guarded(parse: (text: string) => ParsedImport | null): (text: string) => ParsedImport | null {
  return (text) => {
    try {
      return parse(text);
    } catch {
      return null;
    }
  };
}

// WuwaTracker export (`{ playerId, pulls: WuwaTrackerPull[] }`)

export const parseWuwaTracker = guarded(function (text: string): ParsedImport | null {
  let data: WuwaTrackerExport;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data.pulls || !Array.isArray(data.pulls)) return null;

  const sorted = [...data.pulls].sort((a, b) => {
    const td = new Date(a.time).getTime() - new Date(b.time).getTime();
    return td !== 0 ? td : a.group - b.group;
  });

  const grouped = Object.fromEntries(
    BANNER_TYPES.map((t) => [t, [] as WuwaTrackerPull[]])
  ) as Record<BannerType, WuwaTrackerPull[]>;
  for (const pull of sorted) {
    const banner = POOL_TYPE_TO_BANNER[pull.cardPoolType];
    if (banner) grouped[banner].push(pull);
  }

  const banners = emptyBannerMap();
  for (const bannerType of BANNER_TYPES) {
    const records: ConveneRecord[] = grouped[bannerType].map((p) => ({
      cardPoolType: String(p.cardPoolType),
      resourceId: p.resourceId ?? 0,
      qualityLevel: p.qualityLevel,
      resourceType:
        inferResourceType(p.resourceId) ??
        (isWeaponBanner(bannerType) ? "Weapon" : "Resonator"),
      name: p.name,
      count: 1,
      time: p.time,
      group: p.group,
    }));
    banners[bannerType] = processRecords([...records].reverse(), bannerType);
  }

  return { playerId: data.playerId ?? null, banners };
});

// WuWaPal export (`{ active, banners: [{ name, items: [{n,q,t,c}] }] }`)

export const parseWuwaPal = guarded(function (text: string): ParsedImport | null {
  let data: WuwaPalExport;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data.banners || !Array.isArray(data.banners)) return null;

  const grouped = Object.fromEntries(
    BANNER_TYPES.map((t) => [t, [] as ConveneRecord[]])
  ) as Record<BannerType, ConveneRecord[]>;

  for (const banner of data.banners) {
    const bannerType = WUWAPAL_BANNER_MAP[banner.name];
    if (!bannerType || !banner.items) continue;
    for (const item of banner.items) {
      grouped[bannerType].push({
        cardPoolType: bannerType,
        resourceId: 0,
        qualityLevel: item.q,
        resourceType: item.c === "r" ? "Resonator" : "Weapon",
        name: item.n,
        count: 1,
        time: item.t,
      });
    }
  }

  const banners = emptyBannerMap();
  for (const bannerType of BANNER_TYPES) {
    banners[bannerType] = processRecords([...grouped[bannerType]].reverse(), bannerType);
  }

  return { playerId: data.active ?? null, banners };
});

// This app's own backup format (`{ v, exportedAt, playerId, banners }`)

export const parseConveneBackup = guarded(function (text: string): ParsedImport | null {
  let data: ConveneBackupExport;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data.banners) return null;

  const banners = emptyBannerMap();
  for (const bannerType of BANNER_TYPES) {
    const b = data.banners[bannerType];
    if (!b) continue;
    const records: ConveneRecord[] = (b.pulls ?? []).map((p) => ({
      cardPoolType: bannerType,
      resourceId: p.resourceId ?? 0,
      qualityLevel: p.qualityLevel,
      resourceType:
        p.resourceType ??
        inferResourceType(p.resourceId) ??
        (isWeaponBanner(p.bannerType ?? bannerType) ? "Weapon" : "Resonator"),
      name: p.name,
      count: 1,
      time: p.time,
    }));
    banners[bannerType] = processRecords(records, bannerType);
  }

  return { playerId: data.playerId ?? null, banners };
});

// Apply a parsed import on top of existing state

export interface MergeMode {
  /**
   * "append" merges new pulls into existing history (legacy trackers export a snapshot).
   * "replace" overwrites a banner's stats (full backups already hold the merged history).
   */
  mode: "append" | "replace";
}

/**
 * Apply a `ParsedImport` to the current tracker state, returning the new
 * state and how many new pulls were added.
 */
export function applyImport(
  existing: TrackerState,
  parsed: ParsedImport,
  { mode }: MergeMode
): ImportResult {
  const oldTotal = existing.lastImported
    ? BANNER_TYPES.reduce((sum, t) => sum + (existing.banners[t]?.totalPulls ?? 0), 0)
    : 0;

  const banners = {} as BannerMap;
  for (const bannerType of BANNER_TYPES) {
    const newStats = parsed.banners[bannerType];
    const oldStats = existing.banners[bannerType];

    if (mode === "replace" || !oldStats || !existing.lastImported) {
      banners[bannerType] = newStats;
    } else {
      banners[bannerType] = appendPullsToBanner(oldStats, newStats as BannerStats);
    }
  }

  const newTotal = BANNER_TYPES.reduce((sum, t) => sum + (banners[t]?.totalPulls ?? 0), 0);

  return {
    ok: true,
    state: {
      playerId: parsed.playerId || existing.playerId || null,
      lastImported: new Date().toISOString(),
      banners,
    },
    added: Math.max(0, newTotal - oldTotal),
  };
}