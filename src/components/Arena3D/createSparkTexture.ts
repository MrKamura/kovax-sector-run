import * as THREE from "three";

/**
 * Procedural spark sprite — bright core with radial rays and soft halo.
 * Cached once per process; safe for additive blending.
 */
let cachedSpark: THREE.Texture | null = null;

export function getSparkTexture(): THREE.Texture {
  if (cachedSpark) return cachedSpark;

  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    // Fallback: tiny white texture
    const data = new Uint8Array([255, 255, 255, 255]);
    const tex = new THREE.DataTexture(data, 1, 1);
    tex.needsUpdate = true;
    cachedSpark = tex;
    return tex;
  }

  const cx = size / 2;
  const cy = size / 2;

  // Soft outer halo
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, size / 2);
  halo.addColorStop(0, "rgba(255,255,255,0.9)");
  halo.addColorStop(0.25, "rgba(180,230,255,0.5)");
  halo.addColorStop(0.6, "rgba(80,180,255,0.15)");
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Radial rays (spark spikes)
  ctx.save();
  ctx.translate(cx, cy);
  const rays = 8;
  for (let i = 0; i < rays; i++) {
    const angle = (i / rays) * Math.PI * 2;
    const len = size * (0.28 + (i % 2) * 0.12);
    const grad = ctx.createLinearGradient(0, 0, Math.cos(angle) * len, Math.sin(angle) * len);
    grad.addColorStop(0, "rgba(255,255,255,0.95)");
    grad.addColorStop(0.5, "rgba(160,220,255,0.5)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * len, Math.sin(angle) * len);
    ctx.stroke();
  }
  ctx.restore();

  // Bright core
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.18);
  core.addColorStop(0, "rgba(255,255,255,1)");
  core.addColorStop(0.6, "rgba(220,245,255,0.9)");
  core.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.18, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  cachedSpark = tex;
  return tex;
}

export function disposeSparkTexture(): void {
  if (cachedSpark) {
    cachedSpark.dispose();
    cachedSpark = null;
  }
}