import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";
import { Release, updateKind } from "./updateKind";

// Set by the GitHub Actions build; local builds never check for updates.
const UPDATE_URL = process.env.NEXT_PUBLIC_UPDATE_URL;
const BUILD = Number(process.env.NEXT_PUBLIC_BUILD ?? 0);
const NATIVE_ID = process.env.NEXT_PUBLIC_NATIVE_ID ?? "";
const TRIED_KEY = "convene_update_tried";
const PENDING_KEY = "convene_update_pending";

/** Without this call on every launch, the plugin rolls a downloaded update back. */
export function markAppReady(): void {
  if (!Capacitor.isNativePlatform()) return;
  CapacitorUpdater.notifyAppReady().catch((e) => console.warn("notifyAppReady failed:", e));
}

/** Switches to a downloaded update at startup; true means the app is about to reload. */
export function applyPendingUpdate(): boolean {
  const id = localStorage.getItem(PENDING_KEY);
  if (!id || !Capacitor.isNativePlatform()) return false;
  localStorage.removeItem(PENDING_KEY);
  CapacitorUpdater.set({ id }).catch((e) => {
    console.warn("Applying the update failed:", e);
    window.location.reload();
  });
  return true;
}

export async function checkForUpdate(): Promise<"downloaded" | "apk" | null> {
  if (!Capacitor.isNativePlatform() || !UPDATE_URL || !BUILD) return null;

  // Native request: GitHub's release downloads don't allow cross-origin fetches.
  const res = await CapacitorHttp.get({ url: UPDATE_URL, connectTimeout: 10_000, readTimeout: 10_000 });
  if (res.status !== 200) return null;
  const release = (typeof res.data === "string" ? JSON.parse(res.data) : res.data) as Release;

  const kind = updateKind(release, BUILD, NATIVE_ID);
  if (kind === "apk") return "apk";
  // A build that was already tried is either waiting to apply or was rolled back.
  if (kind === "none" || localStorage.getItem(TRIED_KEY) === String(release.build)) return null;

  const bundle = await CapacitorUpdater.download({
    url: release.url,
    version: String(release.build),
    checksum: release.checksum,
  });
  // Not queued with next(): that reloads on backgrounding, which would break a file pick.
  localStorage.setItem(PENDING_KEY, bundle.id);
  localStorage.setItem(TRIED_KEY, String(release.build));
  return "downloaded";
}
