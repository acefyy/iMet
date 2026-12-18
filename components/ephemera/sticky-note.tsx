/*
 * Adapted from Ephemera by KerrShift.
 * Source: https://ephemera.kerrshift.com/r/sticky-note.json
 * Copyright (c) 2026 KerrShift. MIT License. See ./LICENSE.
 */
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "@/utils/cx";

export interface StickyNoteProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  rotate?: number;
  attach?: "none" | "tape";
  size?: number;
}

/** A paper note with iMet's colors, curled corner, and optional tape. */
export function StickyNote({
  children,
  rotate = 0,
  attach = "none",
  size,
  className = "",
  style,
  ...props
}: StickyNoteProps) {
  return (
    <div
      className={cx("imet-sticky-note", className)}
      data-attach={attach}
      style={{ "--note-width": size ? `${size}px` : undefined, "--note-rotate": `${rotate}deg`, ...style } as React.CSSProperties}
      {...props}
    >
      <div className="imet-sticky-note__corner" aria-hidden />
      <div className="imet-sticky-note__face">{children}</div>
      {attach === "tape" ? <div className="imet-sticky-note__tape" aria-hidden /> : null}
    </div>
  );
}
