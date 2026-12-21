"use client";

import { useState, useRef, useEffect } from "react";
import { GlobeIcon, ChevronDownIcon, CheckIcon } from "./icons";
import { Region, REGION_LIST, REGIONS } from "@/lib/domain/region";

interface Props {
  region: Region;
  onChange: (region: Region) => void;
}

export default function RegionDropdown({ region, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const current = REGIONS[region];

  return (
    <div ref={rootRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 h-8 pl-2.5 pr-2 rounded-lg text-text-lo hover:text-text-mid transition-colors bg-surface border border-white/[0.06] hover:bg-surface-2"
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Server region"
      >
        <GlobeIcon size={13} />
        <span className="text-[12px] font-semibold text-text-hi whitespace-nowrap">{current.label}</span>
        <ChevronDownIcon size={10} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 top-[calc(100%+6px)] z-50 w-40 rounded-xl border border-white/[0.06] bg-surface shadow-lg shadow-black/30 overflow-hidden animate-fade-up"
        >
          {REGION_LIST.map((r) => {
            const isSelected = r.id === region;
            return (
              <button
                key={r.id}
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(r.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-[12px] font-semibold transition-colors ${
                  isSelected ? "text-accent-fg bg-accent/10" : "text-text-hi hover:bg-surface-2"
                }`}
              >
                {r.label}
                {isSelected && <CheckIcon size={11} className="text-accent-fg shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
