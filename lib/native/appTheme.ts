import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { themeVars } from "../themeColors";
import { Device } from "./device";

export type AppTheme = "convene" | "you";

const THEME_KEY = "convene_theme";
// Kept so the wallpaper colours apply at startup without waiting for the native call.
const VARS_KEY = "convene_theme_vars";

export function getStoredTheme(): AppTheme {
  if (typeof window === "undefined") return "convene";
  return localStorage.getItem(THEME_KEY) === "you" ? "you" : "convene";
}

export async function hasSystemColors(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  return Device.systemColors().then((c) => c.supported, () => false);
}

function paint(vars: Record<string, string>) {
  for (const [name, value] of Object.entries(vars)) document.documentElement.style.setProperty(name, value);
}

function clear() {
  const stored = localStorage.getItem(VARS_KEY);
  if (!stored) return;
  for (const name of Object.keys(JSON.parse(stored))) document.documentElement.style.removeProperty(name);
  localStorage.removeItem(VARS_KEY);
}

async function refresh() {
  if (getStoredTheme() !== "you" || !Capacitor.isNativePlatform()) return;
  const colors = await Device.systemColors();
  if (!colors.supported || getStoredTheme() !== "you") return;
  const vars = themeVars(colors);
  paint(vars);
  localStorage.setItem(VARS_KEY, JSON.stringify(vars));
}

const update = () => void refresh().catch((e) => console.warn("System colours unavailable:", e));

export function setStoredTheme(theme: AppTheme) {
  localStorage.setItem(THEME_KEY, theme);
  if (theme === "you") update();
  else clear();
}

/** Applies the theme, and again on resume in case the wallpaper changed. */
export function watchTheme(): () => void {
  const cached = localStorage.getItem(VARS_KEY);
  if (getStoredTheme() === "you" && cached) paint(JSON.parse(cached));
  update();
  if (!Capacitor.isNativePlatform()) return () => {};
  const handle = App.addListener("appStateChange", ({ isActive }) => { if (isActive) update(); });
  return () => void handle.then((h) => h.remove());
}
