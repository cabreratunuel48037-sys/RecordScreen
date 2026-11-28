import { CameraOverlayConfig, PolygonPreset } from '../types/studio';

export interface Point2D {
  x: number;
  y: number;
}

export const POLYGON_PRESETS: Record<
  Exclude<PolygonPreset, 'custom'>,
  {
    label: string;
    sides: number;
    rotation: number;
    starInset: number;
    cornerSmooth: number;
  }
> = {
  triangle: { label: 'Triángulo', sides: 3, rotation: -90, starInset: 0, cornerSmooth: 0.08 },
  diamond: { label: 'Rombo', sides: 4, rotation: 0, starInset: 0, cornerSmooth: 0.06 },
  pentagon: { label: 'Pentágono', sides: 5, rotation: -90, starInset: 0, cornerSmooth: 0.08 },
  hexagon: { label: 'Hexágono', sides: 6, rotation: -90, starInset: 0, cornerSmooth: 0.08 },
  octagon: { label: 'Octágono', sides: 8, rotation: -67.5, starInset: 0, cornerSmooth: 0.06 },
  star: { label: 'Estrella', sides: 5, rotation: -90, starInset: 0.48, cornerSmooth: 0.04 },
};

/**
 * Generates polygon vertices centered inside (x, y, width, height).
 */
export function getPolygonVertices(
  x: number,
  y: number,
  width: number,
  height: number,
  sides: number,
  rotationDeg: number,
  starInset: number
): Point2D[] {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const rx = width / 2;
  const ry = height / 2;
  const safeSides = Math.max(3, Math.min(12, Math.round(sides)));
  const baseRad = (rotationDeg * Math.PI) / 180;
  const points: Point2D[] = [];

  if (starInset > 0.01) {
    const totalPoints = safeSides * 2;
    const innerScale = Math.max(0.15, 1 - starInset);
    for (let i = 0; i < totalPoints; i++) {
      const angle = baseRad + (i * Math.PI) / safeSides;
      const scale = i % 2 === 0 ? 1 : innerScale;
      points.push({
        x: cx + Math.cos(angle) * rx * scale,
        y: cy + Math.sin(angle) * ry * scale,
      });
    }
  } else {
    for (let i = 0; i < safeSides; i++) {
      const angle = baseRad + (i * 2 * Math.PI) / safeSides;
      points.push({
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      });
    }
  }

  return points;
}

/**
 * Traces a polygon path onto a CanvasRenderingContext2D with optional vertex smoothing.
 */
function tracePolygonPath(
  ctx: CanvasRenderingContext2D,
  points: Point2D[],
  cornerSmooth: number
) {
  if (points.length < 3) return;
  const smooth = Math.max(0, Math.min(0.45, cornerSmooth));

  if (smooth < 0.005) {
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.closePath();
    return;
  }

  const len = points.length;
  for (let i = 0; i < len; i++) {
    const prev = points[(i - 1 + len) % len];
    const curr = points[i];
    const next = points[(i + 1) % len];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const startX = curr.x + v1x * smooth;
    const startY = curr.y + v1y * smooth;
    const endX = curr.x + v2x * smooth;
    const endY = curr.y + v2y * smooth;

    if (i === 0) {
      ctx.moveTo(startX, startY);
    } else {
      ctx.lineTo(startX, startY);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, endX, endY);
  }
  ctx.closePath();
}

/**
 * Builds the active camera mask path on a 2D canvas context.
 */
export function buildCameraMaskPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  config: CameraOverlayConfig
) {
  ctx.beginPath();

  if (config.maskShape === 'circle') {
    const cx = x + width / 2;
    const cy = y + height / 2;
    ctx.ellipse(cx, cy, width / 2, height / 2, 0, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }

  if (config.maskShape === 'rounded-rect') {
    const minSide = Math.min(width, height);
    const radius = (Math.max(0, Math.min(50, config.cornerRadius)) / 100) * minSide;
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, width, height, radius);
    } else {
      const r = Math.min(radius, width / 2, height / 2);
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + width, y, x + width, y + height, r);
      ctx.arcTo(x + width, y + height, x, y + height, r);
      ctx.arcTo(x, y + height, x, y, r);
      ctx.arcTo(x, y, x + width, y, r);
      ctx.closePath();
    }
    return;
  }

  // Polygon
  const points = getPolygonVertices(
    x,
    y,
    width,
    height,
    config.polygonSides,
    config.polygonRotation,
    config.polygonStarInset
  );
  tracePolygonPath(ctx, points, config.polygonCornerSmooth);
}

/**
 * Generates an SVG path string (0..100 viewBox) for UI mask previews.
 */
export function getMaskPreviewSvgPath(config: CameraOverlayConfig): string {
  const size = 100;
  const pad = 6;
  const box = size - pad * 2;

  if (config.maskShape === 'circle') {
    const r = box / 2;
    const cx = size / 2;
    const cy = size / 2;
    return `M ${cx - r},${cy} A ${r},${r} 0 1,0 ${cx + r},${cy} A ${r},${r} 0 1,0 ${cx - r},${cy} Z`;
  }

  if (config.maskShape === 'rounded-rect') {
    const r = Math.min((config.cornerRadius / 100) * box, box / 2);
    const x = pad;
    const y = pad;
    const w = box;
    const h = box;
    return [
      `M ${x + r},${y}`,
      `H ${x + w - r}`,
      `Q ${x + w},${y} ${x + w},${y + r}`,
      `V ${y + h - r}`,
      `Q ${x + w},${y + h} ${x + w - r},${y + h}`,
      `H ${x + r}`,
      `Q ${x},${y + h} ${x},${y + h - r}`,
      `V ${y + r}`,
      `Q ${x},${y} ${x + r},${y}`,
      'Z',
    ].join(' ');
  }

  const pts = getPolygonVertices(
    pad,
    pad,
    box,
    box,
    config.polygonSides,
    config.polygonRotation,
    config.polygonStarInset
  );
  const smooth = Math.max(0, Math.min(0.45, config.polygonCornerSmooth));
  if (smooth < 0.005) {
    return (
      pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ') +
      ' Z'
    );
  }

  const parts: string[] = [];
  const len = pts.length;
  for (let i = 0; i < len; i++) {
    const prev = pts[(i - 1 + len) % len];
    const curr = pts[i];
    const next = pts[(i + 1) % len];
    const sx = curr.x + (prev.x - curr.x) * smooth;
    const sy = curr.y + (prev.y - curr.y) * smooth;
    const ex = curr.x + (next.x - curr.x) * smooth;
    const ey = curr.y + (next.y - curr.y) * smooth;
    parts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(2)},${sy.toFixed(2)}`);
    parts.push(`Q ${curr.x.toFixed(2)},${curr.y.toFixed(2)} ${ex.toFixed(2)},${ey.toFixed(2)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

/**
 * Draws an HTMLVideoElement using object-fit: cover math inside destination rect.
 */
export function drawVideoCover(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mirror = false
) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return;

  const videoRatio = vw / vh;
  const destRatio = dw / dh;

  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (videoRatio > destRatio) {
    sw = vh * destRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / destRatio;
    sy = (vh - sh) / 2;
  }

  ctx.save();
  if (mirror) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
  } else {
    ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}
