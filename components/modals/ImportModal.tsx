"use client";

import React, { useRef, useState } from "react";
import { ImportStatus } from "@/lib/domain/types";
import { CLIENT_LOG_MAX_BYTES, readConveneUrlFromLog } from "@/lib/data/clientLog";
import { loadState } from "@/lib/data/storage";
import { Sheet } from "./Modal";
import { SpinnerIcon, ChevronDownIcon } from "../icons";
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

function OptionRow({ icon, title, note, open, onClick }: { icon: string; title: string; note: string; open?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-expanded={open} className="w-full flex items-center gap-3 px-3.5 py-3 text-left">
      <span className="w-9 h-9 shrink-0 flex items-center justify-center rounded-lg bg-surface-2 border border-border-mid text-text-mid">
        <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={icon} />
        </svg>
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[13px] font-semibold text-text-hi">{title}</span>
        <span className="block text-[11px] text-text-lo truncate">{note}</span>
      </span>
      <span className="text-text-lo" style={{ transform: open ? "none" : "rotate(-90deg)" }}>
        <ChevronDownIcon />
      </span>
    </button>
  );
}

export default function ImportModal({ onClose, onImport, status }: Props) {
  const { state: shizuku, refresh } = useShizuku();
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [scan, setScan] = useState<Scan>({ state: "idle" });
  const [lastImported] = useState(() => loadState().lastImported);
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

          <div className="rounded-xl bg-surface border border-white/[0.06] p-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[14px] font-semibold text-text-hi">Fetch with Shizuku</p>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${BADGE[shizuku].tone}`}>{BADGE[shizuku].text}</span>
            </div>
            <p className="text-[12px] leading-normal text-text-mid [&_b]:font-semibold [&_b]:text-text-hi">
              {shizuku === "off" ? "Start Shizuku, then come back here."
                : shizuku === "denied" ? "Allow Convene to use Shizuku."
                : <>Open <b>Convene → History</b> in the game, then fetch.</>}
            </p>
            <button
              onClick={primaryAction}
              disabled={fetching || shizuku === "checking"}
              className="btn-solid h-11 rounded-lg text-[13px] font-semibold disabled:opacity-40"
            >
              {shizuku === "off" ? "Open Shizuku" : shizuku === "denied" ? "Allow access" : fetching ? "Fetching…" : "Fetch pulls"}
            </button>
            {lastImported && <p className="text-center text-[11px] text-text-lo">Last import: {formatLast(lastImported)}</p>}
          </div>

          <div className="rounded-xl bg-surface border border-white/[0.06] divide-y divide-white/[0.06]">
            <div>
              <OptionRow icon={LINK_PATH} title="Paste a link" note="If you already copied it" open={pasteOpen} onClick={() => setPasteOpen((o) => !o)} />
              {pasteOpen && (
                <div className="px-3.5 pb-3.5 flex flex-col gap-2">
                  <input
                    type="text"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && importLink()}
                    autoFocus
                    placeholder="https://aki-gm-resources..."
                    className="w-full text-[12px] font-mono px-3 h-10 rounded-lg outline-none bg-bg border border-border-mid text-text-hi placeholder:text-text-lo/50 focus:border-accent/40"
                  />
                  <button onClick={importLink} disabled={!url.trim()} className="btn-solid h-10 rounded-lg text-[12px] font-semibold disabled:opacity-35">
                    Import
                  </button>
                </div>
              )}
            </div>
            <OptionRow
              icon={FILE_PATH}
              title="Upload Client.log"
              note={scan.state === "scanning" ? `Scanning ${fileName}…` : fileName ?? "Pick the file yourself"}
              onClick={() => inputRef.current?.click()}
            />
          </div>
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
