"use client";

import React, { useState, useRef } from "react";
import { BANNER_TYPES } from "@/lib/domain/types";
import {
  loadState, saveState, clearState,
} from "@/lib/data/storage";
import {
  parseConveneBackup,
  parseWuwaPal,
  parseWuwaTracker,
  applyImport,
  ParsedImport,
} from "@/lib/data/importers";
import { Screen } from "./Modal";
import { DownloadIcon, UploadIcon, FlameIcon, StarIcon } from "../icons";
import {
  getStoredWinMarker, setStoredWinMarker, WinMarker,
  getStoredPityBadge, setStoredPityBadge, PityBadge,
} from "@/lib/theme";
import { Region } from "@/lib/domain/region";
import RegionDropdown from "../RegionDropdown";
import { saveBackup } from "@/lib/native/backup";
import { useShizuku } from "@/hooks/useShizuku";
import {
  ensureShizukuPermission, getFetchOnLaunch, isNativeApp, openShizuku, setFetchOnLaunch,
} from "@/lib/native/shizuku";

export const CONVENE_STATE_CHANGED = "convene:stateChanged";

interface Props {
  open: boolean;
  onClose: () => void;
  region: Region;
  onRegionChange: (region: Region) => void;
}

interface SelectedFile {
  file: File;
  id: number;
}

export default function SettingsModal({ open, onClose, region, onRegionChange }: Props) {
  const [marker, setMarker] = useState<WinMarker>(getStoredWinMarker);
  const [confirmClear, setConfirmClear] = useState(false);
  const [badge, setBadge] = useState<PityBadge>(getStoredPityBadge);

  function selectBadge(next: PityBadge) {
    setBadge(next);
    setStoredPityBadge(next);
  }

  function selectMarker(next: WinMarker) {
    setMarker(next);
    setStoredWinMarker(next);
  }

  function close() {
    onClose();
    setConfirmClear(false);
  }

  if (!open) return null;

  const state = loadState();
  const hasPulls = BANNER_TYPES.some((t) => (state.banners[t]?.totalPulls ?? 0) > 0);

  function notifyChange() {
    window.dispatchEvent(new Event(CONVENE_STATE_CHANGED));
  }

  function performClear() {
    clearState();
    notifyChange();
    close();
  }

  function handleExport() {
    const data = {
      v: 2,
      exportedAt: new Date().toISOString().slice(0, 10),
      playerId: state.playerId,
      banners: {} as Record<string, unknown>,
    };
    for (const bannerType of BANNER_TYPES) {
      const stats = state.banners[bannerType];
      if (!stats?.pulls?.length) continue;
      data.banners[bannerType] = {
        pulls: stats.pulls.map((p) => ({
          name: p.name,
          qualityLevel: p.qualityLevel,
          resourceId: p.resourceId,
          resourceType: p.resourceType,
          time: p.time,
          bannerType: p.bannerType,
        })),
      };
    }
    saveBackup(`convene-backup-${data.exportedAt}.json`, JSON.stringify(data)).catch((e) => console.warn("Export cancelled:", e));
  }

  const outlineBtn =
    "text-[11px] font-semibold px-4 py-2 rounded-lg whitespace-nowrap text-text-hi bg-surface-4 border border-border-mid hover:border-[hsl(var(--border)/0.4)] transition-colors flex items-center gap-1.5";

  return (
    <Screen title="Settings" onClose={close}>
      <StorageStat />

      <SettingsSection title="General">
        <SettingsRow
          label="Server"
          description="Sets banner timing for your region"
          action={<RegionDropdown region={region} onChange={onRegionChange} />}
        />
        <SettingsRow
          label="Win badge"
          description="Marks 50/50 wins on 5★ pulls"
          action={
            <div className="flex gap-1 p-1 rounded-lg bg-surface-2 border border-border">
              {([["flame", FlameIcon, "Flame"], ["star", StarIcon, "Sparkle"]] as const).map(([k, Icon, text]) => (
                <button
                  key={k}
                  onClick={() => selectMarker(k)}
                  aria-pressed={marker === k}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                    marker === k ? "bg-surface-4 text-text-hi" : "text-text-lo hover:text-text-mid"
                  }`}
                >
                  <Icon size={12} />
                  {text}
                </button>
              ))}
            </div>
          }
        />
        <SettingsRow
          label="Pity badge"
          description="Pity number on 5★ icons"
          action={
            <div className="flex gap-1 p-1 rounded-lg bg-surface-2 border border-border">
              {([["circle", "Circle"], ["pill", "Pill"], ["text", "Text"]] as const).map(([k, text]) => (
                <button
                  key={k}
                  onClick={() => selectBadge(k)}
                  aria-pressed={badge === k}
                  className={`px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                    badge === k ? "bg-surface-4 text-text-hi" : "text-text-lo hover:text-text-mid"
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>
          }
        />
      </SettingsSection>

      {isNativeApp() && <ShizukuSection />}

      <SettingsSection title="Data">
        <ImportRow onImported={() => { notifyChange(); close(); }} />
        <SettingsRow
          label="Export Profile"
          description="Create a compact backup of your pull history"
          action={
            hasPulls ? (
              <button onClick={handleExport} className={outlineBtn}>
                <DownloadIcon />
                Export
              </button>
            ) : (
              <span className="text-[10px] text-text-lo">No data</span>
            )
          }
        />
        {!confirmClear ? (
          <SettingsRow
            label="Clear all data"
            description="Permanently deletes every pull on this device"
            action={
              <button
                onClick={() => setConfirmClear(true)}
                disabled={!hasPulls}
                className="text-[11px] font-semibold px-4 py-2 rounded-lg whitespace-nowrap text-danger-fg border border-danger/25 bg-danger/5 hover:bg-danger/15 transition-colors flex items-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-danger/5"
              >
                <TrashIcon />
                Clear
              </button>
            }
          />
        ) : (
          <div className="py-3 space-y-3">
            <div>
              <p className="text-[12px] text-text-hi">Clear all data?</p>
              <p className="text-[10px] text-text-mid mt-0.5">This is permanent. Export a profile first if you want a copy.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setConfirmClear(false)}
                className="flex-1 text-[11px] font-semibold px-4 py-2 rounded-lg text-text-mid border border-border-mid bg-surface-2 hover:bg-surface-3 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={performClear}
                className="flex-1 text-[11px] font-semibold px-4 py-2 rounded-lg text-white bg-danger hover:bg-danger/90 transition-colors flex items-center justify-center gap-1.5"
              >
                <TrashIcon />
                Clear everything
              </button>
            </div>
          </div>
        )}
      </SettingsSection>
    </Screen>
  );
}

function ShizukuSection() {
  const { state, refresh } = useShizuku();
  const [onLaunch, setOnLaunch] = useState(getFetchOnLaunch);
  const [error, setError] = useState<string | null>(null);

  async function act() {
    setError(null);
    try {
      if (state === "off") await openShizuku();
      else await ensureShizukuPermission();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    refresh();
  }

  function toggle() {
    setFetchOnLaunch(!onLaunch);
    setOnLaunch(!onLaunch);
  }

  const description = {
    checking: "Checking…",
    off: "Not running",
    denied: "Running, access not allowed yet",
    ready: "Running and allowed",
  }[state];

  return (
    <SettingsSection title="Shizuku">
      <SettingsRow
        label="Status"
        description={description}
        action={
          state === "ready" ? (
            <span className="text-[10px] font-semibold px-2.5 py-1 rounded-md border border-success/40 text-success">Ready</span>
          ) : state === "checking" ? null : (
            <button onClick={act} className="btn-solid text-[11px] font-semibold px-4 py-2 rounded-lg whitespace-nowrap">
              {state === "off" ? "Open Shizuku" : "Allow access"}
            </button>
          )
        }
      />
      <SettingsRow
        label="Fetch on launch"
        description="Get new pulls when the app opens"
        action={
          <button
            role="switch"
            aria-checked={onLaunch}
            aria-label="Fetch on launch"
            onClick={toggle}
            className={`flex w-10 h-6 p-[3px] rounded-full transition-colors ${onLaunch ? "bg-accent justify-end" : "bg-surface-4 justify-start"}`}
          >
            <span className="w-[18px] h-[18px] rounded-full bg-white" />
          </button>
        }
      />
      {error && <p className="pb-3 text-[11px] text-danger-fg">{error}</p>}
    </SettingsSection>
  );
}

function TrashIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4h6v2" />
    </svg>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function StorageStat() {
  let bytes = 0;
  try {
    const raw = localStorage.getItem("wuwa_tracker_state");
    bytes = raw ? new Blob([raw]).size : 0;
  } catch {
    bytes = 0;
  }
  return (
    <div className="rounded-xl bg-surface-2/40 border border-border px-4 py-3.5 flex items-center gap-3">
      <span className="w-9 h-9 rounded-lg bg-surface-3 border border-border flex items-center justify-center text-text-mid shrink-0">
        <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="12" cy="6" rx="8" ry="3" />
          <path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6" />
          <path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
        </svg>
      </span>
      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5">
          <p className="text-[18px] font-bold text-text-hi leading-none tracking-tight">{formatBytes(bytes)}</p>
          <p className="text-[10px] text-text-lo">approx.</p>
        </div>
        <p className="text-[10px] text-text-mid mt-1.5">Files are stored locally on this device.</p>
      </div>
    </div>
  );
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

interface Detected {
  label: string;
  note: string;
  mode: "append" | "replace";
  parsed: ParsedImport;
}

function detectImport(text: string): Detected | null {
  const tracker = parseWuwaTracker(text);
  if (tracker) return { label: "WuwaTracker", note: "Adds to your pulls", mode: "append", parsed: tracker };
  const pal = parseWuwaPal(text);
  if (pal) return { label: "WuWaPal", note: "Adds to your pulls", mode: "append", parsed: pal };
  const backup = parseConveneBackup(text);
  if (backup) return { label: "Convene backup", note: "Replaces your pulls", mode: "replace", parsed: backup };
  return null;
}

function ImportRow({ onImported }: { onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [detected, setDetected] = useState<Detected | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function pick(f: File | undefined) {
    if (!f || !f.name.endsWith(".json")) return;
    setFile(f);
    setDetected(null);
    setError(null);
    try {
      const result = detectImport(await f.text());
      if (result) setDetected(result);
      else setError("Not a WuwaTracker, WuWaPal or Convene backup file.");
    } catch {
      setError("Could not read that file.");
    }
  }

  function reset() {
    setFile(null);
    setDetected(null);
    setError(null);
  }

  function run() {
    if (!detected) return;
    try {
      saveState(applyImport(loadState(), detected.parsed, { mode: detected.mode }).state);
      onImported();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed.");
    }
  }

  return (
    <div
      className={`py-3 transition-colors ${dragOver ? "bg-accent/5" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); pick(e.dataTransfer.files[0]); }}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[12px] text-text-hi">Import from file</p>
          <p className="text-[10px] text-text-mid mt-0.5">WuwaTracker, WuWaPal or a Convene backup</p>
        </div>
        <button
          onClick={() => inputRef.current?.click()}
          className="shrink-0 text-[11px] font-semibold px-4 py-2 rounded-lg whitespace-nowrap text-text-hi bg-surface-4 border border-border-mid hover:border-[hsl(var(--border)/0.4)] transition-colors flex items-center gap-1.5"
        >
          <UploadIcon size={12} className="text-current" />
          {file ? "Change" : "Choose file"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }}
        />
      </div>

      {file && (
        <div className="mt-2.5 flex items-center gap-2.5 px-3 py-2 rounded-lg bg-surface-3">
          <FileDocIcon />
          <div className="flex-1 min-w-0">
            <p className="text-[11.5px] font-mono text-text-hi truncate">{file.name}</p>
            <p className="text-[10px] text-text-lo">{formatSize(file.size)}</p>
            {detected && (
              <p className={`text-[10px] mt-0.5 ${detected.mode === "replace" ? "text-gold" : "text-success"}`}>
                {detected.label} · {detected.note}
              </p>
            )}
          </div>
          <button onClick={reset} className="text-text-lo hover:text-text-hi transition-colors p-1" aria-label="Remove">
            <SmallCloseIcon />
          </button>
          <button
            onClick={run}
            disabled={!detected}
            className="btn-primary px-4 py-1.5 text-[11px] font-semibold rounded-lg disabled:opacity-40"
          >
            {detected?.mode === "replace" ? "Restore" : "Import"}
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-[11px] text-danger-fg">{error}</p>}
    </div>
  );
}

function SettingsRow({ label, description, action }: {
  label: string;
  description?: string;
  action: React.ReactNode;
}) {
  return (
    <div className={`flex items-center justify-between gap-4 py-3 `}>
      <div className="min-w-0">
        <p className="text-[12px] text-text-hi">{label}</p>
        {description && <p className="text-[10px] text-text-mid mt-0.5">{description}</p>}
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}

/** Groups related SettingsRows under a small uppercase section label. */
function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-text-lo mb-2 px-0.5">{title}</p>
      <div className="rounded-xl border border-border bg-surface-2/40 px-4">
        {children}
      </div>
    </div>
  );
}

function FileDocIcon() {
  return (
    <svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-text-lo shrink-0 p-1.5 rounded-lg bg-surface-2">
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function SmallCloseIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}