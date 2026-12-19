"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import Image from "next/image";
import { RiArrowLeftLine, RiArrowRightLine } from "@remixicon/react";
import Link from "@/components/shell/navigation-link";
import { AppButton, AppLink } from "@/components/ui/actions";
import { BadgeLanyard } from "@/components/people/lanyard";
import { FavoriteButton } from "@/components/people/person-card";
import { useDemo } from "@/components/demo/demo-provider";
import type { PersonSummary } from "@/lib/domain/person";

interface PeopleStackProps {
  people: PersonSummary[];
  basePath?: string;
  onToggle?: (id: string) => void;
}

const SWIPE_THRESHOLD = 80;

export function PeopleStack({ people, basePath = "/demo/people", onToggle }: PeopleStackProps) {
  const { temporary } = useDemo();
  const [activeIndex, setActiveIndex] = useState(0);
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const [exitDirection, setExitDirection] = useState<-1 | 1 | 0>(0);
  const startRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveIndex((prev) => (people.length ? prev % people.length : 0));
    setDrag({ x: 0, y: 0, active: false });
    setExitDirection(0);
  }, [people.length]);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  if (!people.length) return null;

  const total = people.length;
  const safeIndex = ((activeIndex % total) + total) % total;

  function step(delta: number, flingDir?: -1 | 1) {
    if (total <= 1 || exitDirection !== 0) return;
    if (flingDir) {
      setExitDirection(flingDir);
      timerRef.current = window.setTimeout(() => {
        setActiveIndex((prev) => (((prev + delta) % total) + total) % total);
        setDrag({ x: 0, y: 0, active: false });
        setExitDirection(0);
      }, 200);
      return;
    }
    setActiveIndex((prev) => (((prev + delta) % total) + total) % total);
    setDrag({ x: 0, y: 0, active: false });
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (total <= 1 || exitDirection !== 0) return;
    if ((event.target as HTMLElement).closest("a, button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    startRef.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    setDrag({ x: 0, y: 0, active: true });
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!startRef.current || startRef.current.pointerId !== event.pointerId) return;
    setDrag({
      x: event.clientX - startRef.current.x,
      y: event.clientY - startRef.current.y,
      active: true,
    });
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (!startRef.current || startRef.current.pointerId !== event.pointerId) return;
    const dx = event.clientX - startRef.current.x;
    startRef.current = null;
    if (Math.abs(dx) >= SWIPE_THRESHOLD) {
      step(1, dx < 0 ? -1 : 1);
    } else {
      setDrag({ x: 0, y: 0, active: false });
    }
  }

  const visibleCount = Math.min(3, total);
  const stackCards = Array.from({ length: visibleCount }, (_, offset) => {
    const idx = (safeIndex + offset) % total;
    return { person: people[idx], offset, idx };
  }).reverse();

  return (
    <div
      className="people-stack-shell"
      tabIndex={0}
      aria-roledescription="carousel"
      aria-label="People card stack"
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") {
          event.preventDefault();
          step(1, -1);
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          step(-1, 1);
        }
      }}
    >
      <div className="people-stack-stage">
        {stackCards.map(({ person, offset }) => {
          const isFront = offset === 0;
          const translateX = isFront
            ? exitDirection !== 0
              ? exitDirection * 420
              : drag.x
            : 0;
          const translateY = isFront
            ? exitDirection !== 0
              ? 18
              : drag.y * 0.14
            : offset * 14;
          const rotate = isFront
            ? exitDirection !== 0
              ? exitDirection * 16
              : drag.x * 0.045
            : offset === 1
              ? -2.2
              : 2.4;
          const scale = isFront ? 1 : 1 - offset * 0.045;
          const opacity = isFront && exitDirection !== 0 ? 0 : 1 - offset * 0.06;

          return (
            <article
              key={`${person.id}-${offset}`}
              className="person-card stack-card"
              data-color={person.color}
              data-front={isFront}
              data-dragging={isFront && drag.active}
              aria-hidden={!isFront}
              onPointerDown={isFront ? handlePointerDown : undefined}
              onPointerMove={isFront ? handlePointerMove : undefined}
              onPointerUp={isFront ? handlePointerEnd : undefined}
              onPointerCancel={isFront ? handlePointerEnd : undefined}
              style={{
                zIndex: 10 - offset,
                opacity,
                transform: `translate3d(${translateX}px, ${translateY}px, 0) rotate(${rotate}deg) scale(${scale})`,
              }}
            >
              <div className="stack-card-body">
                <BadgeLanyard person={person} compact />
              </div>
              <div className="badge-footer">
                <AppLink href={`${basePath}/${person.id}`} variant="ghost" size="small" trailingIcon={RiArrowRightLine} tabIndex={isFront ? 0 : -1}>
                  Open badge
                </AppLink>
                <FavoriteButton person={person} onToggle={onToggle} />
              </div>
            </article>
          );
        })}
      </div>

      <div className="stack-controls">
        <AppButton type="button" variant="secondary" iconOnly leadingIcon={RiArrowLeftLine} aria-label="Previous person" disabled={total <= 1} onClick={() => step(-1, 1)} />
        <div className="stack-status">
          <span className="stamp-meta">{safeIndex + 1} / {total}</span>
          {total > 1 && <span className="hand-note stack-hint">Swipe card left or right</span>}
        </div>
        <AppButton type="button" variant="secondary" iconOnly leadingIcon={RiArrowRightLine} aria-label="Next person" disabled={total <= 1} onClick={() => step(1, -1)} />
      </div>
    </div>
  );
}
