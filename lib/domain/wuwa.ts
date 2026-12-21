import { BannerType, BannerStats, BannerConfig, BANNER_CONFIGS, BANNER_TYPES, BannerMap, ConveneRecord, Pull, STANDARD_5STAR_NAMES } from "./types";
import { detectRegionFromUid, REGIONS } from "./region";

/**
 * Normalizes a pull's `time` to canonical ISO-8601 UTC so ids and pity match
 * across sources, regardless of the user's timezone.
 */
function normalizeTime(raw: string, utcOffset: number = 8): string {
  // Naive "YYYY-MM-DD HH:mm:ss" is Kuro's live API format — it represents SERVER time.
  const naiveMatch = raw.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/);
  let iso: string;
  if (naiveMatch) {
    const sign = utcOffset >= 0 ? '+' : '-';
    const absOffset = Math.abs(utcOffset);
    const padHour = absOffset.toString().padStart(2, '0');
    const offsetStr = `${sign}${padHour}:00`;
    iso = new Date(`${naiveMatch[1]}T${naiveMatch[2]}${offsetStr}`).toISOString();
  } else {
    iso = new Date(raw).toISOString();
  }

  // Strip milliseconds for consistency
  return iso.replace(/\.\d{3}Z$/, ".000Z");
}

/** Extract convene URL from various input formats */
function extractConveneUrl(input: string): string | null {
  const trimmed = input.trim();
  const urlPattern = /https?:\/\/[^\s"'<>]*aki-gm-resources[^\s"'<>]*gacha[^\s"'<>]*/gi;
  const matches = trimmed.match(urlPattern);

  if (matches && matches.length > 0) return matches[matches.length - 1];

  if (trimmed.includes("svr_id=") || trimmed.includes("player_id=")) {
    return trimmed;
  }

  return null;
}

function parseConveneUrl(raw: string): Record<string, string> | null {
  try {
    const url = extractConveneUrl(raw);
    if (!url) return null;

    let queryString = "";
    if (url.includes("?")) {
      queryString = url.split("?")[1]?.split("#")[0] ?? "";
    } else if (url.includes("#")) {
      queryString = url.split("#")[1] ?? "";
    }

    if (!queryString) return null;

    const params: Record<string, string> = {};
    new URLSearchParams(queryString).forEach((v, k) => { params[k] = v; });

    const mapped: Record<string, string> = {
      serverId: params.svr_id ?? params.serverId ?? "",
      playerId: params.player_id ?? params.playerId ?? "",
      recordId: params.record_id ?? params.recordId ?? "",
      languageCode: params.lang ?? params.languageCode ?? "en",
      svrArea: params.svr_area ?? "",
      platform: params.platform ?? "",
    };

    if (!mapped.serverId || !mapped.playerId || !mapped.recordId) return null;
    if (!/^\d{8,12}$/.test(mapped.playerId)) return null;
    if (!/^[a-f0-9]{32}$/i.test(mapped.recordId)) return null;

    return mapped;
  } catch {
    return null;
  }
}

function resolveApiHost(params: Record<string, string>): string {
  const area = params.svrArea?.toLowerCase();
  if (params.serverId?.startsWith("76") || area === "cn") {
    return "https://gmserver-api.aki-game2.com";
  }
  return "https://gmserver-api.aki-game2.net";
}

async function fetchConveneRecords(
  baseUrl: string,
  params: Record<string, string>,
  poolTypeId: number
): Promise<ConveneRecord[]> {
  const body = {
    cardPoolId: "",
    cardPoolType: poolTypeId,
    languageCode: params.languageCode ?? "en",
    playerId: params.playerId,
    recordId: params.recordId,
    serverId: params.serverId,
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`${baseUrl}/gacha/record/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error("URL expired — open Convene History in-game for a fresh link");
      }
      throw new Error(`Server returned ${res.status}`);
    }

    const json = await res.json();

    if (json.code === -1) {
      throw new Error("URL expired — open Convene History in-game for a fresh link");
    }
    if (json.code !== 0) {
      throw new Error(json.message ?? `API error ${json.code}`);
    }

    return Array.isArray(json.data) ? json.data : (json.data?.records ?? json.data?.list ?? []);
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Derives `group` (pull position within a 10-pull batch), which Kuro's API omits.
 * Expects newest-first input, as the API returns it, so within one timestamp the
 * later record in the list was pulled first and gets group 1. The returned
 * array keeps the input's ordering.
 */
export function deriveGroups(records: ConveneRecord[]): ConveneRecord[] {
  const withIndex = records.map((r, originalIndex) => ({ r, originalIndex }));
  const chronological = [...withIndex].sort(
    (a, b) =>
      new Date(a.r.time).getTime() - new Date(b.r.time).getTime() ||
      b.originalIndex - a.originalIndex
  );

  const groupByIndex = new Map<number, number>();
  let batchTime: string | null = null;
  let nextGroup = 1;

  for (const { r, originalIndex } of chronological) {
    if (r.time !== batchTime) {
      batchTime = r.time;
      nextGroup = 1;
    }
    groupByIndex.set(originalIndex, nextGroup);
    nextGroup++;
  }

  return records.map((r, i) => ({ ...r, group: groupByIndex.get(i) }));
}

// The API returns a pool's whole history (last ~6 months) in one response, so requests aren't paged.
async function fetchAllConveneRecords(
  params: Record<string, string>,
  poolTypeId: number
): Promise<ConveneRecord[]> {
  return fetchConveneRecords(resolveApiHost(params), params, poolTypeId);
}

export function processRecords(records: ConveneRecord[], bannerType: BannerType, utcOffset: number = 8): BannerStats {
  const config: BannerConfig = BANNER_CONFIGS[bannerType];
  
  // Normalize time first for consistent ids and sorting. Unparseable records are skipped, not fatal.
  const normalized = records.flatMap((r) => {
    try {
      return [{ ...r, time: normalizeTime(r.time, utcOffset) }];
    } catch {
      return [];
    }
  });
  const ordered = [...normalized].reverse();
  const pulls: Pull[] = [];
  let pity = 0, fiveCount = 0, fourCount = 0;
  const pityPerFive: number[] = [];
  let isGuaranteed = false;

  // Build a unique pull ID with fallback strategies:
  // 1. resourceId + group (most precise, typical for exports).
  // 2. resourceId + occurrence counter (for Kuro's live API lacking group).
  // 3. name + occurrence counter (fallback for incomplete records).
  const resourceOccurrence = new Map<string, number>();
  const fallbackOccurrence = new Map<string, number>();

  ordered.forEach((r, idx) => {
    pity++;
    const isFiveStar = r.qualityLevel === 5;
    const isStandard = STANDARD_5STAR_NAMES.has(r.name);

    let wonFiftyFifty: boolean | undefined;
    if (isFiveStar && config.has5050) {
      if (isStandard) {
        wonFiftyFifty = false;
      } else if (isGuaranteed) {
        wonFiftyFifty = undefined;
      } else {
        wonFiftyFifty = true;
      }
    }

    const hasGroup = r.group !== undefined;
    const hasResourceId = !!r.resourceId;
    let id: string;
    if (hasResourceId && hasGroup) {
      id = `${r.time}-${r.resourceId}-${r.group}`;
    } else if (hasResourceId) {
      const key = `${r.time}-${r.resourceId}`;
      const occurrence = resourceOccurrence.get(key) ?? 0;
      resourceOccurrence.set(key, occurrence + 1);
      id = `${r.time}-${r.resourceId}-occ${occurrence}`;
    } else {
      const key = `${r.time}-${r.name}`;
      const occurrence = fallbackOccurrence.get(key) ?? 0;
      fallbackOccurrence.set(key, occurrence + 1);
      id = `fallback-${r.time}-${r.name}-${occurrence}`;
    }

    pulls.push({
      id,
      name: r.name,
      resourceType: r.resourceType,
      qualityLevel: r.qualityLevel,
      resourceId: r.resourceId,
      time: r.time,
      pullNumber: ordered.length - idx,
      pityNumber: pity,
      bannerType,
      ...(r.group !== undefined ? { group: r.group } : {}),
      ...(wonFiftyFifty !== undefined ? { wonFiftyFifty } : {}),
    });

    if (isFiveStar) {
      fiveCount++;
      pityPerFive.push(pity);
      if (config.has5050) {
        isGuaranteed = isStandard;
      }
      pity = 0;
    }
    if (r.qualityLevel === 4) fourCount++;
  });

  const displayPulls = [...pulls].reverse();
  return {
    bannerType,
    pulls: displayPulls,
    currentPity: pity,
    isGuaranteed,
    totalPulls: ordered.length,
    fiveStarCount: fiveCount,
    fourStarCount: fourCount,
    avgPullsPer5Star: pityPerFive.length > 0
      ? Math.round(pityPerFive.reduce((a, b) => a + b, 0) / pityPerFive.length)
      : null,
    lastFiveStar: displayPulls.find(p => p.qualityLevel === 5) ?? null,
  };
}

/**
 * Recomputes pity, pull numbers, 50/50 results and aggregates from a complete
 * pull list (newest first), keeping each pull's `id` so later imports still dedupe.
 * Used after merging, where stored values came from partial histories.
 */
export function replayPulls(pulls: Pull[], bannerType: BannerType): BannerStats {
  const records: ConveneRecord[] = pulls.map((p) => ({
    cardPoolType: bannerType,
    resourceId: p.resourceId ?? 0,
    qualityLevel: p.qualityLevel,
    resourceType: p.resourceType,
    name: p.name,
    count: 1,
    time: p.time,
    ...(p.group !== undefined ? { group: p.group } : {}),
  }));
  const stats = processRecords(records, bannerType);
  // processRecords may drop unparseable rows, so only re-attach ids when the lengths match.
  if (stats.pulls.length === pulls.length) {
    stats.pulls.forEach((p, i) => { p.id = pulls[i].id; });
  }
  return stats;
}

// Client-side import: fetches directly from Kuro's API in the user's browser.

export interface ImportResult {
  playerId: string;
  banners: Partial<BannerMap>;
  warnings?: string[];
}

export async function importConveneHistory(rawUrl: string): Promise<ImportResult> {
  if (!rawUrl) throw new Error("Missing convene URL");

  const cleanUrl = extractConveneUrl(rawUrl);
  if (!cleanUrl) {
    throw new Error("Invalid URL");
  }

  const params = parseConveneUrl(cleanUrl);
  if (!params) {
    throw new Error("Invalid URL format. Open Convene History in-game and copy the URL from Client.log");
  }

  const region = detectRegionFromUid(params.playerId) || "asia";
  const utcOffset = REGIONS[region].utcOffset;

  const results = await Promise.allSettled(
    BANNER_TYPES.map(async (bannerType: BannerType) => {
      const poolTypeIds = BANNER_CONFIGS[bannerType].poolTypeIds;
      const allRecords = (await Promise.all(
        poolTypeIds.map(id => fetchAllConveneRecords(params, id))
      )).flat();
      const stats = processRecords(deriveGroups(allRecords), bannerType, utcOffset);
      return { bannerType, stats };
    })
  );

  const banners: Partial<BannerMap> = {};
  const errors: string[] = [];
  results.forEach((r) => {
    if (r.status === "fulfilled") {
      banners[r.value.bannerType] = r.value.stats;
    } else {
      const msg = r.reason instanceof Error ? r.reason.message : String(r.reason);
      console.error("Banner fetch failed:", msg);
      errors.push(msg);
    }
  });

  if (Object.keys(banners).length === 0) {
    throw new Error(errors[0] ?? "Import failed");
  }

  return { playerId: params.playerId, banners, ...(errors.length ? { warnings: errors } : {}) };
}