import { Capacitor, registerPlugin } from "@capacitor/core";

interface ShizukuLogPlugin {
  status(): Promise<{ running: boolean; granted: boolean }>;
  requestPermission(): Promise<{ granted: boolean }>;
  fetchUrl(): Promise<{ url: string }>;
}

const ShizukuLog = registerPlugin<ShizukuLogPlugin>("ShizukuLog");

export const isNativeApp = () => Capacitor.isNativePlatform();

export async function shizukuReady(): Promise<boolean> {
  if (!isNativeApp()) return false;
  const { running, granted } = await ShizukuLog.status();
  return running && granted;
}

export async function ensureShizukuPermission(): Promise<void> {
  const { running, granted } = await ShizukuLog.status();
  if (!running) throw new Error("Shizuku isn't running. Open the Shizuku app and start it.");
  if (granted) return;
  if (!(await ShizukuLog.requestPermission()).granted) {
    throw new Error("Shizuku permission denied. Allow Convene in the Shizuku app.");
  }
}

export async function fetchUrlFromGame(): Promise<string> {
  return (await ShizukuLog.fetchUrl()).url;
}
