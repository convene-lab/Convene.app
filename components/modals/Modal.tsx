"use client";

import React, { useEffect } from "react";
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