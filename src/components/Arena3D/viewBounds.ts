/**
 * Approximate Phaser-space view window for the tilted Arena3D camera.
 * Used to stream only on-screen entities into the frame / Three pools.
 */

export type ViewRect = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

/** Half-extents that roughly match cam height 900 + FOV 50° + tilt padding. */
export const VIEW_HALF_W = 1000;
export const VIEW_HALF_H = 820;
/** Extra pad so things don't pop at the edge while the cam lerps. */
export const VIEW_MARGIN = 160;

export function viewRectAround(
  focusX: number,
  focusY: number,
  opts?: { halfW?: number; halfH?: number; margin?: number }
): ViewRect {
  const m = opts?.margin ?? VIEW_MARGIN;
  const hw = (opts?.halfW ?? VIEW_HALF_W) + m;
  const hh = (opts?.halfH ?? VIEW_HALF_H) + m;
  return {
    minX: focusX - hw,
    maxX: focusX + hw,
    minY: focusY - hh,
    maxY: focusY + hh,
  };
}

export function inViewRect(
  x: number,
  y: number,
  rect: ViewRect,
  pad = 0
): boolean {
  return (
    x >= rect.minX - pad &&
    x <= rect.maxX + pad &&
    y >= rect.minY - pad &&
    y <= rect.maxY + pad
  );
}

/** Circle vs AABB (for safe-zone / BH radii). */
export function circleHitsView(
  x: number,
  y: number,
  radius: number,
  rect: ViewRect
): boolean {
  const cx = Math.min(rect.maxX, Math.max(rect.minX, x));
  const cy = Math.min(rect.maxY, Math.max(rect.minY, y));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}
