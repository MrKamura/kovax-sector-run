import * as THREE from "three";
import { phaserRotationToYaw, setObjectPhaserPos } from "./coords";
import {
  getCachedTexture,
  makeFrameTexture,
  preloadTexture,
} from "./textureCache";

/**
 * Upright textured plane on the XZ playfield (faces roughly toward camera / -Z bias).
 * Not a classic camera-facing Sprite — better for top-down space keepers.
 */
export class BillboardSprite {
  readonly root: THREE.Object3D;
  private mesh: THREE.Mesh;
  private material: THREE.MeshBasicMaterial;
  private currentKey = "";
  private currentFrame = -1;
  private baseSize: number;

  constructor(size = 48) {
    this.baseSize = size;
    this.material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      color: 0xffffff,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material);
    // Stand upright in XZ world (plane default faces +Z after no rot; rotate to face camera-ish)
    this.mesh.rotation.x = 0;
    this.root = new THREE.Group();
    this.root.add(this.mesh);
  }

  setTexture(key: string, frame = 0): void {
    if (this.currentKey === key && this.currentFrame === frame) return;
    this.currentKey = key;
    this.currentFrame = frame;

    const apply = () => {
      const entry = getCachedTexture(key);
      if (!entry) return;
      const tex = makeFrameTexture(key, frame) ?? entry.texture;
      if (this.material.map && this.material.map !== entry.texture) {
        this.material.map.dispose();
      }
      this.material.map = tex;
      this.material.needsUpdate = true;
      const fw = entry.frameWidth ?? entry.imageWidth;
      const fh = entry.frameHeight ?? entry.imageHeight;
      const aspect = fw / Math.max(1, fh);
      const h = this.baseSize;
      const w = this.baseSize * aspect;
      this.mesh.scale.set(w, h, 1);
    };

    if (getCachedTexture(key)) {
      apply();
    } else {
      void preloadTexture(key).then(() => {
        if (this.currentKey === key) apply();
      });
    }
  }

  setPhaserPose(
    x: number,
    y: number,
    rotation: number,
    scale: number,
    height = 24
  ): void {
    setObjectPhaserPos(this.root, x, y, height);
    this.root.rotation.y = phaserRotationToYaw(rotation);
    this.root.scale.setScalar(Math.max(0.05, scale));
  }

  setTint(tint: number): void {
    this.material.color.setHex(tint & 0xffffff);
  }

  setOpacity(opacity: number): void {
    this.material.opacity = Math.max(0, Math.min(1, opacity));
    this.material.transparent = opacity < 1 || !!this.material.map;
  }

  setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    if (this.material.map) this.material.map.dispose();
    this.material.dispose();
  }
}
