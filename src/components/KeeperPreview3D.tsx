import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createKeeperMesh, disposeKeeperMesh, type KeeperMeshAppearance } from "./Arena3D/createKeeperMesh";
import type { KeeperAppearance } from "../../server/game/shared/keeperAppearance";
import styles from "@/page.module.css";

type KeeperPreview3DProps = {
  appearance: KeeperAppearance;
};

export function KeeperPreview3D({ appearance }: KeeperPreview3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const keeperRef = useRef<THREE.Group | null>(null);
  const animationIdRef = useRef<number | null>(null);

  // Camera orbit state
  const isDraggingRef = useRef(false);
  const previousMouseRef = useRef({ x: 0, y: 0 });
  const sphericalRef = useRef({ theta: 0, phi: Math.PI / 3, radius: 3 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0c10);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      50,
      container.clientWidth / container.clientHeight,
      0.1,
      1000
    );
    cameraRef.current = camera;

    // Set initial camera position from spherical coords
    const updateCameraPosition = () => {
      const { theta, phi, radius } = sphericalRef.current;
      camera.position.x = radius * Math.sin(phi) * Math.sin(theta);
      camera.position.y = radius * Math.cos(phi);
      camera.position.z = radius * Math.sin(phi) * Math.cos(theta);
      camera.lookAt(0, 0, 0);
    };
    updateCameraPosition();

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 5, 5);
    scene.add(directionalLight);

    const pointLight = new THREE.PointLight(0x4a9eff, 0.5, 10);
    pointLight.position.set(-2, 2, 2);
    scene.add(pointLight);

    // Mouse/touch controls
    const handleMouseDown = (e: MouseEvent) => {
      isDraggingRef.current = true;
      previousMouseRef.current = { x: e.clientX, y: e.clientY };
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingRef.current) return;

      const deltaX = e.clientX - previousMouseRef.current.x;
      const deltaY = e.clientY - previousMouseRef.current.y;

      // Update spherical coordinates
      sphericalRef.current.theta -= deltaX * 0.01;
      sphericalRef.current.phi = Math.max(
        0.1,
        Math.min(Math.PI - 0.1, sphericalRef.current.phi + deltaY * 0.01)
      );

      previousMouseRef.current = { x: e.clientX, y: e.clientY };
      updateCameraPosition();
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Zoom: adjust radius (clamp between 1.5 and 8)
      sphericalRef.current.radius = Math.max(
        1.5,
        Math.min(8, sphericalRef.current.radius + e.deltaY * 0.002)
      );
      updateCameraPosition();
    };

    const canvas = renderer.domElement;
    canvas.addEventListener("mousedown", handleMouseDown);
    canvas.addEventListener("mousemove", handleMouseMove);
    canvas.addEventListener("mouseup", handleMouseUp);
    canvas.addEventListener("mouseleave", handleMouseUp);
    canvas.addEventListener("wheel", handleWheel, { passive: false });

    // Animation loop
    const animate = () => {
      animationIdRef.current = requestAnimationFrame(animate);

      if (keeperRef.current && !isDraggingRef.current) {
        // Gentle rotation when not dragging
        keeperRef.current.rotation.y += 0.005;
      }

      renderer.render(scene, camera);
    };
    animate();

    // Cleanup
    return () => {
      if (animationIdRef.current) {
        cancelAnimationFrame(animationIdRef.current);
      }
      canvas.removeEventListener("mousedown", handleMouseDown);
      canvas.removeEventListener("mousemove", handleMouseMove);
      canvas.removeEventListener("mouseup", handleMouseUp);
      canvas.removeEventListener("mouseleave", handleMouseUp);
      canvas.removeEventListener("wheel", handleWheel);
      if (container && renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  // Update keeper mesh when appearance changes
  useEffect(() => {
    if (!sceneRef.current) return;

    // Remove old keeper
    if (keeperRef.current) {
      sceneRef.current.remove(keeperRef.current);
      disposeKeeperMesh(keeperRef.current);
      keeperRef.current = null;
    }

    // Create new keeper
    const meshAppearance: KeeperMeshAppearance = {
      sizeTier: appearance.sizeTier,
      tint: appearance.tint,
      glow: appearance.glow,
      archetype: appearance.archetype,
      accents: appearance.accents,
      dnaSeed: appearance.dnaSeed,
    };

    const keeper = createKeeperMesh({ appearance: meshAppearance });
    keeper.position.set(0, 0, 0);
    sceneRef.current.add(keeper);
    keeperRef.current = keeper;
  }, [appearance]);

  // Handle resize
  useEffect(() => {
    const handleResize = () => {
      if (!containerRef.current || !cameraRef.current || !rendererRef.current) return;

      const width = containerRef.current.clientWidth;
      const height = containerRef.current.clientHeight;

      cameraRef.current.aspect = width / height;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(width, height);
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <div className={styles.preview3DContainer}>
      <div ref={containerRef} className={styles.preview3DCanvas} />
      <div className={styles.preview3DLabel}>3D Превью</div>
      <div className={styles.preview3DHint}>
        Зажми ЛКМ и двигай — вращение • Колесо — зум
      </div>
    </div>
  );
}