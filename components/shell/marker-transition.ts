import { gsap } from "gsap";

export const MARKER_PATH = "M43 259C296 11.5688 994 -3 922.994 498.259C851.988 999.517 281.229 1004.28 123 767C-35.2287 529.721 179 259 472 259C765 259 792 498.259 659 654C526 809.741 319 755 285 669.001C251 583.001 299 452 496 452C693 452 876.073 639.171 935 937.001";

const LEAVE_SAMPLES = [
  { time: 0, draw: 0.108, width: 5 },
  { time: 0.25, draw: 0.186, width: 5.58 },
  { time: 0.32, draw: 0.228, width: 6.2 },
  { time: 0.42, draw: 0.272, width: 7 },
  { time: 0.54, draw: 0.372, width: 9.87 },
  { time: 0.65, draw: 0.509, width: 13.93 },
  { time: 0.76, draw: 0.646, width: 19.36 },
  { time: 0.86, draw: 0.751, width: 24.44 },
  { time: 0.95, draw: 0.826, width: 28.4 },
  { time: 1, draw: 0.846, width: 29.77 },
];

const sampleLeave = gsap.utils.pipe(gsap.utils.clamp(0, 1), (time: number) => {
  const index = LEAVE_SAMPLES.findIndex((sample) => sample.time >= time);
  const to = LEAVE_SAMPLES[Math.max(1, index)];
  const from = LEAVE_SAMPLES[Math.max(0, index - 1)];
  return gsap.utils.interpolate(from, to, (time - from.time) / (to.time - from.time));
});

export function resetMarker(path: SVGPathElement) {
  gsap.set(path, {
    autoRound: false,
    strokeDasharray: "0px, 999999px",
    strokeDashoffset: "-5106.16px",
    strokeWidth: "5%",
  });
}

function coveringWidth(path: SVGPathElement, length: number) {
  const count = Math.ceil(length / 8);
  const points = Array.from({ length: count + 1 }, (_, index) =>
    path.getPointAtLength(length * index / count));
  // Overscan maps the visible viewport to this square in SVG coordinates.
  const inset = 1000 * 0.15 / 1.3;
  const span = 1000 / 1.3;
  const divisions = 24;
  let distance = 0;
  for (let row = 0; row <= divisions; row++) {
    for (let column = 0; column <= divisions; column++) {
      const x = inset + span * column / divisions;
      const y = inset + span * row / divisions;
      let nearestSquared = Infinity;
      for (const point of points) {
        nearestSquared = Math.min(nearestSquared, (x - point.x) ** 2 + (y - point.y) ** 2);
      }
      distance = Math.max(distance, Math.sqrt(nearestSquared));
    }
  }
  // A half-cell diagonal bounds the unsampled area, including interior gaps.
  // In a 1000-square viewBox, one percent of stroke width is 10 SVG units.
  return Math.max(29.77, (distance + Math.SQRT2 * span / divisions / 2) * 2 / 10);
}

export function createMarkerTimeline(path: SVGPathElement, onCovered: () => void, enterOnly = false) {
  const length = path.getTotalLength();
  const peakWidth = coveringWidth(path, length);
  const state = { progress: 0 };
  const render = (draw: number, offset: number, width: number) => {
    gsap.set(path, {
      autoRound: false,
      strokeDasharray: `${draw * length}px, ${(1 - draw) * length}px`,
      strokeDashoffset: `${offset}px`,
      strokeWidth: `${width}%`,
    });
  };
  const timeline = gsap.timeline({ paused: true });
  if (enterOnly) {
    render(1, 0, peakWidth);
  } else {
    resetMarker(path);
    // Anchor the visible dash at the start. Moving its offset while growing
    // a repeating dash makes the top disappear and reappear at the bottom.
    render(0, 0, 5);
    timeline.to(state, {
      progress: 1, duration: 0.08, ease: "none",
      onUpdate: () => render(0.108 * state.progress, 0, 5),
    });
    timeline.fromTo(state, { progress: 0 }, {
      progress: 1, duration: 0.95, ease: "none", immediateRender: false,
      onUpdate: () => {
        const sample = sampleLeave(state.progress);
        render(sample.draw, 0, sample.width);
      },
    });
    timeline.fromTo(state, { progress: 0 }, {
      progress: 1, duration: 0.18, ease: "power1.out", immediateRender: false,
      onUpdate: () => render(
        gsap.utils.interpolate(0.846, 1, state.progress), 0,
        gsap.utils.interpolate(29.77, peakWidth, state.progress),
      ),
    });
    timeline.addLabel("covered").addPause("covered", onCovered);
  }
  timeline.fromTo(state, { progress: 0 }, {
    progress: 1, duration: 0.7, ease: "power2.inOut", immediateRender: false,
    onUpdate: () => render(1 - state.progress, -length * state.progress, peakWidth * (1 - state.progress)),
  });
  return { timeline, length };
}
