import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { StickyNote } from "@/components/ephemera/sticky-note";
import { cx } from "@/utils/cx";

type MemoryNoteProps = ComponentPropsWithoutRef<"section"> & {
  children: ReactNode;
  heading?: string;
  rotate?: number;
  attach?: "none" | "tape";
  size?: number;
};

/** Selectively attaches a real memory to the page as a paper note. */
export function MemoryNote({
  children,
  heading,
  rotate = 0,
  attach = "none",
  size,
  className,
  ...props
}: MemoryNoteProps) {
  return (
    <StickyNote rotate={rotate} attach={attach} size={size} className={cx("memory-note", className)}>
      <section aria-label={heading} {...props}>
        {heading ? <h2>{heading}</h2> : null}
        {children}
      </section>
    </StickyNote>
  );
}
