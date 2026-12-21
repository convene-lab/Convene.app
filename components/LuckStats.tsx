"use client";

import React, { useState } from "react";
import { Pull, BannerType, BANNER_CONFIGS, isWeaponBanner } from "@/lib/domain/types";
import { getCurrencyIconSrc } from "@/lib/assets";
import { avgPityTone, luckVerdict, rateTone, winRateTone, type Tone } from "@/lib/domain/luck";
import { ChevronDownIcon } from "./icons";

interface Props {
  type: BannerType;
  pulls: Pull[];
}

const TONE_TEXT: Record<Tone, string> = {
  good: "text-success",
  mid: "text-warn",
  bad: "text-danger-fg",
  none: "text-text-lo",
};

export default function LuckStats({ type, pulls }: Props) {
  const [open, setOpen] = useState(true);
  const config = BANNER_CONFIGS[type];
  const fiveStars = pulls.filter((p) => p.qualityLevel === 5);
  const total = pulls.length;

  const countable = config.has5050 ? fiveStars.filter((p) => p.wonFiftyFifty !== false) : fiveStars;
  const pities = countable.map((p) => p.pityNumber).filter((n) => n > 0);
  const avg = pities.length ? pities.reduce((a, b) => a + b, 0) / pities.length : null;
  const rate = total ? (fiveStars.length / total) * 100 : null;

  const decided = fiveStars.filter((p) => p.wonFiftyFifty !== undefined);
  const wins = decided.filter((p) => p.wonFiftyFifty).length;
  const winRate = decided.length ? (wins / decided.length) * 100 : null;

  const tone = avgPityTone(avg, config.hardPity);
  const rateT = rateTone(rate, total, config.hardPity);
  const winT = config.has5050 ? winRateTone(winRate, decided.length) : "none";
  const overall = luckVerdict([tone, rateT, winT]);
  const verdict = overall === "good" ? "Lucky" : overall === "mid" ? "Average" : overall === "bad" ? "Unlucky" : null;

  const tide = isWeaponBanner(type) ? "forging-tide" : "radiant-tide";

  return (
    <div className="rounded-xl bg-surface border border-white/[0.06] p-2.5 sm:p-3 animate-fade-up delay-1 md:self-start">
      <div className="flex items-center gap-2 min-h-[18px] sm:min-h-5">
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? "Collapse stats" : "Expand stats"}
          className="no-press flex items-center gap-2 min-w-0 flex-1 text-left text-text-lo hover:text-text-mid transition-colors"
        >
          <ChevronDownIcon
            className="shrink-0 transition-transform duration-200"
            style={{ transform: open ? "rotate(0deg)" : "rotate(-90deg)" } as React.CSSProperties}
          />
          <span className="text-[10px] sm:text-[12px] font-semibold text-text-hi">Stats</span>
        </button>
        {verdict && (
          <span
            className={` inline-flex items-center h-[18px] px-1.5 rounded-md border border-border-mid bg-border text-[9px] sm:text-[10px] font-semibold leading-none ${TONE_TEXT[overall]}`}
          >
            {verdict}
          </span>
        )}
      </div>

      <div className={`acc-panel ${open ? "acc-open" : ""}`}>
        <div className="acc-panel-inner">
          <div className="flex flex-col gap-1.5 mt-2">
            <Stat
              label={config.has5050 ? "Avg Featured Pity" : "Avg Pity"}
              value={avg === null ? "—" : avg.toFixed(1)}
              sub={avg === null ? (config.has5050 ? "No featured 5★ yet" : "No 5★ yet") : undefined}
              tone={tone}
            />
            <Stat
              label="5★ rate"
              value={rate === null ? "—" : `${rate.toFixed(2)}%`}
              sub={`${fiveStars.length} in ${total} pulls`}
              tone={rateT}
            />
            {config.has5050 ? (
              <Stat
                label="50/50 win rate"
                value={winRate === null ? "—" : `${winRate.toFixed(0)}%`}
                sub={decided.length ? `${wins} won · ${decided.length - wins} lost` : "No 50/50s yet"}
                tone={winT}
              />
            ) : (
              <Stat label="50/50" value="N/A" sub="Always featured" />
            )}
            <div className="grid grid-cols-2 gap-1.5">
              <Total icon={getCurrencyIconSrc(tide)} label="Pulls" value={total} />
              <Total icon={getCurrencyIconSrc("astrite")} label="Astrite" value={total * 160} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  tone = "none",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: Tone;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded bg-surface-2 border border-white/[0.04] px-2.5 min-h-[44px] min-w-0">
      <div className="min-w-0">
        <p className="text-[10px] sm:text-[11px] text-text-hi truncate">{label}</p>
        {sub && <p className="text-[9px] sm:text-[10px] text-text-lo mt-0.5 leading-snug truncate">{sub}</p>}
      </div>
      <p
        className={`text-[16px] sm:text-[18px] font-bold leading-none tracking-tight tabular-nums shrink-0 ${
          tone === "none" ? "text-text-hi" : TONE_TEXT[tone]
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function Total({ icon, label, value }: { icon: string; label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded bg-surface-2 border border-white/[0.04] px-2.5 min-h-[40px] min-w-0">
      <span className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-text-hi min-w-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={icon} alt="" decoding="async" className="w-[18px] h-[18px] object-contain shrink-0" />
        <span className="truncate">{label}</span>
      </span>
      <span className="text-[14px] sm:text-[16px] font-bold leading-none tabular-nums text-text-hi shrink-0">
        {value.toLocaleString()}
      </span>
    </div>
  );
}
