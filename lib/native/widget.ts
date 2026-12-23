import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { TrackerState } from "../domain/types";
import { widgetSnapshot } from "./widgetSnapshot";

interface PityWidgetPlugin {
  update(options: { snapshot: string }): Promise<void>;
  addListener(event: "fetchRequested", handler: () => void): Promise<PluginListenerHandle>;
}

const PityWidget = registerPlugin<PityWidgetPlugin>("PityWidget");

export function updateWidget(state: TrackerState): void {
  if (!Capacitor.isNativePlatform()) return;
  PityWidget.update({ snapshot: JSON.stringify(widgetSnapshot(state)) })
    .catch((e) => console.warn("Widget update failed:", e));
}

/** The widget's refresh button opens the app and asks it to fetch. */
export function onWidgetFetch(handler: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  const handle = PityWidget.addListener("fetchRequested", handler);
  return () => void handle.then((h) => h.remove());
}
