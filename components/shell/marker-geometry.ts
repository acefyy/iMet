export interface MarkerPoint {
  x: number;
  y: number;
}

export interface MarkerGeometry {
  points: MarkerPoint[];
  distances: number[];
  totalLength: number;
  strokeWidth: number;
}

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Point on a rounded rectangle perimeter at arc distance s, starting at its top-left corner. */
function roundedRectPoint(cx: number, cy: number, A: number, B: number, r: number, s: number, perimeter: number): MarkerPoint {
  if (A <= 0 && B <= 0) return { x: cx, y: cy };
  const qx = Math.max(0, A - r);
  const qy = Math.max(0, B - r);
  const arc = (Math.PI * r) / 2;
  let remaining = perimeter > 0 ? ((s % perimeter) + perimeter) % perimeter : 0;

  let span = 2 * qx;
  if (remaining <= span) return { x: cx - qx + remaining, y: cy - B };
  remaining -= span;

  if (r > 0 && remaining <= arc) {
    const angle = -Math.PI / 2 + remaining / r;
    return { x: cx + qx + r * Math.cos(angle), y: cy - qy + r * Math.sin(angle) };
  }
  remaining -= arc;

  span = 2 * qy;
  if (remaining <= span) return { x: cx + A, y: cy - qy + remaining };
  remaining -= span;

  if (r > 0 && remaining <= arc) {
    const angle = remaining / r;
    return { x: cx + qx + r * Math.cos(angle), y: cy + qy + r * Math.sin(angle) };
  }
  remaining -= arc;

  span = 2 * qx;
  if (remaining <= span) return { x: cx + qx - remaining, y: cy + B };
  remaining -= span;

  if (r > 0 && remaining <= arc) {
    const angle = Math.PI / 2 + remaining / r;
    return { x: cx - qx + r * Math.cos(angle), y: cy + qy + r * Math.sin(angle) };
  }
  remaining -= arc;

  span = 2 * qy;
  if (remaining <= span) return { x: cx - A, y: cy + qy - remaining };
  remaining -= span;

  if (r > 0 && remaining <= arc) {
    const angle = Math.PI + remaining / r;
    return { x: cx - qx + r * Math.cos(angle), y: cy - qy + r * Math.sin(angle) };
  }
  return { x: cx - qx, y: cy - B };
}

function resample(raw: MarkerPoint[], spacing: number, strokeWidth: number): MarkerGeometry {
  const rawDistances: number[] = [0];
  let totalLength = 0;
  for (let index = 1; index < raw.length; index++) {
    totalLength += Math.hypot(raw[index].x - raw[index - 1].x, raw[index].y - raw[index - 1].y);
    rawDistances.push(totalLength);
  }
  if (raw.length === 0 || totalLength === 0) {
    return { points: raw.slice(0, 1), distances: [0], totalLength: 0, strokeWidth };
  }
  const points: MarkerPoint[] = [raw[0]];
  const distances: number[] = [0];
  let target = spacing;
  let index = 1;
  while (target < totalLength) {
    while (index < raw.length - 1 && rawDistances[index] < target) index++;
    const d0 = rawDistances[index - 1];
    const d1 = rawDistances[index];
    const ratio = d1 > d0 ? (target - d0) / (d1 - d0) : 0;
    const a = raw[index - 1];
    const b = raw[index];
    points.push({ x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio });
    distances.push(target);
    target += spacing;
  }
  const last = raw[raw.length - 1];
  if (totalLength - distances[distances.length - 1] > spacing * 0.25) {
    points.push(last);
    distances.push(totalLength);
  } else {
    points[points.length - 1] = last;
    distances[distances.length - 1] = totalLength;
  }
  return { points, distances, totalLength, strokeWidth };
}

/**
 * Build the inward-wobbling rounded-rectangle spiral used by the page transition.
 * The path starts outside the viewport and ends at its center so a full cover is guaranteed.
 */
export function buildMarkerGeometry(width: number, height: number): MarkerGeometry {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const strokeWidth = 0.22 * Math.min(w, h);
  const pitch = 0.56 * strokeWidth;
  const margin = 0.44 * strokeWidth;
  const halfW = w / 2;
  const halfH = h / 2;
  const cx = halfW;
  const cy = halfH;
  const cornerRadius = 0.16 * Math.min(w, h);
  const totalTravel = Math.max(halfW, halfH) + margin;
  const turns = totalTravel / pitch;
  const samples = Math.max(96, Math.ceil(turns * 200));
  const raw: MarkerPoint[] = [];

  for (let index = 0; index <= samples; index++) {
    const progress = index / samples;
    const u = progress * turns;
    const inset = -margin + progress * totalTravel;
    const angle = u * Math.PI * 2;
    const envelope = smoothstep(0, 0.25, u) * smoothstep(0, 0.25, turns - u);
    const radial = 0.2 * pitch * (0.62 * Math.sin(angle * 1.7 + 0.4) + 0.38 * Math.sin(angle * 3.9 + 1.8)) * envelope;
    const phase = 0.06 * (0.6 * Math.sin(angle * 2.3 + 0.9) + 0.4 * Math.sin(angle * 4.3 + 2.4)) * envelope;
    const jitterX = 0.05 * pitch * Math.sin(angle * 3.1 + 0.2) * envelope;
    const jitterY = 0.05 * pitch * Math.sin(angle * 4.7 + 1.1) * envelope;
    const A = Math.max(0, halfW - inset);
    const B = Math.max(0, halfH - inset);
    const r = Math.min(Math.max(cornerRadius - inset, 0), Math.min(A, B));
    const qx = Math.max(0, A - r);
    const qy = Math.max(0, B - r);
    const perimeter = 4 * qx + 4 * qy + 2 * Math.PI * r;
    const around = ((u % 1) + phase + 1) % 1;
    const point = roundedRectPoint(cx, cy, A, B, r, around * perimeter, perimeter);
    const dx = point.x - cx;
    const dy = point.y - cy;
    const length = Math.hypot(dx, dy);
    raw.push({
      x: point.x + (length ? (dx / length) * radial : 0) + jitterX,
      y: point.y + (length ? (dy / length) * radial : 0) + jitterY,
    });
  }

  return resample(raw, strokeWidth * 0.12, strokeWidth);
}

export function pointAtDistance(geometry: MarkerGeometry, distance: number): MarkerPoint {
  const { points, distances } = geometry;
  if (distance <= 0 || points.length === 1) return points[0];
  if (distance >= geometry.totalLength) return points[points.length - 1];
  let low = 0;
  let high = distances.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (distances[middle] <= distance) low = middle;
    else high = middle;
  }
  const d0 = distances[low];
  const d1 = distances[high];
  const ratio = d1 > d0 ? (distance - d0) / (d1 - d0) : 0;
  const a = points[low];
  const b = points[high];
  return { x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio };
}

/** Stroke the part of the polyline between two arc distances. */
export function strokeMarkerRange(
  context: CanvasRenderingContext2D,
  geometry: MarkerGeometry,
  fromDistance: number,
  toDistance: number,
  lineWidth: number,
  color: string,
  erase = false,
) {
  if (toDistance <= fromDistance || geometry.points.length === 0) return;
  const start = pointAtDistance(geometry, fromDistance);
  const end = pointAtDistance(geometry, toDistance);
  context.save();
  context.globalCompositeOperation = erase ? "destination-out" : "source-over";
  context.strokeStyle = erase ? "#000" : color;
  context.lineWidth = lineWidth;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(start.x, start.y);
  for (let index = 0; index < geometry.points.length; index++) {
    if (geometry.distances[index] <= fromDistance) continue;
    if (geometry.distances[index] >= toDistance) break;
    context.lineTo(geometry.points[index].x, geometry.points[index].y);
  }
  context.lineTo(end.x, end.y);
  context.stroke();
  context.restore();
}
