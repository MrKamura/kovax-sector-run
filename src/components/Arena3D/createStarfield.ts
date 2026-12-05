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
    color: 0x05060c,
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
    color: 0x070814,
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
    size: 2.2,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const lineMat = new THREE.LineBasicMaterial({
    color: 0x9bb0d0,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  let stars: THREE.Points | null = null;
  let lines: THREE.LineSegments | null = null;
  const nebulas: THREE.Mesh[] = [];
  let cellX = Number.NaN;
  let cellZ = Number.NaN;

  const clearSky = () => {
    if (stars) {
      scene.remove(stars);
      stars.geometry.dispose();
      stars = null;
    }
    if (lines) {
      scene.remove(lines);
      lines.geometry.dispose();
      lines = null;
    }
    for (const n of nebulas) {
      scene.remove(n);
      n.geometry.dispose();
      (n.material as THREE.Material).dispose();
    }
    nebulas.length = 0;
  };

  const rebuild = (cx: number, cz: number) => {
    clearSky();
    const positions: number[] = [];
    const colors: number[] = [];
    const linePos: number[] = [];
    const color = new THREE.Color();

    for (let iz = cz - WINDOW; iz <= cz + WINDOW; iz++) {
      for (let ix = cx - WINDOW; ix <= cx + WINDOW; ix++) {
        const count = 14 + Math.floor(hash(ix, iz, 1) * 10);
        for (let i = 0; i < count; i++) {
          const x = (ix + hash(ix, iz, 10 + i)) * CELL;
          const z = (iz + hash(ix, iz, 40 + i)) * CELL;
          const y = 50 + hash(ix, iz, 70 + i) * 320;
          positions.push(x, y, z);
          const bright = hash(ix, iz, 90 + i);
          if (bright > 0.92) color.setRGB(1, 0.97, 0.9);
          else if (bright > 0.75) color.setRGB(0.75, 0.85, 1);
          else if (bright > 0.55) color.setRGB(0.85, 0.82, 1);
          else color.setRGB(0.55, 0.6, 0.75);
          colors.push(color.r, color.g, color.b);
        }

        // Constellation: a short chain of brighter stars in some cells.
        if (hash(ix, iz, 2) > 0.62) {
          const n = 4 + Math.floor(hash(ix, iz, 3) * 3);
          const pts: THREE.Vector3[] = [];
          let px = (ix + 0.5) * CELL;
          let pz = (iz + 0.5) * CELL;
          const py = 140 + hash(ix, iz, 4) * 80;
          for (let k = 0; k < n; k++) {
            px += (hash(ix, iz, 200 + k) - 0.5) * CELL * 0.55;
            pz += (hash(ix, iz, 300 + k) - 0.5) * CELL * 0.55;
            const y = py + (hash(ix, iz, 400 + k) - 0.5) * 40;
            pts.push(new THREE.Vector3(px, y, pz));
            positions.push(px, y, pz);
            color.setRGB(0.92, 0.95, 1);
            colors.push(color.r, color.g, color.b);
          }
          for (let k = 1; k < pts.length; k++) {
            const a = pts[k - 1]!;
            const b = pts[k]!;
            linePos.push(a.x, a.y, a.z, b.x, b.y, b.z);
          }
          // Occasional extra link so it reads as a figure, not only a polyline.
          if (pts.length >= 4 && hash(ix, iz, 5) > 0.5) {
            const a = pts[1]!;
            const b = pts[3]!;
            linePos.push(a.x, a.y, a.z, b.x, b.y, b.z);
          }
        }

        if (hash(ix, iz, 6) > 0.78) {
          const nebulaMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color().setHSL(hash(ix, iz, 7), 0.45, 0.45),
            transparent: true,
            opacity: 0.045 + hash(ix, iz, 8) * 0.04,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
          });
          const disc = new THREE.Mesh(
            new THREE.CircleGeometry(180 + hash(ix, iz, 9) * 260, 20),
            nebulaMat
          );
          disc.rotation.x = -Math.PI / 2;
          disc.position.set((ix + 0.5) * CELL, 18, (iz + 0.5) * CELL);
          scene.add(disc);
          nebulas.push(disc);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    stars = new THREE.Points(geo, starMat);
    stars.frustumCulled = false;
    scene.add(stars);

    if (linePos.length) {
      const lg = new THREE.BufferGeometry();
      lg.setAttribute("position", new THREE.Float32BufferAttribute(linePos, 3));
      lines = new THREE.LineSegments(lg, lineMat);
      lines.frustumCulled = false;
      scene.add(lines);
    }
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
      lineMat.dispose();
      scene.remove(floor);
      scene.remove(underlay);
      floor.geometry.dispose();
      floorMat.dispose();
      underlay.geometry.dispose();
      underlayMat.dispose();
    },
  };
}
