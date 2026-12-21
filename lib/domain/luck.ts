export type Tone = "good" | "mid" | "bad" | "none";

const POINTS: Record<Exclude<Tone, "none">, number> = { good: 2, mid: 1, bad: 0 };

export function avgPityTone(avg: number | null, hardPity: number): Tone {
  if (avg === null) return "none";
  if (avg <= hardPity * 0.7) return "good";
  if (avg <= hardPity * 0.87) return "mid";
  return "bad";
}

/** The game states a 1.8% average 5★ rate with pity (0.8% base) on 80-pity banners; scaled for other pities. */
export function rateTone(rate: number | null, total: number, hardPity: number): Tone {
  if (rate === null || total < 40) return "none";
  const scale = 80 / hardPity;
  if (rate >= 2.0 * scale) return "good";
  if (rate >= 1.6 * scale) return "mid";
  return "bad";
}

export function winRateTone(winRate: number | null, decided: number): Tone {
  if (winRate === null || decided < 3) return "none";
  if (winRate >= 55) return "good";
  if (winRate >= 45) return "mid";
  return "bad";
}

/** Average of the available signals: good = 2, mid = 1, bad = 0. */
export function luckVerdict(tones: Tone[]): Tone {
  const pts = tones.filter((t): t is Exclude<Tone, "none"> => t !== "none").map((t) => POINTS[t]);
  if (!pts.length) return "none";
  const mean = pts.reduce((a, b) => a + b, 0) / pts.length;
  if (mean >= 1.5) return "good";
  if (mean <= 0.5) return "bad";
  return "mid";
}
