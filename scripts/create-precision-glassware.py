"""Precision borosilicate pair for the chemistry lab. Blender 5.x or Blender MCP.

Usage: blender --background --factory-startup --python-exit-code 1 --python
scripts/create-precision-glassware.py -- OUTPUT_DIR [PATH_TO_qa_check.py]
Coordinates are in the same units as vesselVisuals. One closed shell per vessel.
"""
import json
import math
from pathlib import Path
import runpy
import sys

TAU = 2 * math.pi
SIDES = 128


def profiles(kind):
    # Follow a section from the outside bottom through the return lip to the floor.
    # A mark is a band of faces of the shell. No second skin or floating decal.
    if kind == 'beaker':
        rows = [(0, .004), (.22, .004), (.28, .0035), (.310, .001),
                (.322, 0), (.333, 0), (.341, .002), (.349, .007), (.354, .015),
                (.357, .025), (.358, .04), (.358, .082)]
        scale = [.117 + i * .071 for i in range(12)]
        for i, level in enumerate(scale):
            half = .0052 if (i+1) % 2 == 0 else .0033
            rows.extend([(.358, level-half), (.358, level+half)])
        rows += [(.358, .934), (.358, .961), (.359, .975), (.361, .984),
                 (.367, .990), (.375, .993), (.381, .997), (.384, 1.003),
                 (.384, 1.009), (.381, 1.015), (.375, 1.019), (.369, 1.020),
                 (.361, 1.018), (.354, 1.014), (.348, 1.008), (.344, .999),
                 (.342, .988), (.3415, .965), (.3415, .93), (.3415, .89),
                 (.3415, .84), (.3415, .08), (.3415, .053), (.3411, .048),
                 (.3406, .046), (.3402, .045), (.325, .045), (.22, .045), (0, .045)]
        return rows, scale
    if kind != 'tube':
        raise ValueError(kind)
    rows = [(0, 0)]
    for step in range(1, 19):
        theta = step * math.pi / 36
        rows.append((.16635*math.sin(theta), .16*(1-math.cos(theta))))
    rows += [(.16635, .25), (.16635, .96), (.16635, 1.124), (.1667, 1.153),
             (.169, 1.169), (.172, 1.178), (.177, 1.184), (.185, 1.188),
             (.193, 1.191), (.199, 1.196), (.201, 1.202), (.201, 1.208),
             (.198, 1.214), (.192, 1.218), (.185, 1.22), (.178, 1.219),
             (.1705, 1.215), (.165, 1.209), (.161, 1.201), (.159, 1.19),
             (.157, 1.173), (.153, 1.151), (.150, 1.135), (.1485, 1.12),
             (.1485, .34), (.1485, .16)]
    for step in range(17, 0, -1):
        theta = step * math.pi / 36
        rows.append((.1485*math.sin(theta), .16-.138*math.cos(theta)))
    rows.append((0, .022))
    return rows, []


def shell(kind):
    rows, scale = profiles(kind)
    vertices, faces, markings, rings = [], [], [], []
    for r, z in rows:
        loop = []
        for i in range(SIDES if r else 1):
            t = TAU*i/SIDES
            if kind == 'beaker':
                # A single small pouring lip, extended toward local -X. The same
                # deformation on both walls preserves the glass at the spout.
                blend = max(0, min(1, (z-.84)/.17))
                rise = blend*blend*(3-2*blend)
                delta = math.atan2(math.sin(t-math.pi), math.cos(t-math.pi))
                flare = rise*math.exp(-.5*(delta/.212)**2)
            else:
                flare = 0
            loop.append(len(vertices))
            vertices.append((r*math.cos(t)-.066*flare, r*math.sin(t), z-.009*flare))
        rings.append(loop)
    for j,(a,b) in enumerate(zip(rings,rings[1:])):
        middle = (rows[j][1]+rows[j+1][1])/2
        band = next((n for n,h in enumerate(scale) if abs(h-middle)<.00001), None)
        for i in range(SIDES):
            k = (i+1)%SIDES
            if len(a)==1:
                face = (a[0], b[k], b[i])
            elif len(b)==1:
                face = (a[i], a[k], b[0])
            else:
                face = (a[i],a[k],b[k],b[i])
            if band is not None and 84 <= i < 84 + (11 if band%2 else 6):
                markings.append(len(faces))
            faces.append(face)
    return vertices, faces, markings


def topology(kind, vertices, faces):
    # A signed edge tally also detects a flipped wall even when the volume is positive.
    counts = {}
    total = 0
    for f in faces:
        for a,b in zip(f, f[1:]+f[:1]):
            if (a,b) in counts:
                raise ValueError('Repeated edge')
            counts[a,b] = 1
        a,b,c = [vertices[k] for k in f[:3]]
        u,v = [[p[i]-a[i] for i in range(3)] for p in [b,c]]
        area = sum((u[i-2]*v[i-1]-u[i-1]*v[i-2])**2 for i in range(3))
        if area < 1e-20:
            raise ValueError('Degenerate face')
        total += len(f)-2
    if not all((b,a) in counts for a,b in counts) or len(vertices)-len(counts)//2+len(faces)!=2:
        raise RuntimeError('Non-manifold shell')
    return dict(kind=kind,triangles=total,vertices=len(vertices),boundary_edges=0)


def material(name, rgb, alpha, roughness):
    import bpy
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*rgb, alpha)
    p = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (*rgb,1)
    p.inputs['IOR'].default_value = 1.47
    p.inputs['Roughness'].default_value = roughness
    p.inputs['Alpha'].default_value = alpha
    return mat


def make(kind, folder, qa_file):
    import bpy
    import bmesh
    name = 'BoroBeaker' if kind == 'beaker' else 'BoroTube'
    stem = 'precision-' + kind
    v,f,ticks = shell(kind)
    check = topology(kind,v,f)
    scene = bpy.data.scenes.new(name + ' inspection')
    if bpy.context.window:
        bpy.context.window.scene = scene
    mesh = bpy.data.meshes.new(name+'Surface')
    mesh.from_pydata(v, [], f)
    mesh.update()
    if mesh.validate():
        raise ValueError('Blender had to repair the shell')
    ob = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(ob)
    mesh.materials.append(material('BoroShell',(.65,.865,.947),.24,.07))
    if ticks:
        mesh.materials.append(material('FiredGraduation',(.79,.89,.91),1,.43))
    mesh.polygons.foreach_set('use_smooth', [True]*len(f))
    for idx in ticks:
        mesh.polygons[idx].material_index = 1
    bm = bmesh.new()
    bm.from_mesh(mesh)
    check['volume'] = bm.calc_volume(signed=True)
    if check['volume'] <= 0 or any(not e.is_manifold for e in bm.edges):
        raise RuntimeError('Shell is inverted or open')
    bm.free()
    with bpy.context.temp_override(scene=scene,view_layer=scene.view_layers[0]):
        bpy.context.view_layer.update()
        if qa_file:
            sys.path.insert(0,str(Path(qa_file).parent))
            try:
                report=runpy.run_path(str(qa_file))['run'](objects=[ob.name],profile='game',eps=.00010,tol=.001,uv=False)
            finally:
                sys.path.pop(0)
            check['audit']=report
        (folder/(stem+'.qa.json')).write_text(json.dumps(check,indent=2,default=str),encoding='utf-8')
        if qa_file and (not report['pass'] or report['warnings'] or len(report['objects'])!=1):
            raise RuntimeError(str(report['errors'][:4])+str(report['warnings'][:4]))
        bpy.data.libraries.write(str(folder/(stem+'.blend')),{scene},compress=True)
        result=bpy.ops.export_scene.gltf(filepath=str(folder/(stem+'.glb')), export_format='GLB',
            use_active_scene=True, export_apply=True, export_yup=True, export_normals=True,
            export_cameras=False,export_lights=False,export_animations=False,export_texcoords=False)
        if 'FINISHED' not in result:
            raise RuntimeError(str(result))
    return (scene.name, ob.name, check['triangles'])


def export(directory,qa_file=None):
    folder=Path(directory)
    folder.mkdir(parents=True,exist_ok=True)
    if any(folder.glob('precision-*')):
        raise FileExistsError('Use a fresh output directory')
    models=[make(k,folder,qa_file) for k in ['beaker','tube']]
    print('GLASS_OK',json.dumps(models))
    return models


if __name__=='__main__':
    export(*sys.argv[sys.argv.index('--')+1:])
