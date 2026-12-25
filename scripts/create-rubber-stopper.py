"""Create a single-hole rubber stopper and short glass outlet for the gas generator."""
from pathlib import Path
import sys

import bpy


def material(name, color, roughness=0.35, transmission=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*color, 1.0)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Alpha"].default_value = alpha
    if "Transmission Weight" in shader.inputs:
        shader.inputs["Transmission Weight"].default_value = transmission
    elif "Transmission" in shader.inputs:
        shader.inputs["Transmission"].default_value = transmission
    mat.surface_render_method = "DITHERED" if alpha < 1 else "DITHERED"
    return mat


def add_cylinder(name, radius, depth, location, mat, radius2=None):
    kwargs = {"vertices": 64, "radius": radius, "depth": depth, "location": location}
    if radius2 is not None:
        kwargs["radius1"] = radius
        kwargs["radius2"] = radius2
        del kwargs["radius"]
        bpy.ops.mesh.primitive_cone_add(**kwargs)
    else:
        bpy.ops.mesh.primitive_cylinder_add(**kwargs)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    bevel = obj.modifiers.new("rounded edges", "BEVEL")
    bevel.width = 0.006
    bevel.segments = 3
    return obj


def export(destination: Path):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    collection = bpy.data.collections.new("RubberStopperExport")
    bpy.context.scene.collection.children.link(collection)
    rubber = material("Rubber stopper", (0.08, 0.10, 0.12), roughness=0.43)
    glass = material("Glass outlet", (0.42, 0.74, 0.80), roughness=0.08, transmission=0.58, alpha=0.72)
    collar = material("Stainless collar", (0.34, 0.39, 0.42), roughness=0.23)

    body = add_cylinder("Single-hole rubber stopper", 0.125, 0.13, (0, 0.065, 0), rubber, radius2=0.092)
    neck = add_cylinder("Stopper neck", 0.084, 0.028, (0, 0.138, 0), rubber, radius2=0.078)
    ring = add_cylinder("Outlet collar", 0.035, 0.018, (0, 0.151, 0), collar)
    outlet = add_cylinder("Glass outlet", 0.021, 0.17, (0, 0.244, 0), glass)
    outlet.data.materials[0].blend_method = "BLEND"

    for obj in (body, neck, ring, outlet):
        for collection_item in list(obj.users_collection):
            collection_item.objects.unlink(obj)
        collection.objects.link(obj)

    bpy.context.view_layer.update()
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in collection.objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = body
    result = bpy.ops.export_scene.gltf(
        filepath=str(destination), export_format="GLB", use_selection=True,
        export_animations=False, export_cameras=False, export_lights=False,
        export_yup=True,
    )
    if result != {"FINISHED"}:
        raise RuntimeError(f"GLB export failed: {result}")
    print(f"{result} {destination} {destination.stat().st_size}")


if __name__ == "__main__":
    export(Path(sys.argv[sys.argv.index("--") + 1]).resolve())
