"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import {
  TrackerState,
  BannerMap,
  ImportStatus,
  BannerType,
  BANNER_TYPES,
} from "@/lib/domain/types";
import {
  loadState, saveState, emptyState, selectAccountFor, activeAccountId, listAccounts,
} from "@/lib/data/storage";
import { mergeBannerMaps } from "@/lib/domain/merge";
import { importConveneHistory } from "@/lib/domain/wuwa";
import { Region, loadRegion, saveRegion, followRegion, getRegionalBannerStart, getRegionalBannerEnd } from "@/lib/domain/region";
import PullHistoryTable from "@/components/PullHistoryTable";
import ImportModal from "@/components/modals/ImportModal";
import SettingsModal, { AccountSheet, accountName, CONVENE_STATE_CHANGED } from "@/components/modals/SettingsModal";
import ActiveBanners from "@/components/ActiveBanners";
import { BannerEvent, normalizeManifest } from "@/lib/domain/banner-manifest";
import { loadBannerManifests } from "@/lib/native/manifest";
import { onHardwareBack } from "@/lib/native/back";
import { onWidgetFetch, updateWidget } from "@/lib/native/widget";
import { watchPressMorph } from "@/lib/pressMorph";
import { watchTheme } from "@/lib/native/appTheme";
import { applyPendingUpdate, checkForUpdate, markAppReady } from "@/lib/native/updater";
import { ensureShizukuPermission, fetchUrlFromGame, getFetchOnLaunch, shizukuState } from "@/lib/native/shizuku";
import { SpinnerIcon, GearIcon, CheckIcon, WarningIcon, InfoIcon, UploadIcon, ChevronDownIcon } from "@/components/icons";

export default function HomePage() {
  const [state, setState] = useState<TrackerState | null>(null);
  const [modal, setModal] = useState(false);
  const [status, setStatus] = useState<ImportStatus>({ type: "idle" });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const fetchingRef = useRef(false);
  const [region, setRegion] = useState<Region>("asia");
  const [newlyUpdatedBanners, setNewlyUpdatedBanners] = useState<Set<BannerType>>(new Set());
  const [rawBannerEvents, setRawBannerEvents] = useState<BannerEvent[]>([]);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [toast, setToast] = useState<{
    id: number;
    type: "success" | "warning" | "info";
    headline: string;
    detail?: string;
  } | null>(null);

  function showToast(toastData: { type: "success" | "warning" | "info"; headline: string; detail?: string }) {
    const id = Date.now();
    setToast({ id, ...toastData });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 6000);
  }

  function reloadState() {
    const s = loadState();
    setState({ ...s });
    setRegion(followRegion(s.playerId));
    setNewlyUpdatedBanners(new Set());
  }

  function handleRegionChange(next: Region) {
    setRegion(next);
    saveRegion(next, "manual");
  }



  useEffect(() => {
    markAppReady();
    if (applyPendingUpdate()) return;

    // Set state after mount, not in a lazy useState initializer: loadState() reads
    // localStorage, which doesn't exist during SSR and would cause a hydration mismatch.
    const s = loadState();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(s);
    if (!s.lastImported) setModal(true);

    setRegion(followRegion(s.playerId));

    window.addEventListener(CONVENE_STATE_CHANGED, reloadState);

    // Re-tick so a phase boundary crossed while the app is open rolls over.
    const scheduleTickId = setInterval(() => setFetchedAt(Date.now()), 60_000);
    const removeBack = onHardwareBack();
    const removeTheme = watchTheme();
    const removeMorph = watchPressMorph();

    autoFetch();
    checkForUpdate().then((result) => {
      if (result === "downloaded") {
        showToast({ type: "info", headline: "Update downloaded", detail: "It applies the next time you open the app." });
      } else if (result === "apk") {
        showToast({ type: "info", headline: "New APK available", detail: "This update has to be installed from GitHub Releases." });
      }
    }).catch((e) => console.warn("Update check failed:", e));
    const removeWidgetFetch = onWidgetFetch(widgetFetch);

    return () => {
      removeWidgetFetch();
      window.removeEventListener(CONVENE_STATE_CHANGED, reloadState);
      clearInterval(scheduleTickId);
      removeBack();
      removeTheme();
      removeMorph();
    };
  }, []);

  useEffect(() => {
    if (state) updateWidget(state);
  }, [state]);

  useEffect(() => {
    return loadBannerManifests((raw) => {
      const { events, issues } = normalizeManifest(raw);
      for (const i of issues) console.warn(`[convene-manifest] ${i.path}: ${i.message}`);
      setRawBannerEvents(events);
      setFetchedAt(Date.now());
    });
  }, []);

  // The manifest stores phase boundaries anchored to Asia (UTC+8); `start` and
  // `end` go through the region helpers to get each region's window. `fetchedAt`
  // re-ticks every 60s, so phases roll over live without a reload.
  const activeEvents = useMemo(() => {
    if (rawBannerEvents.length === 0 || fetchedAt === null) return [];
    return rawBannerEvents.filter(
        (e) =>
            new Date(getRegionalBannerStart(e.start, region)).getTime() <= fetchedAt &&
            new Date(getRegionalBannerEnd(e.end, region)).getTime() > fetchedAt
    );
  }, [rawBannerEvents, fetchedAt, region]);


  async function handleImport(url: string, { auto = false } = {}) {
    setStatus({ type: "loading" });
    try {
      const data = await importConveneHistory(url);
      const fullBanners = { ...emptyState().banners, ...data.banners };
      const fetchedBanners = data.banners as BannerMap;

      const switched = selectAccountFor(data.playerId);
      const switchedTo = switched ? `Switched to UID ${data.playerId}` : undefined;

      // Read from storage, not `state`: auto-fetch runs before state is set.
      const existing = loadState();
      const oldTotalsByBanner: Partial<Record<BannerType, number>> = {};
      for (const t of BANNER_TYPES) {
        oldTotalsByBanner[t] = existing.banners?.[t]?.totalPulls ?? 0;
      }

      const mergedBanners = existing.lastImported
          ? mergeBannerMaps(existing.banners, fetchedBanners)
          : fullBanners;

      const next: TrackerState = {
        playerId: data.playerId,
        lastImported: new Date().toISOString(),
        banners: mergedBanners,
      };
      setState(next);
      if (!saveState(next)) {
        showToast({ type: "warning", headline: "Couldn't save to this browser (storage may be full). Export a backup so you don't lose this import." });
      }
      setStatus({ type: "success", playerId: data.playerId });

      setRegion(followRegion(data.playerId));

      const newByBanner = BANNER_TYPES
          .map((t) => ({ type: t, added: (mergedBanners[t]?.totalPulls ?? 0) - (oldTotalsByBanner[t] ?? 0) }))
          .filter((b) => b.added > 0);
      const added = newByBanner.reduce((sum, b) => sum + b.added, 0);

      setNewlyUpdatedBanners(new Set(newByBanner.map((b) => b.type)));
      if (newByBanner.length > 0) {
        setTimeout(() => setNewlyUpdatedBanners(new Set()), 15_000);
      }

      setTimeout(() => {
        setModal(false);
        if (data.warnings?.length) {
          showToast({
            type: "warning",
            headline: "Some banners failed to import",
            detail: added > 0
                ? `Imported ${added} new pull${added !== 1 ? "s" : ""}, but some banners had errors.`
                : "No pulls were imported due to errors.",
          });
        } else if (added > 0) {
          showToast({
            type: "success",
            headline: `Imported ${added} new pull${added !== 1 ? "s" : ""}`,
            detail: switchedTo,
          });
        } else if (switchedTo) {
          showToast({ type: "info", headline: switchedTo, detail: "No new pulls found" });
        } else if (!auto) {
          showToast({
            type: "info",
            headline: "No new pulls found",
          });
        }
      }, 400);
    } catch (e) {
      console.error("Import error:", e);
      const msg = e instanceof Error ? e.message : String(e);
      const friendly =
          msg.includes("expired") || msg.includes("invalid") || msg.includes("-1")
              ? "URL expired — open Convene History in-game to get a fresh one."
              : msg.includes("timeout") || msg.includes("abort")
                  ? "Request timed out — try again."
                  : msg;
      setStatus({ type: "error", message: friendly });
    }
  }

  async function fetchFromGame(auto: boolean) {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      const url = await fetchUrlFromGame();
      await handleImport(url, { auto });
    } finally {
      fetchingRef.current = false;
    }
  }

  async function autoFetch() {
    try {
      if (!getFetchOnLaunch() || (await shizukuState()) !== "ready") return;
      await fetchFromGame(true);
    } catch (e) {
      console.warn("Auto-fetch skipped:", e);
    }
  }

  // Asked for by the user, so the import sheet shows progress and any error.
  async function widgetFetch() {
    setSettingsOpen(false);
    setStatus({ type: "idle" });
    setModal(true);
    try {
      await ensureShizukuPermission();
      await fetchFromGame(false);
    } catch (e) {
      setStatus({ type: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }

  if (!state)
    return (
        <div className="min-h-screen flex items-center justify-center bg-bg">
          <div className="flex flex-col items-center gap-4">
            <SpinnerIcon size={28} className="text-accent-fg" />
            <span className="text-[10px] tracking-widest text-text-lo uppercase">loading</span>
          </div>
        </div>
    );

  const accounts = listAccounts();
  const account = accounts.find((a) => a.active) ?? accounts[0];

  const hasPulls = BANNER_TYPES.some(
      (t: BannerType) => (state.banners[t]?.totalPulls ?? 0) > 0
  );

  return (
      <div className="relative min-h-screen bg-bg flex">
        <div className="flex-1 min-w-0 flex flex-col min-h-screen">

          <div className="sticky top-0 z-[45] flex items-center justify-between gap-2 px-4 sm:px-6 pb-2 pt-[calc(0.25rem+var(--safe-area-inset-top,env(safe-area-inset-top,0px)))] bg-bg border-b border-white/[0.06]">
            <button
                onClick={() => setAccountsOpen(true)}
                className="flex items-center gap-1.5 min-w-0 rounded-lg px-3 h-8 text-text-hi bg-surface-2 border border-border-mid"
                aria-label="Switch account"
                aria-haspopup="dialog"
            >
              <span className="text-[11px] font-semibold truncate">{accountName(account, accounts)}</span>
              <ChevronDownIcon />
            </button>

            <button
                onClick={() => setSettingsOpen(true)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-text-mid hover:text-text-hi bg-surface-2 hover:bg-surface-3 border border-border-mid transition-colors"
                title="Settings"
                aria-label="Settings"
            >
              <GearIcon size={18} />
            </button>
          </div>

          <main className="relative z-10 flex-1 w-full px-4 sm:px-8 pt-4 sm:pt-6 pb-[calc(6rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))]">
            <div className="flex flex-col gap-6 animate-fade-up w-full max-w-[58.5rem] mx-auto">
              <ActiveBanners region={region} events={activeEvents} />

              <PullHistoryTable
                  key={activeAccountId()}
                  banners={state.banners}
                  empty={!hasPulls}
                  onImport={() => {
                    setStatus({ type: "idle" });
                    setModal(true);
                  }}
                  newlyUpdatedBanners={newlyUpdatedBanners}
              />
            </div>
          </main>
        </div>

        {hasPulls && (
            <button
                onClick={() => { setStatus({ type: "idle" }); setModal(true); }}
                className="btn-solid btn-morph fixed z-40 right-4 bottom-[calc(1.25rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] flex items-center gap-2 px-5 h-14 shadow-xl [--pill:1.75rem]"
                aria-label="Import Convene History"
            >
              <UploadIcon size={18} className="text-current shrink-0" />
              <span className="text-[13px] font-semibold">Import</span>
            </button>
        )}

        {accountsOpen && (
            <AccountSheet onClose={() => setAccountsOpen(false)} onChange={reloadState} />
        )}

        {modal && (
            <ImportModal
                onClose={() => setModal(false)}
                onImport={handleImport}
                status={status}
            />
        )}

        <SettingsModal
            open={settingsOpen}
            region={region}
            onRegionChange={handleRegionChange}
            onClose={() => setSettingsOpen(false)}
        />

        {toast && (
            <div key={toast.id} className="fixed bottom-24 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md z-[60] animate-fade-up pointer-events-none">
              <div
                  className={`flex gap-3 pl-3.5 pr-4 py-3 rounded-lg shadow-xl bg-surface-3 border border-border border-l-4 ${toast.type === "warning"
                      ? "border-l-warn"
                      : toast.type === "info"
                          ? "border-l-info"
                          : "border-l-success"
                  }`}
              >
            <span
                className={`shrink-0 mt-0.5 ${toast.type === "warning" ? "text-warn" : toast.type === "info" ? "text-info" : "text-success"
                }`}
            >
              {toast.type === "warning" ? <WarningIcon size={15} /> : toast.type === "info" ? <InfoIcon size={15} /> : <CheckIcon size={15} />}
            </span>
                <span className="flex flex-col gap-1 min-w-0 break-words">
              <span className="text-[13px] font-semibold leading-snug text-text-hi">{toast.headline}</span>
                  {toast.detail && (
                      <span className="text-[12px] leading-snug text-text-mid">{toast.detail}</span>
                  )}
            </span>
              </div>
            </div>
        )}
      </div>
  );
}