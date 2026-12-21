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
