"use client";

import { createPortal } from "react-dom";
import React, { useState, useCallback, useRef, useLayoutEffect, useEffect } from "react";
import { Pull, BannerType, BannerMap, BANNER_CONFIGS } from "@/lib/domain/types";
import { getIconSrc } from "@/lib/assets";
import { ChevronDownIcon, FlameIcon, StarIcon, CheckIcon } from "./icons";
import { WinMarker, WIN_MARKER_CHANGED, getStoredWinMarker } from "@/lib/theme";
import LuckStats from "./LuckStats";
import PullTimeline from "./PullTimeline";

const PAGE_SIZE = 10;

// Novice, Beginner's Choice and Giveback are tracked in the data model but have no tab or pity card.
const VISIBLE_TABS: BannerType[] = [
  "featured_resonator",
  "featured_weapon",
  "standard_resonator",
  "standard_weapon",
  "collab_resonator",
  "collab_weapon",
  "reverb_resonator",
  "reverb_weapon",
];

/** Pity cards are grouped into four swipeable pages: Featured, Standard, Collab, Reverb. */
const PITY_PAGES: BannerType[][] = [
  ["featured_resonator", "featured_weapon"],
  ["standard_resonator", "standard_weapon"],
  ["collab_resonator", "collab_weapon"],
  ["reverb_resonator", "reverb_weapon"],
];

const ALL_QUALITIES = new Set([3, 4, 5]);

interface Props {
  banners: BannerMap;
  empty?: boolean;
  onImport?: () => void;
  newlyUpdatedBanners?: Set<BannerType>;
}

function filterPulls(pulls: Pull[], qualities: Set<number>): Pull[] {
  return pulls.filter((p) => qualities.has(p.qualityLevel));
}

const TAB_STORAGE_KEY = "convene_active_tab";

function getStoredTab(): BannerType {
  if (typeof window === "undefined") return "featured_resonator";
  const stored = localStorage.getItem(TAB_STORAGE_KEY) as BannerType | null;
  return stored && VISIBLE_TABS.includes(stored) ? stored : "featured_resonator";
}

/** Pity cards above already say "Featured"/"Standard"/…, so the tab only names the type. */
function tabLabel(type: BannerType): string {
  const parts = BANNER_CONFIGS[type].label.split(" ");
  return parts.length > 1 ? parts.slice(1).join(" ") : parts[0];
}

function getInitialPityPage(tab: BannerType): number {
  const idx = PITY_PAGES.findIndex((group) => group.includes(tab));
  return idx === -1 ? 0 : idx;
}

export default function PullHistoryTable({ banners, empty, onImport, newlyUpdatedBanners }: Props) {
  const [tab, setTab] = useState<BannerType>(getStoredTab);
  const [page, setPage] = useState(1);
  const [qualities, setQualities] = useState<Set<number>>(new Set([4, 5]));
  const [tableOpen, setTableOpen] = useState(true);
  const [viewMode, setViewMode] = useState<"table" | "timeline">("table");
  const [search, setSearch] = useState("");
  const [pityPage, setPityPage] = useState(() => getInitialPityPage(getStoredTab()));

  const tabRefs = useRef<Partial<Record<BannerType, HTMLButtonElement | null>>>({});
  const underlineRef = useRef<HTMLSpanElement | null>(null);
  const firstPaintRef = useRef(true);
  const [marker, setMarker] = useState<WinMarker>("flame");
  const pityTouchStartX = useRef(0);
  const pityTouchDeltaX = useRef(0);

  const visibleTabs = PITY_PAGES[pityPage];
  const pityRef = useRef<HTMLDivElement | null>(null);
  const pityPageRef = useRef(pityPage);
  const atStart = pityPage === 0;
  const atEnd = pityPage === PITY_PAGES.length - 1;

  useEffect(() => {
    pityPageRef.current = pityPage;
  }, [pityPage]);

  // Wheel over the pity cards (md and up) steps one page at a time. At either end
  // the event is left alone so the page keeps scrolling normally.
  useEffect(() => {
    const el = pityRef.current;
    if (!el) return;
    let lockUntil = 0;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || !window.matchMedia("(min-width: 768px)").matches) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || Math.abs(e.deltaY) < 4) return;
      const now = performance.now();
      if (now < lockUntil) {
        e.preventDefault();
        return;
      }
      const next = pityPageRef.current + (e.deltaY > 0 ? 1 : -1);
      if (next < 0 || next >= PITY_PAGES.length) return;
      e.preventDefault();
      lockUntil = now + 500;
      pityPageRef.current = next;
      setPityPage(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [empty]);

  // Tab bar mirrors the visible pity page: if the carousel moves to a page that
  // doesn't include the current tab, snap to that page's first tab.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTab((current) => (visibleTabs.includes(current) ? current : visibleTabs[0]));
  }, [visibleTabs]);

  const handlePityPrev = useCallback(() => {
    setPityPage((i) => Math.max(0, i - 1));
  }, []);

  const handlePityNext = useCallback(() => {
    setPityPage((i) => Math.min(PITY_PAGES.length - 1, i + 1));
  }, []);

  const handlePityTouchStart = useCallback((e: React.TouchEvent) => {
    pityTouchStartX.current = e.touches[0].clientX;
    pityTouchDeltaX.current = 0;
  }, []);

  const handlePityTouchMove = useCallback((e: React.TouchEvent) => {
    pityTouchDeltaX.current = e.touches[0].clientX - pityTouchStartX.current;
  }, []);

  const handlePityTouchEnd = useCallback(() => {
    if (Math.abs(pityTouchDeltaX.current) > 50) {
      if (pityTouchDeltaX.current < 0) handlePityNext();
      else handlePityPrev();
    }
  }, [handlePityNext, handlePityPrev]);

  const positionUnderline = useCallback((animate: boolean) => {
    const el = tabRefs.current[tab];
    const underline = underlineRef.current;
    if (!el || !underline) return;

    const label = el.firstElementChild as HTMLElement | null;
    const left = el.offsetLeft + (label?.offsetLeft ?? 0);
    const width = label?.offsetWidth ?? el.offsetWidth;

    if (!animate) {
      underline.style.transition = "none";
      underline.style.transform = `translateX(${left}px)`;
      underline.style.width = `${width}px`;
      void underline.offsetHeight; // force reflow
      underline.style.transition = "";
    } else {
      underline.style.transform = `translateX(${left}px)`;
      underline.style.width = `${width}px`;
    }
  }, [tab]);

  useLayoutEffect(() => {
    positionUnderline(!firstPaintRef.current);
    firstPaintRef.current = false;
  }, [tab, positionUnderline]);

  useEffect(() => {
    const sync = () => setMarker(getStoredWinMarker());
    sync();
    window.addEventListener(WIN_MARKER_CHANGED, sync);
    return () => window.removeEventListener(WIN_MARKER_CHANGED, sync);
  }, []);

  useEffect(() => {
    function onResize() { positionUnderline(false); }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [positionUnderline]);

  const toggleQuality = useCallback((q: number) => {
    setQualities((prev: Set<number>) => {
      const next = new Set(prev);
      next.has(q) ? next.delete(q) : next.add(q);
      return next;
    });
    setPage(1);
  }, []);

  const pulls = banners[tab]?.pulls ?? [];
  const allPulls = filterPulls(pulls, ALL_QUALITIES);
  const searchTerm = search.trim().toLowerCase();
  const filtered = filterPulls(pulls, qualities).filter(
      (p) => !searchTerm || p.name.toLowerCase().includes(searchTerm)
  );
  const fiveStars = allPulls.filter((p) => p.qualityLevel === 5);
  const rankMap = new Map(allPulls.map((p, i) => [p.id, allPulls.length - i]));
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pagePulls = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function switchTab(t: BannerType) {
    setTab(t);
    setPage(1);
    setSearch("");
    setQualities(new Set([4, 5]));
    localStorage.setItem(TAB_STORAGE_KEY, t);
  }

  function handleSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  if (empty) {
    return (
        <div className="flex flex-col items-center justify-center py-32 rounded-2xl border border-dashed border-white/[0.08] bg-surface">
          <p className="text-[14px] font-semibold text-text-hi">No pulls yet</p>
          <p className="text-[12px] text-text-lo mt-1">Import your Convene history to start tracking pity.</p>
          {onImport && (
              <button onClick={onImport} className="btn-solid mt-5 text-[12px] font-semibold px-5 py-2.5 rounded-lg">
                Import pulls
              </button>
          )}
        </div>
    );
  }

  return (
      <div className="space-y-4">

        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3 md:gap-4">
          {/* Pity cards: swipe or tap arrows sideways on phones, stacked with up/down arrows and wheel from md up */}
          <div className="relative md:min-h-[216px]">
            <div
                ref={pityRef}
                className="relative md:absolute md:inset-0 overflow-hidden rounded-xl animate-fade-up"
                onTouchStart={handlePityTouchStart}
                onTouchMove={handlePityTouchMove}
                onTouchEnd={handlePityTouchEnd}
            >
              <div
                  className="pity-track flex md:flex-col md:h-full transition-transform duration-300 ease-out"
                  style={{ "--p": pityPage } as React.CSSProperties}
              >
                {PITY_PAGES.map((pageTypes, i) => {
                  // Mount only the current page and its neighbors; other
                  // pages stay as empty slots so the slide offsets are unchanged.
                  const near = Math.abs(i - pityPage) <= 1;
                  return (
                    <div key={i} className="grid grid-cols-2 md:grid-cols-1 md:grid-rows-2 gap-2 md:gap-3 w-full min-w-full shrink-0 md:h-full" aria-hidden={i === pityPage ? undefined : true}>
                      {near && pageTypes.map((type) => (
                          <PityCard
                              key={type}
                              type={type}
                              banners={banners}
                              isNewlyUpdated={newlyUpdatedBanners?.has(type) ?? false}
                          />
                      ))}
                    </div>
                  );
                })}
              </div>

            </div>

            {!atStart && (
              <>
                <button
                    onClick={handlePityPrev}
                    className="md:hidden absolute top-1/2 -left-2.5 -translate-y-1/2 z-20 w-[18px] h-9 flex items-center justify-center rounded-full bg-surface-2 border border-white/[0.12] text-text-lo active:text-text-hi transition-colors"
                    aria-label="Previous pity page"
                >
                  <ChevronDownIcon size={12} className="rotate-90" />
                </button>
                <button
                    onClick={handlePityPrev}
                    className="hidden md:flex absolute left-1/2 -top-2.5 -translate-x-1/2 z-20 w-9 h-[18px] items-center justify-center rounded-full bg-surface-2 border border-white/[0.12] text-text-lo hover:text-text-hi transition-colors"
                    aria-label="Previous pity page"
                >
                  <ChevronDownIcon size={12} className="rotate-180" />
                </button>
              </>
            )}
            {!atEnd && (
              <>
                <button
                    onClick={handlePityNext}
                    className="md:hidden absolute top-1/2 -right-2.5 -translate-y-1/2 z-20 w-[18px] h-9 flex items-center justify-center rounded-full bg-surface-2 border border-white/[0.12] text-text-lo active:text-text-hi transition-colors"
                    aria-label="Next pity page"
                >
                  <ChevronDownIcon size={12} className="-rotate-90" />
                </button>
                <button
                    onClick={handlePityNext}
                    className="hidden md:flex absolute left-1/2 -bottom-2.5 -translate-x-1/2 z-20 w-9 h-[18px] items-center justify-center rounded-full bg-surface-2 border border-white/[0.12] text-text-lo hover:text-text-hi transition-colors"
                    aria-label="Next pity page"
                >
                  <ChevronDownIcon size={12} />
                </button>
              </>
            )}
          </div>

          <LuckStats type={tab} pulls={allPulls} />
        </div>

        <div className="rounded-xl overflow-hidden bg-surface border border-white/[0.06] animate-fade-up delay-1">
          <div className="nav-underline">
            {visibleTabs.map((type) => {
              const active = tab === type;
              return (
                  <button
                      key={type}
                      ref={(el) => { tabRefs.current[type] = el; }}
                      onClick={() => switchTab(type)}
                      className={`nav-tab ${active ? "active" : ""}`}
                  >
                    <span>{tabLabel(type)}</span>
                  </button>
              );
            })}
            <span ref={underlineRef} className="tab-underline" />
          </div>

          <div
              className={`px-4 sm:px-5 py-4 border-b border-white/[0.06] bg-surface-2 min-h-[83px] flex items-center ${
                  fiveStars.length === 0 ? "justify-center" : ""
              }`}
          >
            {fiveStars.length > 0 ? (
                <div
                    className="grid gap-3 sm:gap-4 w-full"
                    style={{ gridTemplateColumns: "repeat(auto-fill, minmax(51px, 1fr))" }}
                >
                  {fiveStars.map((p) => <FiveStarPill key={p.id} pull={p} marker={marker} />)}
                </div>
            ) : (
                <p className="text-[11px] text-text-lo">No 5★ pulls yet on this banner</p>
            )}
          </div>
        </div>

        <div className="rounded-xl overflow-hidden bg-surface border border-white/[0.06] animate-fade-up delay-2">
          <div className="p-2.5 sm:p-3">
            <div className="flex items-center gap-2 min-h-[18px] sm:min-h-5">
              <button
                  onClick={() => setTableOpen((o) => !o)}
                  aria-expanded={tableOpen}
                  aria-label={tableOpen ? "Collapse pull history" : "Expand pull history"}
                  className="no-press flex items-center gap-2 min-w-0 flex-1 text-left text-text-lo hover:text-text-mid transition-colors"
              >
                <ChevronDownIcon
                    className="shrink-0 transition-transform duration-200"
                    style={{ transform: tableOpen ? "rotate(0deg)" : "rotate(-90deg)" } as React.CSSProperties}
                />
                <span className="text-[10px] sm:text-[12px] font-semibold text-text-hi">
                  {viewMode === "timeline" ? "5★ Timeline" : "History Table"}
                </span>
              </button>
             
            <div className="flex items-center rounded border border-white/[0.06] overflow-hidden divide-x divide-white/[0.06]">
              {(["table", "timeline"] as const).map((m) => (
                  <button
                      key={m}
                      onClick={() => setViewMode(m)}
                      aria-pressed={viewMode === m}
                      aria-label={m === "table" ? "Table view" : "Timeline view"}
                      title={m === "table" ? "Table view" : "Timeline view"}
                      className={`w-7 h-6 flex items-center justify-center transition-colors ${
                          viewMode === m ? "bg-accent/20 text-accent-fg" : "text-text-lo hover:text-text-mid"
                      }`}
                  >
                    <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      {m === "table" ? (
                          <>
                            <rect x="3" y="4" width="18" height="16" rx="2" />
                            <line x1="3" y1="10" x2="21" y2="10" />
                            <line x1="3" y1="15" x2="21" y2="15" />
                            <line x1="9" y1="10" x2="9" y2="20" />
                          </>
                      ) : (
                          <>
                            <line x1="6" y1="3" x2="6" y2="21" />
                            <circle cx="6" cy="7" r="1.6" fill="currentColor" />
                            <circle cx="6" cy="17" r="1.6" fill="currentColor" />
                            <line x1="11" y1="7" x2="20" y2="7" />
                            <line x1="11" y1="17" x2="20" y2="17" />
                          </>
                      )}
                    </svg>
                  </button>
              ))}
            </div>
            </div>
          </div>

          <div className={`acc-panel ${tableOpen ? "acc-open" : ""}`}>
            <div className="acc-panel-inner">
              <div className="relative">
                <div className={viewMode === "timeline" ? "invisible" : ""} aria-hidden={viewMode === "timeline"}>
                  <div className="px-2.5 sm:px-3 pt-1 pb-2.5 flex items-center gap-2">
                  <label className="relative flex-1 min-w-0 sm:flex-none sm:w-[260px]">
                    <span className="sr-only">Search pulls</span>
                    <svg
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-lo pointer-events-none"
                        width={13} height={13} viewBox="0 0 16 16" fill="none"
                        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
                    >
                      <path d="M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10ZM14 14l-3.5-3.5" />
                    </svg>
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => handleSearch(e.target.value)}
                        placeholder="Search pulls"
                        className="select-text w-full h-[32px] pl-8 pr-7 rounded bg-surface-2 border border-border-mid text-[11px] text-text-hi placeholder:text-text-lo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-search-cancel-button]:hidden"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => handleSearch("")}
                            className="absolute right-1.5 inset-y-0 my-auto w-5 h-5 inline-flex items-center justify-center rounded text-text-lo hover:text-text-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            aria-label="Clear search"
                        >
                          <svg width={11} height={11} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
                          </svg>
                        </button>
                    )}
                  </label>

                  <FilterDropdown qualities={qualities} onToggle={toggleQuality} />
                  </div>
                  <div className="border-t border-white/[0.06]">
              {filtered.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full table-fixed">
                      <thead>
                      <tr className="border-b border-white/[0.06]">
                        {["#", "item", "★", "pity", "date"].map((h) => (
                            <th
                                key={h}
                                className={`py-2.5 text-left text-[9px] font-mono uppercase tracking-widest text-text-lo ${h === "#" ? "w-[8%] sm:w-[6%] px-2 sm:px-4" :
                                    h === "item" ? "w-auto pl-4 pr-2 sm:px-4" :
                                        h === "★" ? "w-[13%] sm:w-[13%] px-1.5 sm:px-4" :
                                            h === "pity" ? "w-[13%] sm:w-[13%] px-1.5 sm:px-4" :
                                                "w-[20%] sm:w-[13%] px-2 sm:px-4"
                                }`}
                            >
                              {h}
                            </th>
                        ))}
                      </tr>
                      </thead>
                      <tbody>
                      {pagePulls.map((pull) => (
                          <Row key={pull.id} pull={pull} rank={rankMap.get(pull.id) ?? 0} />
                      ))}
                      {/* Filler rows pad the last page up to PAGE_SIZE rows, so a
                        partial page (e.g. 3 leftover pulls) holds the same
                        height as a full page instead of the table shrinking
                        and the pagination bar jumping up underneath it. */}
                      {Array.from({ length: PAGE_SIZE - pagePulls.length }).map((_, i) => (
                          <tr key={`filler-${i}`} aria-hidden="true">
                            <td className="px-2 sm:px-4 py-3" colSpan={5}>
                              <span className="block h-[15px]" />
                            </td>
                          </tr>
                      ))}
                      </tbody>
                    </table>
                  </div>
              ) : (
                  <div className="flex items-center justify-center py-12">
                    <p className="text-[11px] text-text-lo">
                      {searchTerm ? `No pulls matching "${search}"` : "No pulls match the current filter"}
                    </p>
                  </div>
              )}

              {filtered.length > 0 && (
                  <div className="flex flex-col sm:flex-row items-center sm:justify-between gap-3 sm:gap-4 px-3 sm:px-4 py-3 sm:py-4 border-t border-white/[0.06]">
                    <p className="text-[11px] font-sans text-text-mid tabular-nums order-1 sm:order-none">
                      {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
                    </p>

                    {totalPages > 1 && (
                        <div className="flex items-center gap-1.5 sm:gap-2 order-2 sm:order-none">
                          <button
                              onClick={() => setPage(1)}
                              disabled={page === 1}
                              aria-label="First page"
                              className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg text-text-hi text-sm bg-surface-2 hover:bg-surface-3 transition-all duration-150 ease-out active:scale-90 disabled:opacity-25 disabled:cursor-not-allowed disabled:active:scale-100 shrink-0"
                          >«</button>
                          <button
                              onClick={() => setPage((p) => Math.max(1, p - 1))}
                              disabled={page === 1}
                              aria-label="Previous page"
                              className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg text-text-hi text-lg bg-surface-2 hover:bg-surface-3 transition-all duration-150 ease-out active:scale-90 disabled:opacity-25 disabled:cursor-not-allowed disabled:active:scale-100 shrink-0"
                          >‹</button>

                          <span className="px-2 text-[12px] sm:text-[13px] font-sans text-text-mid tabular-nums select-none whitespace-nowrap">
                            {page} / {totalPages}
                          </span>

                          <button
                              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                              disabled={page === totalPages}
                              aria-label="Next page"
                              className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg text-text-hi text-lg bg-surface-2 hover:bg-surface-3 transition-all duration-150 ease-out active:scale-90 disabled:opacity-25 disabled:cursor-not-allowed disabled:active:scale-100 shrink-0"
                          >›</button>
                          <button
                              onClick={() => setPage(totalPages)}
                              disabled={page === totalPages}
                              aria-label="Last page"
                              className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg text-text-hi text-sm bg-surface-2 hover:bg-surface-3 transition-all duration-150 ease-out active:scale-90 disabled:opacity-25 disabled:cursor-not-allowed disabled:active:scale-100 shrink-0"
                          >»</button>
                        </div>
                    )}
                  </div>
              )}
                  </div>
                </div>
                {viewMode === "timeline" && (
                  <div className="absolute inset-0 overflow-y-auto">
                    <PullTimeline type={tab} pulls={allPulls} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
  );
}

function PityCard({
                    type,
                    banners,
                    isNewlyUpdated,
                  }: {
  type: BannerType;
  banners: BannerMap;
  isNewlyUpdated: boolean;
}) {
  const b = banners[type];
  const config = BANNER_CONFIGS[type];
  const pity = b?.currentPity ?? 0;
  const guar = b?.isGuaranteed ?? false;
  const remaining = Math.max(config.hardPity - pity, 0);

  return (
      <div className="relative text-left rounded-xl bg-surface border border-white/[0.06] p-2.5 sm:p-3 overflow-hidden">
        {/* Header: label + tag. min-h matches the tag height on every card so the number row lines up across cards */}
        <div className="flex items-center gap-1.5 min-h-[18px] sm:min-h-5">
          <span className="text-[10px] sm:text-[12px] font-semibold text-text-hi truncate">{config.label}</span>
          {config.has5050 && guar && <GuaranteedTag />}
        </div>

        <div className="flex items-center justify-between gap-2 mt-1.5 sm:mt-2">
          <div className="flex items-baseline gap-1 sm:gap-1.5">
          <span className="text-[19px] sm:text-[26px] font-bold leading-none tracking-tight text-text-hi">
            {pity}
          </span>
            <span className="text-[11px] sm:text-[13px] font-medium text-text-lo whitespace-nowrap">
            / {config.hardPity}
          </span>
            {isNewlyUpdated && (
                <span
                    className="inline-flex items-center justify-center animate-new-pulse text-accent-fg"
                    title="New pulls imported"
                >
              <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="sm:w-3 sm:h-3">
                <line x1="12" y1="19" x2="12" y2="5" />
                <polyline points="5 12 12 5 19 12" />
              </svg>
            </span>
            )}
          </div>
        </div>

        <p className="text-[9px] sm:text-[10px] text-text-lo mt-1 sm:mt-1.5 leading-snug">
          {remaining > 0
              ? `${remaining} pulls until Hard Pity`
              : "Hard Pity reached"}
        </p>
      </div>
  );
}

/**
 * Sits beside the banner label, so width is tight on phones:
 *   <340px      check icon only
 *   340-459px   "Guar."  (icon added from 390px)
 *   460px+      check + "Guaranteed"
 */
function GuaranteedTag() {
  return (
      <span
          className="inline-flex items-center gap-1 h-[18px] sm:h-5 px-1.5 max-[339px]:px-1 rounded-md border text-[9px] sm:text-[10px] font-semibold leading-none shrink-0 text-accent-fg border-accent/30 bg-accent/10"
          title="Your next 5★ is guaranteed to be the featured unit"
      >
        <CheckIcon size={8} className="shrink-0 min-[340px]:max-[389px]:hidden" />
        <span aria-hidden="true" className="max-[339px]:hidden min-[460px]:hidden">Guar.</span>
        <span aria-hidden="true" className="hidden min-[460px]:inline">Guaranteed</span>
        <span className="sr-only">Guaranteed</span>
      </span>
  );
}

function Row({ pull, rank }: { pull: Pull; rank: number }) {
  const is5 = pull.qualityLevel === 5;
  const is4 = pull.qualityLevel === 4;
  const colorClass = is5 ? "text-gold" : is4 ? "text-violet" : "text-steel";
  const dateStr = pull.time
      ? `${pull.time.slice(5, 7)}/${pull.time.slice(8, 10)}/${pull.time.slice(0, 4)}`
      : "—";
  const dateStrShort = pull.time
      ? `${pull.time.slice(5, 7)}/${pull.time.slice(8, 10)}/${pull.time.slice(2, 4)}`
      : "—";

  return (
      <tr className="border-b border-white/[0.04] transition-colors hover:bg-surface-2">
        <td className="px-2 sm:px-4 py-3 text-[10px] font-medium text-text-lo whitespace-nowrap">{rank}</td>
        <td className="pl-4 pr-2 sm:px-4 py-3 overflow-hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            {is5 && pull.resourceType === "Resonator" && <HeadIcon pull={pull} />}
            <span className={`text-[12px] font-medium truncate block ${colorClass}`}>{pull.name}</span>
          </div>
        </td>
        <td className={`px-1.5 sm:px-4 py-3 text-[11px] font-medium whitespace-nowrap ${colorClass}`}>{pull.qualityLevel}★</td>
        <td className="px-1.5 sm:px-4 py-3">
        <span className={`text-[12px] font-semibold ${is5 ? "text-gold" : is4 ? "text-violet" : "text-text-lo"}`}>
          {pull.pityNumber}
        </span>
        </td>
        <td className="px-2 sm:px-4 py-3 text-[10px] text-text-lo whitespace-nowrap">
          <span className="sm:hidden">{dateStrShort}</span>
          <span className="hidden sm:inline">{dateStr}</span>
        </td>
      </tr>
  );
}

function HeadIcon({ pull }: { pull: Pull }) {
  const src = getIconSrc(pull);
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
          src={src} alt="" width={28} height={28} loading="lazy" decoding="async"
          className="w-7 h-7 rounded-full object-cover object-top bg-surface-3 shrink-0"
          onError={() => setFailed(true)}
      />
  );
}

function FiveStarPill({ pull, marker }: { pull: Pull; marker: WinMarker }) {
  const src = getIconSrc(pull);
  const [failed, setFailed] = useState(false);
  const pity = pull.pityNumber;
  const badgeColor = pity <= 30 ? "#398557" : pity <= 65 ? "#986E20" : "#D34242";
  return (
      <div className="relative mx-auto" style={{ width: 51 }}>
        <div
            className={`overflow-hidden rounded-full bg-surface-3 flex items-center justify-center ${!src || failed ? "border border-dashed border-[hsl(var(--border)/0.4)]" : ""}`}
            style={{ width: 51, height: 51 }}
            title={!src || failed ? pull.name : undefined}
        >
          {(!src || failed) && (
              <svg role="img" aria-label={`${pull.name} (icon missing)`} width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-text-lo opacity-80">
                <path d="M10.5 4H18a2 2 0 012 2v7.5" />
                <path d="M20 17.5V18a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2" />
                <path d="M4 16l4.5-4.5c.8-.8 2-.8 2.8 0L14 14.2" />
                <circle cx="15.5" cy="8.5" r="1.2" />
                <path d="M3 3l18 18" />
              </svg>
          )}
          {src && !failed && (
              // small, pre-optimized local icon rendered many times per page; next/image overhead isn't worth it here
              // eslint-disable-next-line @next/next/no-img-element
              <img
                  src={src} alt={pull.name} width={51} height={51} loading="lazy" decoding="async"
                  className="w-full h-full object-cover object-top"
                  onError={() => setFailed(true)}
              />
          )}
        </div>
        {pull.wonFiftyFifty === true && (
            <div className="absolute -top-0.5 -left-0.5 flex items-center justify-center w-4 h-4 z-10" style={marker === "star" ? undefined : { filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.7))" }}>
              {marker === "star" ? <StarIcon size={16} /> : <FlameIcon size={15} />}
            </div>
        )}
        <div
            className="absolute -bottom-1 -right-1 flex items-center justify-center w-[22px] h-[22px] rounded-full text-white font-bold tabular-nums border-2 border-surface-2"
            style={{ fontSize: 10, fontFamily: "var(--font-geist-sans)", background: badgeColor, textShadow: "0 1px 2px rgba(0,0,0,0.55)" }}
        >
          {pull.pityNumber}
        </div>
      </div>
  );
}

const FILTER_OPTIONS = [
  { q: 5, label: "5 star", icon: "/Misc/ui/stars-5.png" },
  { q: 4, label: "4 star", icon: "/Misc/ui/stars-4.png" },
  { q: 3, label: "3 star", icon: "/Misc/ui/stars-3.png" },
] as const;

function FilterDropdown({
  qualities,
  onToggle,
}: {
  qualities: Set<number>;
  onToggle: (q: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, right: 0 });
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const toggle = () => {
    if (!open && ref.current) {
      const r = ref.current.getBoundingClientRect();
      setPos({ top: r.bottom + 6, right: window.innerWidth - r.right });
    }
    setOpen((o) => !o);
  };

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    function onDown(e: MouseEvent | TouchEvent) {
      const t = e.target as Node;
      if (ref.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    }
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
      <div ref={ref} className="relative shrink-0 ml-auto">
        <button
            onClick={toggle}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label="Filter"
            title="Filter"
            className="flex items-center justify-center w-[32px] h-[32px] rounded border border-white/[0.06] bg-surface-3 hover:bg-surface-4 text-text-mid transition-colors"
        >
          <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
        </button>

        {open && createPortal(
            <div
                ref={menuRef}
                role="menu"
                style={{ position: "fixed", top: pos.top, right: pos.right }}
                className="z-50 w-36 rounded-xl border border-white/[0.06] bg-surface shadow-lg shadow-black/30 p-1 animate-fade-up"
            >
              {FILTER_OPTIONS.map(({ q, label, icon }) => {
                const checked = qualities.has(q);
                return (
                    <button
                        key={q}
                        role="menuitemcheckbox"
                        aria-checked={checked}
                        onClick={() => onToggle(q)}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[11px] text-text-mid hover:bg-surface-2 transition-colors"
                    >
                      <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${checked ? "bg-accent border-accent text-white" : "border-white/20"}`}>
                        {checked && <CheckIcon size={9} />}
                      </span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={icon} alt={label} loading="lazy" decoding="async" className="h-4 w-auto object-contain" />

                    </button>
                );
              })}
            </div>,
            document.body
        )}
      </div>
  );
}
