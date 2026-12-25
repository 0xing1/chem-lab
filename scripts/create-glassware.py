"""Build reusable glassware GLB assets with the locally installed Blender.

Run with Blender in background mode and pass the desired GLB path after `--`.
"""

import math
import sys
from pathlib import Path

import bpy


def make_material(name, color, roughness, alpha=1.0, transmission=0.0):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*color, alpha)
    material.use_nodes = True
    material.surface_render_method = 'DITHERED'
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1.0)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Alpha'].default_value = alpha
    shader.inputs['IOR'].default_value = 1.333 if transmission else 1.45
    transmission_input = shader.inputs.get('Transmission Weight') or shader.inputs.get('Transmission')
    if transmission_input is not None:
        transmission_input.default_value = transmission
    return material


def make_lathed_mesh(name, profile, material, segments=72):
    vertices = []
    faces = []
    for radius, height in profile:
        for index in range(segments):
            angle = 2.0 * math.pi * index / segments
            vertices.append((radius * math.cos(angle), radius * math.sin(angle), height))
    for ring in range(len(profile) - 1):
        for index in range(segments):
            next_index = (index + 1) % segments
            a = ring * segments + index
            b = ring * segments + next_index
            c = (ring + 1) * segments + next_index
            d = (ring + 1) * segments + index
            faces.append((a, b, c, d))
    mesh = bpy.data.meshes.new(f'{name} glass surface')
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    return obj


def radius_at_height(profile, height):
    for index in range(1, len(profile)):
        lower_radius, lower_height = profile[index - 1]
        upper_radius, upper_height = profile[index]
        if lower_height <= height <= upper_height:
            span = upper_height - lower_height
            if span == 0:
                return max(lower_radius, upper_radius)
            progress = (height - lower_height) / span
            return lower_radius + (upper_radius - lower_radius) * progress
    return profile[-1][0]


def make_graduations(name, profile, material, marks):
    vertices = []
    faces = []
    segments = 16
    for height, width, thickness in marks:
        radius = radius_at_height(profile, height) + 0.0025
        for facing in (math.pi / 2, 3 * math.pi / 2):
            half_angle = width / (2 * radius)
            base = len(vertices)
            for angle_offset, vertical_offset in ((-half_angle, -thickness / 2), (half_angle, -thickness / 2), (half_angle, thickness / 2), (-half_angle, thickness / 2)):
                angle = facing + angle_offset
                vertices.append((radius * math.cos(angle), radius * math.sin(angle), height + vertical_offset))
            faces.append((base, base + 1, base + 2, base + 3))

    mesh = bpy.data.meshes.new(f'{name} graduations')
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    mesh.update()
    obj = bpy.data.objects.new(f'{name} graduation marks', mesh)
    return obj


def add_vessel(name, profile, glass, marks_material, graduation_marks=()):
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    glass_mesh = make_lathed_mesh(f'{name} glass', profile, glass)
    bpy.context.collection.objects.link(glass_mesh)
    glass_mesh.parent = root
    if graduation_marks:
        marks_mesh = make_graduations(name, profile, marks_material, graduation_marks)
        bpy.context.collection.objects.link(marks_mesh)
        marks_mesh.parent = root
    return root


def add_mesh_primitive(name, primitive, location, material, parent, **options):
    if primitive == 'cylinder':
        bpy.ops.mesh.primitive_cylinder_add(vertices=options.get('vertices', 32), radius=options['radius'], depth=options['depth'], location=location)
    elif primitive == 'cube':
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
        bpy.context.object.dimensions = options['dimensions']
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    elif primitive == 'uv_sphere':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=options['radius'], location=location)
    else:
        raise ValueError(f'Unknown primitive: {primitive}')
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material)
    obj.parent = parent
    for polygon in obj.data.polygons:
        polygon.use_smooth = primitive != 'cube'
    if options.get('rotation'):
        obj.rotation_euler = options['rotation']
    bevel_width = options.get('bevel_width', 0.0)
    if bevel_width:
        bevel = obj.modifiers.new(f'{name} softened edges', 'BEVEL')
        bevel.width = bevel_width
        bevel.segments = 3
        obj.modifiers.new(f'{name} corner normals', 'WEIGHTED_NORMAL')
    return obj


def add_tube_curve(name, points, radius, material, parent):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = 18
    curve.bevel_depth = radius
    curve.bevel_resolution = 5
    spline = curve.splines.new('BEZIER')
    spline.bezier_points.add(len(points) - 1)
    for point, coordinate in zip(spline.bezier_points, points):
        point.co = coordinate
        point.handle_left_type = 'AUTO'
        point.handle_right_type = 'AUTO'
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    obj.parent = parent
    return obj


def add_clamp_ring(name, location, outer_radius, tube_radius, material, parent, segments=48, rotation=None):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=segments,
        minor_segments=12,
        location=location,
        major_radius=outer_radius - tube_radius,
        minor_radius=tube_radius,
    )
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material)
    obj.parent = parent
    if rotation:
        obj.rotation_euler = rotation
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return obj


def main():
    arguments = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if not arguments:
        raise SystemExit('Pass an output GLB path after --')
    output_path = Path(arguments[0]).resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)

    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

    glass = make_material('Cool laboratory glass', (0.67, 0.88, 0.91), 0.1, alpha=0.24, transmission=0.22)
    markings = make_material('Etched cyan graduations', (0.58, 0.91, 0.93), 0.28, alpha=0.76)
    metal = make_material('Brushed instrument steel', (0.33, 0.43, 0.48), 0.28)
    dark_metal = make_material('Charcoal burner metal', (0.11, 0.15, 0.17), 0.3, alpha=1.0, transmission=0.0)
    amber_glass = make_material('Amber alcohol reservoir', (0.64, 0.52, 0.18), 0.22, alpha=0.78, transmission=0.08)
    rubber = make_material('Dark connection collars', (0.17, 0.22, 0.24), 0.62)

    beaker_profile = [
        (0.0, 0.012), (0.285, 0.012), (0.335, 0.022), (0.365, 0.052), (0.375, 0.09),
        (0.38, 0.16), (0.395, 0.76), (0.397, 0.805), (0.412, 0.825), (0.438, 0.825),
        (0.45, 0.814), (0.448, 0.795), (0.432, 0.782), (0.416, 0.786), (0.412, 0.75),
        (0.397, 0.15), (0.388, 0.112), (0.36, 0.092), (0.326, 0.084), (0.0, 0.084),
    ]
    beaker_marks = [(height, 0.075 if index % 2 == 0 else 0.045, 0.008) for index, height in enumerate((0.2, 0.32, 0.44, 0.56, 0.68))]
    add_vessel('Beaker', beaker_profile, glass, markings, beaker_marks)

    tube_profile = [
        (0.0, 0.012), (0.09, 0.012), (0.135, 0.022), (0.165, 0.05), (0.182, 0.09),
        (0.19, 0.15), (0.196, 0.94), (0.198, 1.035), (0.211, 1.065), (0.226, 1.065),
        (0.232, 1.052), (0.23, 1.035), (0.216, 1.024), (0.211, 1.03), (0.21, 0.95),
        (0.204, 0.16), (0.195, 0.1), (0.177, 0.07), (0.14, 0.056), (0.0, 0.056),
    ]
    tube_marks = [(height, 0.055 if index % 2 == 0 else 0.035, 0.006) for index, height in enumerate((0.3, 0.48, 0.66, 0.84))]
    add_vessel('TestTube', tube_profile, glass, markings, tube_marks)

    flask_profile = [
        (0.0, 0.012), (0.2, 0.012), (0.29, 0.022), (0.36, 0.055), (0.405, 0.11),
        (0.43, 0.19), (0.44, 0.3), (0.416, 0.42), (0.37, 0.53), (0.305, 0.64),
        (0.235, 0.73), (0.192, 0.79), (0.185, 0.84), (0.185, 1.17), (0.194, 1.205),
        (0.215, 1.215), (0.23, 1.205), (0.232, 1.185), (0.218, 1.17), (0.215, 0.845),
        (0.23, 0.81), (0.28, 0.75), (0.35, 0.65), (0.405, 0.54), (0.435, 0.42),
        (0.45, 0.3), (0.446, 0.19), (0.42, 0.12), (0.375, 0.082), (0.3, 0.065), (0.0, 0.065),
    ]
    flask_marks = [(height, 0.065 if index % 2 == 0 else 0.04, 0.007) for index, height in enumerate((0.28, 0.42, 0.56))]
    add_vessel('ErlenmeyerFlask', flask_profile, glass, markings, flask_marks)

    lamp_profile = [
        (0.0, 0.015), (0.24, 0.015), (0.3, 0.035), (0.32, 0.075), (0.3, 0.11),
        (0.25, 0.16), (0.22, 0.22), (0.215, 0.285), (0.21, 0.3), (0.0, 0.3),
    ]
    lamp = add_vessel('AlcoholLamp', lamp_profile, amber_glass, markings)
    add_mesh_primitive('AlcoholLamp foot ring', 'cylinder', (0, 0, 0.045), dark_metal, lamp, radius=0.31, depth=0.06, bevel_width=0.018)
    add_mesh_primitive('AlcoholLamp burner collar', 'cylinder', (0, 0, 0.305), dark_metal, lamp, radius=0.135, depth=0.085, bevel_width=0.018)
    add_mesh_primitive('AlcoholLamp wick tube', 'cylinder', (0, 0, 0.365), metal, lamp, radius=0.045, depth=0.11, bevel_width=0.008)
    add_mesh_primitive('AlcoholLamp wick', 'cylinder', (0, 0, 0.455), dark_metal, lamp, radius=0.018, depth=0.11)

    stand = bpy.data.objects.new('RetortStand', None)
    bpy.context.collection.objects.link(stand)
    add_mesh_primitive('RetortStand weighted base', 'cube', (0, 0, 0.07), metal, stand, dimensions=(0.9, 0.5, 0.14), bevel_width=0.035)
    add_mesh_primitive('RetortStand upright rod', 'cylinder', (0, 0, 0.94), metal, stand, radius=0.045, depth=1.72)
    add_mesh_primitive('RetortStand cross arm', 'cylinder', (0.32, 0, 1.17), metal, stand, radius=0.035, depth=0.72, rotation=(0, math.pi / 2, 0))
    add_mesh_primitive('RetortStand clamp boss', 'cylinder', (0.07, 0, 1.17), dark_metal, stand, radius=0.09, depth=0.18, rotation=(0, math.pi / 2, 0), bevel_width=0.012)
    add_clamp_ring('RetortStand circular holder', (0.68, 0, 1.17), 0.22, 0.026, metal, stand, rotation=(math.pi / 2, 0, 0))
    add_mesh_primitive('RetortStand clamp screw', 'cylinder', (0.88, 0, 1.17), dark_metal, stand, radius=0.035, depth=0.16, rotation=(0, math.pi / 2, 0), bevel_width=0.008)

    conduit = bpy.data.objects.new('Conduit', None)
    bpy.context.collection.objects.link(conduit)
    add_tube_curve('Conduit curved glass body', [(-0.56, 0, 0.13), (-0.38, 0, 0.25), (0, 0, 0.29), (0.38, 0, 0.25), (0.56, 0, 0.13)], 0.034, glass, conduit)
    add_mesh_primitive('Conduit inlet collar', 'cylinder', (-0.56, 0, 0.13), rubber, conduit, radius=0.065, depth=0.13, rotation=(0, math.pi / 2, 0), bevel_width=0.012)
    add_mesh_primitive('Conduit outlet collar', 'cylinder', (0.56, 0, 0.13), rubber, conduit, radius=0.065, depth=0.13, rotation=(0, math.pi / 2, 0), bevel_width=0.012)

    bpy.ops.object.select_all(action='DESELECT')
    for obj in bpy.context.scene.objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = bpy.context.scene.objects[0]
    bpy.ops.export_scene.gltf(
        filepath=str(output_path),
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )
    print(f'Exported reusable glassware to {output_path}')


if __name__ == '__main__':
    main()
