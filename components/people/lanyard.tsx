"use client";

import { Component, Suspense, lazy, useEffect, useId, useState, type ReactNode } from "react";
import { RiArrowLeftRightLine, RiPauseLine, RiPlayLine } from "@remixicon/react";
import { AppButton } from "@/components/ui/actions";
import { StaticBadge } from "@/components/people/static-badge";
import type { DemoPerson } from "@/lib/demo/person";
import { cx } from "@/utils/cx";
import "./lanyard.css";

const LanyardScene = lazy(() => import("./lanyard-scene"));

export interface BadgeLanyardProps {
  person: DemoPerson;
  compact?: boolean;
  className?: string;
}

class WebGLBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** One lazy WebGL stage. Identity and memories remain readable without WebGL. */
export function BadgeLanyard({ person, compact = false, className }: BadgeLanyardProps) {
  const descriptionId = useId();
  const [reducedMotion, setReducedMotion] = useState(true);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const animate = !reducedMotion && !paused && !failed;
  const showFallback = !animate || !ready;
  useEffect(() => { setReady(false); }, [animate, person]);
  const status = failed ? "3D is unavailable. Your badge is still here."
    : reducedMotion ? "Motion is off to match your device settings."
    : paused ? "Motion paused." : "Drag the badge to move it. It settles when left alone.";

  return <section className={cx("imet-lanyard", compact && "imet-lanyard--compact", className)} aria-label={`${person.name}'s badge`}>
    <div className="imet-lanyard__stage" aria-hidden="true">
      {showFallback && <div className="imet-lanyard__fallback">
        {flipped ? <div className="imet-lanyard__back" data-color={person.color}>
          <span className="imet-lanyard__back-label">A memory of {person.name}</span>
          <p dir="auto">{person.memory || "No memory saved yet."}</p>
          {person.place && <p dir="auto">Met at {person.place}</p>}
          <span className="imet-lanyard__back-brand">iMet · Demo</span>
        </div> : <StaticBadge person={person} />}
      </div>}
      {animate && <WebGLBoundary onFailure={() => { setFailed(true); setReady(false); }}>
        <Suspense fallback={null}>
          <LanyardScene person={person} flipped={flipped} onFlip={setFlipped} onReady={() => setReady(true)} onFailure={() => { setFailed(true); setReady(false); }} />
        </Suspense>
      </WebGLBoundary>}
    </div>
    <div className="imet-lanyard__controls">
      <AppButton variant="secondary" leadingIcon={RiArrowLeftRightLine} aria-pressed={flipped} onClick={() => setFlipped((value) => !value)}>Flip badge</AppButton>
      <AppButton variant="secondary" leadingIcon={paused || reducedMotion ? RiPlayLine : RiPauseLine} disabled={reducedMotion || failed} aria-pressed={paused || reducedMotion} aria-describedby={descriptionId} onClick={() => { setReady(false); setPaused((value) => !value); }}>{paused || reducedMotion ? "Resume motion" : "Pause motion"}</AppButton>
    </div>
    <p id={descriptionId} className="imet-lanyard__hint" role="status">{status}</p>
    <div className="sr-only" aria-live="polite" aria-atomic="true">
      {flipped ? <><p>A memory of {person.name}</p><p dir="auto">{person.memory || "No memory saved yet."}</p>{person.place && <p dir="auto">Met at {person.place}</p>}</> : <><p dir="auto">{person.name}</p>{person.role && <p dir="auto">{person.role}</p>}{person.city && <p dir="auto">{person.city}</p>}</>}
    </div>
  </section>;
}
