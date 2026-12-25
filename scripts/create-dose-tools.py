"""Export a stainless micro spoon and an open amber reagent jar without editing the bench."""
from math import cos, pi, sin
from pathlib import Path
import sys

import bpy


def export_tools(destination: Path) -> None:
    """Isolate the export in its own collection, then release only the generated objects."""
    collection = bpy.data.collections.new('DoseToolsExport')
    bpy.context.scene.collection.children.link(collection)
    materials, meshes = [], []

    def material(name, rgb, metal=0.0, roughness=0.32, alpha=1.0):
        mat = bpy.data.materials.new(name)
        materials.append(mat)
        mat.use_nodes = True
        inputs = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
        inputs['Base Color'].default_value = (*rgb, 1)
        inputs['Metallic'].default_value = metal
        inputs['Roughness'].default_value = roughness
        inputs['Alpha'].default_value = alpha
        return mat

    def link(name, mesh=None, parent=None):
        obj = bpy.data.objects.new(name, mesh)
        collection.objects.link(obj)
        obj.parent = parent
        return obj

    def surface(name, parent, rings, mat, closed=True):
        count = len(rings[0])
        faces = []
        for row in range(len(rings) - 1):
            for j in range(count if closed else count - 1):
                a, b = row * count + j, row * count + (j + 1) % count
                faces.append((a, b, b + count, a + count))
        mesh = bpy.data.meshes.new(name)
        meshes.append(mesh)
        mesh.from_pydata([v for ring in rings for v in ring], [], faces)
        mesh.update()
        mesh.materials.append(mat)
        for face in mesh.polygons:
            face.use_smooth = True
        link(name, mesh, parent)

    def ring(radius, height, oval=1.0):
        return [(radius * cos(i * pi / 32), radius * oval * sin(i * pi / 32), height) for i in range(64)]

    try:
        steel = material('Satin steel', (0.66, 0.74, 0.79), 0.54, 0.23)
        amber = material('Amber borosilicate', (0.44, 0.156, 0.041), 0.03, 0.16, 0.51)
        label = material('Paper sleeve', (0.92, 0.89, 0.78), roughness=0.76)
        stripe = material('Teal stripe', (0.025, 0.31, 0.27))
        spoon = link('MicroSpoon')
        bowl = [(0.0001, 0.0), (0.029, 0.001), (0.054, 0.006), (0.081, 0.016),
                (0.101, 0.033), (0.107, 0.041), (0.107, 0.045), (0.103, 0.046),
                (0.096, 0.038), (0.078, 0.022), (0.052, 0.013), (0.027, 0.008), (0.0001, 0.007)]
        surface('Dished bowl', spoon, [ring(r, h, 0.62) for r, h in bowl], steel)
        grip = [(0.075, 0.017, 0.019), (0.094, 0.023, 0.033), (0.116, 0.016, 0.047),
                (0.165, 0.015, 0.064), (0.24, 0.017, 0.078), (0.598, 0.022, 0.121),
                (0.716, 0.031, 0.135), (0.738, 0.028, 0.137), (0.756, 0.018, 0.139), (0.763, 0.001, 0.14)]
        surface('Rounded grip', spoon, [[(x, w * cos(i * pi / 10), h + 0.010 * sin(i * pi / 10))
                for i in range(20)] for x, w, h in grip], steel)
        jar = link('DoseJar')
        profile = [(0.001, 0), (0.164, 0), (0.187, 0.01), (0.195, 0.023), (0.195, 0.28),
                   (0.191, 0.30), (0.167, 0.327), (0.162, 0.34), (0.162, 0.368),
                   (0.174, 0.37), (0.175, 0.386), (0.165, 0.394), (0.152, 0.394),
                   (0.146, 0.388), (0.146, 0.342), (0.15, 0.32), (0.18, 0.282),
                   (0.18, 0.036), (0.163, 0.026), (0.001, 0.026)]
        surface('Wide mouth glass', jar, [ring(r, h) for r, h in profile], amber)
        for name, low, high, mat in [('Label', 0.102, 0.238, label), ('Band', 0.225, 0.253, stripe)]:
            surface(name, jar, [[(0.197 * sin(i / 16), -0.197 * cos(i / 16), z)
                    for i in range(-17, 18)] for z in (low, high)], mat, False)
        bpy.context.view_layer.update()
        result = bpy.ops.export_scene.gltf(filepath=str(destination), collection=collection.name,
                                          export_yup=True, export_animations=False, export_cameras=False)
        print(result, destination, destination.stat().st_size)
    finally:
        for obj in list(collection.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(collection)
        for mesh in meshes:
            bpy.data.meshes.remove(mesh)
        for mat in materials:
            bpy.data.materials.remove(mat)


if __name__ == '__main__':
    export_tools(Path(sys.argv[sys.argv.index('--') + 1]).resolve())
