export type WinMarker = "flame" | "star";

const WIN_MARKER_KEY = "convene_win_marker";
export const WIN_MARKER_CHANGED = "convene:winMarkerChanged";

export function getStoredWinMarker(): WinMarker {
  if (typeof window === "undefined") return "flame";
  return localStorage.getItem(WIN_MARKER_KEY) === "star" ? "star" : "flame";
}

export function setStoredWinMarker(marker: WinMarker) {
  localStorage.setItem(WIN_MARKER_KEY, marker);
  window.dispatchEvent(new Event(WIN_MARKER_CHANGED));
}

export type PityBadge = "circle" | "pill" | "text";

const PITY_BADGE_KEY = "convene_pity_badge";
export const PITY_BADGE_CHANGED = "convene:pityBadgeChanged";

export function getStoredPityBadge(): PityBadge {
  if (typeof window === "undefined") return "circle";
  const stored = localStorage.getItem(PITY_BADGE_KEY);
  return stored === "pill" || stored === "text" ? stored : "circle";
}

export function setStoredPityBadge(badge: PityBadge) {
  localStorage.setItem(PITY_BADGE_KEY, badge);
  window.dispatchEvent(new Event(PITY_BADGE_CHANGED));
}
