"use client";

import React, { useState, useRef, useEffect } from "react";
import { BANNER_TYPES } from "@/lib/domain/types";
import {
  loadState, saveState, clearState,
  listAccounts, switchAccount, addAccount, removeAccount, selectAccountFor, Account,
} from "@/lib/data/storage";
import {
  parseConveneBackup,
  parseWuwaPal,
  parseWuwaTracker,
  applyImport,
  ParsedImport,
} from "@/lib/data/importers";
import { Screen, Sheet } from "./Modal";
import { FlameIcon, StarIcon, CheckIcon } from "../icons";
import {
  getStoredWinMarker, setStoredWinMarker, WinMarker,
  getStoredPityBadge, setStoredPityBadge, PityBadge,
} from "@/lib/theme";
import { Region, REGIONS, REGION_LIST, detectRegionFromUid } from "@/lib/domain/region";
import { saveBackup } from "@/lib/native/backup";
import { AppTheme, getStoredTheme, hasSystemColors, setStoredTheme } from "@/lib/native/appTheme";
import { getFetchOnLaunch, isNativeApp, setFetchOnLaunch } from "@/lib/native/shizuku";

export const CONVENE_STATE_CHANGED = "convene:stateChanged";

interface Props {
  open: boolean;
  onClose: () => void;
  region: Region;
  onRegionChange: (region: Region) => void;
}

type SheetName = "account" | "import" | "clear";

interface Detected {
  label: string;
  note: string;
  mode: "append" | "replace";
  parsed: ParsedImport;
}

interface PickedFile {
  name: string;
  detected: Detected | null;
  error: string | null;
}

const MARKERS: { value: WinMarker; label: string; icon: React.ReactNode }[] = [
  { value: "flame", label: "Flame", icon: <FlameIcon size={14} /> },
  { value: "star", label: "Sparkle", icon: <StarIcon size={14} /> },
];

const THEMES: { value: AppTheme; label: string }[] = [
  { value: "convene", label: "Convene" },
  { value: "you", label: "Material You" },
];

const BADGES: { value: PityBadge; label: string }[] = [
  { value: "circle", label: "Circle" },
  { value: "pill", label: "Pill" },
  { value: "tag", label: "Tag" },
];

function detectImport(text: string): Detected | null {
  const tracker = parseWuwaTracker(text);
  if (tracker) return { label: "WuwaTracker", note: "Adds to your pulls", mode: "append", parsed: tracker };
  const pal = parseWuwaPal(text);
  if (pal) return { label: "WuWaPal", note: "Adds to your pulls", mode: "append", parsed: pal };
  const backup = parseConveneBackup(text);
  if (backup) return { label: "Convene backup", note: "Replaces your pulls", mode: "replace", parsed: backup };
  return null;
}

export default function SettingsModal({ open, onClose, region, onRegionChange }: Props) {
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [marker, setMarker] = useState<WinMarker>(getStoredWinMarker);
  const [badge, setBadge] = useState<PityBadge>(getStoredPityBadge);
  const [onLaunch, setOnLaunch] = useState(getFetchOnLaunch);
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState<AppTheme>(getStoredTheme);
  const [systemColors, setSystemColors] = useState(false);
  const [exported, setExported] = useState<string>();

  useEffect(() => { hasSystemColors().then(setSystemColors); }, []);
  useEffect(() => { if (!open) setExported(undefined); }, [open]);

  if (!open) return null;

  const state = loadState();
  const accounts = listAccounts();
  const current = accounts.find((a) => a.active) ?? accounts[0];
  const hasPulls = current.pulls > 0;

  const closeSheet = () => setSheet(null);

  function close() {
    closeSheet();
    onClose();
  }

  function notifyChange() {
    window.dispatchEvent(new Event(CONVENE_STATE_CHANGED));
  }

  function toggleOnLaunch() {
    setFetchOnLaunch(!onLaunch);
    setOnLaunch(!onLaunch);
  }

  async function pickFile(file: File | undefined) {
    if (!file) return;
    let detected: Detected | null = null;
    let error: string | null = null;
    try {
      detected = detectImport(await file.text());
      if (!detected) error = "Not a WuwaTracker, WuWaPal or Convene backup file.";
    } catch {
      error = "Could not read that file.";
    }
    setPicked({ name: file.name, detected, error });
    setSheet("import");
  }

  function runImport() {
    if (!picked?.detected) return;
    const { parsed, mode } = picked.detected;
    try {
      selectAccountFor(parsed.playerId);
      saveState(applyImport(loadState(), parsed, { mode }).state);
      notifyChange();
      close();
    } catch (e) {
      setPicked({ ...picked, error: e instanceof Error ? e.message : "Import failed." });
    }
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
    saveBackup(`convene-backup-${state.playerId ? `${state.playerId}-` : ""}${data.exportedAt}.json`, JSON.stringify(data))
      .then((where) => setExported(where ? "Saved" : undefined))
      .catch((e) => {
        console.warn("Export failed:", e);
        setExported("Failed");
      });
  }

  return (
    <>
      <Screen title="Settings" onClose={close}>
        <Group>
          <Row icon="account" label="Account" value={current.playerId ?? accountName(current, accounts)} onClick={() => setSheet("account")} />
          <SelectRow
            icon="server"
            label="Server"
            options={REGION_LIST.map((r) => ({ value: r.id, label: r.label }))}
            selected={region}
            onPick={onRegionChange}
          />
        </Group>

        <Group title="Appearance">
          {systemColors && (
            <SelectRow
              icon="theme"
              label="Theme"
              options={THEMES}
              selected={theme}
              onPick={(next) => { setTheme(next); setStoredTheme(next); }}
            />
          )}
          <SelectRow
            icon="win"
            label="Win badge"
            options={MARKERS}
            selected={marker}
            onPick={(next) => { setMarker(next); setStoredWinMarker(next); }}
          />
          <SelectRow
            icon="pity"
            label="Pity badge"
            options={BADGES}
            selected={badge}
            onPick={(next) => { setBadge(next); setStoredPityBadge(next); }}
          />
        </Group>

        {isNativeApp() && (
          <Group title="Fetching">
            <Row icon="fetch" label="Fetch on launch" checked={onLaunch} onClick={toggleOnLaunch} />
          </Group>
        )}

        <Group title="Data">
          <Row icon="import" label="Import from file" onClick={() => inputRef.current?.click()} />
          <Row icon="export" label="Export backup" value={hasPulls ? exported ?? "Downloads/Convene" : "No data"} disabled={!hasPulls} onClick={handleExport} />
          <Row icon="clear" label="Clear pulls" danger disabled={!hasPulls} onClick={() => setSheet("clear")} />
        </Group>

        <input
          ref={inputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }}
        />
      </Screen>

      {sheet === "account" && <AccountSheet onClose={closeSheet} onChange={notifyChange} />}

      {sheet === "import" && picked && (
        <Sheet title="Import from file" onClose={closeSheet}>
          <p className="text-[12px] font-mono text-text-hi break-all">{picked.name}</p>
          {picked.detected && (
            <p className={`text-[12px] mt-1 ${picked.detected.mode === "replace" ? "text-gold" : "text-success"}`}>
              {picked.detected.label} · {picked.detected.note}
            </p>
          )}
          {picked.error && <p role="alert" className="text-[12px] mt-2 text-danger-fg">{picked.error}</p>}
          {picked.detected && (
            <button onClick={runImport} className="btn-solid btn-morph w-full mt-4 py-3 text-[13px] font-semibold">
              {picked.detected.mode === "replace" ? "Restore" : "Import"}
            </button>
          )}
        </Sheet>
      )}

      {sheet === "clear" && (
        <Sheet title="Clear this account's pulls?" onClose={closeSheet}>
          <p className="text-[12px] text-text-mid">This is permanent. Export a backup first if you want a copy.</p>
          <div className="flex gap-2 mt-4">
            <button onClick={closeSheet} className="flex-1 py-3 rounded-xl text-[13px] font-semibold text-text-mid border border-border-mid bg-surface-2">
              Cancel
            </button>
            <button onClick={() => { clearState(); notifyChange(); close(); }} className="flex-1 py-3 rounded-xl text-[13px] font-semibold text-white bg-danger">
              Clear pulls
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}

export function accountName(account: Account, all: Account[]) {
  return account.playerId ? `UID ${account.playerId}` : `Account ${all.indexOf(account) + 1}`;
}

export function AccountSheet({ onClose, onChange }: { onClose: () => void; onChange: () => void }) {
  const [accounts, setAccounts] = useState<Account[]>(listAccounts);
  const [removing, setRemoving] = useState<string | null>(null);

  function detailOf(a: Account) {
    const region = detectRegionFromUid(a.playerId);
    return `${region ? `${REGIONS[region].label} · ` : ""}${a.pulls.toLocaleString("en-US")} pulls`;
  }

  function run(action: () => void, close = true) {
    action();
    setAccounts(listAccounts());
    setRemoving(null);
    onChange();
    if (close) onClose();
  }

  return (
    <Sheet title="Switch account" onClose={onClose}>
      <div className="flex flex-col gap-1">
        {accounts.map((a) => (
          <div key={a.id} className={`flex items-center gap-2 rounded-xl pr-2 has-[>button:first-child:active]:bg-surface-3 ${a.active ? "bg-accent/10" : ""}`}>
            <button onClick={() => run(() => switchAccount(a.id))} className="no-press flex-1 min-w-0 text-left px-3 py-3">
              <span className="block text-[13px] font-semibold text-text-hi">{accountName(a, accounts)}</span>
              <span className="block text-[11px] text-text-lo mt-0.5">
                {removing === a.id ? "Delete this account and its pulls?" : detailOf(a)}
              </span>
            </button>
            {removing === a.id ? (
              <>
                <button onClick={() => setRemoving(null)} className="text-[11px] font-semibold px-3 py-2 rounded-lg text-text-mid border border-border-mid bg-surface-2">
                  Cancel
                </button>
                <button onClick={() => run(() => removeAccount(a.id), false)} className="text-[11px] font-semibold px-3 py-2 rounded-lg text-white bg-danger">
                  Delete
                </button>
              </>
            ) : (
              <>
                {a.active && <span className="text-accent-fg"><CheckIcon size={16} /></span>}
                {accounts.length > 1 && (
                  <button onClick={() => setRemoving(a.id)} aria-label={`Delete ${accountName(a, accounts)}`} className="p-2 rounded-lg text-text-lo hover:text-danger-fg">
                    <Glyph name="clear" size={15} />
                  </button>
                )}
              </>
            )}
          </div>
        ))}
        <button onClick={() => run(addAccount)} className="no-press active:bg-surface-3 text-left px-3 py-3 rounded-xl border border-dashed border-border-mid mt-1">
          <span className="block text-[13px] font-semibold text-text-hi">Add account</span>
          <span className="block text-[11px] text-text-lo mt-0.5">Fetching another UID also adds one</span>
        </button>
      </div>
    </Sheet>
  );
}

function SelectRow<T extends string>({ icon, label, options, selected, onPick }: {
  icon: GlyphName;
  label: string;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  selected: T;
  onPick: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    // Back closes the menu, not the whole Settings screen.
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOpen(false);
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  return (
    <div className="relative">
      <Row icon={icon} label={label} value={options.find((o) => o.value === selected)?.label} expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div role="listbox" aria-label={label} className="absolute right-2 top-[44px] z-20 min-w-[8.5rem] rounded-xl border border-border-mid bg-surface-3 shadow-xl overflow-hidden animate-fade-up">
            {options.map((o) => (
              <button
                key={o.value}
                role="option"
                aria-selected={o.value === selected}
                onClick={() => { onPick(o.value); setOpen(false); }}
                className={`no-press w-full flex items-center gap-2.5 px-3.5 h-10 text-left text-[14px] active:bg-surface-4 ${o.value === selected ? "bg-accent/10 text-accent-fg font-semibold" : "text-text-hi"}`}
              >
                {o.icon}
                <span className="flex-1">{o.label}</span>
                {o.value === selected && <CheckIcon size={14} />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div>
      {title && <p className="text-[11px] font-semibold text-text-lo mb-2 px-1">{title}</p>}
      <div className="rounded-2xl border border-border bg-surface-2/40 divide-y divide-white/[0.05] [&>:first-child_button]:rounded-t-2xl [&>button:first-child]:rounded-t-2xl [&>:last-child_button]:rounded-b-2xl [&>button:last-child]:rounded-b-2xl">
        {children}
      </div>
    </div>
  );
}

function Row({ icon, label, value, checked, expanded, danger, disabled, onClick }: {
  icon: GlyphName;
  label: string;
  value?: string;
  checked?: boolean;
  expanded?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const toggle = checked !== undefined;
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      role={toggle ? "switch" : undefined}
      aria-checked={checked}
      aria-expanded={expanded}
      aria-haspopup={expanded === undefined ? undefined : "listbox"}
      className={`no-press w-full flex items-center gap-3 px-3.5 h-[52px] text-left active:bg-surface-3 disabled:opacity-40 ${danger ? "text-danger-fg" : "text-text-hi"}`}
    >
      <span className={danger ? "" : "text-text-mid"}><Glyph name={icon} /></span>
      <span className="flex-1 text-[13px]">{label}</span>
      {value && <span className="text-[13px] text-text-mid">{value}</span>}
      {toggle ? (
        <span className={`flex w-10 h-6 p-[3px] rounded-full transition-colors ${checked ? "bg-accent justify-end" : "bg-surface-4 justify-start"}`}>
          <span className="w-[18px] h-[18px] rounded-full bg-white" />
        </span>
      ) : !danger && !disabled && (
        <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`text-text-lo -ml-1 ${expanded === undefined ? "" : expanded ? "-rotate-90" : "rotate-90"}`}>
          <path d="M9 6l6 6-6 6" />
        </svg>
      )}
    </button>
  );
}

const GLYPHS = {
  account: <><circle cx="12" cy="8" r="4" /><path d="M4 20c1-4 5-6 8-6s7 2 8 6" /></>,
  server: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  theme: <path d="M12 3a9 9 0 100 18c1.5 0 2-1 1.5-2-.6-1.3.2-2.5 1.7-2.5H18a3 3 0 003-3C21 7.5 17 3 12 3zM7.5 12h.01M10 7.5h.01M15 7.5h.01" />,
  win: <path d="M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 2-6 2 1 3 3 3 4 1-2 2-5 1-9z" />,
  pity: <><circle cx="12" cy="12" r="9" /><path d="M10 9l2-1v8" /></>,
  fetch: <path d="M20 11a8 8 0 00-14-4L4 9M4 4v5h5M4 13a8 8 0 0014 4l2-2M20 20v-5h-5" />,
  import: <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />,
  export: <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />,
  clear: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
};

type GlyphName = keyof typeof GLYPHS;

function Glyph({ name, size = 18 }: { name: GlyphName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {GLYPHS[name]}
    </svg>
  );
}
