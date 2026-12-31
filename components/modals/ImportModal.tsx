"use client";

import React, { useRef, useState } from "react";
import { ImportStatus } from "@/lib/domain/types";
import { CLIENT_LOG_MAX_BYTES, readConveneUrlFromLog } from "@/lib/data/clientLog";
import { loadState } from "@/lib/data/storage";
import { Sheet } from "./Modal";
import { SpinnerIcon } from "../icons";
import { useShizuku } from "@/hooks/useShizuku";
import { ensureShizukuPermission, fetchUrlFromGame, openShizuku } from "@/lib/native/shizuku";

interface Props {
  onClose: () => void;
  onImport: (url: string) => Promise<void>;
  status: ImportStatus;
}

type Scan = { state: "idle" } | { state: "scanning" } | { state: "found" } | { state: "error"; message: string };

const BADGE = {
  checking: { text: "Checking", tone: "border-border-mid text-text-lo" },
  off: { text: "Not running", tone: "border-warn/50 text-warn" },
  denied: { text: "Not allowed", tone: "border-warn/50 text-warn" },
  ready: { text: "Ready", tone: "border-success/40 text-success" },
};

const LINK_PATH = "M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1";
const FILE_PATH = "M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8zM14 3v5h5";

function formatLast(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

const BOLT_PATH = "M13 3L5 14h6l-1 7 8-11h-6z";

const TABS = [
  { id: "fetch", label: "Fetch", icon: BOLT_PATH },
  { id: "link", label: "Link", icon: LINK_PATH },
  { id: "file", label: "File", icon: FILE_PATH },
] as const;

type Tab = (typeof TABS)[number]["id"];

function Icon({ path, size = 15 }: { path: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 h-11 text-[13px]">
      <span className="text-text-hi">{label}</span>
      <span className="text-text-mid truncate">{children}</span>
    </div>
  );
}

const PANEL = "rounded-xl bg-surface border border-white/[0.06]";

export default function ImportModal({ onClose, onImport, status }: Props) {
  const { state: shizuku, refresh } = useShizuku();
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("fetch");
  const [url, setUrl] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [scan, setScan] = useState<Scan>({ state: "idle" });
  const [{ lastImported, playerId }] = useState(loadState);
  const inputRef = useRef<HTMLInputElement>(null);
  const scanId = useRef(0);

  async function handleFile(f: File | undefined) {
    if (!f) return;
    const id = ++scanId.current;
    setFileName(f.name);
    setFetchError(null);
    if (f.size > CLIENT_LOG_MAX_BYTES) {
      setScan({ state: "error", message: "File is larger than 64MB." });
      return;
    }
    setScan({ state: "scanning" });
    const result = await readConveneUrlFromLog(f);
    if (id !== scanId.current) return;
    if (!result.ok) {
      setScan({ state: "error", message: result.error });
      return;
    }
    setScan({ state: "found" });
    onImport(result.url);
  }

  async function primaryAction() {
    setFetching(true);
    setFetchError(null);
    setScan({ state: "idle" });
    try {
      if (shizuku === "off") await openShizuku();
      else if (shizuku === "denied") await ensureShizukuPermission();
      else await onImport(await fetchUrlFromGame());
    } catch (e) {
      setFetchError(e instanceof Error ? e.message : String(e));
    } finally {
      setFetching(false);
      refresh();
    }
  }

  function importLink() {
    if (!url.trim()) return;
    setFetchError(null);
    setScan({ state: "idle" });
    onImport(url.trim());
  }

  const errorMessage =
    fetchError ?? (scan.state === "error" ? scan.message : status.type === "error" ? status.message : null);

  return (
    <Sheet title="Import pulls" onClose={onClose}>
      {status.type === "loading" ? (
        <div className="py-16 flex flex-col items-center gap-4">
          <SpinnerIcon size={26} className="text-accent-fg" />
          <span className="text-[11px] text-text-mid tracking-wide animate-processing-dots">processing</span>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {errorMessage && (
            <p role="alert" className="rounded-lg px-3 py-2.5 text-[12px] bg-danger/10 border border-danger/20 text-danger-fg">
              {errorMessage}
            </p>
          )}

          <div role="tablist" className={`${PANEL} grid grid-cols-3 gap-1 p-1`}>
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-2 h-9 rounded-lg text-[13px] font-semibold ${tab === t.id ? "bg-surface-3 text-text-hi" : "text-text-lo"}`}
              >
                <span className={tab === t.id ? "text-accent-fg" : ""}><Icon path={t.icon} /></span>
                {t.label}
              </button>
            ))}
          </div>

          {tab === "fetch" && (
            <>
              <div className={`${PANEL} divide-y divide-white/[0.06]`}>
                <InfoRow label="Shizuku">
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${BADGE[shizuku].tone}`}>{BADGE[shizuku].text}</span>
                </InfoRow>
                <InfoRow label="Last import">{lastImported ? formatLast(lastImported) : "Never"}</InfoRow>
                {playerId && <InfoRow label="Account">UID {playerId}</InfoRow>}
              </div>
              <p className="text-center text-[12px] leading-normal text-text-mid py-1 [&_b]:font-semibold [&_b]:text-text-hi">
                {shizuku === "off" ? "Start Shizuku, then come back here."
                  : shizuku === "denied" ? "Allow Convene to use Shizuku."
                  : <>Open <b>Convene → History</b> in the game, then fetch.</>}
              </p>
              <button
                onClick={primaryAction}
                disabled={fetching || shizuku === "checking"}
                className="btn-solid btn-morph h-12 text-[14px] font-semibold disabled:opacity-40"
              >
                {shizuku === "off" ? "Open Shizuku" : shizuku === "denied" ? "Allow access" : fetching ? "Fetching…" : "Fetch pulls"}
              </button>
            </>
          )}

          {tab === "link" && (
            <>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && importLink()}
                placeholder="https://aki-gm-resources..."
                aria-label="Convene history link"
                className="w-full text-[13px] font-mono px-3 h-12 rounded-xl outline-none bg-surface border border-border-mid text-text-hi placeholder:text-text-lo/50 focus:border-accent/40"
              />
              <p className="text-center text-[12px] text-text-mid py-1">Paste the history link you copied.</p>
              <button onClick={importLink} disabled={!url.trim()} className="btn-solid btn-morph h-12 text-[14px] font-semibold disabled:opacity-35">
                Import
              </button>
            </>
          )}

          {tab === "file" && (
            <>
              <div className={`${PANEL} px-3.5 py-5 text-center text-[13px] text-text-hi break-all`}>
                {scan.state === "scanning" ? `Scanning ${fileName}…` : fileName ?? "No file picked"}
              </div>
              <p className="text-center text-[12px] text-text-mid py-1">Pick the game&apos;s Client.log yourself.</p>
              <button onClick={() => inputRef.current?.click()} className="btn-solid btn-morph h-12 text-[14px] font-semibold">
                Upload Client.log
              </button>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ""; }}
          />
        </div>
      )}
    </Sheet>
  );
}
