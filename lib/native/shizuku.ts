import { Capacitor, registerPlugin } from "@capacitor/core";

interface ShizukuLogPlugin {
  status(): Promise<{ running: boolean; granted: boolean }>;
  requestPermission(): Promise<{ granted: boolean }>;
  fetchUrl(): Promise<{ url: string }>;
  openShizuku(): Promise<void>;
}

const ShizukuLog = registerPlugin<ShizukuLogPlugin>("ShizukuLog");

export const isNativeApp = () => Capacitor.isNativePlatform();

export type ShizukuState = "checking" | "off" | "denied" | "ready";

export async function shizukuState(): Promise<ShizukuState> {
  if (!isNativeApp()) return "off";
  try {
    const { running, granted } = await ShizukuLog.status();
    return !running ? "off" : granted ? "ready" : "denied";
  } catch {
    return "off";
  }
}

export const openShizuku = () => ShizukuLog.openShizuku();

const LAUNCH_KEY = "convene_fetch_on_launch";

export function getFetchOnLaunch(): boolean {
  try {
    return localStorage.getItem(LAUNCH_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setFetchOnLaunch(on: boolean): void {
  try {
    localStorage.setItem(LAUNCH_KEY, on ? "on" : "off");
  } catch {}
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
