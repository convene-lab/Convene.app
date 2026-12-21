"use client";

import { useState, useEffect, useCallback, useRef, useLayoutEffect } from "react";
import { Region, getRegionalBannerEnd } from "@/lib/domain/region";
import { BannerEvent, isRerunEvent, isWeaponEvent } from "@/lib/domain/banner-manifest";
import { buildBannerGradient, useArtTint } from "@/lib/useArtTint";

interface Props {
  region: Region;
  events: BannerEvent[];
}

const AUTO_ADVANCE_MS = 6000;

interface Countdown {
  parts: { value: string; unit: string }[];
  urgent: boolean;
  ended: boolean;
  endLabel: string;
}

const DAY_MS = 86_400_000;

function useCountdown(endIso: string | undefined): Countdown | null {
  const [state, setState] = useState<Countdown | null>(null);
  useEffect(() => {
    if (!endIso) return;
    const end = new Date(endIso).getTime();
    const endLabel = new Date(end).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const diff = end - Date.now();
      if (diff <= 0) {
        setState({ parts: [], urgent: false, ended: true, endLabel });
        return;
      }
      const d = Math.floor(diff / DAY_MS);
      const h = Math.floor((diff % DAY_MS) / 3_600_000);
      const m = Math.floor((diff % 3_600_000) / 60_000);
      const sec = Math.floor((diff % 60_000) / 1000);
      const two = (n: number) => String(n).padStart(2, "0");
      const parts =
        d > 0
          ? [{ value: String(d), unit: "d" }, { value: two(h), unit: "h" }, { value: two(m), unit: "m" }]
          : h > 0
            ? [{ value: String(h), unit: "h" }, { value: two(m), unit: "m" }, { value: two(sec), unit: "s" }]
            : [{ value: String(m), unit: "m" }, { value: two(sec), unit: "s" }];
      setState({ parts, urgent: d === 0, ended: false, endLabel });
      timer = setTimeout(tick, d === 0 ? 1000 : 30_000);
    }
    tick();
    return () => clearTimeout(timer);
  }, [endIso]);
  return state;
}

/**
 * Auto-fits a single line of text within its parent's width by shrinking
 * font-size (never growing past `maxPx`) until the text no longer overflows.
 * Re-measures on container resize and text change.
 */
function useAutoFitText<T extends HTMLElement>(text: string, maxPx: number, minPx: number, sharesRow = false) {
  const ref = useRef<T | null>(null);
  const [fontSize, setFontSize] = useState(maxPx);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !el.parentElement) return;

    function fit() {
      const parent = el!.parentElement!;
      // Siblings in the same row (e.g. the rerun tag) take their width out of what the title may use.
      const siblings = Array.from(parent.children).filter((c) => c !== el) as HTMLElement[];
      const gap = parseFloat(getComputedStyle(parent).columnGap) || 0;
      const reserved = siblings.reduce((sum, c) => sum + c.offsetWidth + gap, 0);
      const available = parent.clientWidth - reserved;
      if (available <= 0) return;

      // Measure at the max size, scale down proportionally (width is linear in
      // font-size), then nudge for rounding.
      el!.style.fontSize = `${maxPx}px`;
      const natural = el!.scrollWidth;
      let next = maxPx;
      if (natural > available) {
        next = Math.max(minPx, Math.floor((available / natural) * maxPx));
      }
      el!.style.fontSize = `${next}px`;
      // One corrective pass in case of rounding/font hinting overshoot.
      if (el!.scrollWidth > available && next > minPx) {
        next = Math.max(minPx, next - 1);
        el!.style.fontSize = `${next}px`;
      }
      setFontSize(next);
    }

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, [text, maxPx, minPx, sharesRow]);

  return { ref, fontSize };
}

export default function ActiveBanners({ region, events }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [advanceCycle, setAdvanceCycle] = useState(0);
  const touchStartX = useRef(0);
  const touchDeltaX = useRef(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveIndex((prev) => (events.length > 0 ? Math.min(prev, events.length - 1) : 0));
  }, [events.length]);

  const handlePrev = useCallback(() => {
    setActiveIndex((i) => (i > 0 ? i - 1 : events.length - 1));
  }, [events.length]);

  const handleNext = useCallback(() => {
    setActiveIndex((i) => (i < events.length - 1 ? i + 1 : 0));
  }, [events.length]);

  const autoAdvanceRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startAutoAdvance = useCallback(() => {
    if (autoAdvanceRef.current) clearInterval(autoAdvanceRef.current);
    if (events.length <= 1) return;
    autoAdvanceRef.current = setInterval(() => {
      setActiveIndex((i) => (i < events.length - 1 ? i + 1 : 0));
      setAdvanceCycle((c) => c + 1);
    }, AUTO_ADVANCE_MS);
  }, [events.length]);

  const restartAutoAdvance = useCallback(() => {
    startAutoAdvance();
    setAdvanceCycle((c) => c + 1);
  }, [startAutoAdvance]);

  useEffect(() => {
    startAutoAdvance();
    return () => {
      if (autoAdvanceRef.current) clearInterval(autoAdvanceRef.current);
    };
  }, [startAutoAdvance]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchDeltaX.current = 0;
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    touchDeltaX.current = e.touches[0].clientX - touchStartX.current;
  }, []);

  const handleTouchEnd = useCallback(() => {
    if (Math.abs(touchDeltaX.current) > 50) {
      if (touchDeltaX.current < 0) handleNext();
      else handlePrev();
      restartAutoAdvance();
    }
  }, [handleNext, handlePrev, restartAutoAdvance]);

  if (events.length === 0) return null;

  return (
      <div className="animate-fade-up">
        <div
            className="relative overflow-hidden rounded-xl"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
        >
          <div
              className="flex transition-transform duration-300 ease-out"
              style={{ transform: `translateX(-${activeIndex * 100}%)` }}
          >
            {events.map((event, i) => {
              // Only the active slide and its neighbors are mounted; the rest are
              // empty slots of the same size so the slide offsets don't change.
              const dist = Math.abs(i - activeIndex);
              const near = Math.min(dist, events.length - dist) <= 1;
              return near ? (
                  <BannerCard
                      key={event.id}
                      event={event}
                      region={region}
                  />
              ) : (
                  <div key={event.id} className="min-w-full" style={{ aspectRatio: "799 / 300" }} aria-hidden="true" />
              );
            })}
          </div>

          {/* Invisible navigation hit areas (replaces visible arrows) */}
          {events.length > 1 && (
              <>
                <button
                    onClick={() => { handlePrev(); restartAutoAdvance(); }}
                    className="absolute left-0 top-0 bottom-0 w-16 z-10 opacity-0"
                    aria-label="Previous banner"
                />
                <button
                    onClick={() => { handleNext(); restartAutoAdvance(); }}
                    className="absolute right-0 top-0 bottom-0 w-16 z-10 opacity-0"
                    aria-label="Next banner"
                />
              </>
          )}
        </div>

        {/* Dot indicators below the card, so they stay visible regardless of the art's colors. */}
        {events.length > 1 && (
            <div className="dot-nav mt-3">
              {events.map((_, i) => (
                  <button
                      key={`${i}-${i === activeIndex ? advanceCycle : "idle"}-${events.length}`}
                      onClick={() => { setActiveIndex(i); restartAutoAdvance(); }}
                      aria-label={`Go to banner ${i + 1}`}
                      className={`dot ${i === activeIndex ? "active" : ""}`}
                  >
                    {i === activeIndex && (
                        <span
                            className="dot-progress"
                            style={{ animationDuration: `${AUTO_ADVANCE_MS}ms` }}
                        />
                    )}
                  </button>
              ))}
            </div>
        )}
      </div>
  );
}

function BannerCard({
                      event,
                      region,
                    }: {
  event: BannerEvent;
  region: Region;
}) {
  const regionalEnd = getRegionalBannerEnd(event.end, region);
  const countdown = useCountdown(regionalEnd);
  const artSrc = event.art ?? "";
  const tint = useArtTint(event.art);
  const isWeapon = isWeaponEvent(event);
  const isRerun = isRerunEvent(event);
  const category = isWeapon ? "Featured Weapon Convene" : "Featured Resonator Convene";
  const bannerName = event.name;

  // Smaller ceiling/floor on mobile: the safe-width column is narrower (120px vs 280px+).
  const [isMobile, setIsMobile] = useState(
      () => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const { ref: titleRef, fontSize: titleSize } = useAutoFitText<HTMLHeadingElement>(
      bannerName,
      isMobile ? 14 : 24,
      isMobile ? 10 : 14,
      isRerun
  );

  return (
      <div
          className="relative min-w-full rounded-xl overflow-hidden bg-surface border border-white/[0.06]"
          style={{ aspectRatio: "799 / 300" }}
      >
        {artSrc && (
            <div className="absolute inset-0 pointer-events-none">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                  src={artSrc}
                  alt=""
                  decoding="async"
                  className="absolute left-1/2 -translate-x-1/2 top-0 h-full w-[100%] object-cover object-center scale-[1.05]"
              />
            </div>
        )}

        {/* Legibility fade: a full-card layer tinted from the art behind the text (see lib/useArtTint.ts). */}
        <div
            aria-hidden="true"
            className="absolute inset-0 z-[1] pointer-events-none"
            style={{ background: buildBannerGradient(tint) }}
        />

        <div className="relative z-[2] p-5 sm:p-6 flex flex-col justify-between h-full">
          {/* Top-left: title + countdown. Fixed pixel-width column so the title never grows into the character art. */}
          <div className="relative w-[120px] sm:w-[280px] md:w-[340px] max-w-[58%]">
            <p
                className="text-[9px] sm:text-[11px] font-semibold uppercase tracking-wider text-white whitespace-nowrap"
                style={{ textShadow: "0 1px 3px rgba(0,0,0,0.9), 0 2px 8px rgba(0,0,0,0.8)" }}
            >
              {category}
            </p>
            <div className="flex items-center gap-1.5 sm:gap-2 mt-1">
              <h3
                  ref={titleRef}
                  className="font-bold text-white leading-none whitespace-nowrap shrink-0"
                  style={{ fontSize: `${titleSize}px`, textShadow: "0 2px 4px rgba(0,0,0,0.9), 0 4px 12px rgba(0,0,0,0.6)" }}
              >
                {bannerName}
              </h3>
              {isRerun && <RerunTag />}
            </div>
            <div
                className="inline-flex items-center gap-1.5 sm:gap-2 mt-2 sm:mt-3 px-1.5 sm:px-2 py-0.5 rounded-md text-white"
                title={countdown ? `Ends ${countdown.endLabel}` : undefined}
                style={{
                  background: "rgba(5, 25, 35, 0.42)",
                  border: `1px solid ${countdown?.urgent ? "hsl(var(--warn) / 0.7)" : "rgba(255,255,255,0.16)"}`,
                }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/Misc/ui/timer.png" alt="" aria-hidden="true" className="w-[14px] h-[14px] sm:w-[19px] sm:h-[19px] shrink-0 -mx-px" />
              <span className="flex items-center font-mono whitespace-nowrap tabular-nums leading-none translate-y-px">
                {countdown?.ended && <span className="text-[11px] sm:text-[14px] font-semibold">Ended</span>}
                {countdown?.parts.map((p, i) => (
                    <span key={p.unit} className="inline-flex items-baseline">
                      {i > 0 && <span className="text-[11px] sm:text-[14px] text-white/45 inline-block w-[0.45em] text-center">:</span>}
                      <span className="text-[11px] sm:text-[14px] font-semibold">{p.value}</span>
                      <span className="text-[9px] sm:text-[11px] text-white/60 ml-px">{p.unit}</span>
                    </span>
                ))}
              </span>
            </div>
          </div>
        </div>
      </div>
  );
}

function RerunTag() {
  return (
      <span
          className="shrink-0 text-[8px] sm:text-[12px] font-semibold uppercase tracking-wider text-white leading-none px-1.5 sm:px-2.5 py-[3px] sm:py-1.5 rounded-md whitespace-nowrap"
          style={{ background: "rgba(5, 25, 35, 0.42)", border: "1px solid rgba(255,255,255,0.28)", textShadow: "none" }}
      >
        Rerun
      </span>
  );
}