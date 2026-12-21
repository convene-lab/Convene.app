import { TrackerState, BannerType, BannerMap, BANNER_TYPES } from "../domain/types";
import { processRecords, replayPulls } from "../domain/wuwa";

const STATE_KEY  = "wuwa_tracker_state";
const LEGACY_KEY = "wuwa_tracker_v1";

export function emptyState(): TrackerState {
  const banners = {} as BannerMap;
  for (const type of BANNER_TYPES) {
    banners[type] = processRecords([], type);
  }
  return { playerId: null, lastImported: null, banners };
}

function migrateLegacyIfNeeded(): void {
  if (typeof window === "undefined") return;
  if (localStorage.getItem(STATE_KEY)) return;

  const v1 = localStorage.getItem(LEGACY_KEY);
  if (v1) {
    localStorage.setItem(STATE_KEY, v1);
    localStorage.removeItem(LEGACY_KEY);
    return;
  }

  try {
    const activeId = localStorage.getItem("wuwa_profile_active");
    if (activeId) {
      const profileData = localStorage.getItem(`wuwa_profile_${activeId}`);
      if (profileData) {
        localStorage.setItem(STATE_KEY, profileData);
      }
      const profilesMeta = localStorage.getItem("wuwa_profiles");
      if (profilesMeta) {
        const profiles = JSON.parse(profilesMeta) as { id: string }[];
        for (const p of profiles) {
          localStorage.removeItem(`wuwa_profile_${p.id}`);
        }
        localStorage.removeItem("wuwa_profiles");
      }
      localStorage.removeItem("wuwa_profile_active");
    }
  } catch {
  }
}

function isValidPull(p: unknown): boolean {
  if (typeof p !== "object" || p === null) return false;
  const r = p as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.name === "string" &&
    typeof r.qualityLevel === "number" &&
    typeof r.time === "string" &&
    !Number.isNaN(new Date(r.time).getTime())
  );
}

function coerceState(parsed: unknown): TrackerState {
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return emptyState();
  const raw = parsed as Partial<TrackerState>;
  const rawBanners: Partial<Record<BannerType, unknown>> =
      typeof raw.banners === "object" && raw.banners !== null && !Array.isArray(raw.banners)
          ? (raw.banners as Partial<Record<BannerType, unknown>>)
          : {};

  const banners = {} as BannerMap;
  for (const type of BANNER_TYPES) {
    const entry = rawBanners[type];
    if (typeof entry === "object" && entry !== null && Array.isArray((entry as { pulls?: unknown }).pulls)) {
      const stats = entry as BannerMap[BannerType];
      const valid = stats.pulls.filter(isValidPull);
      // Drop malformed rows (hand-edited or corrupted data) and rebuild the stats from what's left.
      banners[type] = valid.length === stats.pulls.length ? stats : replayPulls(valid, type);
    } else {
      banners[type] = processRecords([], type);
    }
  }

  return {
    playerId: typeof raw.playerId === "string" ? raw.playerId : null,
    lastImported: typeof raw.lastImported === "string" ? raw.lastImported : null,
    banners,
  };
}

// Parsing + coercing the saved state is the expensive part of a load, so
// reuse the last result while the stored string is unchanged.
let cachedRaw: string | null = null;
let cachedState: TrackerState | null = null;

export function loadState(): TrackerState {
  if (typeof window === "undefined") return emptyState();
  migrateLegacyIfNeeded();
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return emptyState();
    if (raw === cachedRaw && cachedState) return cachedState;
    const parsed = coerceState(JSON.parse(raw));
    cachedRaw = raw;
    cachedState = parsed;
    return parsed;
  } catch {
    return emptyState();
  }
}

/** Returns false when the browser refused the write (storage full or unavailable). */
export function saveState(state: TrackerState): boolean {
  if (typeof window === "undefined") return false;
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STATE_KEY);
}

export type { BannerType };