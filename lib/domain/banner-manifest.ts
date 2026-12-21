// Schema, validation and flattening for data/Manifest/convene-manifest.json.
// Design notes: docs/InfoStack.md, "Banner manifest" > Code notes (bm-1 to bm-4).

export type EventCategory = "resonator" | "weapon";
export type EventKind = "featured" | "rerun";

/** One banner as written in the manifest, nested inside a phase. */
export interface ManifestBanner {
  id: string;
  category: EventCategory;
  type: EventKind;
  name: string;
  featured: string[];
  art?: string;
}

export interface ManifestPhase {
  phase: number;
  start: string;
  end: string;
  banners: ManifestBanner[];
}

export interface Manifest {
  version: string;
  phases: ManifestPhase[];
}

/** A banner with its phase's timing folded in. This is what the UI consumes. */
export interface BannerEvent {
  id: string;
  category: EventCategory;
  type: EventKind;
  name: string;
  featured: string[];
  version: string;
  phase: number;
  start: string;
  end: string;
  art?: string;
}

export interface ManifestIssue {
  path: string;
  message: string;
}

export interface NormalizeResult {
  events: BannerEvent[];
  issues: ManifestIssue[];
}

const CATEGORIES: readonly EventCategory[] = ["resonator", "weapon"];
const KINDS: readonly EventKind[] = ["featured", "rerun"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isValidDate(iso: unknown): iso is string {
  return typeof iso === "string" && !Number.isNaN(new Date(iso).getTime());
}

/**
 * [bm-1] Validates raw JSON and flattens phases into BannerEvent[].
 * Invalid banners are skipped and reported in `issues`, so one typo does not
 * take the whole carousel down. Never throws.
 */
export function normalizeManifest(raw: unknown): NormalizeResult {
  const events: BannerEvent[] = [];
  const issues: ManifestIssue[] = [];
  const seenIds = new Set<string>();

  if (!isRecord(raw) || typeof raw.version !== "string" || !Array.isArray(raw.phases)) {
    issues.push({ path: "$", message: 'expected { "version": string, "phases": [] }' });
    return { events, issues };
  }
  const version = raw.version;

  raw.phases.forEach((rawPhase, pi) => {
    const pPath = `phases[${pi}]`;
    if (!isRecord(rawPhase)) {
      issues.push({ path: pPath, message: "phase must be an object" });
      return;
    }
    const { phase, start, end, banners } = rawPhase;

    if (typeof phase !== "number") {
      issues.push({ path: `${pPath}.phase`, message: "phase must be a number" });
      return;
    }
    if (!isValidDate(start) || !isValidDate(end)) {
      issues.push({ path: pPath, message: "start/end must be ISO 8601 strings" });
      return;
    }
    // [bm-2] A reversed range would make the phase never (or always) active.
    if (new Date(end).getTime() <= new Date(start).getTime()) {
      issues.push({ path: pPath, message: "end must be after start" });
      return;
    }
    if (!Array.isArray(banners)) {
      issues.push({ path: `${pPath}.banners`, message: "banners must be an array" });
      return;
    }

    banners.forEach((rawBanner, bi) => {
      const bPath = `${pPath}.banners[${bi}]`;
      if (!isRecord(rawBanner)) {
        issues.push({ path: bPath, message: "banner must be an object" });
        return;
      }
      const { id, category, type, name, featured, art } = rawBanner;

      if (typeof id !== "string" || id === "") {
        issues.push({ path: `${bPath}.id`, message: "id must be a non-empty string" });
        return;
      }
      // [bm-3] React uses id as a key, so duplicates across phases break rendering.
      if (seenIds.has(id)) {
        issues.push({ path: `${bPath}.id`, message: `duplicate id "${id}"` });
        return;
      }
      if (!CATEGORIES.includes(category as EventCategory)) {
        issues.push({ path: `${bPath}.category`, message: `"${String(category)}" is not one of ${CATEGORIES.join(" | ")}` });
        return;
      }
      if (!KINDS.includes(type as EventKind)) {
        issues.push({ path: `${bPath}.type`, message: `"${String(type)}" is not one of ${KINDS.join(" | ")}` });
        return;
      }
      if (typeof name !== "string" || name === "") {
        issues.push({ path: `${bPath}.name`, message: "name must be a non-empty string" });
        return;
      }
      if (!Array.isArray(featured) || featured.length === 0 || !featured.every((f) => typeof f === "string")) {
        issues.push({ path: `${bPath}.featured`, message: "featured must be a non-empty array of strings" });
        return;
      }
      // [bm-4] Missing art is allowed (card renders without an image) but reported.
      if (art !== undefined && typeof art !== "string") {
        issues.push({ path: `${bPath}.art`, message: "art must be a string path" });
        return;
      }
      if (art === undefined) {
        issues.push({ path: `${bPath}.art`, message: "no art set, card will render without an image" });
      }

      seenIds.add(id);
      events.push({
        id,
        category: category as EventCategory,
        type: type as EventKind,
        name,
        featured: featured as string[],
        version,
        phase,
        start,
        end,
        art,
      });
    });
  });

  return { events, issues };
}

export function isWeaponEvent(e: Pick<BannerEvent, "category">): boolean {
  return e.category === "weapon";
}

export function isRerunEvent(e: Pick<BannerEvent, "type">): boolean {
  return e.type === "rerun";
}