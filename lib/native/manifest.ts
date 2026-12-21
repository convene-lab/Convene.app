import bundled from "@/data/Manifest/convene-manifest.json";

const REMOTE_URL = process.env.NEXT_PUBLIC_MANIFEST_URL;
const CACHE_KEY = "convene_remote_manifest";

type Manifest = { phases: { banners: { art?: string }[] }[] };

// Art that shipped in the APK stays local; newer art loads from the manifest's host.
function resolveArt(remote: Manifest, base: string): Manifest {
  const local = new Set((bundled as Manifest).phases.flatMap((p) => p.banners.map((b) => b.art)));
  return {
    ...remote,
    phases: remote.phases.map((p) => ({
      ...p,
      banners: p.banners.map((b) =>
        b.art && !local.has(b.art) ? { ...b, art: new URL(b.art, base).href } : b
      ),
    })),
  };
}

export function loadBannerManifests(apply: (raw: unknown) => void): () => void {
  let cancelled = false;
  let cached: string | null = null;
  if (REMOTE_URL) cached = localStorage.getItem(CACHE_KEY);

  try {
    apply(cached ? resolveArt(JSON.parse(cached), REMOTE_URL!) : bundled);
  } catch {
    apply(bundled);
  }

  if (REMOTE_URL) {
    fetch(REMOTE_URL, { cache: "no-store" })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((text) => {
        const resolved = resolveArt(JSON.parse(text), REMOTE_URL);
        if (cancelled) return;
        localStorage.setItem(CACHE_KEY, text);
        apply(resolved);
      })
      .catch((e) => console.warn("[convene-manifest] remote fetch failed:", e));
  }

  return () => {
    cancelled = true;
  };
}
