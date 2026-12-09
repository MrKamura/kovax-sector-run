"""
Blender Python script to generate a lightning/electric tentacle model for Kovax: Sector Run.
Run this script inside Blender (Scripting tab > Open > Run Script).

Output: public/assets/keepers/lightning.glb

Usage:
    1. Open Blender
    2. Go to Scripting tab
    3. Open this file
    4. Run Script (Alt+P)
    5. Model will be saved to public/assets/keepers/lightning.glb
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

# Lightning dimensions
LENGTH = 5.0          # Total length of the lightning bolt
SEGMENTS = 12         # Number of segments in the bolt
RADIUS_BASE = 0.08    # Base radius at the start
RADIUS_TIP = 0.02     # Radius at the tip (thinner)

# Electric arc properties
ARC_AMPLITUDE = 0.3   # How much the bolt curves/arcs
ARC_FREQUENCY = 3.0   # Frequency of the zigzag pattern
BRANCH_COUNT = 3      # Number of side branches

# Output - CHANGE THIS TO YOUR PROJECT PATH
OUTPUT_DIR = r"C:\Users\Nakamura\Desktop\Projects\Kovax_Game\public\assets\keepers"
OUTPUT_FILE = os.path.join(OUTPUT_DIR, "lightning.glb")

# Colors
CORE_COLOR = (1.0, 1.0, 1.0, 1.0)      # Pure white core
GLOW_COLOR = (0.4, 0.8, 1.0, 1.0)      # Electric blue glow
BRANCH_COLOR = (0.6, 0.9, 1.0, 1.0)    # Light blue branches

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

def generate_lightning_path(start, end, segments, amplitude, frequency):
    """Generate a jagged lightning path between two points."""
    points = [start]
    
    for i in range(1, segments):
        t = i / segments
        
        # Linear interpolation
        x = start.x + (end.x - start.x) * t
        y = start.y + (end.y - start.y) * t
        z = start.z + (end.z - start.z) * t
        
        # Add zigzag displacement
        angle = t * frequency * math.pi * 2
        displacement_x = math.sin(angle) * amplitude * (1 - t * 0.5)
        displacement_y = math.cos(angle * 1.3) * amplitude * 0.5 * (1 - t * 0.5)
        
        x += displacement_x
        y += displacement_y
        
        points.append(Vector((x, y, z)))
    
    points.append(end)
    return points

def create_tube_from_points(points, radius_start, radius_end, name="LightningBolt"):
    """Create a tube mesh along a path of points using bmesh directly."""
    # Create mesh data
    mesh = bpy.data.meshes.new(name=f"{name}_Mesh")
    obj = bpy.data.objects.new(name=name, object_data=mesh)
    bpy.context.collection.objects.link(obj)
    
    # Build tube geometry manually using bmesh
    bm = bmesh.new()
    
    num_segments = len(points)
    radial_segments = 8
    
    # Create rings of vertices along the path
    rings = []
    for i, point in enumerate(points):
        t = i / (num_segments - 1) if num_segments > 1 else 0
        
        # Interpolate radius
        current_radius = radius_start + (radius_end - radius_start) * t
        
        # Calculate tangent direction for proper orientation
        if i < num_segments - 1:
            tangent = (points[i + 1] - point).normalized()
        else:
            tangent = (point - points[i - 1]).normalized()
        
        # Create perpendicular vectors for the ring
        up = Vector((0, 1, 0))
        if abs(tangent.dot(up)) > 0.9:
            up = Vector((1, 0, 0))
        
        right = tangent.cross(up).normalized()
        up = right.cross(tangent).normalized()
        
        # Create ring of vertices
        ring = []
        for j in range(radial_segments):
            angle = (j / radial_segments) * math.pi * 2
            
            offset = (right * math.cos(angle) + up * math.sin(angle)) * current_radius
            vertex_pos = point + offset
            
            vert = bm.verts.new(vertex_pos)
            ring.append(vert)
        
        rings.append(ring)
    
    # Connect rings with faces
    for i in range(len(rings) - 1):
        ring1 = rings[i]
        ring2 = rings[i + 1]
        
        for j in range(radial_segments):
            j_next = (j + 1) % radial_segments
            
            # Create quad face
            try:
                face = bm.faces.new([
                    ring1[j],
                    ring1[j_next],
                    ring2[j_next],
                    ring2[j]
                ])
                face.smooth = True
            except ValueError:
                # Face already exists or invalid
                pass
    
    # Write to mesh
    bm.to_mesh(mesh)
    bm.free()
    
    mesh.shade_smooth()
    
    # Taper: make it thinner at the end
    # We'll do this by scaling vertices based on their position along the curve
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    
    # Find bounding box to normalize positions
    min_x = min(v.co.x for v in bm.verts)
    max_x = max(v.co.x for v in bm.verts)
    range_x = max_x - min_x if max_x > min_x else 1.0
    
    for vert in bm.verts:
        # Normalize position along X axis (0 = start, 1 = end)
        t = (vert.co.x - min_x) / range_x
        
        # Interpolate radius
        current_radius = radius_start + (radius_end - radius_start) * t
        
        # Scale vertex (simple approach: scale based on distance from center line)
        # This is approximate but works for visualization
        scale_factor = current_radius / radius_start
        vert.co.x *= scale_factor
        vert.co.y *= scale_factor
        vert.co.z *= scale_factor
    
    bm.to_mesh(mesh)
    bm.free()
    
    mesh.shade_smooth()
    
    return obj

def create_branch(parent_obj, branch_index, total_branches):
    """Create a side branch from the main lightning bolt."""
    # Random starting point along the main bolt
    t = 0.3 + random.uniform(-0.1, 0.1) * branch_index
    
    # Get position on main bolt (approximate)
    # For simplicity, we'll create branches at fixed intervals
    branch_length = LENGTH * 0.4 * (1.0 - abs(t - 0.5) * 0.5)
    
    # Branch direction (perpendicular to main bolt)
    angle = random.uniform(0, math.pi * 2)
    direction = Vector((
        math.cos(angle) * 0.3,
        math.sin(angle) * 0.3,
        random.uniform(-0.2, 0.2)
    ))
    
    start = Vector((LENGTH * t, 0, 0))
    end = start + direction.normalized() * branch_length
    
    # Generate branch path
    branch_points = generate_lightning_path(
        start, end, 
        segments=SEGMENTS // 2, 
        amplitude=ARC_AMPLITUDE * 0.5,
        frequency=ARC_FREQUENCY * 1.5
    )
    
    # Create branch tube
    branch = create_tube_from_points(
        branch_points,
        radius_start=RADIUS_BASE * 0.6,
        radius_end=RADIUS_TIP * 0.5,
        name=f"LightningBranch_{branch_index}"
    )
    
    return branch

# ============================================================
# MATERIALS
# ============================================================

def create_core_material():
    """Create bright white core material."""
    mat = bpy.data.materials.new(name="LightningCoreMaterial")
    mat.use_nodes = True
    
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    
    output = nodes.new('ShaderNodeOutputMaterial')
    emission = nodes.new('ShaderNodeEmission')
    
    emission.inputs['Color'].default_value = CORE_COLOR
    emission.inputs['Strength'].default_value = 2.0
    
    links.new(emission.outputs['Emission'], output.inputs['Surface'])
    
    return mat

def create_glow_material():
    """Create electric blue glow material."""
    mat = bpy.data.materials.new(name="LightningGlowMaterial")
    mat.use_nodes = True
    
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    
    output = nodes.new('ShaderNodeOutputMaterial')
    emission = nodes.new('ShaderNodeEmission')
    
    emission.inputs['Color'].default_value = GLOW_COLOR
    emission.inputs['Strength'].default_value = 1.5
    
    links.new(emission.outputs['Emission'], output.inputs['Surface'])
    
    return mat

def create_branch_material():
    """Create branch material (slightly dimmer)."""
    mat = bpy.data.materials.new(name="LightningBranchMaterial")
    mat.use_nodes = True
    
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    
    output = nodes.new('ShaderNodeOutputMaterial')
    emission = nodes.new('ShaderNodeEmission')
    
    emission.inputs['Color'].default_value = BRANCH_COLOR
    emission.inputs['Strength'].default_value = 1.0
    
    links.new(emission.outputs['Emission'], output.inputs['Surface'])
    
    return mat

# ============================================================
# MAIN
# ============================================================

def main():
    """Main generation function."""
    print("="*50)
    print("Starting lightning bolt generation...")
    print(f"Output directory: {OUTPUT_DIR}")
    print("="*50)
    
    try:
        # Set seeds
        seeded_random(RANDOM_SEED)
        print("[1/5] Seeds set")
        
        # Clear scene
        clear_scene()
        print("[2/5] Scene cleared")
        
        # Create main lightning bolt
        print("[3/5] Creating main lightning bolt...")
        start = Vector((0, 0, 0))
        end = Vector((LENGTH, 0, 0))
        
        main_points = generate_lightning_path(
            start, end, 
            segments=SEGMENTS,
            amplitude=ARC_AMPLITUDE,
            frequency=ARC_FREQUENCY
        )
        
        main_bolt = create_tube_from_points(
            main_points,
            radius_start=RADIUS_BASE,
            radius_end=RADIUS_TIP,
            name="LightningMain"
        )
        print(f"  - Main bolt created ({len(main_points)} points)")
        
        # Create branches
        print("[4/5] Creating branches...")
        branches = []
        for i in range(BRANCH_COUNT):
            branch = create_branch(main_bolt, i, BRANCH_COUNT)
            branches.append(branch)
            print(f"  - Branch {i+1} created")
        
        # Create materials
        print("[5/5] Creating materials and exporting...")
        core_mat = create_core_material()
        glow_mat = create_glow_material()
        branch_mat = create_branch_material()
        
        # Assign materials
        main_bolt.data.materials.append(core_mat)
        for branch in branches:
            branch.data.materials.append(branch_mat)
        
        # Join all objects
        bpy.ops.object.select_all(action='SELECT')
        bpy.context.view_layer.objects.active = main_bolt
        bpy.ops.object.join()
        
        lightning = bpy.context.active_object
        lightning.name = "KeeperLightning"
        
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
        print(f"✓ SUCCESS! Lightning bolt exported to:")
        print(f"  {OUTPUT_FILE}")
        print(f"  Vertices: {len(lightning.data.vertices)}")
        print(f"  Polygons: {len(lightning.data.polygons)}")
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