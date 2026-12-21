"use client";

import React from "react";
import { Pull, BannerType, BANNER_CONFIGS } from "@/lib/domain/types";
import { getIconSrc } from "@/lib/assets";

interface Props {
  type: BannerType;
  pulls: Pull[];
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function formatDate(iso: string): string {
  return `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
}

function monthKey(iso: string): string {
  return `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
}

function daysBetween(a: string, b: string): number {
  return Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86_400_000);
}

export default function PullTimeline({ type, pulls }: Props) {
  const config = BANNER_CONFIGS[type];
  const fiveStars = pulls.filter((p) => p.qualityLevel === 5);
  if (fiveStars.length === 0) {
    return (
      <div className="h-full min-h-[200px] flex items-center justify-center">
        <p className="text-[11px] text-text-lo">No 5★ pulls yet on this banner</p>
      </div>
    );
  }

  const daysSinceLast = daysBetween(new Date().toISOString(), fiveStars[0].time);

  return (
    <ol className="relative px-3 sm:px-4 py-3">

      <li className="relative flex items-center gap-3 py-2">
        <Connector first />
        <span className="relative z-10 w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-surface border border-dashed border-accent bg-surface" />
        <div className="flex-1 min-w-0 rounded-lg border border-dashed border-white/[0.12] px-3 py-2">
          <p className="text-[11px] font-semibold text-text-hi">Now</p>
          <p className="text-[9px] sm:text-[10px] text-text-lo">
            {daysSinceLast <= 0 ? "Last 5★ today" : `Last 5★ ${daysSinceLast}d ago`}
          </p>
        </div>
      </li>
      {fiveStars.map((p, idx) => {
        const older = fiveStars[idx + 1];
        const gap = older ? daysBetween(p.time, older.time) : null;
        const showMonth = idx === 0 || monthKey(p.time) !== monthKey(fiveStars[idx - 1].time);
        return (
          <React.Fragment key={p.id}>
            {showMonth && (
              <li className="relative pl-[2.125rem] sm:pl-[2.375rem] pt-3 pb-1 text-[9px] font-semibold uppercase tracking-widest text-text-lo">
                <Connector />
                {monthKey(p.time)}
              </li>
            )}
            <TimelineEntry pull={p} has5050={config.has5050} gap={gap} last={idx === fiveStars.length - 1} />
          </React.Fragment>
        );
      })}
    </ol>
  );
}

function Connector({ first = false, last = false }: { first?: boolean; last?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="absolute left-[calc(0.3125rem-0.5px)] w-px bg-border-mid"
      style={{ top: first ? "50%" : 0, bottom: last ? "50%" : 0 }}
    />
  );
}

function TimelineEntry({
  pull,
  has5050,
  gap,
  last,
}: {
  pull: Pull;
  has5050: boolean;
  gap: number | null;
  last: boolean;
}) {
  const src = getIconSrc(pull);
  const tag =
    !has5050 ? null
    : pull.wonFiftyFifty === true ? { label: "Won", cls: "text-success border-success/30 bg-success/10" }
    : pull.wonFiftyFifty === false ? { label: "Lost", cls: "text-danger-fg border-danger/30 bg-danger/10" }
    : { label: "Guaranteed", cls: "text-accent-fg border-accent/30 bg-accent/10" };

  return (
    <li className="relative flex items-center gap-3 py-1.5">
      <Connector last={last} />
      <span className="relative z-10 w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-surface bg-accent" />
      <div className="flex-1 min-w-0 flex items-center gap-3 rounded-lg bg-surface-2 border border-white/[0.04] px-2.5 py-2">
        <div className="relative w-9 h-9 rounded-full overflow-hidden bg-surface-3 shrink-0 flex items-center justify-center">
          <span className="text-[13px] font-bold text-text-lo/60 select-none">{pull.name.charAt(0)}</span>
          {src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={pull.name}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover object-top"
              onError={(e: React.SyntheticEvent<HTMLImageElement>) => {
                e.currentTarget.style.display = "none";
              }}
            />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] sm:text-[12px] font-semibold text-text-hi truncate">{pull.name}</span>
            {tag && (
              <span className={`shrink-0 h-[16px] px-1.5 inline-flex items-center rounded border text-[9px] font-semibold leading-none ${tag.cls}`}>
                {tag.label}
              </span>
            )}
          </div>
          <p className="text-[9px] sm:text-[10px] text-text-lo tabular-nums truncate">
            {formatDate(pull.time)}
            {gap !== null && ` · ${gap}d after previous`}
          </p>
        </div>
      </div>
    </li>
  );
}