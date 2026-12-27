import { TrackerState, BannerType, BannerMap, BANNER_TYPES } from "../domain/types";
import { processRecords, replayPulls } from "../domain/wuwa";

const STATE_KEY  = "wuwa_tracker_state";
const LEGACY_KEY = "wuwa_tracker_v1";
const ACCOUNTS_KEY = "convene_accounts";
// The first account keeps STATE_KEY, so existing data needs no migration.
const MAIN_ID = "main";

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

interface AccountIndex {
  active: string;
  ids: string[];
}

export interface Account {
  id: string;
  playerId: string | null;
  pulls: number;
  active: boolean;
}

function keyFor(id: string): string {
  return id === MAIN_ID ? STATE_KEY : `convene_state_${id}`;
}

function loadIndex(): AccountIndex {
  try {
    const parsed = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? "null") as AccountIndex | null;
    if (parsed && Array.isArray(parsed.ids) && parsed.ids.includes(parsed.active)) return parsed;
  } catch {
  }
  return { active: MAIN_ID, ids: [MAIN_ID] };
}

function saveIndex(index: AccountIndex): void {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(index));
}

function readAccount(id: string): TrackerState {
  try {
    const raw = localStorage.getItem(keyFor(id));
    return raw ? coerceState(JSON.parse(raw)) : emptyState();
  } catch {
    return emptyState();
  }
}

function countPulls(state: TrackerState): number {
  return BANNER_TYPES.reduce((sum, t) => sum + (state.banners[t]?.totalPulls ?? 0), 0);
}

export function activeAccountId(): string {
  return typeof window === "undefined" ? MAIN_ID : loadIndex().active;
}

export function listAccounts(): Account[] {
  if (typeof window === "undefined") return [];
  migrateLegacyIfNeeded();
  const { active, ids } = loadIndex();
  return ids.map((id) => {
    const state = readAccount(id);
    return { id, playerId: state.playerId, pulls: countPulls(state), active: id === active };
  });
}

export function switchAccount(id: string): void {
  const index = loadIndex();
  if (index.ids.includes(id)) saveIndex({ ...index, active: id });
}

export function addAccount(): string {
  const index = loadIndex();
  const id = `${Date.now().toString(36)}${index.ids.length}`;
  saveIndex({ active: id, ids: [...index.ids, id] });
  return id;
}

export function removeAccount(id: string): void {
  const index = loadIndex();
  const ids = index.ids.filter((x) => x !== id);
  if (ids.length === 0 || ids.length === index.ids.length) return;
  localStorage.removeItem(keyFor(id));
  saveIndex({ ids, active: index.active === id ? ids[0] : index.active });
}

/**
 * Makes the account that owns `playerId` active, creating one if the active
 * account belongs to someone else. Returns true if the active account changed.
 */
export function selectAccountFor(playerId: string | null): boolean {
  if (!playerId || !/^\d{8,12}$/.test(playerId)) return false;
  const accounts = listAccounts();
  const active = accounts.find((a) => a.active);
  if (active?.playerId === playerId) return false;
  const owner = accounts.find((a) => a.playerId === playerId);
  if (owner) {
    switchAccount(owner.id);
    return true;
  }
  if (!active?.playerId) return false;
  const empty = accounts.find((a) => !a.playerId && a.pulls === 0);
  if (empty) switchAccount(empty.id);
  else addAccount();
  return true;
}

// Parsing + coercing the saved state is the expensive part of a load, so
// reuse the last result while the stored string is unchanged.
let cachedRaw: string | null = null;
let cachedState: TrackerState | null = null;

export function loadState(): TrackerState {
  if (typeof window === "undefined") return emptyState();
  migrateLegacyIfNeeded();
  try {
    const raw = localStorage.getItem(keyFor(loadIndex().active));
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
    localStorage.setItem(keyFor(loadIndex().active), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(keyFor(loadIndex().active));
}

export type { BannerType };