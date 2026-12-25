"""Generate a true open-neck conical flask. Model units match vesselProfile('flask')."""
import math
import json
import sys
import runpy
from pathlib import Path


def flask(height):
    # From the foot to the rolled return and down to the inner floor. A section
    # through the liquid is a cone, with a radial clearance of 0.0016.
    if height < .86:
        raise ValueError('Unexpected neck height')
    rows = [(0,.008),(.185,.008),(.254,.004),(.268,0),(.290,0),(.300,.002),
            (.308,.008),(.314,.017),(.317,.029),(.318,.046),(.317,.066),(.315,.09)]
    levels = [.143+i*.051 for i in range(10)]
    for i,h in enumerate(levels):
        w = .004 if i%2 else .0027
        for y in (h-w,h+w):
            rows.append((.315-.33*(y-.09),y))
    rows += [(.1236,.67),(.1194,.685),(.116,.702),(.1138,.723),(.113,.748),
             (.113,height-.062),(.1138,height-.045),(.116,height-.037),
             (.121,height-.032),(.130,height-.028),(.135,height-.022),
             (.136,height-.014),(.134,height-.007),(.129,height-.002),
             (.121,height),(.113,height-.001),(.106,height-.005),(.101,height-.011),
             (.098,height-.020),(.0975,height-.035),(.0975,.748),(.098,.728),
             (.0995,.708),(.102,.689),(.1062,.67),(.29694,.092),(.29685,.091),
             (.29648,.09035),(.29621,.090),(.269,.090),(.18,.090),(0,.090)]
    if height-.062<=.748:
        raise ValueError('No straight neck')
    n=128
    vertices=[]
    faces=[]
    bands=[]
    loops=[]
    for r,y in rows:
        ring=[]
        for i in range(n if r else 1):
            t=math.tau*i/n
            ring.append(len(vertices))
            vertices.append((r*math.cos(t),r*math.sin(t),y))
        loops.append(ring)
    for j,(a,b) in enumerate(zip(loops,loops[1:])):
        mid=(rows[j][1]+rows[j+1][1])/2
        band=next((k for k,h in enumerate(levels) if abs(mid-h)<1e-6),None)
        for i in range(n):
            k=(i+1)%n
            if band is not None and 85<=i<85+(12 if band%2 else 6):
                bands.append(len(faces))
            if len(a)==1:
                face=(a[0],b[k],b[i])
            elif len(b)==1:
                face=(a[i],a[k],b[0])
            else:
                face=(a[i],a[k],b[k],b[i])
            faces.append(face)
    return vertices,faces,bands


def export(directory,height,qa_path):
    import bpy,bmesh
    out=Path(directory)
    out.mkdir(exist_ok=True,parents=True)
    if any(out.glob('precision-flask.*')):
        raise FileExistsError('Preserve previous revision')
    saved=bpy.context.window.scene if bpy.context.window else None
    try:
        v,f,bands=flask(float(height))
        mesh=bpy.data.meshes.new('BoroFlaskSurface')
        mesh.from_pydata(v,[],f)
        mesh.update()
        if mesh.validate():
            raise ValueError('Blender repaired the mesh')
        scene=bpy.data.scenes.new('Conical flask review')
        ob=bpy.data.objects.new('BoroFlask',mesh)
        scene.collection.objects.link(ob)
        if saved:
            bpy.context.window.scene=scene
        for name,rgb,alpha,rough in [('BoroShell',(.65,.865,.947),.24,.07),('FiredGraduation',(.79,.89,.91),1,.43)]:
            m=bpy.data.materials.new(name)
            m.use_nodes=True
            m.diffuse_color=(*rgb,alpha)
            p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
            for key,val in [('Base Color',(*rgb,1)),('IOR',1.47),('Roughness',rough),('Alpha',alpha)]:
                p.inputs[key].default_value=val
            mesh.materials.append(m)
        for face in mesh.polygons:
            face.use_smooth=True
        for i in bands:
            mesh.polygons[i].material_index=1
        bm=bmesh.new()
        bm.from_mesh(mesh)
        volume=bm.calc_volume(signed=True)
        if volume<=0 or any(not e.is_manifold or not e.is_contiguous for e in bm.edges):
            raise ValueError('invalid shell')
        bm.free()
        with bpy.context.temp_override(scene=scene,view_layer=scene.view_layers[0]):
            bpy.context.view_layer.update()
            sys.path.insert(0,str(Path(qa_path).parent))
            try:
                qa=runpy.run_path(str(qa_path))['run'](objects=[ob.name],profile='game',eps=.0001,tol=.001,uv=False)
            finally:
                sys.path.pop(0)
            data=dict(volume=volume,triangles=sum(len(face)-2 for face in f),audit=qa)
            (out/'precision-flask.qa.json').write_text(json.dumps(data,indent=2,default=str),encoding='utf8')
            if not qa['pass'] or qa['warnings'] or len(qa['objects'])!=1:
                raise ValueError(str(qa['errors'][:5])+str(qa['warnings'][:5]))
            bpy.data.libraries.write(str(out/'precision-flask.blend'),{scene},compress=True)
            result=bpy.ops.export_scene.gltf(filepath=str(out/'precision-flask.glb'),export_format='GLB',use_active_scene=True,export_apply=True,export_yup=True,export_normals=True,export_animations=False,export_cameras=False,export_lights=False,export_texcoords=False)
            if 'FINISHED' not in result:
                raise RuntimeError(str(result))
            print('FLASK_READY',json.dumps([scene.name,ob.name,data['triangles']]))
    finally:
        if saved:
            bpy.context.window.scene=saved


if __name__=='__main__':
    export(*sys.argv[sys.argv.index('--')+1:])
