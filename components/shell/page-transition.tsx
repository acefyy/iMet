"use client";

import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useDemo } from "@/components/demo/demo-provider";
import { buildMarkerGeometry, strokeMarkerRange, type MarkerGeometry } from "./marker-geometry";
import "./page-transition.css";

type Navigate = (href: string, options?: { replace?: boolean; scroll?: boolean }) => void;

const NavigationContext = createContext<Navigate | null>(null);
const ROUTE_TIMEOUT_MS = 5000;
const SAFETY_TIMEOUT_MS = 8000;
const COVER_MS = 800;
const ERASE_MS = 700;
const REDUCED_FADE_MS = 90;

function nextPaint(signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    let frame = 0;
    let remaining = 2;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const tick = () => {
      if (--remaining <= 0 || signal.aborted) finish();
      else frame = requestAnimationFrame(tick);
    };
    signal.addEventListener("abort", finish, { once: true });
    if (signal.aborted) finish();
    else {
      frame = requestAnimationFrame(tick);
      timeout = setTimeout(finish, 150);
    }
  });
}

function easeInOutCubic(value: number) {
  return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

export function PageTransition({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status } = useDemo();
  const overlay = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const currentPath = useRef(pathname);
  const routeCommitted = useRef(false);
  const contentReady = useRef(false);
  const running = useRef(false);
  const mounted = useRef(false);
  const committed = useRef<(() => void) | null>(null);
  const activeRun = useRef<AbortController | null>(null);
  const queuedNavigation = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (currentPath.current !== pathname) {
      currentPath.current = pathname;
      routeCommitted.current = true;
    }
    contentReady.current = !(pathname.startsWith("/people") || pathname.startsWith("/demo/people")) || status !== "loading";
    if (routeCommitted.current && contentReady.current) {
      committed.current?.();
    }
  }, [pathname, status]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      queuedNavigation.current = null;
      activeRun.current?.abort();
      committed.current?.();
    };
  }, []);

  const run = useCallback(async (change: () => void, history = false) => {
    if (running.current) return;
    const layer = overlay.current;
    const canvasElement = canvas.current;
    if (!layer || !canvasElement) {
      change();
      return;
    }
    running.current = true;
    routeCommitted.current = false;
    const controller = new AbortController();
    const { signal } = controller;
    activeRun.current = controller;
    let routeTimeout: ReturnType<typeof setTimeout> | undefined;
    let changed = history;
    let resolveReady: () => void = () => {};
    const ready = new Promise<void>((resolve) => { resolveReady = resolve; });
    committed.current = resolveReady;
    signal.addEventListener("abort", resolveReady, { once: true });
    const safetyTimeout = setTimeout(() => controller.abort(), SAFETY_TIMEOUT_MS);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "paused";
    layer.dataset.active = "true";
    layer.dataset.reduced = String(reduced);

    const changeOnce = () => {
      if (changed) return;
      changed = true;
      change();
    };
    const revealAfterCommit = async () => {
      layer.dataset.phase = "covered";
      // Install the waiter before push/replace, which can commit synchronously.
      routeTimeout = setTimeout(resolveReady, ROUTE_TIMEOUT_MS);
      changeOnce();
      await ready;
      clearTimeout(routeTimeout);
      if (signal.aborted) return;
      await nextPaint(signal);
    };

    let frame = 0;
    let resizeListener: (() => void) | undefined;
    const cleanupCanvas = () => {
      cancelAnimationFrame(frame);
      if (resizeListener) window.removeEventListener("resize", resizeListener);
      const context = canvasElement.getContext("2d");
      context?.clearRect(0, 0, canvasElement.width, canvasElement.height);
    };

    try {
      if (reduced) {
        layer.style.opacity = "0";
        const coverAnimation = layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: REDUCED_FADE_MS, easing: "linear" });
        try { await coverAnimation.finished; } catch { /* Aborted runs skip the fade. */ }
        layer.style.opacity = "1";
        if (!signal.aborted) {
          layer.dataset.phase = "leave";
          await revealAfterCommit();
        }
        if (!signal.aborted) {
          layer.dataset.phase = "enter";
          const enterAnimation = layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: REDUCED_FADE_MS, easing: "linear" });
          try { await enterAnimation.finished; } catch { /* Aborted runs clear on cleanup. */ }
        }
      } else {
        const context = canvasElement.getContext("2d");
        if (!context) throw new Error("Canvas 2D is unavailable");
        const color = getComputedStyle(layer).color || "#ffd84d";
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        let width = layer.clientWidth || window.innerWidth;
        let height = layer.clientHeight || window.innerHeight;
        let geometry: MarkerGeometry = buildMarkerGeometry(width, height);
        const state = { phase: "cover" as "cover" | "erase", distance: 0, drawnTo: 0 };

        const sizeCanvas = () => {
          width = layer.clientWidth || window.innerWidth;
          height = layer.clientHeight || window.innerHeight;
          canvasElement.width = Math.max(1, Math.round(width * dpr));
          canvasElement.height = Math.max(1, Math.round(height * dpr));
          canvasElement.style.width = `${width}px`;
          canvasElement.style.height = `${height}px`;
          context.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        const repaint = () => {
          context.clearRect(0, 0, width, height);
          if (state.phase === "cover") {
            strokeMarkerRange(context, geometry, 0, state.distance, geometry.strokeWidth, color);
          } else {
            strokeMarkerRange(context, geometry, 0, geometry.totalLength, geometry.strokeWidth, color);
            strokeMarkerRange(context, geometry, 0, state.distance, geometry.strokeWidth * 1.08, color, true);
          }
          state.drawnTo = state.distance;
        };
        sizeCanvas();

        resizeListener = () => {
          const nextWidth = layer.clientWidth || window.innerWidth;
          const nextHeight = layer.clientHeight || window.innerHeight;
          if (nextWidth === width && nextHeight === height) return;
          const progress = geometry.totalLength > 0 ? state.distance / geometry.totalLength : 0;
          width = nextWidth;
          height = nextHeight;
          geometry = buildMarkerGeometry(width, height);
          sizeCanvas();
          state.distance = progress * geometry.totalLength;
          repaint();
        };
        window.addEventListener("resize", resizeListener);

        const animatePhase = (phase: "cover" | "erase", duration: number) => new Promise<void>((resolve) => {
          state.phase = phase;
          state.distance = 0;
          state.drawnTo = 0;
          const started = performance.now();
          const onAbort = () => { cancelAnimationFrame(frame); resolve(); };
          signal.addEventListener("abort", onAbort, { once: true });
          const step = (now: number) => {
            if (signal.aborted) { signal.removeEventListener("abort", onAbort); resolve(); return; }
            const progress = Math.min(1, (now - started) / duration);
            state.distance = easeInOutCubic(progress) * geometry.totalLength;
            if (phase === "cover") {
              strokeMarkerRange(context, geometry, state.drawnTo, state.distance, geometry.strokeWidth, color);
            } else {
              strokeMarkerRange(context, geometry, state.drawnTo, state.distance, geometry.strokeWidth * 1.08, color, true);
            }
            state.drawnTo = state.distance;
            if (progress < 1) frame = requestAnimationFrame(step);
            else { signal.removeEventListener("abort", onAbort); resolve(); }
          };
          frame = requestAnimationFrame(step);
        });

        layer.dataset.phase = "leave";
        await animatePhase("cover", COVER_MS);
        if (!signal.aborted) await revealAfterCommit();
        if (!signal.aborted) {
          layer.dataset.phase = "enter";
          await animatePhase("erase", ERASE_MS);
        }
      }
    } catch (error) {
      console.error("Page transition failed; continuing navigation.", error);
      controller.abort();
    } finally {
      clearTimeout(safetyTimeout);
      clearTimeout(routeTimeout);
      cleanupCanvas();
      signal.removeEventListener("abort", resolveReady);
      resolveReady();
      committed.current = null;
      activeRun.current = null;
      layer.style.opacity = "";
      delete layer.dataset.active;
      delete layer.dataset.reduced;
      delete layer.dataset.phase;
      running.current = false;
      if (mounted.current) {
        // A stalled animation must not swallow the requested navigation.
        if (signal.reason !== "history") changeOnce();
        const queued = queuedNavigation.current;
        queuedNavigation.current = null;
        queued?.();
      }
    }
  }, []);

  const navigate = useCallback<Navigate>((href, options) => {
    if (running.current) {
      queuedNavigation.current = () => navigate(href, options);
      return;
    }
    const destination = new URL(href, window.location.href);
    const change = () => {
      if (options?.replace) router.replace(href, options);
      else router.push(href, options);
    };
    if (destination.origin !== window.location.origin || destination.pathname === currentPath.current) {
      change();
      return;
    }
    router.prefetch(href);
    void run(change);
  }, [router, run]);

  useEffect(() => {
    const onPopState = () => {
      // App Router owns native history commits; only push/replace can be held
      // until coverage. Cancel an older run when history interrupts it.
      queuedNavigation.current = null;
      if (running.current) activeRun.current?.abort("history");
      else if (window.location.pathname !== currentPath.current) void run(() => {}, true);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [run]);

  return <NavigationContext.Provider value={navigate}>
    {children}
    <div ref={overlay} className="page-transition" aria-hidden="true">
      <canvas ref={canvas} className="transition__canvas" />
    </div>
  </NavigationContext.Provider>;
}

export function usePageNavigation(): Navigate {
  const navigate = useContext(NavigationContext);
  if (!navigate) throw new Error("Page navigation requires PageTransition");
  return navigate;
}
