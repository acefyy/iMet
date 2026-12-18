"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { usePageNavigation } from "@/components/shell/page-transition";

export default function NavigationLink({ href, onNavigate, replace, scroll, ...props }: ComponentProps<typeof Link>) {
  const navigate = usePageNavigation();
  return <Link {...props} href={href} replace={replace} scroll={scroll} onNavigate={(event) => {
    let cancelled = false;
    onNavigate?.({ preventDefault: () => { cancelled = true; } });
    if (cancelled) { event.preventDefault(); return; }
    if (typeof href !== "string") return;
    const destination = new URL(href, window.location.href);
    if (destination.pathname === window.location.pathname) return;
    event.preventDefault();
    navigate(href, { replace, scroll });
  }} />;
}
