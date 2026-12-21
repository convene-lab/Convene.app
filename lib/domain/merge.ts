import { BANNER_TYPES, BannerMap, BannerStats, BannerType, Pull } from "./types";
import { replayPulls } from "./wuwa";

/**
 * Content key for a pull, the fallback identity when two sources give the same
 * real pull different `id`s: this app's backup has no `group` while WuwaTracker
 * usually does, so the same pull gets a tier-2 id from one and a tier-1 id from
 * the other. Exact-id matching alone duplicated 624 pulls in a real merge.
 *
 * Excludes resourceId/id, since those can differ across sources.
 *
 * Returns `withGroup` (only set when the pull has a `group`) and `base` (always
 * set). `group` is Kuro's within-batch position (1-10) and separates legitimate
 * same-batch repeats from repeated records. mergePulls matches on `withGroup`
 * when both sides have it, else on `base` with a remaining-count pool so real
 * repeats aren't over-collapsed.
 */
function contentKeys(p: Pull): { base: string; withGroup?: string } {
  const itemIdentifier = p.resourceId ? p.resourceId : p.name;
  const base = `${p.time}-${itemIdentifier}-${p.qualityLevel}`;
  return p.group !== undefined ? { base, withGroup: `${base}-${p.group}` } : { base };
}

/**
 * Merge two pull lists for the same banner, keeping every existing pull and
 * appending pulls from `newPulls` that aren't already present.
 *
 * Two dedup passes:
 *  1. Exact `id` match.
 *  2. Content match (see contentKeys above), with a per-key remaining count so
 *     legitimate same-batch duplicates aren't collapsed.
 */
function mergePulls(oldPulls: Pull[], newPulls: Pull[]): Pull[] {
  const existingIds = new Set(oldPulls.map((p) => p.id));

  // Pulls that re-appear by exact id are handled by the id pass and must not
  // consume a content-match slot.
  const idsPresentInNewPulls = new Set(newPulls.map((p) => p.id));

  // Two remaining-count pools:
  //  - remainingWithGroup: time+name+quality+group, tried first when the incoming pull has a group.
  //  - remainingBase: time+name+quality, used for group-less pulls or as a fallback.
  // Every old pull registers in remainingBase so group-less incoming pulls can see it;
  // old pulls with a group also register in remainingWithGroup for the precise match.
  const remainingWithGroup = new Map<string, number>();
  const remainingBase = new Map<string, number>();
  for (const p of oldPulls) {
    if (idsPresentInNewPulls.has(p.id)) continue; // will be matched by the id pass instead
    const { base, withGroup } = contentKeys(p);
    remainingBase.set(base, (remainingBase.get(base) ?? 0) + 1);
    if (withGroup) {
      remainingWithGroup.set(withGroup, (remainingWithGroup.get(withGroup) ?? 0) + 1);
    }
  }

  const toAdd = newPulls.filter((p) => {
    if (existingIds.has(p.id)) return false;

    const { base, withGroup } = contentKeys(p);

    if (withGroup) {
      const remaining = remainingWithGroup.get(withGroup) ?? 0;
      if (remaining > 0) {
        remainingWithGroup.set(withGroup, remaining - 1);
        // Also decrement the base pool so a later group-less pull can't match this old pull again.
        const baseRemaining = remainingBase.get(base) ?? 0;
        if (baseRemaining > 0) remainingBase.set(base, baseRemaining - 1);
        return false; // matches an existing pull from another source, same batch position
      }
    }

    // No group, or no group-aware match: fall back to the base pool.
    const remainingFallback = remainingBase.get(base) ?? 0;
    if (remainingFallback > 0) {
      remainingBase.set(base, remainingFallback - 1);
      return false;
    }
    return true;
  });

  return [...oldPulls, ...toAdd].sort(
    (a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()
  );
}

/**
 * Rebuild a banner's stats from a merged pull list. Pity, pull numbers and
 * 50/50 results depend on the full history, so they are replayed here.
 */
function recomputeBannerStats(mergedPulls: Pull[], freshStats: BannerStats): BannerStats {
  return replayPulls(mergedPulls, freshStats.bannerType);
}

/**
 * Merge a full banner map: for each banner type, combine old and new pulls
 * and recompute aggregates. Pity/guarantee state comes from `newBanners`.
 */
export function mergeBannerMaps(oldBanners: BannerMap | undefined, newBanners: BannerMap): BannerMap {
  const result = {} as BannerMap;
  for (const bannerType of BANNER_TYPES) {
    const oldB = oldBanners?.[bannerType];
    const newB = newBanners[bannerType];
    if (!oldB) {
      result[bannerType] = newB;
      continue;
    }
    if (!newB) {
      result[bannerType] = oldB;
      continue;
    }
    const merged = mergePulls(oldB.pulls, newB.pulls);
    result[bannerType] = recomputeBannerStats(merged, newB);
  }
  return result;
}



/**
 * Merge freshly-imported per-banner pulls into existing stats for a single
 * banner, when the new data doesn't carry pity/guarantee info of its own
 * (used by the legacy WuwaTracker/WuWaPal importers, which only append).
 */
export function appendPullsToBanner(oldStats: BannerStats | undefined, newStats: BannerStats): BannerStats {
  if (!oldStats) return newStats;
  const merged = mergePulls(oldStats.pulls, newStats.pulls);
  return recomputeBannerStats(merged, newStats);
}

export type { BannerType };