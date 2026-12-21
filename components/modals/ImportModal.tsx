"use client";

import React, { useRef, useState } from "react";
import { ImportStatus } from "@/lib/domain/types";
import { CLIENT_LOG_MAX_BYTES, readConveneUrlFromLog } from "@/lib/data/clientLog";
import { Modal, ModalHeader } from "./Modal";
import { SpinnerIcon, UploadIcon, CheckIcon, CloseIcon } from "../icons";
import { isNativeApp, ensureShizukuPermission, fetchUrlFromGame } from "@/lib/native/shizuku";

interface Props {
  onClose: () => void;
  onImport: (url: string) => Promise<void>;
  status: ImportStatus;
}

type Mode = "shizuku" | "auto" | "manual";
type Scan = { state: "idle" } | { state: "scanning" } | { state: "found"; url: string } | { state: "error"; message: string };

const SCRIPT_BASE = "https://raw.githubusercontent.com/convene-lab/convene-import/v1.0.0";
const SCRIPT_REPO = "https://github.com/convene-lab/convene-import";

type Platform = "windows" | "unix";

const COMMANDS: Record<Platform, { label: string; title: string; how: React.ReactNode[]; code: string }> = {
  windows: {
    label: "Windows",
    title: "Run it in PowerShell",
    how: [
      <>Press <b>Win</b>, type <b>PowerShell</b>, press Enter</>,
      <>Paste the command below and press Enter</>,
      <>Wait for “Link copied to clipboard”</>,
    ],
    code: `iwr -UseBasicParsing -Headers @{"User-Agent"="Mozilla/5.0"} ${SCRIPT_BASE}/import.ps1 | iex`,
  },
  unix: {
    label: "Linux / macOS",
    title: "Run it in a terminal",
    how: [
      <>Open a <b>Terminal</b></>,
      <>Paste the command below and press Enter</>,
      <>Wait for “Link copied to clipboard”</>,
    ],
    code: `curl -fsSL ${SCRIPT_BASE}/import.sh | bash`,
  },
};

function ImportProcessing() {
  return (
    <div className="px-6 py-14 flex flex-col items-center justify-center gap-4">
      <SpinnerIcon size={26} className="text-accent-fg" />
      <span className="text-[11px] text-text-mid tracking-wide animate-processing-dots">
        processing
      </span>
    </div>
  );
}

function FileArrowIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" />
      <polyline points="14 3 14 8 19 8" />
      <line x1="12" y1="17" x2="12" y2="11" />
      <polyline points="9.5 13.5 12 11 14.5 13.5" />
    </svg>
  );
}

function FileIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" />
      <polyline points="14 3 14 8 19 8" />
    </svg>
  );
}

function CopyIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 01-1-1V4a1 1 0 011-1h10a1 1 0 011 1v1" />
    </svg>
  );
}

function StepBar({ labels }: { labels: [string, string, string] }) {
  const dot = "w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold";
  return (
    <div className="flex items-start">
      <div className="w-[78px] flex flex-col items-center gap-1.5 text-[10px] text-text-lo text-center">
        <span className={`${dot} bg-accent/20 text-accent-fg`}><CheckIcon size={10} /></span>
        {labels[0]}
      </div>
      <div className="flex-1 h-px mt-2.5 bg-accent/50" />
      <div className="w-[78px] flex flex-col items-center gap-1.5 text-[10px] font-semibold text-text-hi text-center">
        <span className={`${dot} bg-accent-solid text-white`}>2</span>
        {labels[1]}
      </div>
      <div className="flex-1 h-px mt-2.5 bg-white/[0.12]" />
      <div className="w-[78px] flex flex-col items-center gap-1.5 text-[10px] text-text-lo text-center">
        <span className={`${dot} bg-surface-3 text-text-mid`}>3</span>
        {labels[2]}
      </div>
    </div>
  );
}

function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
}

export default function ImportModal({ onClose, onImport, status }: Props) {
  const native = isNativeApp();
  const [mode, setMode] = useState<Mode>(native ? "shizuku" : "manual");
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [scan, setScan] = useState<Scan>({ state: "idle" });
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const [platform, setPlatform] = useState<Platform>("windows");
  const inputRef = useRef<HTMLInputElement>(null);
  const scanId = useRef(0);

  const loading = status.type === "loading";
  const importError = status.type === "error" ? status.message : null;

  async function handleFile(f: File | null | undefined) {
    if (!f) return;
    const id = ++scanId.current;
    setFile(f);
    if (f.size > CLIENT_LOG_MAX_BYTES) {
      setScan({ state: "error", message: "File is larger than 64MB." });
      return;
    }
    setScan({ state: "scanning" });
    const result = await readConveneUrlFromLog(f);
    if (id !== scanId.current) return;
    setScan(result.ok ? { state: "found", url: result.url } : { state: "error", message: result.error });
  }

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(COMMANDS[platform].code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  function clearFile() {
    scanId.current++;
    setFile(null);
    setScan({ state: "idle" });
    if (inputRef.current) inputRef.current.value = "";
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  }

  async function fetchFromGame() {
    setFetching(true);
    setFetchError(null);
    try {
      await ensureShizukuPermission();
      await onImport(await fetchUrlFromGame());
    } catch (e) {
      setFetchError(e instanceof Error ? e.message : String(e));
    } finally {
      setFetching(false);
    }
  }

  function triggerImport() {
    if (loading) return;
    if (mode === "auto") {
      if (scan.state === "found") onImport(scan.url);
    } else if (url.trim()) {
      onImport(url.trim());
    }
  }

  const errorMessage =
    mode === "auto" && scan.state === "error" ? scan.message : mode === "shizuku" ? fetchError ?? importError : importError;
  const canImport = mode === "auto" ? scan.state === "found" : url.trim().length > 0;

  return (
    <Modal onClose={onClose} maxWidth="max-w-md">
      <ModalHeader title="Import Convene History" onClose={onClose} />

      {loading ? (
        <ImportProcessing />
      ) : (
        <div className="px-6 py-5">
          {mode !== "shizuku" && <StepBar labels={mode === "auto" ? ["Open history", "Upload log", "Import"] : ["Open history", native ? "Copy link" : "Run command", "Paste link"]} />}

          {mode === "shizuku" ? (
            <div className="rounded-2xl bg-surface-2 border border-white/[0.05] p-3.5">
              <p className="text-[12px] font-semibold text-text-hi">Fetch from the game</p>
              <ol className="mt-2 pl-4 list-decimal space-y-0.5 text-[11px] text-text-mid marker:text-text-lo [&_b]:font-semibold [&_b]:text-text-hi">
                <li>Start <b>Shizuku</b></li>
                <li>In Wuthering Waves, open <b>Convene → History</b></li>
                <li>Come back and tap the button below</li>
              </ol>
            </div>
          ) : mode === "auto" ? (
            <>
              <input
                ref={inputRef}
                type="file"
                className="hidden"
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleFile(e.target.files?.[0])}
              />

              {!file ? (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(e: React.DragEvent) => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  className={`group mt-4 w-full flex items-center gap-4 rounded-2xl border border-dashed p-4 text-left transition-colors ${
                    dragging
                      ? "border-accent/60 bg-accent/10"
                      : "border-white/[0.14] bg-bg/40 hover:border-accent/40 hover:bg-surface-2"
                  }`}
                >
                  <span className="w-11 h-11 shrink-0 flex items-center justify-center rounded-lg bg-accent/10 text-accent-fg border border-accent/20">
                    <FileArrowIcon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-semibold text-text-hi">
                      {dragging ? "Release to scan" : "Drop Client.log here"}
                    </span>
                    <span className="block text-[10px] text-text-lo mt-1">
                      or click to browse · max 64MB · decoded in your browser
                    </span>
                  </span>
                  <span className="shrink-0 text-text-lo group-hover:text-accent-fg transition-colors">
                    <UploadIcon size={16} className="text-current" />
                  </span>
                </button>
              ) : (
                <div className="mt-4 rounded-2xl border border-dashed border-white/[0.14] bg-bg/40 p-3">
                  <p className="text-[12px] font-semibold text-text-hi">Uploaded Files (1)</p>

                  <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-white/[0.06] bg-surface-2 p-2">
                    <div className="w-10 h-10 shrink-0 rounded-lg border border-white/[0.06] bg-bg/60 flex items-center justify-center text-text-lo">
                      <FileIcon />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-semibold text-text-hi truncate">{file.name}</p>
                      <p className="text-[10px] text-text-lo mt-0.5 flex items-center gap-1.5">
                        {formatSize(file.size)}
                        {scan.state === "scanning" && (
                          <span className="inline-flex items-center gap-1 text-text-mid">
                            <SpinnerIcon size={10} /> scanning
                          </span>
                        )}
                        {scan.state === "found" && (
                          <span className="inline-flex items-center gap-1 text-success">
                            <CheckIcon size={10} /> link found
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      onClick={clearFile}
                      aria-label="Remove file"
                      className="w-7 h-7 shrink-0 flex items-center justify-center rounded-lg text-text-lo hover:text-text-hi hover:bg-surface-3 transition-colors"
                    >
                      <CloseIcon size={14} />
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {!native && (
              <div className="mt-4 rounded-2xl bg-surface-2 border border-white/[0.05] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex gap-0.5 p-0.5 rounded-lg bg-bg border border-white/[0.04]">
                    {(Object.keys(COMMANDS) as Platform[]).map((p) => (
                      <button
                        key={p}
                        onClick={() => { setPlatform(p); setCopied(false); }}
                        aria-pressed={platform === p}
                        className={`px-2.5 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                          platform === p ? "bg-surface-3 text-text-hi" : "text-text-lo hover:text-text-mid"
                        }`}
                      >
                        {COMMANDS[p].label}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={copyCommand}
                    className="btn-solid h-7 px-3 inline-flex items-center gap-1.5 rounded-lg text-[11px] font-semibold"
                  >
                    {copied ? <CheckIcon size={12} /> : <CopyIcon />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>

                <p className="text-[12px] font-semibold text-text-hi mt-3.5">{COMMANDS[platform].title}</p>
                <ol className="mt-2 mb-3 pl-4 list-decimal space-y-0.5 text-[11px] text-text-mid marker:text-text-lo [&_b]:font-semibold [&_b]:text-text-hi">
                  {COMMANDS[platform].how.map((line, i) => <li key={i}>{line}</li>)}
                </ol>

                <pre className="rounded-lg bg-bg border border-white/[0.04] px-3 py-2.5 text-[10px] leading-relaxed font-mono text-text-mid whitespace-pre-wrap break-all">
                  {COMMANDS[platform].code}
                </pre>
                <a
                  href={SCRIPT_REPO}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block mt-2.5 text-[10px] text-text-lo hover:text-text-mid underline underline-offset-2 transition-colors"
                >
                  View the script source
                </a>
              </div>
              )}

              <input
                type="text"
                value={url}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUrl(e.target.value)}
                onKeyDown={(e: React.KeyboardEvent) => e.key === "Enter" && triggerImport()}
                autoFocus
                placeholder="https://aki-gm-resources..."
                className={`w-full mt-3.5 text-[11px] font-mono px-3 py-2.5 rounded-lg outline-none bg-bg border text-text-hi placeholder:text-text-lo/50 focus:ring-2 transition-all ${
                  importError
                    ? "border-danger/40 focus:border-danger/50 focus:ring-danger/10 animate-shake"
                    : "border-white/[0.04] focus:border-accent/40 focus:ring-accent/10"
                }`}
              />
            </>
          )}

          <div
            className={`rounded-lg text-[11px] bg-danger/10 border text-danger-fg overflow-hidden transition-all duration-200 ease-out ${
              errorMessage
                ? "max-h-24 opacity-100 mt-4 px-3 py-2.5 border-danger/20"
                : "max-h-0 opacity-0 mt-0 px-3 py-0 border-transparent"
            }`}
            aria-live="polite"
          >
            {errorMessage}
          </div>

          <button
            onClick={mode === "shizuku" ? fetchFromGame : triggerImport}
            disabled={mode === "shizuku" ? fetching : !canImport}
            className="btn-solid w-full mt-4 py-2.5 text-[12px] font-semibold rounded-lg disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {mode === "shizuku" ? (fetching ? "Fetching…" : "Fetch pulls") : "Import"}
          </button>

          <p className="text-center text-[11px] text-text-lo mt-3.5">
            {(native ? (["shizuku", "manual", "auto"] as const) : (["manual", "auto"] as const))
              .filter((m) => m !== mode)
              .map((m, i) => (
                <React.Fragment key={m}>
                  {i > 0 && " · "}
                  <button
                    onClick={() => setMode(m)}
                    className="underline underline-offset-2 text-text-mid hover:text-text-hi transition-colors"
                  >
                    {m === "shizuku" ? "Fetch with Shizuku" : m === "auto" ? "Upload Client.log" : native ? "Paste a link" : "Run a command"}
                  </button>
                </React.Fragment>
              ))}
          </p>
        </div>
      )}
    </Modal>
  );
}
