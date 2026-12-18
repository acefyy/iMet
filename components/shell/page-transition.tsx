"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useDemo } from "@/components/demo/demo-provider";
import "./page-transition.css";

type Navigate = (href: string, options?: { replace?: boolean; scroll?: boolean }) => void;
const NavigationContext = createContext<Navigate | null>(null);
const DURATION = 850;

function markerPath(width: number, height: number) {
  const strokeWidth = Math.min(width, height) * 0.22;
  const spacing = strokeWidth * 0.68;
  const radius = Math.hypot(width / 2, height / 2) + spacing;
  const turns = radius / spacing;
  const steps = Math.ceil(turns * 28);
  const points = Array.from({ length: steps + 1 }, (_, step) => {
    const progress = step / steps;
    const angle = -Math.PI * 0.75 + progress * turns * Math.PI * 2;
    const drift = spacing * 0.07 * Math.sin(angle * 3 + 0.8) * Math.sin(Math.PI * progress);
    const ring = Math.max(0, radius - progress * radius + drift);
    return {
      x: width / 2 + Math.cos(angle) * ring,
      y: height / 2 + Math.sin(angle) * ring,
    };
  });
  const [first] = points;
  const commands = [`M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`];
  for (let index = 1; index < points.length - 1; index++) {
    const point = points[index];
    const next = points[index + 1];
    commands.push(`Q ${point.x.toFixed(2)} ${point.y.toFixed(2)} ${((point.x + next.x) / 2).toFixed(2)} ${((point.y + next.y) / 2).toFixed(2)}`);
  }
  const last = points[points.length - 1];
  commands.push(`L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`);
  return { path: commands.join(" "), strokeWidth };
}

export function PageTransition({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status } = useDemo();
  const routeCommitted = useRef(false);
  const overlay = useRef<HTMLDivElement>(null);
  const stroke = useRef<SVGPathElement>(null);
  const eraser = useRef<SVGPathElement>(null);
  const maskId = `marker-erase-${useId().replace(/:/g, "")}`;
  const currentPath = useRef(pathname);
  const running = useRef(false);
  const committed = useRef<(() => void) | null>(null);
  const animation = useRef<Animation | null>(null);
  const [geometry, setGeometry] = useState(() => ({ width: 1440, height: 900, ...markerPath(1440, 900) }));

  useEffect(() => {
    const resize = () => setGeometry({ width: window.innerWidth, height: window.innerHeight, ...markerPath(window.innerWidth, window.innerHeight) });
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    if (currentPath.current !== pathname) {
      currentPath.current = pathname;
      routeCommitted.current = true;
    }
    if (routeCommitted.current && (!pathname.startsWith("/people") || status !== "loading")) {
      committed.current?.();
    }
  }, [pathname, status]);

  useEffect(() => () => { animation.current?.cancel(); committed.current?.(); }, []);

  const run = useCallback(async (change: () => void, history = false) => {
    if (running.current || !overlay.current || !stroke.current || !eraser.current) return;
    running.current = true;
    routeCommitted.current = false;
    const layer = overlay.current;
    const line = stroke.current;
    const rubber = eraser.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = reduced ? layer : line;
    const hidden = reduced ? { opacity: 0 } : { strokeDashoffset: "1" };
    const covered = reduced ? { opacity: 1 } : { strokeDashoffset: "0" };
    let coverAnimation: Animation | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const ready = new Promise<void>((resolve) => {
      committed.current = resolve;
      timeout = setTimeout(resolve, 5000);
    });
    layer.dataset.active = "true";
    layer.dataset.reduced = String(reduced);
    try {
      coverAnimation = target.animate([hidden, covered], { duration: reduced ? 90 : DURATION, easing: "linear", fill: "forwards" });
      animation.current = coverAnimation;
      if (history) change();
      await coverAnimation.finished;
      if (!history) change();
      await ready;
      // Keep the marker painted while a second stroke erases the same route.
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      animation.current = reduced
        ? layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: "forwards" })
        : rubber.animate([{ strokeDashoffset: "1" }, { strokeDashoffset: "0" }], { duration: DURATION, easing: "linear", fill: "forwards" });
      await animation.current.finished;
    } catch {
      // Cancellation must always leave navigation and the page usable.
    } finally {
      clearTimeout(timeout);
      committed.current = null;
      animation.current?.cancel();
      coverAnimation?.cancel();
      rubber.getAnimations().forEach((entry) => entry.cancel());
      animation.current = null;
      delete layer.dataset.active;
      running.current = false;
    }
  }, []);

  const navigate = useCallback<Navigate>((href, options) => {
    const destination = new URL(href, window.location.href);
    if (destination.origin !== window.location.origin || destination.pathname === currentPath.current) {
      if (options?.replace) router.replace(href, options);
      else router.push(href, options);
      return;
    }
    router.prefetch(href);
    void run(() => {
      if (options?.replace) router.replace(href, options);
      else router.push(href, options);
    });
  }, [router, run]);

  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname !== currentPath.current) void run(() => {}, true);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [run]);

  return <NavigationContext.Provider value={navigate}>
    {children}
    <div ref={overlay} className="page-transition" aria-hidden="true">
      <svg viewBox={`0 0 ${geometry.width} ${geometry.height}`} focusable="false">
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={geometry.width} height={geometry.height}>
            <rect width="100%" height="100%" fill="white" />
            <path ref={eraser} className="marker-eraser" d={geometry.path} pathLength="1" strokeWidth={geometry.strokeWidth * 1.15} />
          </mask>
        </defs>
        <g mask={`url(#${maskId})`}>
          <path ref={stroke} className="marker-stroke" d={geometry.path} pathLength="1" strokeWidth={geometry.strokeWidth} />
        </g>
      </svg>
    </div>
  </NavigationContext.Provider>;
}

export function usePageNavigation(): Navigate {
  const navigate = useContext(NavigationContext);
  if (!navigate) throw new Error("Page navigation requires PageTransition");
  return navigate;
}
