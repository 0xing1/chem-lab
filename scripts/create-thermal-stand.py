"""Build and export a detachable, padded three-finger stand in Blender 5.3."""
import json
import math
import runpy
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector


# The GLB is normalized to a 1.70 high stand. All offsets use the same scene units.
INCLINE = math.radians(6)
HOLD = 0.929 - 1.08 * math.sin(INCLINE) - 0.04
REACH = 0.29
GRIP = Matrix.Rotation(INCLINE, 3, 'Y')


def material(name, color, metal, rough):
    mat = bpy.data.materials.new('M_' + name)
    mat.diffuse_color = (*color, 1.0)
    shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    return mat


def grip(x, y, z):
    return GRIP @ Vector((x, y, z)) + Vector((0, -REACH, HOLD))


def build():
    """Use a new scene. Leave the original scene and selection intact."""
    scene = bpy.data.scenes.new('ChemLab Clamp')
    if bpy.context.window:
        bpy.context.window.scene = scene
    else:
        raise RuntimeError('Run this script in Blender with a window or via Blender MCP')
    batch = bpy.data.collections.new('Thermal Stand')
    scene.collection.children.link(batch)
    enamel = material('Marine enamel', (0.024, 0.093, 0.134), 0.35, 0.29)
    iron = material('Graphite cast iron', (0.047, 0.065, 0.083), 0.46, 0.46)
    steel = material('Satin steel', (0.53, 0.6, 0.65), 0.85, 0.24)
    nickel = material('Machined nickel', (0.23, 0.29, 0.335), 0.80, 0.33)
    brass = material('Knurled brass', (0.70, 0.36, 0.11), 0.78, 0.28)
    pad = material('Ochre protective lining', (0.69, 0.237, 0.059), 0.0, 0.59)
    rubber = material('Foot rubber', (0.015, 0.025, 0.031), 0.0, 0.67)
    parts = []

    def finish(bm, name, mat, bevel, segments=3):
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        if bevel:
            edges = [e for e in bm.edges if e.calc_face_angle(0) > 0.62]
            if edges:
                bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=segments,
                                affect='EDGES', clamp_overlap=True)
        for f in bm.faces:
            f.smooth = True
        bm.normal_update()
        for edge in bm.edges:
            edge.smooth = edge.calc_face_angle(0) < 0.85
        bmesh.ops.triangulate(bm, faces=[face for face in bm.faces if len(face.verts) > 4])
        # Rotated closed parts can inherit inward cap winding from the bevel.
        # Only flip an entire isolated shell, never individual smooth faces.
        bm.normal_update()
        if bm.calc_volume(signed=True) < 0:
            bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
            bm.normal_update()
        if any(not e.is_manifold for e in bm.edges) or bm.calc_volume(signed=True) <= 0:
            raise RuntimeError(f'Invalid shell for {name}')
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        ob = bpy.data.objects.new(name, mesh)
        batch.objects.link(ob)
        ob.data.materials.append(mat)
        if bevel:
            normals = ob.modifiers.new('Machined highlights', 'WEIGHTED_NORMAL')
            normals.keep_sharp = True
        parts.append(ob)
        return ob

    def box(name, location, size, mat, bevel=0.006, rotation=None):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bm.transform(Matrix.Diagonal(Vector(size)).to_4x4())
        if rotation is not None:
            bm.transform(rotation.to_4x4())
        bm.transform(Matrix.Translation(Vector(location)))
        return finish(bm, name, mat, bevel)

    def pin(name, a, b, radius, mat, bevel=0.002, count=32, knurl=False):
        bm = bmesh.new()
        a, b = Vector(a), Vector(b)
        axis = b - a
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=count,
                              radius1=radius, radius2=radius, depth=axis.length)
        if knurl:
            for v in bm.verts:
                phase = round(math.atan2(v.co.y, v.co.x) * count / math.tau)
                if phase % 2:
                    v.co.x *= 0.93
                    v.co.y *= 0.93
        bm.transform(Vector((0, 0, 1)).rotation_difference(axis).to_matrix().to_4x4())
        bm.transform(Matrix.Translation((a + b) * 0.5))
        return finish(bm, name, mat, bevel, 2)

    def shoe(name, x, side, width, inside, outside, mat, inset=0):
        bm = bmesh.new()
        loops = []
        for i in range(33):
            t = side * math.radians(25 + inset + (118 - 2 * inset) * i / 32)
            loops.append([bm.verts.new(grip(x + dx, -math.cos(t) * r, math.sin(t) * r))
                          for dx, r in [(-width, inside), (width, inside),
                                        (width, outside), (-width, outside)]])
        for left, right in zip(loops, loops[1:]):
            for k in range(4):
                bm.faces.new([left[k-1], left[k], right[k], right[k-1]])
        bm.faces.new(loops[0])
        bm.faces.new(loops[-1])
        return finish(bm, name, mat, 0.002 if inset else 0.004, 2)

    # The two upper fingers straddle the lower finger, leaving a front inspection slot.
    for name, x, side, width in [('Left', -0.060, 1, 0.024), ('Right', 0.060, 1, 0.024),
                                 ('Lower', 0.0, -1, 0.038)]:
        shoe('Finger_' + name, x, side, width, 0.119, 0.143, enamel)
        shoe('Liner_' + name, x, side, width + 0.003, 0.1065, 0.120, pad, 2)
        pin('Link_' + name, grip(x, 0.092, side*0.093), grip(x, 0.195, side*0.047),
            width*0.88, nickel, 0.0025, 24)
    for side, suffix in [(1, 'Upper'), (-1, 'Lower')]:
        pin('Hinge_' + suffix, grip(-0.097, 0.193, side*0.046), grip(0.097, 0.193, side*0.046),
            0.024, steel)
        for sign in [-1, 1]:
            pin('HingeNut_' + suffix + str(sign), grip(sign*0.087, 0.193, side*0.046),
                grip(sign*0.108, 0.193, side*0.046), 0.032, brass, 0.002, 6)
    box('Yoke', grip(0, 0.233, 0), (0.110, 0.091, 0.133), enamel, 0.012, GRIP)
    pin('Jaw screw', grip(0, 0.238, 0.018), grip(0, 0.238, 0.135), 0.015, steel)
    pin('Tension wheel', grip(0, 0.238, 0.108), grip(0, 0.238, 0.148), 0.056,
        brass, 0.0008, 56, True)
    pin('Grip spindle', (0, -0.040, HOLD), (0, 0.264, HOLD), 0.030, steel)
    pin('Ferrule', (0, -0.037, HOLD), (0, 0.034, HOLD), 0.044, nickel, 0.004)
    pin('Ferrule brass band', (0, -0.008, HOLD), (0, 0.005, HOLD), 0.046, brass, 0.001)
    pole = 0.302
    box('Boss head', (0, pole - 0.014, HOLD), (0.155, 0.193, 0.158), enamel, 0.019)
    pin('Boss sleeve', (0, pole, HOLD-0.095), (0, pole, HOLD+0.095), 0.052, nickel)
    pin('Locking screw', (-0.022, pole, HOLD), (0.149, pole, HOLD), 0.018, steel)
    pin('Lock wheel', (0.135, pole, HOLD), (0.187, pole, HOLD), 0.059, brass, 0.0009, 60, True)
    pin('Lock axle', (0.181, pole, HOLD), (0.192, pole, HOLD), 0.021, iron, 0.0015, 6)
    pin('Support column', (0, pole, 0.101), (0, pole, 1.687), 0.032, steel, 0.003, 40)
    pin('Column cap', (0, pole, 1.666), (0, pole, 1.700), 0.037, nickel, 0.006)
    pin('Foot socket', (0, pole, 0.078), (0, pole, 0.182), 0.071, enamel, 0.007)
    pin('Foot shoulder', (0, pole, 0.156), (0, pole, 0.206), 0.048, brass, 0.003, 12)
    # Mirror the front bound of the fingers to keep Box3-centering on the clamp datum.
    rear = -min(v.co.y for part in parts for v in part.data.vertices)
    front = -0.114
    mid = (rear + front)/2
    box('Cast plinth', (0, mid, 0.059), (0.64, rear-front, 0.079), iron, 0.022)
    box('Enamel deck', (0, mid, 0.097), (0.603, rear-front-0.036, 0.020), enamel, 0.009)
    box('Maker plate', (0, front - 0.002, 0.058), (0.192, 0.009, 0.033), brass, 0.003)
    for x in [-0.08, 0.08]:
        pin('Plate rivet ' + str(x), (x,front-0.009,0.058), (x,front+0.002,0.058), 0.006, nickel, 0.001, 16)
    for i, x in enumerate([-0.26, 0.26]):
        for k, y in enumerate([front + 0.057, rear - 0.057]):
            pin(f'Rubber foot {i}{k}', (x,y,0), (x,y,0.027), 0.039, rubber, 0.004, 24)
            pin(f'Bolthead {i}{k}', (x,y,0.102), (x,y,0.113), 0.022, nickel, 0.001, 6)
    bpy.context.view_layer.update()
    return scene, parts


def inspect_asset(scene, folder, skills):
    """Audit the asset in isolation and write per-object mesh counts."""
    objects = [ob.name for ob in scene.objects if ob.type == 'MESH']
    qa_file = Path(skills) / 'blender-asset-qa/scripts/qa_check.py'
    sys.path.insert(0, str(qa_file.parent))
    try:
        qa = runpy.run_path(str(qa_file))['run']
        # All seven finishes are plain PBR values. There are no UV textures.
        status = qa(objects=objects, profile='game', eps=0.00015, tol=0.001, uv=False)
    finally:
        sys.path.pop(0)
    if not isinstance(status, dict):
        raise RuntimeError('No QA report received')
    status['source_triangles'] = {obj.name: sum(len(f.vertices) - 2 for f in obj.data.polygons)
                                  for obj in scene.objects if obj.type == 'MESH'}
    with (Path(folder) / 'stand-qa.json').open('x', encoding='utf8') as receipt:
        json.dump(status, receipt, ensure_ascii=False, indent=2, default=str)
    return status


def export(scene, folder):
    """Export only this stand and preserve an editable source without unrelated objects."""
    out = Path(folder)
    source = out / 'thermal-stand.blend'
    glb = out / 'thermal-stand.glb'
    if source.exists() or glb.exists() or scene != bpy.context.scene:
        raise RuntimeError('Use a fresh destination and the active clamp scene')
    bpy.data.libraries.write(str(source), {scene}, compress=True)
    result = bpy.ops.export_scene.gltf(filepath=str(glb), export_format='GLB', use_active_scene=True,
        export_yup=True, export_apply=True, export_cameras=False, export_lights=False,
        export_animations=False, export_texcoords=False, export_normals=True)
    if 'FINISHED' not in result or glb.read_bytes()[:4] != b'glTF':
        raise RuntimeError('Blender export failed')
    print(source.stat().st_size, glb.stat().st_size)


if __name__ == '__main__':
    target, skills_dir = sys.argv[sys.argv.index('--')+1:]
    asset, items = build()
    report = inspect_asset(asset, target, skills_dir)
    if not report['pass']:
        raise RuntimeError(report['errors'])
    export(asset, target)
