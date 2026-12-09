"""
Blender Python script to generate a speed/haste effect model for Kovax: Sector Run.
Run this script inside Blender (Scripting tab > Open > Run Script).

Output: public/assets/keepers/speed_effect.glb

Usage:
    1. Open Blender
    2. Go to Scripting tab
    3. Open this file
    4. Run Script (Alt+P)
    5. Model will be saved to public/assets/keepers/speed_effect.glb
"""

import bpy
import bmesh
import math
import os
import random
from mathutils import Vector

# ============================================================
# CONFIGURATION
# ============================================================

SEED = 42
RANDOM_SEED = 123

# Speed effect dimensions
LENGTH = 3.0          # Length of the speed streaks
STREAK_COUNT = 8      # Number of speed streaks
STREAK_WIDTH = 0.05   # Width of each streak
STREAK_LENGTH = 0.8   # Length of each streak relative to LENGTH

# Trail particles
TRAIL_COUNT = 12      # Number of trail particles
TRAIL_SIZE = 0.08     # Size of trail particles

# Output - CHANGE THIS TO YOUR PROJECT PATH
OUTPUT_DIR = r"C:\Users\Nakamura\Desktop\Projects\Kovax_Game\public\assets\keepers"
OUTPUT_FILE = os.path.join(OUTPUT_DIR, "speed_effect.glb")

# Colors
STREAK_COLOR = (1.0, 0.9, 0.3, 1.0)     # Yellow/gold
TRAIL_COLOR = (1.0, 0.7, 0.2, 1.0)      # Orange
GLOW_COLOR = (1.0, 0.8, 0.4, 1.0)       # Warm glow

# ============================================================
# HELPERS
# ============================================================

def clear_scene():
    """Remove all objects from the scene."""
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for block in bpy.data.meshes:
        bpy.data.meshes.remove(block)
    for block in bpy.data.materials:
        bpy.data.materials.remove(block)

def seeded_random(seed):
    """Set random seed for reproducibility."""
    random.seed(seed)

def create_speed_streak(index, total, length, width):
    """Create a single speed streak (elongated cone/cylinder)."""
    # Position in circular arrangement
    angle = (index / total) * math.pi * 2
    radius = 0.3 + random.uniform(-0.1, 0.1)
    
    x = math.cos(angle) * radius
    y = math.sin(angle) * radius
    z = random.uniform(-0.2, 0.2)
    
    # Create elongated cone (speed streak shape)
    bpy.ops.mesh.primitive_cone_add(
        radius1=width,
        radius2=width * 0.3,  # Thinner at the tip
        depth=length * STREAK_LENGTH,
        location=(x, y, z),
        rotation=(math.pi / 2, 0, angle)  # Point forward
    )
    
    streak = bpy.context.active_object
    streak.name = f"SpeedStreak_{index}"
    
    # Add some randomness to length
    scale_factor = 0.8 + random.uniform(-0.2, 0.3)
    streak.scale.z = scale_factor
    
    streak.data.shade_smooth()
    
    return streak

def create_trail_particle(index, total):
    """Create a small trail particle (sphere)."""
    # Random position behind the main effect
    angle = random.uniform(0, math.pi * 2)
    distance = random.uniform(0.5, 1.5)
    
    x = math.cos(angle) * distance
    y = math.sin(angle) * distance
    z = random.uniform(-0.3, 0.3)
    
    # Create small sphere
    size = TRAIL_SIZE * (0.5 + random.uniform(-0.2, 0.3))
    
    bpy.ops.mesh.primitive_uv_sphere_add(
        radius=size,
        segments=8,
        ring_count=6,
        location=(x, y, z)
    )
    
    particle = bpy.context.active_object
    particle.name = f"TrailParticle_{index}"
    
    # Elongate slightly in movement direction
    particle.scale = (1.0, 1.0, 1.5)
    particle.rotation_euler = (0, 0, angle)
    
    particle.data.shade_smooth()
    
    return particle

def create_center_glow():
    """Create a central glowing core."""
    bpy.ops.mesh.primitive_uv_sphere_add(
        radius=0.15,
        segments=16,
        ring_count=12,
        location=(0, 0, 0)
    )
    
    glow = bpy.context.active_object
    glow.name = "CenterGlow"
    glow.data.shade_smooth()
    
    return glow

# ============================================================
# MATERIALS
# ============================================================

def create_streak_material():
    """Create bright yellow/gold material for speed streaks."""
    mat = bpy.data.materials.new(name="SpeedStreakMaterial")
    mat.use_nodes = True
    
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    
    output = nodes.new('ShaderNodeOutputMaterial')
    emission = nodes.new('ShaderNodeEmission')
    
    emission.inputs['Color'].default_value = STREAK_COLOR
    emission.inputs['Strength'].default_value = 1.5
    
    links.new(emission.outputs['Emission'], output.inputs['Surface'])
    
    return mat

def create_trail_material():
    """Create orange material for trail particles."""
    mat = bpy.data.materials.new(name="SpeedTrailMaterial")
    mat.use_nodes = True
    
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    
    output = nodes.new('ShaderNodeOutputMaterial')
    emission = nodes.new('ShaderNodeEmission')
    
    emission.inputs['Color'].default_value = TRAIL_COLOR
    emission.inputs['Strength'].default_value = 1.0
    
    links.new(emission.outputs['Emission'], output.inputs['Surface'])
    
    return mat

def create_glow_material():
    """Create warm glow material for center."""
    mat = bpy.data.materials.new(name="SpeedGlowMaterial")
    mat.use_nodes = True
    
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    
    output = nodes.new('ShaderNodeOutputMaterial')
    emission = nodes.new('ShaderNodeEmission')
    
    emission.inputs['Color'].default_value = GLOW_COLOR
    emission.inputs['Strength'].default_value = 2.0
    
    links.new(emission.outputs['Emission'], output.inputs['Surface'])
    
    return mat

# ============================================================
# MAIN
# ============================================================

def main():
    """Main generation function."""
    print("="*50)
    print("Starting speed effect generation...")
    print(f"Output directory: {OUTPUT_DIR}")
    print("="*50)
    
    try:
        # Set seeds
        seeded_random(RANDOM_SEED)
        print("[1/5] Seeds set")
        
        # Clear scene
        clear_scene()
        print("[2/5] Scene cleared")
        
        # Create speed streaks
        print("[3/5] Creating speed streaks...")
        streaks = []
        for i in range(STREAK_COUNT):
            streak = create_speed_streak(i, STREAK_COUNT, LENGTH, STREAK_WIDTH)
            streaks.append(streak)
        print(f"  - {len(streaks)} streaks created")
        
        # Create trail particles
        print("[4/5] Creating trail particles...")
        trails = []
        for i in range(TRAIL_COUNT):
            trail = create_trail_particle(i, TRAIL_COUNT)
            trails.append(trail)
        print(f"  - {len(trails)} trail particles created")
        
        # Create center glow
        center_glow = create_center_glow()
        print("  - Center glow created")
        
        # Create materials
        print("[5/5] Creating materials and exporting...")
        streak_mat = create_streak_material()
        trail_mat = create_trail_material()
        glow_mat = create_glow_material()
        
        # Assign materials
        for streak in streaks:
            streak.data.materials.append(streak_mat)
        
        for trail in trails:
            trail.data.materials.append(trail_mat)
        
        center_glow.data.materials.append(glow_mat)
        
        # Join all objects
        bpy.ops.object.select_all(action='SELECT')
        bpy.context.view_layer.objects.active = streaks[0]
        bpy.ops.object.join()
        
        speed_effect = bpy.context.active_object
        speed_effect.name = "KeeperSpeedEffect"
        
        # Apply transforms
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        
        # Ensure output directory exists
        os.makedirs(OUTPUT_DIR, exist_ok=True)
        
        # Export as GLB
        print(f"Exporting to {OUTPUT_FILE}...")
        bpy.ops.export_scene.gltf(
            filepath=OUTPUT_FILE,
            export_format='GLB',
            use_selection=True,
            export_apply=True,
            export_yup=True,
            export_animations=False,
            export_skins=False,
            export_morph=False,
            export_materials='EXPORT',
            export_image_format='AUTO',
        )
        
        print("="*50)
        print(f"✓ SUCCESS! Speed effect exported to:")
        print(f"  {OUTPUT_FILE}")
        print(f"  Vertices: {len(speed_effect.data.vertices)}")
        print(f"  Polygons: {len(speed_effect.data.polygons)}")
        print("="*50)
        
    except Exception as e:
        print("="*50)
        print(f"✗ ERROR: {e}")
        import traceback
        traceback.print_exc()
        print("="*50)
        raise

if __name__ == "__main__":
    main()