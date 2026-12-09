import { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  createKeeperMesh,
  disposeKeeperMesh,
  keeperAppearanceKey,
  tickKeeperMesh,
  type KeeperMeshAppearance,
} from "./Arena3D/createKeeperMesh";
import type { KeeperAppearance } from "../../server/game/shared/keeperAppearance";
import styles from "@/page.module.css";

type KeeperPreview3DProps = {
  appearance: KeeperAppearance;
  hasteGrade?: number;
};

/**
 * Match Arena3DView.placeCamera: high + mild tilt
 * (CAMERA_TILT_OFFSET+LOOK_AHEAD) / CAMERA_HEIGHT ≈ 0.19.
 */
const CAM_HEIGHT = 2.55;
const CAM_TILT_Z = 0.55;
const YAW_SPIN = 0.28;

export function KeeperPreview3D({ appearance, hasteGrade = 1 }: KeeperPreview3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const keeperRef = useRef<THREE.Group | null>(null);
  const animationIdRef = useRef<number | null>(null);
  const spinRef = useRef(0);
  const appearanceKeyRef = useRef("");
  const yawRef = useRef(0);
  const isDraggingRef = useRef(false);
  const previousMouseRef = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(1);

  const placeCamera = () => {
    const camera = cameraRef.current;
    if (!camera) return;
    const z = zoomRef.current;
    // Same relative vantage as the arena: above + slightly “south”, look at origin.
    camera.position.set(0, CAM_HEIGHT * z, CAM_TILT_Z * z);
    camera.lookAt(0, 0.05, 0);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a0e);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(0.01, container.clientWidth / Math.max(1, container.clientHeight)),
      0.05,
      100
    );
    cameraRef.current = camera;
    placeCamera();

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const ambientLight = new THREE.AmbientLight(0xb8d4ff, 0.55);
    scene.add(ambientLight);
    const key = new THREE.DirectionalLight(0xffffff, 0.9);
    key.position.set(1.2, 4.2, 2.4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x6a9cff, 0.35);
    fill.position.set(-2.2, 2.0, -1.4);
    scene.add(fill);

    const handleMouseDown = (e: MouseEvent) => {
      isDraggingRef.current = true;
      previousMouseRef.current = { x: e.clientX, y: e.clientY };
    };
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const deltaX = e.clientX - previousMouseRef.current.x;
      yawRef.current -= deltaX * 0.01;
      previousMouseRef.current = { x: e.clientX, y: e.clientY };
    };
    const handleMouseUp = () => {
      isDraggingRef.current = false;
    };
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomRef.current = Math.max(0.7, Math.min(1.8, zoomRef.current + e.deltaY * 0.0015));
      placeCamera();
    };

    const canvas = renderer.domElement;
    canvas.addEventListener("mousedown", handleMouseDown);
    canvas.addEventListener("mousemove", handleMouseMove);
    canvas.addEventListener("mouseup", handleMouseUp);
    canvas.addEventListener("mouseleave", handleMouseUp);
    canvas.addEventListener("wheel", handleWheel, { passive: false });

    const animate = () => {
      animationIdRef.current = requestAnimationFrame(animate);
      spinRef.current += 0.02;
      if (!isDraggingRef.current) {
        yawRef.current += 0.008;
      }
      const keeper = keeperRef.current;
      if (keeper) {
        // EntityMesh3D: yaw = travel − π/2, lean x = −0.12
        keeper.rotation.x = -0.12;
        keeper.rotation.y = -Math.PI / 2 + yawRef.current * YAW_SPIN;
        // Approximate deltaTime (60 FPS)
        const deltaTime = 1 / 60;
        tickKeeperMesh(keeper, spinRef.current, 1.4, 0, deltaTime);
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      if (animationIdRef.current) cancelAnimationFrame(animationIdRef.current);
      canvas.removeEventListener("mousedown", handleMouseDown);
      canvas.removeEventListener("mousemove", handleMouseMove);
      canvas.removeEventListener("mouseup", handleMouseUp);
      canvas.removeEventListener("mouseleave", handleMouseUp);
      canvas.removeEventListener("wheel", handleWheel);
      if (keeperRef.current) {
        scene.remove(keeperRef.current);
        disposeKeeperMesh(keeperRef.current);
        keeperRef.current = null;
      }
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!sceneRef.current) return;

    const meshAppearance: KeeperMeshAppearance = {
      sizeTier: appearance.sizeTier,
      tint: appearance.tint,
      glow: appearance.glow,
      archetype: appearance.archetype,
      accents: appearance.accents,
      dnaSeed: appearance.dnaSeed,
      hasteGrade, // For speed effect preview
    };
    const key = keeperAppearanceKey(meshAppearance);
    if (key === appearanceKeyRef.current && keeperRef.current) return;
    appearanceKeyRef.current = key;

    if (keeperRef.current) {
      sceneRef.current.remove(keeperRef.current);
      disposeKeeperMesh(keeperRef.current);
      keeperRef.current = null;
    }

    const keeper = createKeeperMesh({ appearance: meshAppearance });
    keeper.rotation.x = -0.12;
    keeper.rotation.y = -Math.PI / 2;
    keeper.position.set(0, 0, 0);
    sceneRef.current.add(keeper);
    keeperRef.current = keeper;
  }, [appearance]);

  useEffect(() => {
    const handleResize = () => {
      if (!containerRef.current || !cameraRef.current || !rendererRef.current) return;
      const width = containerRef.current.clientWidth;
      const height = containerRef.current.clientHeight;
      cameraRef.current.aspect = width / Math.max(1, height);
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(width, height);
      placeCamera();
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <div className={styles.preview3DContainer}>
      <div ref={containerRef} className={styles.preview3DCanvas} />
      <div className={styles.preview3DLabel}>Как в игре</div>
      <div className={styles.preview3DHint}>
        ЛКМ — поворот • Колесо — зум
      </div>
    </div>
  );
}
