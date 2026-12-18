"use client";

import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { gsap } from "gsap";
import { useDemo } from "@/components/demo/demo-provider";
import { createMarkerTimeline, MARKER_PATH, resetMarker } from "./marker-transition";
import "./page-transition.css";

type Navigate = (href: string, options?: { replace?: boolean; scroll?: boolean }) => void;

const NavigationContext = createContext<Navigate | null>(null);
const ROUTE_TIMEOUT_MS = 5000;
const SAFETY_TIMEOUT_MS = 8000;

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

export function PageTransition({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status } = useDemo();
  const overlay = useRef<HTMLDivElement>(null);
  const shape = useRef<SVGPathElement>(null);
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
    const path = shape.current;
    if (!layer || !path) {
      change();
      return;
    }
    running.current = true;
    routeCommitted.current = false;
    delete layer.dataset.initial;
    const controller = new AbortController();
    const { signal } = controller;
    activeRun.current = controller;
    let timeline: gsap.core.Timeline | undefined;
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
    layer.dataset.phase = "leave";

    const changeOnce = () => {
      if (changed) return;
      changed = true;
      change();
    };
    const revealAfterCommit = async () => {
      try {
        layer.dataset.phase = "covered";
        // Install the waiter before push/replace, which can commit synchronously.
        routeTimeout = setTimeout(resolveReady, ROUTE_TIMEOUT_MS);
        changeOnce();
        await ready;
        clearTimeout(routeTimeout);
        if (signal.aborted) return;
        await nextPaint(signal);
        if (signal.aborted) return;
        layer.dataset.phase = "enter";
        timeline?.resume();
      } catch (error) {
        console.error("Page transition navigation failed.", error);
        controller.abort();
      }
    };

    try {
      const onCovered = () => { void revealAfterCommit(); };
      if (reduced) {
        timeline = gsap.timeline({ paused: true })
          .fromTo(layer, { opacity: 0 }, { opacity: 1, duration: 0.09, ease: "none" })
          .addLabel("covered").addPause("covered", onCovered)
          .to(layer, { opacity: 0, duration: 0.09, ease: "none" });
      } else {
        timeline = createMarkerTimeline(path, onCovered).timeline;
      }
      const animation = timeline;
      await new Promise<void>((resolve) => {
        const finish = () => {
          signal.removeEventListener("abort", onAbort);
          resolve();
        };
        const onAbort = () => {
          animation.kill();
          resolveReady();
          finish();
        };
        signal.addEventListener("abort", onAbort, { once: true });
        animation.eventCallback("onComplete", finish);
        if (signal.aborted) onAbort();
        else animation.play();
      });
    } catch (error) {
      console.error("Page transition failed; continuing navigation.", error);
    } finally {
      clearTimeout(safetyTimeout);
      clearTimeout(routeTimeout);
      timeline?.kill();
      signal.removeEventListener("abort", resolveReady);
      resolveReady();
      delete layer.dataset.initial;
      committed.current = null;
      activeRun.current = null;
      gsap.set(layer, { clearProps: "opacity" });
      delete layer.dataset.active;
      delete layer.dataset.reduced;
      delete layer.dataset.phase;
      resetMarker(path);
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

  useEffect(() => {
    const layer = overlay.current;
    if (!layer) return;
    // CSS starts the refresh reveal before hydration. Only retire its state;
    // never restart it when React mounts or replays effects in Strict Mode.
    const finish = () => { delete layer.dataset.initial; };
    const animations = layer.getAnimations({ subtree: true });
    let cancelled = false;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (!cancelled) finish();
    });
    const timeout = setTimeout(finish, 1000);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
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
    <div ref={overlay} className="page-transition" data-initial="true" aria-hidden="true">
      <svg className="transition__svg" viewBox="0 0 1000 1000" preserveAspectRatio="none" focusable="false">
        <path ref={shape} className="transition__shape" d={MARKER_PATH} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    </div>
  </NavigationContext.Provider>;
}

export function usePageNavigation(): Navigate {
  const navigate = useContext(NavigationContext);
  if (!navigate) throw new Error("Page navigation requires PageTransition");
  return navigate;
}
