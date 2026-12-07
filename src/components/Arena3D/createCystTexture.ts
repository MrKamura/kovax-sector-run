import * as THREE from "three";

/**
 * Procedural cyst texture — organic skin with veins and bioluminescent spots.
 * Cached once per seed; safe for reuse across instances.
 */
const textureCache = new Map<number, THREE.Texture>();

export function getCystTexture(seed: number): THREE.Texture {
  const cached = textureCache.get(seed);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    // Fallback: tiny white texture
    const data = new Uint8Array([255, 255, 255, 255]);
    const tex = new THREE.DataTexture(data, 1, 1);
    tex.needsUpdate = true;
    textureCache.set(seed, tex);
    return tex;
  }

  // Base gradient (organic skin tone)
  const gradient = ctx.createRadialGradient(
    size / 2, size / 2, 0,
    size / 2, size / 2, size / 2
  );
  gradient.addColorStop(0, "rgba(180, 220, 255, 0.9)");
  gradient.addColorStop(0.5, "rgba(140, 200, 240, 0.7)");
  gradient.addColorStop(1, "rgba(100, 180, 220, 0.5)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  // Vein network (procedural lines)
  ctx.strokeStyle = "rgba(100, 200, 255, 0.4)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const startX = Math.random() * size;
    const startY = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    
    let x = startX;
    let y = startY;
    for (let j = 0; j < 8; j++) {
      x += (Math.random() - 0.5) * 40;
      y += (Math.random() - 0.5) * 40;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Bioluminescent spots
  for (let i = 0; i < 20; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = 3 + Math.random() * 8;
    
    const spotGradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    spotGradient.addColorStop(0, "rgba(180, 255, 240, 0.8)");
    spotGradient.addColorStop(0.5, "rgba(140, 240, 220, 0.4)");
    spotGradient.addColorStop(1, "rgba(100, 220, 200, 0)");
    
    ctx.fillStyle = spotGradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Surface noise (subtle bumps)
  const imageData = ctx.getImageData(0, 0, size, size);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * 20;
    data[i] = Math.max(0, Math.min(255, data[i] + noise));     // R
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise)); // G
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise)); // B
  }
  ctx.putImageData(imageData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  textureCache.set(seed, tex);
  return tex;
}

export function disposeCystTextures(): void {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}