"use client";

import React, { useEffect, useRef } from "react";
import { CloseIcon } from "../icons";
import { useLockBodyScroll } from "@/hooks/useLockBodyScroll";

interface ModalProps {
  onClose: () => void;
  /** Max width class for the panel, e.g. "max-w-md" (default), "max-w-lg", "max-w-2xl". */
  maxWidth?: string;
  children: React.ReactNode;
}

/**
 * Shared modal shell: full-screen flat scrim + centered panel, closes on
 * Escape or click outside. Individual modals render their own header/body
 * inside `children` so they can keep custom layouts.
 */
export function Modal({ onClose, maxWidth = "max-w-md", children }: ModalProps) {
  useLockBodyScroll(true);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="modal-bg fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={(e: React.MouseEvent) => e.target === e.currentTarget && onClose()}
    >
      <div className={`modal-panel w-full ${maxWidth} rounded-2xl overflow-hidden bg-surface border border-border shadow-2xl`}>
        {children}
      </div>
    </div>
  );
}

interface ModalHeaderProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
}

/** Standard modal header: title + optional subtitle on the left, close button on the right. */
export function ModalHeader({ title, subtitle, onClose }: ModalHeaderProps) {
  return (
    <div className="px-6 pt-5 pb-4 flex items-center justify-between border-b border-border">
      <div>
        <h2 className="text-sm font-semibold text-text-hi">{title}</h2>
        {subtitle && <p className="text-[10px] text-text-lo mt-0.5">{subtitle}</p>}
      </div>
      <button
        onClick={onClose}
        className="rounded-lg w-7 h-7 flex items-center justify-center text-text-lo bg-surface-2 hover:text-text-hi hover:bg-surface-3 transition-colors shrink-0"
        aria-label="Close"
      >
        <CloseIcon size={14} />
      </button>
    </div>
  );
}

/** Drag down to dismiss. Only takes over once the sheet is scrolled to the top. */
function useSwipeToClose(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let startX = 0, startY = 0, startTime = 0, offset = 0;
    let mode: "undecided" | "drag" | "ignore" = "ignore";
    let timer: ReturnType<typeof setTimeout>;

    function start(e: TouchEvent) {
      const field = (e.target as HTMLElement).closest("input, textarea");
      mode = e.touches.length === 1 && !field && el!.scrollTop <= 0 ? "undecided" : "ignore";
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = e.timeStamp;
      offset = 0;
    }
    function move(e: TouchEvent) {
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (mode === "undecided" && Math.hypot(dx, dy) > 8) mode = dy > Math.abs(dx) ? "drag" : "ignore";
      if (mode !== "drag") return;
      e.preventDefault();
      offset = Math.max(0, dy);
      el!.style.transition = "none";
      el!.style.transform = `translateY(${offset}px)`;
    }
    function end(e: TouchEvent) {
      if (mode !== "drag") return;
      mode = "ignore";
      const flick = offset > 30 && offset / (e.timeStamp - startTime) > 0.5;
      const dismiss = e.type === "touchend" && (offset > el!.offsetHeight * 0.25 || flick);
      el!.style.transition = "transform 0.2s ease-out";
      el!.style.transform = dismiss ? "translateY(100%)" : "";
      if (dismiss) timer = setTimeout(() => close.current(), 200);
    }

    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      clearTimeout(timer);
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, []);

  return ref;
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useLockBodyScroll(true);
  const panel = useSwipeToClose(onClose);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // A sheet can sit over a Screen; only the sheet should close.
      e.stopImmediatePropagation();
      onClose();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div
      className="modal-bg fixed inset-0 z-50 flex items-end justify-center"
      onClick={(e: React.MouseEvent) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={panel}
        role="dialog"
        aria-label={title}
        className="modal-panel w-full max-w-md max-h-[92vh] overflow-y-auto overscroll-contain rounded-t-2xl bg-bg border-t border-border-mid px-4 pt-2 pb-[calc(1.25rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))]"
      >
        <div aria-hidden="true" className="mx-auto w-9 h-1 rounded-full bg-surface-4" />
        <div className="flex items-center justify-between py-3">
          <h2 className="text-base font-semibold text-text-hi">{title}</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-text-lo bg-surface-2 hover:text-text-hi hover:bg-surface-3 transition-colors"
            aria-label="Close"
          >
            <CloseIcon size={14} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Screen({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useLockBodyScroll(true);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector(".modal-bg")) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div data-screen role="dialog" aria-label={title} className="fixed inset-0 z-50 flex flex-col bg-bg animate-fade-up">
      <div className="flex items-center gap-3 px-4 sm:px-6 pb-2 pt-[calc(0.25rem+var(--safe-area-inset-top,env(safe-area-inset-top,0px)))] border-b border-white/[0.06]">
        <button
          onClick={onClose}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-text-mid hover:text-text-hi bg-surface-2 hover:bg-surface-3 border border-border-mid transition-colors"
          aria-label="Back"
        >
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <h2 className="text-sm font-semibold text-text-hi">{title}</h2>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain pb-[var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px))]">
        <div className="w-full max-w-lg mx-auto px-4 py-5 space-y-6">{children}</div>
      </div>
    </div>
  );
}
