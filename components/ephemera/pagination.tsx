/* Adapted from Ephemera by KerrShift. Copyright (c) 2026 KerrShift. MIT License: ./LICENSE. */
import type { AnchorHTMLAttributes, Ref } from "react";
import { RiArrowLeftLine, RiArrowRightLine } from "@remixicon/react";
import { cx } from "@/utils/cx";

export interface PaginationLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  isActive?: boolean;
  ref?: Ref<HTMLAnchorElement>;
}

export function Pagination({ className = "", ref, ...props }: React.HTMLAttributes<HTMLElement> & { ref?: Ref<HTMLElement> }) {
  return <nav ref={ref} aria-label="pagination" className={cx("imet-pagination", className)} {...props} />;
}

export function PaginationContent({ className = "", ...props }: React.HTMLAttributes<HTMLUListElement>) {
  return <ul className={cx("imet-pagination__content", className)} {...props} />;
}

export function PaginationItem(props: React.LiHTMLAttributes<HTMLLIElement>) {
  return <li className="imet-pagination__item" {...props} />;
}

export function PaginationLink({ isActive, className = "", children, ...props }: PaginationLinkProps) {
  return (
    <a
      role={props.href ? undefined : "link"}
      aria-current={isActive ? "page" : undefined}
      className={cx("imet-pagination__link", isActive && "imet-pagination__link--active", className)}
      {...props}
    >
      {children}
      {isActive ? (
        <svg viewBox="0 0 44 44" aria-hidden className="imet-pagination__marker">
          <path
            d="M 24 4 C 12 2, 4 10, 5 21 C 6 34, 19 42, 31 37 C 41 32, 43 16, 33 8 C 24 2, 12 4, 8 14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      ) : null}
    </a>
  );
}

export function PaginationPrevious({ className = "", children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <PaginationLink aria-label="Go to previous page" className={cx("imet-pagination__step", className)} {...props}>
      <RiArrowLeftLine size={16} aria-hidden />{children ?? <span>Previous</span>}
    </PaginationLink>
  );
}

export function PaginationNext({ className = "", children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <PaginationLink aria-label="Go to next page" className={cx("imet-pagination__step", className)} {...props}>
      {children ?? <span>Next</span>}<RiArrowRightLine size={16} aria-hidden />
    </PaginationLink>
  );
}

export function PaginationEllipsis({ className = "", ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span aria-hidden className={cx("imet-pagination__ellipsis", className)} {...props}>…</span>;
}
