import * as THREE from "three";
import { WORLD_HEIGHT, WORLD_WIDTH } from "../PhaserArena/constants";

/** Dark pad that follows the camera so the tilt never shows void. Stars do NOT follow. */
export const STREAM_FLOOR_W = 3200;
export const STREAM_FLOOR_H = 2800;

/** World cell for deterministic stars / constellations. */
const CELL = 720;
const WINDOW = 3;



function hash(ix: number, iz: number, salt: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

export type SpaceBackdrop = {
  floor: THREE.Mesh;
  underlay: THREE.Mesh;
  /** Rebuild the visible star window when the camera crosses a cell. */
  update: (focusX: number, focusZ: number) => void;
  dispose: () => void;
};

/**
 * Solid dark floor (follows cam) + world-locked stars, constellations and faint nebulae.
 * Moving the camera reveals a different patch of sky — the old tiling backdrop does not.
 */
export function createStarfield(scene: THREE.Scene): SpaceBackdrop {
  const underlayMat = new THREE.MeshBasicMaterial({
    color: 0x020308,
    side: THREE.DoubleSide,
  });
  const underlay = new THREE.Mesh(
    new THREE.PlaneGeometry(STREAM_FLOOR_W * 1.8, STREAM_FLOOR_H * 1.8),
    underlayMat
  );
  underlay.rotation.x = Math.PI / 2;
  underlay.position.set(WORLD_WIDTH / 2, -6, WORLD_HEIGHT / 2);
  scene.add(underlay);

  const floorMat = new THREE.MeshBasicMaterial({
    color: 0x03040a,
    side: THREE.DoubleSide,
  });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(STREAM_FLOOR_W, STREAM_FLOOR_H),
    floorMat
  );
  floor.rotation.x = Math.PI / 2;
  floor.position.set(WORLD_WIDTH / 2, -2, WORLD_HEIGHT / 2);
  scene.add(floor);

  const starMat = new THREE.PointsMaterial({
    size: 1.0,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });

  let stars: THREE.Points | null = null;
  let cellX = Number.NaN;
  let cellZ = Number.NaN;
  
  // Simple stars only - no nebulae or galaxies

  const clearSky = () => {
    if (stars) {
      scene.remove(stars);
      stars.geometry.dispose();
      stars = null;
    }
  };

  const rebuild = (cx: number, cz: number) => {
    clearSky();
    const positions: number[] = [];
    const colors: number[] = [];
    const color = new THREE.Color();

    for (let iz = cz - WINDOW; iz <= cz + WINDOW; iz++) {
      for (let ix = cx - WINDOW; ix <= cx + WINDOW; ix++) {
        // Base star count (no black holes - uniform distribution)
        const count = 25 + Math.floor(hash(ix, iz, 1) * 20);
        
        for (let i = 0; i < count; i++) {
          // Use Poisson-like distribution for more natural spacing
          const angle = hash(ix, iz, 10 + i) * Math.PI * 2;
          const radius = Math.sqrt(hash(ix, iz, 20 + i)) * CELL * 0.45;
          const x = (ix + 0.5) * CELL + Math.cos(angle) * radius;
          const z = (iz + 0.5) * CELL + Math.sin(angle) * radius;
          const y = 50 + hash(ix, iz, 70 + i) * 320;
          positions.push(x, y, z);
          
          // Realistic star colors with more variation
          const bright = hash(ix, iz, 90 + i);
          const temp = hash(ix, iz, 100 + i); // Star temperature
          
          // Special bright stars (supergiants) - very rare
          if (bright > 0.995) {
            color.setRGB(1, 1, 1); // Pure white
          } else if (bright > 0.98) {
            // Brightest stars
            color.setRGB(1, 1, 0.98);
          } else if (bright > 0.92) {
            // Bright blue-white
            color.setRGB(0.95, 0.97, 1);
          } else if (bright > 0.8) {
            // Medium white-yellow
            if (temp > 0.7) {
              color.setRGB(1, 0.98, 0.9); // Yellow-white
            } else {
              color.setRGB(0.95, 0.95, 1); // White
            }
          } else if (bright > 0.6) {
            // Dimmer stars
            color.setRGB(0.8, 0.85, 0.95);
          } else if (bright > 0.3) {
            // Faint stars
            color.setRGB(0.6, 0.65, 0.75);
          } else {
            // Very faint background stars
            color.setRGB(0.4, 0.45, 0.55);
          }
          colors.push(color.r, color.g, color.b);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    stars = new THREE.Points(geo, starMat);
    stars.frustumCulled = false;
    scene.add(stars);
  };

  const update = (focusX: number, focusZ: number) => {
    const cx = Math.floor(focusX / CELL);
    const cz = Math.floor(focusZ / CELL);
    if (cx === cellX && cz === cellZ) return;
    cellX = cx;
    cellZ = cz;
    rebuild(cx, cz);
  };

  update(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);

  return {
    floor,
    underlay,
    update,
    dispose: () => {
      clearSky();
      starMat.dispose();
      scene.remove(floor);
      scene.remove(underlay);
      floor.geometry.dispose();
      floorMat.dispose();
      underlay.geometry.dispose();
      underlayMat.dispose();
    },
  };
}
