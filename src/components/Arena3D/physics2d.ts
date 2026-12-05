/**
 * Lightweight 2D circle physics for the post-Phaser sim path (XZ/Phaser XY plane).
 * Used while retiring Arcade Physics from the live client.
 */

export type CircleBody = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  static?: boolean;
};

export function clampToBounds(
  body: CircleBody,
  width: number,
  height: number
): void {
  const r = body.radius;
  if (body.x < r) {
    body.x = r;
    body.vx = Math.abs(body.vx);
  } else if (body.x > width - r) {
    body.x = width - r;
    body.vx = -Math.abs(body.vx);
  }
  if (body.y < r) {
    body.y = r;
    body.vy = Math.abs(body.vy);
  } else if (body.y > height - r) {
    body.y = height - r;
    body.vy = -Math.abs(body.vy);
  }
}

export function integrate(body: CircleBody, dtSec: number): void {
  if (body.static) return;
  body.x += body.vx * dtSec;
  body.y += body.vy * dtSec;
}

/** Separate overlapping circles; mutates dynamic bodies. */
export function resolveCircleCircle(a: CircleBody, b: CircleBody): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const minDist = a.radius + b.radius;
  if (dist >= minDist) return false;
  const overlap = minDist - dist;
  const nx = dx / dist;
  const ny = dy / dist;
  if (a.static && b.static) return true;
  if (a.static) {
    b.x += nx * overlap;
    b.y += ny * overlap;
  } else if (b.static) {
    a.x -= nx * overlap;
    a.y -= ny * overlap;
  } else {
    a.x -= nx * overlap * 0.5;
    a.y -= ny * overlap * 0.5;
    b.x += nx * overlap * 0.5;
    b.y += ny * overlap * 0.5;
  }
  return true;
}

export function moveWithHeading(
  body: CircleBody,
  dirX: number,
  dirY: number,
  speed: number
): void {
  const len = Math.hypot(dirX, dirY);
  if (len < 1e-6) {
    body.vx = 0;
    body.vy = 0;
    return;
  }
  body.vx = (dirX / len) * speed;
  body.vy = (dirY / len) * speed;
}

export function circlesOverlap(a: CircleBody, b: CircleBody): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const r = a.radius + b.radius;
  return dx * dx + dy * dy <= r * r;
}
