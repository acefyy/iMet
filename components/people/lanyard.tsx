"use client";

import { Component, Suspense, lazy, useEffect, useId, useState, type ReactNode } from "react";
import { StaticBadge } from "@/components/people/static-badge";
import { displayDate, displayPhone, type DemoPerson } from "@/lib/demo/person";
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

/** Keep the complete badge readable when motion or WebGL is unavailable. */
export function BadgeLanyard({ person, compact = false, className }: BadgeLanyardProps) {
  const descriptionId = useId();
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches || document.documentElement.dataset.motion === "paused");
    update();
    media.addEventListener("change", update);
    window.addEventListener("imet:motion-change", update);
    return () => { media.removeEventListener("change", update); window.removeEventListener("imet:motion-change", update); };
  }, []);

  const animate = reducedMotion === false && !failed;
  const showFallback = reducedMotion === true || failed;
  const pending = !showFallback && !ready;
  useEffect(() => { if (!animate) setReady(false); }, [animate]);

  return <section className={cx("imet-lanyard", compact && "imet-lanyard--compact", className)} aria-label={`${person.name}'s badge`}>
    <div className="imet-lanyard__stage" data-static={showFallback} aria-busy={pending}>
      <button type="button" className="imet-lanyard__turn" disabled={pending}
        aria-label={`Turn ${person.name}'s badge`} aria-pressed={flipped} aria-describedby={descriptionId}
        onClick={() => setFlipped((value) => !value)} />
      <div className="imet-lanyard__visual" aria-hidden="true">
        {pending && <span className="imet-lanyard__loading">Loading badge…</span>}
        {showFallback && <div className="imet-lanyard__fallback">
          {flipped ? <div className="imet-lanyard__back" data-color={person.color}>
            <span className="imet-lanyard__back-label">How you know {person.name}</span>
            <p dir="auto">{person.memory || "No memory saved yet."}</p>
            {person.place && <p dir="auto">{person.place}</p>}
            {person.metOn && <p>{displayDate(person.metOn)}</p>}
            {person.introducedBy && <p dir="auto">Through {person.introducedBy}</p>}
            <span className="imet-lanyard__back-brand">iMet</span>
          </div> : <StaticBadge person={person} />}
        </div>}
        {animate && <WebGLBoundary onFailure={() => { setFailed(true); setReady(false); }}>
          <Suspense fallback={null}>
            <LanyardScene key={person.id} person={person} compact={compact} flipped={flipped} onFlip={setFlipped} onReady={() => setReady(true)} onFailure={() => { setFailed(true); setReady(false); }} />
          </Suspense>
        </WebGLBoundary>}
      </div>
    </div>
    <p id={descriptionId} className="sr-only">Click or tap the badge to turn it over. Use Enter or Space with a keyboard. Drag to move it.</p>
    <div className="sr-only" aria-live="polite" aria-atomic="true">
      {flipped ? <><p>A memory of {person.name}</p><p dir="auto">{person.memory || "No memory saved yet."}</p>{person.place && <p dir="auto">Met at {person.place}</p>}{person.metOn && <p>{displayDate(person.metOn)}</p>}{person.introducedBy && <p>Introduced by {person.introducedBy}</p>}</> : <><p dir="auto">{person.name}</p>{person.role && <p dir="auto">{person.role}</p>}{person.city && <p dir="auto">{person.city}</p>}{person.phone && <p>{displayPhone(person.phone)}</p>}</>}
    </div>
  </section>;
}
