/* Adapted from Ephemera by KerrShift. Copyright (c) 2026 KerrShift. MIT License: ./LICENSE. */
"use client";

import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { cx } from "@/utils/cx";

/** A pen-stroke checkbox adapted for iMet. Pair it with a label or aria-label. */
export function Checkbox({ className = "", ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root className={cx("imet-checkbox", className)} {...props}>
      <CheckboxPrimitive.Indicator forceMount className="imet-checkbox__indicator">
        <svg viewBox="0 0 26 26" className="imet-checkbox__pen" aria-hidden>
          <path
            d="M5 14 C 7 15.5, 9 18, 10.5 20.5 C 13 14, 17 8, 23 2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="30"
          />
        </svg>
        <span className="sr-only">Checked</span>
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
