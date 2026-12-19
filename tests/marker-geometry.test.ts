import { describe, expect, it } from "vitest";
import { buildMarkerGeometry } from "@/components/shell/marker-geometry";

const sizes: Array<[number, number]> = [
  [1280, 720],
  [1440, 900],
  [451, 844],
  [390, 844],
  [768, 1024],
  [1920, 1080],
  [320, 568],
  [2560, 600],
  [600, 1600],
];

function distanceToSegmentSquared(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  return (px - qx) ** 2 + (py - qy) ** 2;
}

function nearestDistance(point: { x: number; y: number }, geometry: ReturnType<typeof buildMarkerGeometry>) {
  let nearest = Infinity;
  for (let index = 1; index < geometry.points.length; index++) {
    const a = geometry.points[index - 1];
    const b = geometry.points[index];
    const squared = distanceToSegmentSquared(point.x, point.y, a.x, a.y, b.x, b.y);
    if (squared < nearest) nearest = squared;
  }
  return Math.sqrt(nearest);
}

describe("marker transition geometry", () => {
  for (const [width, height] of sizes) {
    it(`covers the full viewport at ${width}x${height}`, () => {
      const geometry = buildMarkerGeometry(width, height);
      const halfWidth = geometry.strokeWidth / 2;
      const step = Math.max(10, Math.min(24, Math.min(width, height) / 28));
      let worst = 0;
      let worstPoint = { x: 0, y: 0 };
      const points = [
        ...[[0, 0], [width / 2, 0], [width, 0], [0, height / 2], [width, height / 2], [0, height], [width / 2, height], [width, height]].map(([x, y]) => ({ x, y })),
      ];
      for (let y = 0; y <= height; y += step) {
        for (let x = 0; x <= width; x += step) points.push({ x, y });
      }
      for (const point of points) {
        const distance = nearestDistance(point, geometry);
        if (distance > worst) {
          worst = distance;
          worstPoint = point;
        }
      }
      expect(worst, `worst point ${JSON.stringify(worstPoint)} at ${width}x${height}, stroke ${geometry.strokeWidth}`).toBeLessThanOrEqual(halfWidth);
    });
  }
});
