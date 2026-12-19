"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { RoughNotation, type RoughNotationProps } from "react-rough-notation";

type AnnotationType = RoughNotationProps["type"];
type AnnotationTone = "butter" | "peach" | "pistachio" | "lavender" | "focus" | "ink";

const TONE_TOKENS: Record<AnnotationTone, string> = {
  butter: "--imet-butter",
  peach: "--imet-peach",
  pistachio: "--imet-pistachio",
  lavender: "--imet-lavender",
  focus: "--imet-focus",
  ink: "--imet-ink",
};

const TONE_FALLBACKS: Record<AnnotationTone, string> = {
  butter: "#ffd84d",
  peach: "#f2c5ae",
  pistachio: "#dce7cb",
  lavender: "#ded6ee",
  focus: "#435bff",
  ink: "#191919",
};

export interface RoughAnnotationProps {
  children: ReactNode;
  type?: AnnotationType;
  tone?: AnnotationTone;
  strokeWidth?: number;
  padding?: number | [number, number] | [number, number, number, number];
  iterations?: number;
  multiline?: boolean;
  immediate?: boolean;
  delay?: number;
  className?: string;
}

/** Hand-drawn highlighter, circle, or underline via rough-notation, respecting reduced motion. */
export function RoughAnnotation({
  children,
  type = "highlight",
  tone = type === "highlight" ? "butter" : "ink",
  strokeWidth = type === "highlight" ? 18 : 2.2,
  padding = type === "circle" ? [6, 10] : [2, 4],
  iterations = 2,
  multiline = true,
  immediate = false,
  delay = 180,
  className,
}: RoughAnnotationProps) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [color, setColor] = useState(TONE_FALLBACKS[tone]);

  useEffect(() => {
    const updateColor = () => {
      const value = getComputedStyle(document.documentElement).getPropertyValue(TONE_TOKENS[tone]).trim();
      if (value) setColor(value);
    };
    const updateMotion = () => {
      const media = window.matchMedia("(prefers-reduced-motion: reduce)");
      setReducedMotion(media.matches || document.documentElement.dataset.motion === "paused");
    };
    updateColor();
    updateMotion();
    const observer = new MutationObserver(() => {
      updateColor();
      updateMotion();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-motion"] });
    return () => observer.disconnect();
  }, [tone]);

  useEffect(() => {
    if (immediate) {
      const timer = window.setTimeout(() => setVisible(true), delay);
      return () => window.clearTimeout(timer);
    }
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [immediate, delay]);

  return (
    <span ref={hostRef} className={className} style={{ display: "inline" }}>
      <RoughNotation
        type={type}
        show={visible}
        color={color}
        strokeWidth={strokeWidth}
        padding={padding}
        iterations={iterations}
        multiline={multiline}
        animate={!reducedMotion}
        animationDuration={650}
      >
        {children}
      </RoughNotation>
    </span>
  );
}
