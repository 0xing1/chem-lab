"""Build an isolated laboratory bench with a continuous work surface, in Blender 5.3."""
import json
import math
import runpy
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

HEIGHT = 1.09
DECK = 0.82
WIDTH = 7.4
DEPTH = 4.1


def build_bench():
    """Keep the model at a fixed outer datum. Origin is the centre of the footprint."""
    scene = bpy.data.scenes.new('Precision laboratory bench')
    bpy.context.window.scene = scene
    parts = []
    groups = {}
    for name in ['Casework', 'Counter', 'Hardware', 'Service rail']:
        group = bpy.data.collections.new('Bench ' + name)
        scene.collection.children.link(group)
        groups[name] = group

    def finish(name, rgb, rough, metal=0.0):
        mat = bpy.data.materials.new('Bench ' + name)
        mat.use_nodes = True
        bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        mat.diffuse_color = (*rgb, 1.0)
        bsdf.inputs['Base Color'].default_value = mat.diffuse_color
        bsdf.inputs['Metallic'].default_value = metal
        bsdf.inputs['Roughness'].default_value = rough
        return mat

    slate = finish('blue graphite solid surface', (0.060, 0.098, 0.133), 0.37, 0.06)
    lining = finish('charcoal reveals', (0.012, 0.022, 0.032), 0.54)
    enamel = finish('mineral teal enamel', (0.028, 0.113, 0.151), 0.33, 0.24)
    shell = finish('warm grey steel', (0.40, 0.455, 0.463), 0.39, 0.26)
    steel = finish('satin nickel', (0.52, 0.589, 0.65), 0.28, 0.85)
    brass = finish('muted brass', (0.564, 0.285, 0.081), 0.31, 0.75)
    rubber = finish('elastomer', (0.018, 0.028, 0.03), 0.76)
    paper = finish('porcelain label', (0.68, 0.704, 0.653), 0.49)

    def part(name, loc, size, mat, radius, group='Hardware', axle=None):
        bm = bmesh.new()
        if axle == 'LOCK':
            # Closed, recessed keyway in a single lock body. The dark slot is
            # part of the mesh, not a separate box lying on the brass face.
            r, length = size
            half = length / 2
            rings = []
            steps = 32
            for rx, rz, depth in [(r-0.004, r-0.004, half), (r, r, half-0.004),
                                  (r, r, -half+0.004), (r-0.004, r-0.004, -half),
                                  (0.0068, 0.022, -half), (0.0055, 0.020, -half+0.0015),
                                  (0.0055, 0.020, -half+0.006)]:
                row = []
                for k in range(steps):
                    theta = math.tau * k / steps
                    row.append(bm.verts.new((rx * math.cos(theta), depth, rz * math.sin(theta))))
                rings.append(row)
            bm.faces.new(rings[0])
            for i, (a, b) in enumerate(zip(rings, rings[1:])):
                for k in range(steps):
                    face = bm.faces.new([a[k-1], a[k], b[k], b[k-1]])
                    if i >= 5:
                        face.material_index = 1
            bm.faces.new(rings[-1]).material_index = 1
        elif axle:
            r, length = size
            bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=r, radius2=r, depth=length)
            if axle == 'Y':
                bm.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
        else:
            bmesh.ops.create_cube(bm, size=1.0)
            bm.transform(Matrix.Diagonal(Vector(size)).to_4x4())
        bm.normal_update()
        edges = [edge for edge in bm.edges if edge.calc_face_angle(0) > 0.5]
        if radius:
            bmesh.ops.bevel(bm, geom=edges, offset=radius, segments=4 if radius > 0.018 else 2,
                            affect='EDGES', clamp_overlap=True)
        bmesh.ops.triangulate(bm, faces=[face for face in bm.faces if len(face.verts) > 4])
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.normal_update()
        if bm.calc_volume(signed=True) < 0:
            bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
        if any(not edge.is_manifold for edge in bm.edges):
            raise ValueError('Open mesh: ' + name)
        for face in bm.faces:
            face.smooth = True
        for edge in bm.edges:
            edge.smooth = edge.calc_face_angle(0) < 0.86
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        ob = bpy.data.objects.new(name, mesh)
        ob.location = loc
        ob.data.materials.append(mat)
        if axle == 'LOCK':
            ob.data.materials.append(lining)
        groups[group].objects.link(ob)
        ob.modifiers.new('Satin edge normals', 'WEIGHTED_NORMAL').keep_sharp = True
        parts.append(ob)
        return ob

    front = -DEPTH / 2
    # Keep all trim below the working plane, including the front edge.
    part('Bench_Worktop', (0, 0, DECK-0.059), (WIDTH, DEPTH, 0.118), slate, 0.026, 'Counter')
    part('Bench_EdgeReveal', (0, 0, DECK-0.133), (WIDTH-0.083, DEPTH-0.073, 0.036), lining, 0.012, 'Counter')
    part('Bench_EdgeBand', (0, 0, DECK-0.158), (WIDTH-0.101, DEPTH-0.088, 0.026), steel, 0.008, 'Counter')
    part('Bench_Frame', (0, 0, DECK-0.219), (WIDTH-0.33, DEPTH-0.34, 0.109), enamel, 0.021, 'Casework')
    usable = DECK-0.345
    bay = (WIDTH-0.53)/3
    for i in range(3):
        cx = (i-1) * (bay+0.018)
        tag = f'Bay{i+1}_'
        part(tag+'Carcass', (cx, 0.013, 0.086+usable/2), (bay, DEPTH-0.455, usable), shell, 0.019, 'Casework')
        part(tag+'Recess', (cx, front+0.219, 0.093+usable/2), (bay-0.047, 0.057, usable-0.038), lining, 0.010, 'Casework')
        part(tag+'Drawer', (cx, front+0.165, 0.093+usable/2), (bay-0.088, 0.064, usable-0.075), enamel, 0.013, 'Casework')
        for j in [-1, 1]:
            for k in [-1, 1]:
                foot = (cx+j*(bay/2-0.145), k*(DEPTH/2-0.396))
                part(tag+f'Foot_{j}_{k}', (*foot, 0.032), (0.097,0.064), rubber, 0.009, axle='Z')
                part(tag+f'Level_{j}_{k}', (*foot, 0.077), (0.065,0.044), steel, 0.005, axle='Z')
        y = front+0.084
        z = 0.093+usable*0.61
        for j in [-1,1]:
            part(tag+f'Stem_{j}', (cx+0.272*j, y+0.012, z), (0.03,0.111), steel, 0.005, axle='Y')
        part(tag+'Pull', (cx, front+0.048, z), (0.628, 0.056, 0.049), steel, 0.016)
        left=cx-bay/2+0.279
        part(tag+'Index', (left, front+0.127, z), (0.244,0.018,0.099), brass, 0.006)
        part(tag+'Insert', (left, front+0.116, z), (0.208,0.009,0.065), paper, 0.003)
        for tick in range(i+1):
            part(tag+f'Mark{tick}', (left+(tick-i/2)*0.036,front+0.109,z), (0.012,0.007,0.041), lining, 0.002)
        part(tag+'Lock', (cx+bay/2-0.17,front+0.126,z), (0.038,0.024), steel, 0, axle='LOCK')
    back = DEPTH/2-0.086
    height = HEIGHT-DECK
    part('Rail_Back', (0,back,DECK+height*0.5-0.012), (WIDTH-0.158,0.136,height-0.008), enamel, 0.024, 'Service rail')
    part('Rail_Lip', (0,back,HEIGHT-0.016), (WIDTH-0.118,0.162,0.032), steel, 0.010, 'Service rail')
    for i in [-1,1]:
        x = i*(WIDTH/2-0.79)
        z = DECK+height*0.42
        part(f'Intake_{i}', (x,back-0.073,z), (1.051,0.026,0.131), lining, 0.012, 'Service rail')
        for n in range(3):
            part(f'Vent_{i}_{n}', (x,back-0.09,z+0.032*(n-1)), (0.986,0.019,0.012), shell, 0.003, 'Service rail')
    bpy.context.view_layer.update()
    return scene, parts


def export(folder, qa_script):
    """Save a new, validated scene only, with no active project data in the GLB."""
    out = Path(folder)
    for suffix in ['.blend', '.glb', '.qa.json']:
        if (out/('workbench-precision'+suffix)).exists():
            raise FileExistsError('Use a new revision folder')
    out.mkdir(exist_ok=True, parents=True)
    scene, parts = build_bench()
    sys.path.insert(0, str(Path(qa_script).parent))
    try:
        report = runpy.run_path(str(qa_script))['run'](objects=[o.name for o in parts], profile='game', eps=0.00015, tol=0.001, uv=False)
    finally:
        sys.path.pop(0)
    (out/'workbench-precision.qa.json').write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str), encoding='utf8')
    if not report['pass'] or report['warnings']:
        raise RuntimeError(str(report['errors'][:5])+str(report['warnings'][:5]))
    bpy.data.libraries.write(str(out/'workbench-precision.blend'), {scene}, compress=True)
    result = bpy.ops.export_scene.gltf(filepath=str(out/'workbench-precision.glb'), export_format='GLB',
        use_active_scene=True, export_apply=True, export_yup=True, export_animations=False,
        export_cameras=False, export_lights=False, export_normals=True, export_texcoords=False)
    if 'FINISHED' not in result:
        raise RuntimeError(str(result))
    print('BENCH_READY',len(parts),scene.name,report['ground_z'])


if __name__ == '__main__':
    export(*sys.argv[sys.argv.index('--')+1:])
