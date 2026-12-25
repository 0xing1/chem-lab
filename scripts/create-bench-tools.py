"""Build Z-up instrument assets in Blender and export a self-contained Y-up GLB."""
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector


def material(name, color, roughness=0.35, alpha=1.0, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, alpha)
    mat.use_nodes = True
    shader = next(node for node in mat.node_tree.nodes if node.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = (*color, 1.0)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Alpha'].default_value = alpha
    return mat


def primitive(parent, name, kind, location, mat, **options):
    if kind == 'cube':
        bpy.ops.mesh.primitive_cube_add(size=1, location=location)
        obj = bpy.context.object
        obj.dimensions = options['dimensions']
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    elif kind == 'cylinder':
        bpy.ops.mesh.primitive_cylinder_add(vertices=options.get('vertices', 32), radius=options['radius'], depth=options['depth'], location=location)
        obj = bpy.context.object
    elif kind == 'sphere':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=options['radius'], location=location)
        obj = bpy.context.object
    elif kind == 'cone':
        bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=options['radius1'], radius2=options.get('radius2', 0.0), depth=options['depth'], location=location)
        obj = bpy.context.object
    elif kind == 'torus':
        bpy.ops.mesh.primitive_torus_add(major_segments=48, minor_segments=12, major_radius=options['major_radius'], minor_radius=options['minor_radius'], location=location)
        obj = bpy.context.object
    else:
        raise ValueError(kind)
    obj.name = name
    obj.data.materials.append(mat)
    obj.parent = parent
    if options.get('scale'):
        obj.scale = options['scale']
    if options.get('rotation'):
        obj.rotation_euler = options['rotation']
    bevel = options.get('bevel', 0.0)
    if bevel:
        modifier = obj.modifiers.new('softened edge', 'BEVEL')
        modifier.width = bevel
        modifier.segments = 3
        obj.modifiers.new('weighted normals', 'WEIGHTED_NORMAL')
    for polygon in obj.data.polygons:
        polygon.use_smooth = kind not in ('cube',)
    return obj


def root(name):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    return obj


def rod_between(parent, name, start, end, radius, mat, vertices=20):
    """Place a cylindrical rod along a segment in Blender coordinates."""
    start, end = Vector(start), Vector(end)
    axis = end - start
    rod = primitive(parent, name, 'cylinder', (start + end) / 2, mat,
                    radius=radius, depth=axis.length, vertices=vertices)
    rod.rotation_mode = 'QUATERNION'
    rod.rotation_quaternion = axis.to_track_quat('Z', 'Y')
    return rod


def make_tripod(metal, mesh, dark):
    tripod = root('Tripod')
    for index in range(3):
        angle = math.tau * index / 3 + math.pi / 2
        x, y = math.cos(angle), math.sin(angle)
        rod_between(tripod, f'Tripod leg {index + 1}', (x * 0.48, y * 0.48, 0.029),
                    (x * 0.337, y * 0.337, 0.561), 0.026, dark)
        primitive(tripod, f'Tripod foot {index + 1}', 'cylinder', (x * 0.48, y * 0.48, 0.017),
                  metal, radius=0.044, depth=0.034, bevel=0.008)
    primitive(tripod, 'Tripod top ring', 'torus', (0, 0, 0.571), metal, major_radius=0.338, minor_radius=0.021)
    for index in range(-4, 5):
        offset = index * 0.065
        span = math.sqrt(0.338 ** 2 - offset ** 2)
        rod_between(tripod, f'Gauze cross wire {index}', (-span, offset, 0.591), (span, offset, 0.591), 0.006, mesh, 8)
        rod_between(tripod, f'Gauze long wire {index}', (offset, -span, 0.595), (offset, span, 0.595), 0.006, mesh, 8)
    return tripod


def make_thermometer(glass, red, metal, marks):
    thermometer = root('Thermometer')
    primitive(thermometer, 'Thermometer scale backing', 'cube', (0.021, 0.018, 0.445), metal,
              dimensions=(0.094, 0.018, 0.66), bevel=0.009)
    primitive(thermometer, 'Thermometer glass tube', 'cylinder', (0, 0, 0.431), glass, radius=0.028, depth=0.718)
    primitive(thermometer, 'Thermometer red column', 'cylinder', (0, -0.009, 0.266), red, radius=0.009, depth=0.404)
    primitive(thermometer, 'Thermometer red bulb', 'sphere', (0, 0, 0.055), red, radius=0.026, scale=(0.85, 0.85, 1.25))
    primitive(thermometer, 'Thermometer cap', 'cylinder', (0, 0, 0.792), metal, radius=0.033, depth=0.047, bevel=0.006)
    for index in range(13):
        width = 0.032 if index % 3 == 0 else 0.019
        primitive(thermometer, f'Thermometer graduation {index + 1}', 'cube', (0.055 - width / 2, 0.007, 0.2 + index * 0.044),
                  marks, dimensions=(width, 0.006, 0.006))
    return thermometer


def make_dropper(glass, rubber, metal, amber):
    dropper = root('Dropper')
    primitive(dropper, 'Dropper barrel', 'cylinder', (0, 0, 0.317), glass, radius=0.031, depth=0.434)
    primitive(dropper, 'Dropper bulb', 'sphere', (0, 0, 0.624), rubber, radius=0.077, scale=(1, 1, 1.29))
    primitive(dropper, 'Dropper liquid column', 'cylinder', (0, 0, 0.212), amber, radius=0.022, depth=0.179)
    primitive(dropper, 'Dropper nozzle', 'cone', (0, 0, 0.055), glass, radius1=0.009, radius2=0.031, depth=0.11, bevel=0.003)
    primitive(dropper, 'Dropper collar', 'cylinder', (0, 0, 0.539), metal, radius=0.053, depth=0.048, bevel=0.009)
    return dropper


def make_rack(glass, amber, blue, metal, label):
    rack = root('ReagentRack')
    primitive(rack, 'Reagent rack base', 'cube', (0, 0, 0.032), metal, dimensions=(1.16, 0.43, 0.064), bevel=0.025)
    for side in (-1, 1):
        primitive(rack, f'Rack edge {side}', 'cube', (0, side * 0.197, 0.077), metal, dimensions=(1.13, 0.033, 0.079), bevel=0.01)
        primitive(rack, f'Rack handle {side}', 'cube', (side * 0.556, 0, 0.11), metal, dimensions=(0.037, 0.37, 0.15), bevel=0.018)
    for index, x in enumerate((-0.35, 0, 0.35)):
        cap_z = (0.382, 0.418, 0.344)[index]
        body_z = cap_z - 0.078
        body_r = (0.135, 0.119, 0.128)[index]
        base_z = 0.062
        body_mat = (amber, glass, blue)[index]
        primitive(rack, f'Reagent bottle {index + 1}', 'cylinder', (x, 0, (base_z + body_z) / 2),
                  body_mat, radius=body_r, depth=body_z - base_z, bevel=0.023)
        primitive(rack, f'Reagent shoulder {index + 1}', 'cone', (x, 0, body_z + 0.012),
                  body_mat, radius1=body_r * 0.89, radius2=0.057, depth=0.065, bevel=0.01)
        primitive(rack, f'Reagent cap {index + 1}', 'cylinder', (x, 0, cap_z), metal,
                  radius=0.07, depth=0.057, vertices=24, bevel=0.008)
        primitive(rack, f'Reagent label {index + 1}', 'cube', (x, -body_r * 0.99, base_z + 0.081), label,
                  dimensions=(0.13, 0.013, 0.082), bevel=0.004)
    return rack


def make_rod(glass, tip):
    rod = root('GlassRod')
    primitive(rod, 'Glass rod shaft', 'cylinder', (0, 0, 0.39), glass, radius=0.016, depth=0.752)
    primitive(rod, 'Glass rod rounded end', 'sphere', (0, 0, 0.765), tip, radius=0.016)
    primitive(rod, 'Glass rod lower end', 'sphere', (0, 0, 0.015), tip, radius=0.016)
    return rod


def make_conduit(glass):
    conduit = root('Conduit')
    curve = bpy.data.curves.new('Conduit bend', 'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = 12
    curve.bevel_depth = 0.031
    curve.bevel_resolution = 4
    curve.use_fill_caps = True
    spline = curve.splines.new('BEZIER')
    points = [(-0.50, 0.016, 0.032), (-0.39, 0, 0.162), (-0.17, 0, 0.192),
              (0.33, 0.003, 0.192), (0.49, 0.026, 0.029)]
    spline.bezier_points.add(len(points) - 1)
    for point, coords in zip(spline.bezier_points, points):
        point.co = coords
        point.handle_left_type = point.handle_right_type = 'AUTO'
    pipe = bpy.data.objects.new('Glass conduit', curve)
    bpy.context.collection.objects.link(pipe)
    pipe.parent = conduit
    curve.materials.append(glass)
    return conduit


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if not args:
        raise SystemExit('Pass an output GLB path after --')
    output = Path(args[0]).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    if not bpy.app.background:
        raise RuntimeError('Use Blender in background mode for repeatable GLB exports.')
    original = set(bpy.context.scene.objects)
    metal = material('Brushed steel', (0.25, 0.34, 0.36), 0.28, metallic=0.75)
    dark = material('Dark steel', (0.08, 0.12, 0.13), 0.3, metallic=0.62)
    mesh = material('Stone mesh', (0.52, 0.6, 0.6), 0.44, metallic=0.18)
    glass = material('Tinted laboratory glass', (0.32, 0.68, 0.7), 0.23, alpha=0.5)
    red = material('Thermometer red', (0.82, 0.12, 0.08), 0.3)
    marks = material('Etched marks', (0.08, 0.3, 0.32), 0.3, metallic=0.2)
    rubber = material('Rubber bulb', (0.27, 0.067, 0.105), 0.56)
    amber = material('Amber reagent', (0.72, 0.38, 0.08), 0.28, alpha=0.82)
    blue = material('Blue reagent', (0.08, 0.42, 0.58), 0.28, alpha=0.82)
    label = material('Bottle labels', (0.92, 0.96, 0.93), 0.5)
    tip = material('Glass highlights', (0.72, 0.94, 0.92), 0.15)
    make_tripod(metal, mesh, dark)
    make_thermometer(glass, red, metal, marks)
    make_dropper(glass, rubber, metal, amber)
    make_rack(glass, amber, blue, metal, label)
    make_rod(glass, tip)
    make_conduit(glass)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in bpy.context.scene.objects:
        if obj not in original:
            obj.select_set(True)
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
    print(f'Exported bench tools to {output}')


if __name__ == '__main__':
    main()
