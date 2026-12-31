import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { TrackerState } from "../domain/types";
import { widgetSnapshot } from "./widgetSnapshot";

interface PityWidgetPlugin {
  update(options: { snapshot: string }): Promise<void>;
  addListener(event: "fetchRequested", handler: () => void): Promise<PluginListenerHandle>;
}

const PityWidget = registerPlugin<PityWidgetPlugin>("PityWidget");

async function readArt(icon: string): Promise<string | undefined> {
  const res = await fetch(`/${icon}`);
  if (!res.ok) return undefined;
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function send(state: TrackerState) {
  const snapshot = widgetSnapshot(state);
  for (const banner of [snapshot.resonator, snapshot.weapon]) {
    if (!banner.latest?.icon) continue;
    const art = await readArt(banner.latest.icon).catch(() => undefined);
    if (art) Object.assign(banner.latest, { art });
  }
  await PityWidget.update({ snapshot: JSON.stringify(snapshot) });
}

// Queued so a slow earlier update can't overwrite a newer one.
let queue: Promise<void> = Promise.resolve();

export function updateWidget(state: TrackerState): void {
  if (!Capacitor.isNativePlatform()) return;
  queue = queue.then(() => send(state)).catch((e) => console.warn("Widget update failed:", e));
}

/** The widget's refresh button opens the app and asks it to fetch. */
export function onWidgetFetch(handler: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  const handle = PityWidget.addListener("fetchRequested", handler);
  return () => void handle.then((h) => h.remove());
}
