export interface SystemColors {
  supported: true;
  accent200: string;
  accent300: string;
  accent800: string;
  neutral: string;
}

/** "#rrggbb" to the parts of a CSS hsl() value. */
export function toHsl(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return { h: Math.round(h * 60), s: Math.round(s * 100), l: Math.round(l * 100) };
}

const css = ({ h, s, l }: ReturnType<typeof toHsl>) => `${h} ${s}% ${l}%`;

// Surfaces and text keep the app's own lightness so contrast doesn't depend on the wallpaper.
const NEUTRALS = {
  "--bg": 5, "--surface": 8, "--surface-2": 11, "--surface-3": 14, "--surface-4": 17,
  "--text-hi": 95, "--text-mid": 74, "--text-lo": 60, "--border": 60, "--border-mid": 60,
};

export function themeVars(colors: SystemColors): Record<string, string> {
  const { h, s } = toHsl(colors.neutral);
  const accent = css(toHsl(colors.accent300));
  const light = css(toHsl(colors.accent200));
  return {
    ...Object.fromEntries(Object.entries(NEUTRALS).map(([name, l]) => [name, css({ h, s, l })])),
    "--accent": accent,
    "--accent-fg": light,
    "--accent-solid": light,
    "--border-hi": light,
    "--on-accent": css(toHsl(colors.accent800)),
  };
}
