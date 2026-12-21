import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg:          "hsl(var(--bg) / <alpha-value>)",
        surface:     "hsl(var(--surface) / <alpha-value>)",
        "surface-2": "hsl(var(--surface-2) / <alpha-value>)",
        "surface-3": "hsl(var(--surface-3) / <alpha-value>)",
        "surface-4": "hsl(var(--surface-4) / <alpha-value>)",
        accent:      "hsl(var(--accent) / <alpha-value>)",
        "accent-fg": "hsl(var(--accent-fg) / <alpha-value>)",
        "accent-solid": "hsl(var(--accent-solid) / <alpha-value>)",
        gold:        "hsl(var(--gold) / <alpha-value>)",
        violet:      "hsl(var(--violet) / <alpha-value>)",
        steel:       "hsl(var(--steel) / <alpha-value>)",
        danger:      "hsl(var(--danger) / <alpha-value>)",
        "danger-fg": "hsl(var(--danger-fg) / <alpha-value>)",
        warn:        "hsl(var(--warn) / <alpha-value>)",
        success:     "hsl(var(--success) / <alpha-value>)",
        info:        "hsl(var(--info) / <alpha-value>)",
        "text-hi":   "hsl(var(--text-hi) / <alpha-value>)",
        "text-mid":  "hsl(var(--text-mid) / <alpha-value>)",
        "text-lo":   "hsl(var(--text-lo) / <alpha-value>)",
        border:      "hsl(var(--border) / var(--border-alpha))",
        "border-mid": "hsl(var(--border-mid) / var(--border-mid-alpha))",
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "monospace"],
        // Banner + empty-state text. System serif, so no font is downloaded.
        "serif-ui": ["ui-serif", "Georgia", "Cambria", "\"Times New Roman\"", "Times", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;