import * as THREE from "three";

/** Active skill cast, drawn in Arena3D. Sizes are unit-space; the view scales the group. */

const SKILL_KIND: Record<string, string> = {
  continuous_laser: "beam",
  immunity_5s: "shield",
  movement_speed_5s: "haste",
  healing_5s: "heal",
  fury_7s: "fury",
  teleport_3s: "warp",
};

function ring(radius: number, tube: number, color: number, opacity: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 36), mat);
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}

function gem(radius: number, color: number, emissive = true): THREE.Mesh {
  const mat = emissive
    ? new THREE.MeshLambertMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.65,
      })
    : new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
  return new THREE.Mesh(new THREE.OctahedronGeometry(radius, 0), mat);
}

export function createSkillAura(skillId: string): THREE.Group | null {
  const kind = SKILL_KIND[skillId];
  if (!kind) return null;
  const root = new THREE.Group();
  root.name = `skill-aura-${kind}`;
  root.userData.kind = kind;

  if (kind === "shield") {
    root.add(ring(0.82, 0.035, 0x7ee7ff, 0.8));
    root.add(ring(1.08, 0.016, 0xd7fbff, 0.45));
    const shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.62, 0),
      new THREE.MeshBasicMaterial({
        color: 0x9ad7ff,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    shell.scale.y = 0.45;
    root.add(shell);
  } else if (kind === "haste") {
    const streaks = new THREE.Group();
    streaks.name = "streaks";
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bit = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.02, 0.42),
        new THREE.MeshLambertMaterial({
          color: 0xf1c40f,
          emissive: 0xf1c40f,
          emissiveIntensity: 0.7,
        })
      );
      bit.position.set(Math.sin(a) * 0.72, 0.04, Math.cos(a) * 0.72);
      bit.rotation.y = -a;
      streaks.add(bit);
    }
    root.add(streaks);
    root.add(ring(0.95, 0.02, 0xffe08a, 0.55));
  } else if (kind === "heal") {
    root.add(ring(0.7, 0.028, 0x5eead4, 0.7));
    const motes = new THREE.Group();
    motes.name = "motes";
    for (let i = 0; i < 7; i++) {
      const mote = gem(0.07, 0x7dffe8);
      mote.userData.phase = i / 7;
      motes.add(mote);
    }
    root.add(motes);
  } else if (kind === "fury") {
    root.add(ring(0.78, 0.04, 0xff4d2e, 0.75));
    const embers = new THREE.Group();
    embers.name = "embers";
    for (let i = 0; i < 8; i++) {
      const ember = gem(0.07, i % 2 === 0 ? 0xff5533 : 0xffc14a);
      ember.userData.phase = i / 8;
      embers.add(ember);
    }
    root.add(embers);
  } else if (kind === "warp") {
    for (const tilt of [-1.05, 1.05]) {
      const portal = ring(0.7, 0.03, 0xc084fc, 0.8);
      portal.rotation.x = tilt;
      portal.userData.tilt = tilt;
      root.add(portal);
    }
    for (let i = 0; i < 4; i++) {
      const shard = gem(0.06, 0xe9d5ff);
      shard.userData.phase = i / 4;
      root.add(shard);
    }
  } else if (kind === "beam") {
    root.add(ring(0.42, 0.03, 0x9be7ff, 0.85));
    const core = new THREE.Group();
    core.name = "core";
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const prism = gem(0.1, 0xe8fbff);
      prism.scale.set(0.45, 0.45, 1.4);
      prism.position.set(Math.sin(a) * 0.22, 0.05, Math.cos(a) * 0.22);
      core.add(prism);
    }
    root.add(core);
  }

  return root;
}

export function tickSkillAura(root: THREE.Group, time: number): void {
  const kind = root.userData.kind as string;
  if (kind === "shield") {
    root.rotation.y = time * 0.7;
    const shell = root.children[2];
    if (shell) {
      const pulse = 0.9 + Math.sin(time * 4) * 0.12;
      shell.scale.set(pulse, 0.45 * pulse, pulse);
    }
  } else if (kind === "haste") {
    const streaks = root.getObjectByName("streaks");
    if (streaks) streaks.rotation.y = time * 4.5;
  } else if (kind === "heal") {
    const motes = root.getObjectByName("motes");
    motes?.children.forEach((child, i) => {
      const phase = (child.userData.phase as number) ?? i / 7;
      const p = (time * 0.45 + phase) % 1;
      const a = phase * Math.PI * 2 + time * 0.8;
      child.position.set(Math.sin(a) * (0.35 + p * 0.25), 0.05 + p * 0.7, Math.cos(a) * (0.35 + p * 0.25));
      child.scale.setScalar(0.6 + (1 - p) * 0.7);
    });
  } else if (kind === "fury") {
    const embers = root.getObjectByName("embers");
    embers?.children.forEach((child, i) => {
      const phase = (child.userData.phase as number) ?? i / 8;
      const a = phase * Math.PI * 2 + time * (1.6 + (i % 2) * 0.8);
      const lift = 0.12 + Math.sin(time * 6 + phase * 8) * 0.1;
      const rad = 0.45 + (i % 2) * 0.28;
      child.position.set(Math.sin(a) * rad, lift, Math.cos(a) * rad);
      child.rotation.y = a;
    });
    root.rotation.y = time * 0.4;
  } else if (kind === "warp") {
    root.children.forEach((child, i) => {
      if (child.userData.tilt != null) {
        child.rotation.z = time * (i === 0 ? 2.2 : -2.2);
      } else if (child.userData.phase != null) {
        const phase = child.userData.phase as number;
        const a = phase * Math.PI * 2 + time * 2.4;
        child.position.set(Math.sin(a) * 0.85, 0.15 + Math.sin(time * 3 + phase * 6) * 0.12, Math.cos(a) * 0.85);
      }
    });
  } else if (kind === "beam") {
    const core = root.getObjectByName("core");
    if (core) {
      core.rotation.y = time * 3.2;
      const pulse = 0.85 + Math.sin(time * 8) * 0.15;
      core.scale.setScalar(pulse);
    }
  }
}

/** Vortex used by gravity pits. Outer ring radius is 1; scale the group by the pit radius. */
export function createGravityVortex(): THREE.Group {
  const root = new THREE.Group();
  root.add(ring(0.55, 0.03, 0xb07cff, 0.8));
  root.add(ring(0.82, 0.018, 0x7c5cff, 0.55));
  root.add(ring(1, 0.012, 0xd7c4ff, 0.35));
  const shards = new THREE.Group();
  shards.name = "shards";
  for (let i = 0; i < 6; i++) {
    const shard = gem(0.06, 0xc4b5fd);
    shard.userData.phase = i / 6;
    shards.add(shard);
  }
  root.add(shards);
  return root;
}

export function tickGravityVortex(root: THREE.Group, time: number): void {
  root.rotation.y = time * 0.35;
  const rings = root.children.filter((c) => c.name !== "shards");
  rings.forEach((child, i) => {
    child.rotation.z = time * (0.8 + i * 0.45) * (i % 2 === 0 ? 1 : -1);
  });
  const shards = root.getObjectByName("shards");
  shards?.children.forEach((child, i) => {
    const phase = (child.userData.phase as number) ?? i / 6;
    const p = (time * 0.25 + phase) % 1;
    const a = phase * Math.PI * 2 - time * 1.4;
    const rad = 0.95 - p * 0.7;
    child.position.set(Math.sin(a) * rad, 0.04, Math.cos(a) * rad);
    child.scale.setScalar(0.5 + (1 - p) * 0.8);
  });
}

export function disposeAuraObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => m?.dispose());
  });
}
