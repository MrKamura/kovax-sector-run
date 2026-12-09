"""
Blender script — base cosmic cell (sizeTier 1) for Kovax.

This is the sealed starting form of a cosmic life-form. Later evolution stages
hang parts off the six equatorial buds (sprout / crown / …). Keep this mesh
readable top-down and intentionally minimal — complexity comes from later tiers.

Design: cosmic cell / space organism
  - Solid opaque shell with organic cellular texture (~r 0.32)
  - Jaw with teeth (animated: open/close)
  - Multiple eyes (5 eyes with blink animation)
  - Segmented tail with crystal tip (wagging animation)
  - Six sealed buds as future attachment points

Animations included:
  - Jaw: idle (subtle) + attack (open wide)
  - Eyes: blink animation
  - Tail: wag animation

Output: public/assets/keepers/cosmic_cell.glb

Usage (GUI):
    Window → Toggle System Console
    Scripting → Open this file → Run Script (Alt+P)

Usage (CLI):
    blender --background --python scripts/blender_generate_cosmic_cell.py
"""

from __future__ import annotations

import math
import os
import random

import bmesh
import bpy
from mathutils import Vector, noise

# ============================================================
# CONFIG — keep in sync with Arena3D cosmic cell scale (~0.32 radius)
# ============================================================

SEED = 42
RANDOM_SEED = 123

# SOLID COSMIC CELL — no transparency, no internal elements
CELL_RADIUS = 0.32
CELL_Y_SCALE = 0.9
CELL_HEIGHT = 0.16
DEFORM_STRENGTH = 0.08
DEFORM_FREQUENCY = 5.5

# JAW
JAW_WIDTH = 0.15
JAW_DEPTH = 0.08
JAW_HEIGHT = 0.1
TEETH_COUNT = 5
TEETH_RADIUS = 0.012
TEETH_HEIGHT = 0.04

# EYES
EYE_RADIUS_MAIN = 0.045
EYE_RADIUS_SIDE = 0.03
EYE_RADIUS_UPPER = 0.025
EYE_Y = 0.26
EYE_Z = 0.02

# TAIL
TAIL_SEGMENTS = 4
TAIL_BASE_RADIUS = 0.06
TAIL_SEGMENT_LENGTH = 0.08
TAIL_TIP_RADIUS = 0.04

# BUDS
BUD_COUNT = 6
BUD_RADIUS = 0.08
BUD_HEIGHT = 0.14

OUTPUT_DIR = r"C:\Users\Nakamura\Desktop\Projects\Kovax_Game\public\assets\keepers"
OUTPUT_FILE = os.path.join(OUTPUT_DIR, "cosmic_cell.glb")

# Solid opaque colors — runtime tint overrides Base Color
SHELL_COLOR = (0.6, 0.75, 0.9, 1.0)  # Light blue-gray
JAW_COLOR = (0.5, 0.65, 0.8, 1.0)    # Slightly darker
TEETH_COLOR = (0.9, 0.9, 0.95, 1.0)  # White-ish
EYE_COLOR = (0.5, 0.85, 1.0, 1.0)    # Cyan
PUPIL_COLOR = (0.05, 0.05, 0.1, 1.0) # Dark
TAIL_COLOR = (0.55, 0.7, 0.85, 1.0)  # Medium blue
TIP_COLOR = (0.7, 0.8, 1.0, 1.0)     # Bright blue
BUD_COLOR = (0.65, 0.8, 0.95, 1.0)   # Light blue

# Eye configurations: [x, y, z, radius]
EYE_CONFIGS = [
    (0, EYE_Y, EYE_Z, EYE_RADIUS_MAIN),                    # Main central eye
    (-0.12, EYE_Y - 0.04, EYE_Z - 0.02, EYE_RADIUS_SIDE),  # Left eye
    (0.12, EYE_Y - 0.04, EYE_Z - 0.02, EYE_RADIUS_SIDE),   # Right eye
    (-0.08, EYE_Y + 0.04, EYE_Z - 0.04, EYE_RADIUS_UPPER), # Upper left
    (0.08, EYE_Y + 0.04, EYE_Z - 0.04, EYE_RADIUS_UPPER),  # Upper right
]

# ============================================================
# UTILITIES
# ============================================================

def clear_scene():
    """Remove all objects from the scene."""
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    
    # Clear orphan data
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for block in bpy.data.materials:
        if block.users == 0:
            bpy.data.materials.remove(block)


def create_material(name: str, color: tuple, roughness: float = 0.5, metallic: float = 0.0):
    """Create a Principled BSDF material (fully opaque)."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    
    # Clear default nodes
    nodes.clear()
    
    # Create output and principled BSDF
    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (300, 0)
    
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (0, 0)
    bsdf.inputs['Base Color'].default_value = color
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Alpha'].default_value = 1.0  # Fully opaque
    bsdf.inputs['Transmission'].default_value = 0.0  # No transparency
    
    links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])
    
    return mat


def deform_sphere(obj, strength: float = DEFORM_STRENGTH, frequency: float = DEFORM_FREQUENCY):
    """Apply organic deformation to a sphere mesh."""
    mesh = obj.data
    for vert in mesh.vertices:
        x, y, z = vert.co
        # Use noise for organic deformation
        n = noise.noise(Vector((x * frequency, y * frequency, z * frequency)))
        displacement = 1.0 + n * strength
        vert.co.x *= displacement
        vert.co.y *= displacement * CELL_Y_SCALE
        vert.co.z *= displacement


def create_shell_material():
    """Create shell material with subtle variation."""
    mat = create_material("CosmicCellShell", SHELL_COLOR, roughness=0.4, metallic=0.1)
    return mat


def create_jaw_material():
    """Create jaw material."""
    return create_material("CosmicCellJaw", JAW_COLOR, roughness=0.5, metallic=0.05)


def create_teeth_material():
    """Create teeth material."""
    return create_material("CosmicCellTeeth", TEETH_COLOR, roughness=0.3, metallic=0.1)


def create_eye_material():
    """Create eye material."""
    return create_material("CosmicCellEye", EYE_COLOR, roughness=0.2, metallic=0.0)


def create_pupil_material():
    """Create pupil material."""
    return create_material("CosmicCellPupil", PUPIL_COLOR, roughness=0.1, metallic=0.0)


def create_tail_material():
    """Create tail material."""
    return create_material("CosmicCellTail", TAIL_COLOR, roughness=0.45, metallic=0.05)


def create_tip_material():
    """Create tail tip material."""
    return create_material("CosmicCellTip", TIP_COLOR, roughness=0.3, metallic=0.15)


def create_bud_material():
    """Create bud material."""
    return create_material("CosmicCellBud", BUD_COLOR, roughness=0.5, metallic=0.05)


# ============================================================
# GEOMETRY BUILDERS
# ============================================================

def create_shell():
    """Create the main cell shell."""
    bpy.ops.mesh.primitive_uv_sphere_add(radius=CELL_RADIUS, segments=32, ring_count=24)
    shell = bpy.context.active_object
    shell.name = "Shell"
    
    # Apply organic deformation
    deform_sphere(shell)
    
    # Apply material
    mat = create_shell_material()
    shell.data.materials.append(mat)
    
    # Mark as shell part
    shell["cystPart"] = "shell"
    
    return shell


def create_jaw():
    """Create the jaw with teeth and animation."""
    jaw_group = bpy.data.objects.new("Jaw", None)
    bpy.context.collection.objects.link(jaw_group)
    
    # Jaw base — curved plate
    bpy.ops.mesh.primitive_cube_add(size=1)
    jaw_base = bpy.context.active_object
    jaw_base.name = "JawBase"
    jaw_base.scale = (JAW_WIDTH, JAW_DEPTH, JAW_HEIGHT)
    jaw_base.location = (0, -0.08, 0.28)
    
    # Round the jaw
    modifier = jaw_base.modifiers.new(name="Bevel", type='BEVEL')
    modifier.width = 0.01
    modifier.segments = 3
    
    # Apply material
    mat = create_jaw_material()
    jaw_base.data.materials.append(mat)
    
    jaw_base.parent = jaw_group
    
    # Teeth
    teeth_mat = create_teeth_material()
    for i in range(TEETH_COUNT):
        t = (i / (TEETH_COUNT - 1)) * 2 - 1  # -1 to 1
        bpy.ops.mesh.primitive_cone_add(radius1=TEETH_RADIUS, radius2=0, depth=TEETH_HEIGHT)
        tooth = bpy.context.active_object
        tooth.name = f"Tooth_{i}"
        tooth.location = (t * JAW_WIDTH * 0.8, -0.08, 0.28 - TEETH_HEIGHT * 0.5)
        tooth.rotation_euler = (math.pi, 0, 0)  # Point downward
        
        tooth.data.materials.append(teeth_mat)
        tooth.parent = jaw_group
    
    jaw_group["cystPart"] = "jaw"
    
    # === ANIMATION: Jaw open/close ===
    # Set up keyframes for jaw rotation (X axis = open/close)
    jaw_group.rotation_euler = (0, 0, 0)
    jaw_group.keyframe_insert(data_path="rotation_euler", frame=1)
    
    # Idle: subtle movement
    jaw_group.rotation_euler = (0.02, 0, 0)
    jaw_group.keyframe_insert(data_path="rotation_euler", frame=30)
    
    jaw_group.rotation_euler = (0, 0, 0)
    jaw_group.keyframe_insert(data_path="rotation_euler", frame=60)
    
    # Attack: open wide
    jaw_group.rotation_euler = (0.4, 0, 0)
    jaw_group.keyframe_insert(data_path="rotation_euler", frame=90)
    
    jaw_group.rotation_euler = (0.35, 0, 0)
    jaw_group.keyframe_insert(data_path="rotation_euler", frame=100)
    
    jaw_group.rotation_euler = (0, 0, 0)
    jaw_group.keyframe_insert(data_path="rotation_euler", frame=120)
    
    return jaw_group


def create_eyes():
    """Create multiple eyes with blink animation."""
    eyes_group = bpy.data.objects.new("Eyes", None)
    bpy.context.collection.objects.link(eyes_group)
    
    eye_mat = create_eye_material()
    pupil_mat = create_pupil_material()
    
    for idx, (x, y, z, r) in enumerate(EYE_CONFIGS):
        # Eye sphere
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=16, ring_count=12)
        eye = bpy.context.active_object
        eye.name = f"Eye_{idx}"
        eye.location = (x, y, z)
        eye.data.materials.append(eye_mat)
        eye.parent = eyes_group
        
        # Pupil
        pupil_radius = r * 0.45
        bpy.ops.mesh.primitive_uv_sphere_add(radius=pupil_radius, segments=12, ring_count=8)
        pupil = bpy.context.active_object
        pupil.name = f"Pupil_{idx}"
        pupil.location = (x, y + r * 0.1, z + r * 0.4)
        pupil.data.materials.append(pupil_mat)
        pupil.parent = eyes_group
        
        # Highlight
        highlight_radius = r * 0.15
        bpy.ops.mesh.primitive_uv_sphere_add(radius=highlight_radius, segments=8, ring_count=6)
        highlight = bpy.context.active_object
        highlight.name = f"Highlight_{idx}"
        highlight.location = (x + r * 0.2, y + r * 0.25, z + r * 0.35)
        
        # Create highlight material (emissive white)
        highlight_mat = bpy.data.materials.new(name=f"Highlight_{idx}")
        highlight_mat.use_nodes = True
        nodes = highlight_mat.node_tree.nodes
        links = highlight_mat.node_tree.links
        nodes.clear()
        
        output = nodes.new('ShaderNodeOutputMaterial')
        emission = nodes.new('ShaderNodeEmission')
        emission.inputs['Color'].default_value = (1, 1, 1, 1)
        emission.inputs['Strength'].default_value = 2.0
        
        links.new(emission.outputs['Emission'], output.inputs['Surface'])
        
        highlight.data.materials.append(highlight_mat)
        highlight.parent = eyes_group
        
        # === ANIMATION: Blink (scale Y) ===
        # Open
        eye.scale = (1, 1, 1)
        eye.keyframe_insert(data_path="scale", frame=1)
        pupil.keyframe_insert(data_path="scale", frame=1)
        
        # Blink (squash)
        eye.scale = (1, 0.1, 1)
        eye.keyframe_insert(data_path="scale", frame=150)
        pupil.scale = (1, 0.1, 1)
        pupil.keyframe_insert(data_path="scale", frame=150)
        
        # Open again
        eye.scale = (1, 1, 1)
        eye.keyframe_insert(data_path="scale", frame=165)
        pupil.scale = (1, 1, 1)
        pupil.keyframe_insert(data_path="scale", frame=165)
    
    eyes_group["cystPart"] = "eyes"
    
    return eyes_group


def create_tail():
    """Create segmented tail with crystal tip and wag animation."""
    tail_group = bpy.data.objects.new("Tail", None)
    bpy.context.collection.objects.link(tail_group)
    
    tail_mat = create_tail_material()
    tip_mat = create_tip_material()
    
    segments = []
    for i in range(TAIL_SEGMENTS):
        t = i / (TAIL_SEGMENTS - 1)
        radius = TAIL_BASE_RADIUS * (1 - t * 0.6)  # Taper
        
        bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, segments=12, ring_count=8)
        segment = bpy.context.active_object
        segment.name = f"TailSegment_{i}"
        segment.location = (0, 0.12, -0.15 - i * TAIL_SEGMENT_LENGTH * 0.8)
        segment.scale = (1, 0.8, 1.2)
        
        segment.data.materials.append(tail_mat)
        segment.parent = tail_group
        segments.append(segment)
    
    # Crystal tip
    bpy.ops.mesh.primitive_ico_sphere_add(radius=TAIL_TIP_RADIUS, subdivisions=1)
    tip = bpy.context.active_object
    tip.name = "TailTip"
    tip.location = (0, 0.12, -0.15 - TAIL_SEGMENTS * TAIL_SEGMENT_LENGTH * 0.8)
    tip.scale = (0.8, 1.2, 0.8)
    
    tip.data.materials.append(tip_mat)
    tip.parent = tail_group
    
    tail_group["cystPart"] = "tail"
    
    # === ANIMATION: Tail wag (rotation Y) ===
    # Wag left-right with phase offset per segment
    for i, segment in enumerate(segments):
        phase_offset = i * 10  # Frames offset
        
        # Center
        segment.rotation_euler = (0, 0, 0)
        segment.keyframe_insert(data_path="rotation_euler", frame=1 + phase_offset)
        
        # Wag right
        segment.rotation_euler = (0, 0.15, 0)
        segment.keyframe_insert(data_path="rotation_euler", frame=15 + phase_offset)
        
        # Center
        segment.rotation_euler = (0, 0, 0)
        segment.keyframe_insert(data_path="rotation_euler", frame=30 + phase_offset)
        
        # Wag left
        segment.rotation_euler = (0, -0.15, 0)
        segment.keyframe_insert(data_path="rotation_euler", frame=45 + phase_offset)
        
        # Center
        segment.rotation_euler = (0, 0, 0)
        segment.keyframe_insert(data_path="rotation_euler", frame=60 + phase_offset)
    
    return tail_group


def create_buds():
    """Create six equatorial buds for future evolution."""
    buds_group = bpy.data.objects.new("Buds", None)
    bpy.context.collection.objects.link(buds_group)
    
    bud_mat = create_bud_material()
    
    for i in range(BUD_COUNT):
        angle = (i / BUD_COUNT) * math.pi * 2
        x = math.cos(angle) * CELL_RADIUS * 0.9
        z = math.sin(angle) * CELL_RADIUS * 0.9
        
        bpy.ops.mesh.primitive_uv_sphere_add(radius=BUD_RADIUS, segments=12, ring_count=8)
        bud = bpy.context.active_object
        bud.name = f"CystBud_{i}"
        bud.location = (x, CELL_HEIGHT, z)
        bud.scale = (1, 1.4, 1)
        
        bud.data.materials.append(bud_mat)
        bud.parent = buds_group
        
        # Mark as bud part
        bud["cystPart"] = "bud"
        bud["budIndex"] = i
    
    buds_group["cystPart"] = "buds"
    
    return buds_group


# ============================================================
# MAIN
# ============================================================

def main():
    """Generate the cosmic cell model."""
    print("Generating cosmic cell model...")
    
    # Set random seed for consistency
    random.seed(RANDOM_SEED)
    
    # Clear scene
    clear_scene()
    
    # Create components
    print("  Creating shell...")
    shell = create_shell()
    
    print("  Creating jaw...")
    jaw = create_jaw()
    
    print("  Creating eyes...")
    eyes = create_eyes()
    
    print("  Creating tail...")
    tail = create_tail()
    
    print("  Creating buds...")
    buds = create_buds()
    
    # Ensure output directory exists
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    
    # Export as GLB with animations
    print(f"Exporting to {OUTPUT_FILE}...")
    bpy.ops.export_scene.gltf(
        filepath=OUTPUT_FILE,
        export_format='GLB',
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_materials='EXPORT',
        export_normals=True,
        export_texcoords=False,
        export_tangents=False,
        export_animations=True,  # Enable animation export
        export_animation_mode='ACTIONS',  # Export as actions
        export_force_sampling=True,  # Sample all animations
    )
    
    print(f"✓ Cosmic cell exported to {OUTPUT_FILE}")
    print(f"  Components: shell, jaw ({TEETH_COUNT} teeth), {len(EYE_CONFIGS)} eyes, tail ({TAIL_SEGMENTS} segments), {BUD_COUNT} buds")
    print(f"  Animations: jaw (idle + attack), eyes (blink), tail (wag)")


if __name__ == "__main__":
    main()