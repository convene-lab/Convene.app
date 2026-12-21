// Derives the text-legibility tint for a banner card from its own artwork.
// Design notes: docs/InfoStack.md, "Banner manifest" > Code notes (at-1 to at-3).

import { useEffect, useState } from "react";

/** RGB, 0-255. */
export interface Tint {
  r: number;
  g: number;
  b: number;
}

/** The previous fixed tint, kept as the fallback so behaviour never regresses. */
export const FALLBACK_TINT: Tint = { r: 8, g: 38, b: 52 };

/** Where the text sits, as fractions of the card. [at-1] */
const TEXT_REGION = { x: 0, y: 0, w: 0.42, h: 0.55 };

const SAMPLE_W = 42;
const SAMPLE_H = 24;

/** Same-URL results are cached so carousel slides don't re-decode art. */
const cache = new Map<string, Tint>();

function rgbToHsl({ r, g, b }: Tint): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): Tint {
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return {
    r: Math.round(f(h + 1 / 3) * 255),
    g: Math.round(f(h) * 255),
    b: Math.round(f(h - 1 / 3) * 255),
  };
}

/**
 * [at-2] Turns the raw average colour of the text region into a tint that is
 * always dark enough for white text: keep the art's hue, cap its saturation
 * (so neon art doesn't glow), and pin lightness to a narrow dark band.
 */
export function toLegibilityTint(avg: Tint): Tint {
  const [h, s, l] = rgbToHsl(avg);
  // Brighter art needs a slightly deeper tint to hold contrast with white text.
  const targetL = Math.min(0.16, Math.max(0.09, 0.19 - l * 0.12));
  return hslToRgb(h, Math.min(s, 0.55), targetL);
}

/** Averages the text region of `img` on a tiny canvas. Null if unreadable. */
function sampleAverage(img: HTMLImageElement): Tint | null {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    // Mirror the card's crop: object-cover on a 799:300 box, 1.05 scale, centred.
    const boxRatio = 799 / 300;
    const imgRatio = img.naturalWidth / img.naturalHeight;
    let sw = img.naturalWidth, sh = img.naturalHeight;
    if (imgRatio > boxRatio) sw = sh * boxRatio; else sh = sw / boxRatio;
    sw /= 1.05; sh /= 1.05;
    const sx = (img.naturalWidth - sw) / 2;
    const sy = (img.naturalHeight - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, SAMPLE_W, SAMPLE_H);

    const rx = Math.floor(TEXT_REGION.x * SAMPLE_W);
    const ry = Math.floor(TEXT_REGION.y * SAMPLE_H);
    const rw = Math.max(1, Math.floor(TEXT_REGION.w * SAMPLE_W));
    const rh = Math.max(1, Math.floor(TEXT_REGION.h * SAMPLE_H));
    const { data } = ctx.getImageData(rx, ry, rw, rh);

    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 16) continue; // skip transparent pixels
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
    if (n === 0) return null;
    return { r: r / n, g: g / n, b: b / n };
  } catch {
    // [at-3] A tainted canvas (cross-origin art) throws; fall back quietly.
    return null;
  }
}

/**
 * Returns the tint for `artSrc`, starting from the fallback and switching to
 * the sampled colour once the image is decoded. Never throws.
 */
export function useArtTint(artSrc: string | undefined): Tint {
  const [tint, setTint] = useState<Tint>(() => (artSrc && cache.get(artSrc)) || FALLBACK_TINT);

  useEffect(() => {
    // Cached art was already picked up by the useState initialiser above.
    if (!artSrc || cache.has(artSrc)) return;
    let cancelled = false;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (cancelled) return;
      const avg = sampleAverage(img);
      if (!avg) return;
      const next = toLegibilityTint(avg);
      cache.set(artSrc, next);
      setTint(next);
    };
    img.src = artSrc;
    return () => {
      cancelled = true;
    };
  }, [artSrc]);

  return tint;
}

/** Builds the two-layer gradient from a tint. Same shape as the old fixed one. */
export function buildBannerGradient({ r, g, b }: Tint): string {
  const c = (a: number) => `rgba(${r}, ${g}, ${b}, ${a})`;
  return `
    radial-gradient(ellipse 55% 75% at 0% 0%, ${c(0.46)} 0%, ${c(0.26)} 42%, ${c(0)} 100%),
    linear-gradient(100deg, ${c(0.5)} 0%, ${c(0.32)} 22%, ${c(0.13)} 42%, ${c(0.04)} 56%, ${c(0)} 70%)
  `;
}