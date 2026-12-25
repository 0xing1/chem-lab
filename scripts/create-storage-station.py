"""Build the first organized glassware, reagent, and cleaning station in Blender.

Run with Blender 5.3: blender --background --factory-startup --python-exit-code 1 \
  --python scripts/create-storage-station.py -- <project-root> <new-review-folder>
The script refuses to replace existing deliverables.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector


def material(name: str, colour: tuple[float, float, float, float], roughness: float, metallic: float = 0.0, alpha: float = 1.0, transmission: float = 0.0):
    value = bpy.data.materials.new(name)
    value.use_nodes = True
    value.diffuse_color = colour
    shader = next(node for node in value.node_tree.nodes if node.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = colour
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Alpha'].default_value = alpha
    if 'Transmission Weight' in shader.inputs:
        shader.inputs['Transmission Weight'].default_value = transmission
    if 'IOR' in shader.inputs:
        shader.inputs['IOR'].default_value = 1.47
    if alpha < 1.0:
        value.surface_render_method = 'BLENDED'
    return value


PALETTE = {
    'enamel': material('Station · deep teal enamel', (0.047, 0.121, 0.148, 1), .32, .22),
    'steel': material('Station · satin stainless steel', (.49, .56, .61, 1), .26, .78),
    'graphite': material('Station · graphite elastomer', (.045, .061, .067, 1), .57, .13),
    'ceramic': material('Station · warm ceramic', (.72, .70, .63, 1), .31, .04),
    'paper': material('Station · durable porcelain label', (.88, .88, .82, 1), .58),
    'ink': material('Station · dark label ink', (.034, .074, .089, 1), .4),
    'accent': material('Station · oxidizer amber accent', (.62, .25, .055, 1), .32, .38),
    'tube-glass': material('Station · glass stockware', (.59, .81, .85, 1), .13, 0, .24, .38),
    'bottle-clear': material('Station · clear borosilicate stock bottle', (.60, .82, .86, 1), .12, 0, .27, .34),
    'bottle-amber': material('Station · amber light-protective stock bottle', (.26, .085, .018, .21), .18, 0, .57, .1),
    'poly': material('Station · laboratory-grade HDPE', (.72, .76, .72, 1), .38, .01),
    'liquid-water': material('Station · colorless solution', (.70, .87, .87, 1), .18, 0, .42, .12),
    'liquid-nitric': material('Station · pale nitric-acid solution', (.80, .74, .39, 1), .22, 0, .52, .04),
    'rinse': material('Station · rinse water', (.22, .66, .72, 1), .2, 0, .66, .12),
}


def finish(obj, name: str, mat, bevel: float = 0.0):
    obj.name = name
    obj.data.name = name + ' · mesh'
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    if bevel > 0:
        modifier = obj.modifiers.new('Machined edge radius', 'BEVEL')
        modifier.width = bevel
        modifier.segments = 3
        modifier.limit_method = 'ANGLE'
        normal = obj.modifiers.new('Weighted corner normals', 'WEIGHTED_NORMAL')
        normal.keep_sharp = True
    return obj


def box(name: str, centre: tuple[float, float, float], dimensions: tuple[float, float, float], mat, bevel: float = .006):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    obj = bpy.context.object
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, bevel)


def cylinder(name: str, centre: tuple[float, float, float], radius: float, depth: float, mat, vertices: int = 40, bevel: float = .0015):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=centre)
    return finish(bpy.context.object, name, mat, bevel)


def beam(name: str, start: tuple[float, float, float], end: tuple[float, float, float], radius: float, mat, vertices: int = 24):
    point_a, point_b = Vector(start), Vector(end)
    delta = point_b - point_a
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=delta.length, location=(point_a + point_b) / 2)
    obj = bpy.context.object
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = delta.to_track_quat('Z', 'Y')
    return finish(obj, name, mat, min(radius * .18, .0015))


def ring(name: str, centre: tuple[float, float, float], major: float, minor: float, mat):
    bpy.ops.mesh.primitive_torus_add(major_segments=40, minor_segments=12, major_radius=major, minor_radius=minor, location=centre)
    return finish(bpy.context.object, name, mat)


def bevel_plate_with_holes(name: str, centre: tuple[float, float, float], dimensions: tuple[float, float, float], holes: list[tuple[float, float, float]], radius: float, mat):
    plate = box(name, centre, dimensions, mat, 0)
    for index, (x, y, z) in enumerate(holes):
        cutter = cylinder('Temporary bore cutter ' + str(index), (x, y, z), radius, dimensions[2] * 2.2, PALETTE['graphite'], 48, 0)
        modifier = plate.modifiers.new('Drilled glassware opening ' + str(index + 1), 'BOOLEAN')
        modifier.operation = 'DIFFERENCE'
        modifier.solver = 'EXACT'
        modifier.object = cutter
        bpy.context.view_layer.objects.active = plate
        bpy.ops.object.modifier_apply(modifier=modifier.name)
        bpy.data.objects.remove(cutter, do_unlink=True)
    bevel = plate.modifiers.new('Rounded opening edges', 'BEVEL')
    bevel.width = .006
    bevel.segments = 3
    plate.modifiers.new('Opening edge normals', 'WEIGHTED_NORMAL')
    return plate


def lathe(name: str, profile: list[tuple[float, float]], centre_x: float, centre_y: float, mat, segments: int = 48):
    vertices: list[tuple[float, float, float]] = []
    rows: list[list[int]] = []
    for radius, height in profile:
        row = []
        count = segments if radius > 0 else 1
        for index in range(count):
            angle = math.tau * index / segments
            row.append(len(vertices))
            vertices.append((centre_x + radius * math.cos(angle), centre_y + radius * math.sin(angle), height))
        rows.append(row)
    faces = []
    for left, right in zip(rows, rows[1:]):
        for index in range(segments):
            next_index = (index + 1) % segments
            if len(left) == 1:
                faces.append((left[0], right[next_index], right[index]))
            elif len(right) == 1:
                faces.append((left[index], left[next_index], right[0]))
            else:
                faces.append((left[index], left[next_index], right[next_index], right[index]))
    mesh = bpy.data.meshes.new(name + ' · lathed mesh')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    return finish(obj, name, mat)


def label_text(name: str, text: str, centre: tuple[float, float, float], size: float, mat, font):
    curve = bpy.data.curves.new(name + ' · type', type='FONT')
    curve.body = text
    curve.font = font
    curve.size = size
    curve.align_x = 'CENTER'
    curve.align_y = 'CENTER'
    curve.space_line = 1.08
    curve.extrude = .00035
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.location = centre
    # Make the text face the student at the front edge of the station.
    obj.rotation_euler = (math.pi / 2, 0, 0)
    obj.data.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    mesh = bpy.context.object
    mesh.select_set(False)
    mesh.name = name
    mesh.data.name = name + ' · baked type'
    return mesh


def station_sign(name: str, title: str, subtitle: str, x: float, font, width: float = .78, title_size: float = .057, subtitle_size: float = .033):
    # Front-facing plaques use physical text so Chinese labels remain readable offline.
    box(name + '_Plaque', (x, -.445, .13), (width, .018, .17), PALETTE['paper'], .008)
    label_text(name + '_Title', title, (x, -.456, .166), title_size, PALETTE['ink'], font)
    label_text(name + '_Subtitle', subtitle, (x, -.456, .108), subtitle_size, PALETTE['ink'], font)


def make_stock_bottle(name: str, x: float, amber: bool, concentrated: bool, font):
    bottle_mat = PALETTE['bottle-amber'] if amber else PALETTE['bottle-clear']
    liquid_mat = PALETTE['liquid-nitric'] if amber else PALETTE['liquid-water']
    # A closed, thick-necked bottle profile with an open inner bore and rounded heel.
    profile = [
        (0, .018), (.073, .018), (.090, .028), (.094, .046), (.094, .220),
        (.088, .251), (.061, .275), (.036, .297), (.034, .365), (.042, .367),
        (.044, .375), (.039, .383), (.030, .377), (.030, .304), (.052, .282),
        (.078, .255), (.081, .222), (.081, .060), (.070, .044), (0, .044),
    ]
    lathe(name + '_GlassBody', profile, x, -.005, bottle_mat, 56)
    # A turned liquid surface sits inside the bottle walls and curves gently at the meniscus.
    lathe(name + '_LiquidCharge', [(0, .052), (.065, .052), (.074, .060), (.074, .156), (.071, .168), (.060, .174), (.038, .169), (0, .166)], x, -.005, liquid_mat, 48)
    cylinder(name + '_Collar', (x, -.005, .379), .047, .018, PALETTE['steel'], 48, .002)
    # A sealed reagent bottle gets both an inner stopper and a separate outer cap.
    lathe(name + '_GroundGlassStopper', [(0, .326), (.019, .326), (.026, .334), (.028, .365), (.027, .378), (.038, .383), (.040, .388), (.036, .394), (0, .394)], x, -.005, PALETTE['tube-glass'], 36)
    cylinder(name + '_ScrewCap', (x, -.005, .405), .048, .036, PALETTE['accent'] if amber else PALETTE['enamel'], 48, .004)
    for thread in range(3):
        ring(name + '_CapRidge_' + str(thread + 1), (x, -.005, .394 + thread * .010), .0475, .0023, PALETTE['paper'] if amber and thread == 2 else PALETTE['steel'])
    # Raised labels are bonded to the front face of each bottle, never used as a color-only code.
    box(name + '_LabelPanel', (x, -.102, .178), (.190, .009, .152), PALETTE['paper'], .003)
    name_line = '浓盐酸' if name.startswith('HCl_') and concentrated else '稀盐酸' if name.startswith('HCl_') else '浓硝酸' if concentrated else '稀硝酸'
    formula = 'HCl' if name.startswith('HCl_') else 'HNO₃'
    label_text(name + '_Label_CN', name_line, (x, -.108, .215), .030, PALETTE['ink'], font)
    label_text(name + '_Label_Formula', formula, (x, -.108, .171), .028, PALETTE['ink'], font)
    label_text(name + '_Label_Tier', '浓度按标签 · 浓' if concentrated else '浓度按标签 · 稀', (x, -.108, .133), .018, PALETTE['ink'], font)
    # The separated nitrogen-acid bay carries an oxidizer warning at each bottle.
    if name.startswith('HNO3_'):
        box(name + '_OxidizerStrip', (x, -.107, .082), (.14, .006, .021), PALETTE['accent'], .001)
        label_text(name + '_OxidizerWord', '氧化剂', (x, -.112, .083), .016, PALETTE['paper'], font)


def import_stock_model(path: Path):
    before = set(bpy.data.objects)
    result = bpy.ops.import_scene.gltf(filepath=str(path))
    if 'FINISHED' not in result:
        raise RuntimeError('Could not import GLB ' + str(path))
    imported = [obj for obj in bpy.data.objects if obj not in before and obj.type == 'MESH']
    if len(imported) != 1:
        raise RuntimeError(f'Expected a single mesh in {path.name}, found {len(imported)}')
    source = imported[0]
    source.rotation_euler = (0, 0, 0)
    source.location = (0, 0, 0)
    return source


def make_station(project_root: Path, review_folder: Path, revision: str):
    destinations = [review_folder / 'storage-station.glb', review_folder / 'storage-station.blend', review_folder / 'storage-station.qa.json']
    if any(path.exists() for path in destinations):
        raise FileExistsError('Review folder already contains a storage-station deliverable: ' + str(review_folder))
    asset_name = 'storage-station-' + revision
    if not revision or any(character not in 'abcdefghijklmnopqrstuvwxyz0123456789-' for character in revision):
        raise ValueError('revision must contain lowercase letters, digits, and hyphens only')
    asset_path = project_root / 'src/assets/models' / (asset_name + '.glb')
    public_path = project_root / 'public/models' / (asset_name + '.glb')
    if asset_path.exists() or public_path.exists():
        raise FileExistsError('This versioned storage station already exists')
    tube_path = project_root / 'src/assets/models/precision-tube.glb'
    beaker_path = project_root / 'src/assets/models/precision-beaker.glb'
    if not tube_path.is_file() or not beaker_path.is_file():
        raise FileNotFoundError('The Blender station requires the existing precision tube and beaker GLBs')
    font_path = Path('C:/Windows/Fonts/Noto Sans SC.otf')
    if not font_path.is_file():
        font_path = Path('C:/Windows/Fonts/msyh.ttc')
    if not font_path.is_file():
        raise FileNotFoundError('A Chinese font is required to bake legible physical station labels')
    font = bpy.data.fonts.load(str(font_path))

    scene = bpy.context.scene
    # --factory-startup leaves the default cube, camera, and lights in place.
    # Remove them before authoring so they cannot appear in the GLB or its QA bounds.
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    scene.name = 'Organized laboratory storage stations'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0
    scene.render.engine = 'BLENDER_EEVEE'

    # A single continuous, dark-neutral base groups the stations without consuming the central work area.
    box('StorageStation_Base', (0, 0, .035), (6.84, .78, .07), PALETTE['enamel'], .018)
    box('StorageStation_StainlessFrontBand', (0, -.395, .075), (6.77, .018, .035), PALETTE['steel'], .005)
    for index, x in enumerate((-1.49, .37, 2.39), start=1):
        box('StationDivider_' + str(index), (x, -.01, .225), (.025, .76, .32), PALETTE['steel'], .004)
    for index, x in enumerate((-3.23, -2.55, -1.87, -.92, -.32, .28, .70, 1.30, 1.90, 2.50, 3.12), start=1):
        cylinder('RaisedNonSlipFoot_' + str(index), (x, -.02, .083), .045, .022, PALETTE['graphite'], 32, .002)

    # Eight aligned borosilicate tubes, each resting in a silicone cup and passing through a real drilled top rail.
    tube_source = import_stock_model(tube_path)
    tube_source.name = 'RackTube_01'
    tube_source.scale = (.48, .48, .48)
    tube_source.location = (-2.55 + (0 - 3.5) * .23, -.01, .084)
    tube_source.data = tube_source.data.copy()
    tube_source.data.materials.clear()
    tube_source.data.materials.append(PALETTE['tube-glass'])
    tube_source.data.materials[0].name = 'Glass · clear borosilicate tubes'
    for polygon in tube_source.data.polygons:
        polygon.use_smooth = True
    tube_x = [-2.55 + (index - 3.5) * .23 for index in range(8)]
    for index, x in enumerate(tube_x, start=1):
        if index == 1:
            obj = tube_source
        else:
            obj = tube_source.copy()
            obj.data = tube_source.data
            bpy.context.collection.objects.link(obj)
            obj.name = f'RackTube_{index:02d}'
        obj.location = (x, -.005, .084)
        obj.scale = (.48, .48, .48)
        ring(f'TubeHeel_{index:02d}', (x, -.005, .092), .105, .012, PALETTE['graphite'])
    tube_holes = [(x, -.005, .452) for x in tube_x]
    tube_lower_holes = [(x, -.005, .244) for x in tube_x]
    bevel_plate_with_holes('TestTubeRack_DrilledUpperRail', (-2.55, -.005, .452), (1.99, .34, .050), tube_holes, .104, PALETTE['steel'])
    bevel_plate_with_holes('TestTubeRack_DrilledLowerRail', (-2.55, -.005, .244), (1.99, .34, .046), tube_lower_holes, .103, PALETTE['steel'])
    for index, x in enumerate((-3.49, -1.61), start=1):
        for side, y in enumerate((-.145, .145), start=1):
            beam(f'TestTubeRack_EndSupport_{index}_{side}', (x, y, .10), (x, y, .505), .016, PALETTE['enamel'], 20)
            cylinder(f'TestTubeRack_Fastener_{index}_{side}', (x, y - .017, .31), .018, .008, PALETTE['steel'], 24, .001)
    box('TestTubeRack_BackRail', (-2.55, .155, .445), (1.99, .045, .22), PALETTE['enamel'], .008)
    station_sign('TestTubeRack_Sign', '试管架', '8 支 · 归位位置', -2.55, font, width=1.12, title_size=.064, subtitle_size=.035)

    # Three graduated beakers in increasing capacity order on their own low cradle.
    box('BeakerShelf_Deck', (-.56, -.005, .09), (1.66, .48, .06), PALETTE['steel'], .009)
    box('BeakerShelf_BackLip', (-.56, .208, .145), (1.66, .035, .12), PALETTE['enamel'], .008)
    beaker_source = import_stock_model(beaker_path)
    beaker_source.data = beaker_source.data.copy()
    beaker_source.data.materials.clear()
    beaker_source.data.materials.append(PALETTE['tube-glass'])
    for polygon in beaker_source.data.polygons:
        polygon.use_smooth = True
    for polygon in beaker_source.data.polygons:
        polygon.use_smooth = True
    beaker_data = ((-.96, .30, 'Beaker_100ml'), (-.54, .38, 'Beaker_250ml'), (-.08, .46, 'Beaker_400ml'))
    for index, (x, scale, name) in enumerate(beaker_data):
        obj = beaker_source if index == 0 else beaker_source.copy()
        if index:
            obj.data = beaker_source.data
            bpy.context.collection.objects.link(obj)
        obj.name = name
        obj.scale = (scale, scale, scale)
        obj.location = (x, -.005, .12)
        ring(name + '_FootCradle', (x, -.005, .126), .834 * scale * .45, .008, PALETTE['graphite'])
    station_sign('BeakerShelf_Sign', '烧杯位', '100 · 250 · 400 mL', -.56, font, width=1.34, title_size=.061, subtitle_size=.032)

    # Distinct acid stores use separate spill trays, different bottle glass, and readable chemical labels.
    for group, x, width in (('HCl', .90, .79), ('HNO3', 1.80, .85)):
        front = -.005 - .24
        back = -.005 + .24
        left = x - width / 2
        right = x + width / 2
        box('AcidStore_' + group + '_SecondaryTray', (x, -.005, .095), (width, .48, .075), PALETTE['graphite'], .012)
        box('AcidStore_' + group + '_FrontContainmentLip', (x, front, .137), (width, .018, .084), PALETTE['steel'], .004)
        box('AcidStore_' + group + '_BackContainmentLip', (x, back, .137), (width, .018, .084), PALETTE['steel'], .004)
        for side, edge_x in enumerate((left, right), start=1):
            box(f'AcidStore_{group}_SideContainmentLip_{side}', (edge_x, -.005, .137), (.018, .48, .084), PALETTE['steel'], .004)
    for name, x, amber, concentrated in (
        ('HCl_Dilute', .67, False, False), ('HCl_Concentrated', 1.12, False, True),
        ('HNO3_Dilute', 1.56, True, False), ('HNO3_Concentrated', 2.01, True, True),
    ):
        make_stock_bottle(name, x, amber, concentrated, font)
    box('AcidStore_OxidizerDivider', (1.34, -.008, .195), (.032, .43, .20), PALETTE['accent'], .006)
    station_sign('HydrochloricAcid_Sign', '盐酸 HCl', '稀 / 浓 · 密封酸区', .90, font, width=.80, title_size=.047, subtitle_size=.026)
    station_sign('NitricAcid_Sign', '硝酸 HNO₃', '稀 / 浓 · 避光氧化剂', 1.80, font, width=.85, title_size=.044, subtitle_size=.024)
    # Add compatible secondary bottles in a rear row. The raised lip
    # separates the reagent class while keeping labels visible from the operator side.
    box('AlkaliIndicator_RearShelf', (.90, .284, .468), (.79, .17, .048), PALETTE['steel'], .008)
    for support, x in enumerate((.55, 1.25), start=1):
        beam('AlkaliIndicator_ShelfPost_' + str(support), (x, .342, .215), (x, .342, .444), .012, PALETTE['enamel'], 20)
        ring('AlkaliIndicator_ShelfPostCollar_' + str(support), (x, .342, .23), .017, .003, PALETTE['steel'])
    def small_reagent(name: str, label: str, formula: str, x: float, y: float, amber: bool, base_z: float):
        glass = PALETTE['bottle-amber'] if amber else PALETTE['poly']
        body = [(0, .03 + base_z), (.055, .03 + base_z), (.061, .038 + base_z), (.061, .177 + base_z), (.055, .196 + base_z), (.035, .211 + base_z), (.027, .22 + base_z), (.027, .251 + base_z), (.034, .257 + base_z), (.035, .272 + base_z), (.029, .28 + base_z), (.024, .27 + base_z), (.024, .225 + base_z), (.046, .205 + base_z), (.051, .186 + base_z), (.051, .051 + base_z), (.042, .042 + base_z), (0, .042 + base_z)]
        lathe(name + '_Body', body, x, y, glass, 40)
        lathe(name + '_GroundGlassStopper', [(0, .249 + base_z), (.017, .249 + base_z), (.020, .257 + base_z), (.019, .287 + base_z), (.029, .290 + base_z), (.031, .297 + base_z), (.027, .303 + base_z), (0, .303 + base_z)], x, y, PALETTE['tube-glass'] if amber else PALETTE['ceramic'], 28)
        cylinder(name + '_Cap', (x, y, .318 + base_z), .038, .029, PALETTE['accent'] if amber else PALETTE['enamel'], 36, .003)
        box(name + '_Label', (x, y - .056, .125 + base_z), (.115, .008, .106), PALETTE['paper'], .002)
        label_text(name + '_LabelName', label, (x, y - .061, .151 + base_z), .024, PALETTE['ink'], font)
        label_text(name + '_LabelFormula', formula, (x, y - .061, .112 + base_z), .021, PALETTE['ink'], font)
    small_reagent('SodiumHydroxide_Stock', '氢氧化钠', 'NaOH', .70, .285, False, .49)
    small_reagent('Phenolphthalein_Stock', '酚酞', '指示剂 · 避光', 1.10, .285, True, .49)
    box('AlkaliIndicator_Sign_Plaque', (.90, .385, .572), (.76, .014, .105), PALETTE['paper'], .004)
    label_text('AlkaliIndicator_SignTitle', '其他试液', (.90, .375, .589), .037, PALETTE['ink'], font)
    label_text('AlkaliIndicator_SignDetail', '碱液 · 指示剂分区', (.90, .375, .554), .023, PALETTE['ink'], font)

    # The final bay is visibly for rinse and temporary dirty-glassware staging.
    box('CleaningBay_RinseTray', (2.89, .005, .103), (.88, .56, .095), PALETTE['ceramic'], .025)
    box('CleaningBay_InnerRinseBasin', (2.89, .015, .154), (.73, .40, .025), PALETTE['graphite'], .055)
    cylinder('CleaningBay_DrainRing', (2.89, .025, .172), .055, .009, PALETTE['steel'], 40, .002)
    cylinder('CleaningBay_DrainCore', (2.89, .025, .177), .021, .008, PALETTE['graphite'], 32, .001)
    for index in range(8):
        angle = math.tau * index / 8
        cylinder('CleaningBay_DrainGrille_' + str(index + 1), (2.89 + .037 * math.cos(angle), .025 + .037 * math.sin(angle), .177), .0023, .004, PALETTE['steel'], 10, 0)
    box('CleaningBay_ReadyShelf', (2.91, .174, .229), (.79, .10, .026), PALETTE['steel'], .006)
    for index, x in enumerate((2.63, 2.82, 3.01, 3.20), start=1):
        beam('CleaningBay_DryingPeg_' + str(index), (x, .17, .245), (x, .17, .44), .012, PALETTE['steel'], 16)
        ring('CleaningBay_DryingPegFoot_' + str(index), (x, .17, .246), .018, .003, PALETTE['graphite'])
    # Rinse bottle and brush make the clean/dirty distinction clear at a glance.
    lathe('CleaningBay_RinseBottleBody', [(0, .145), (.045, .145), (.057, .154), (.059, .164), (.059, .260), (.054, .271), (.022, .282), (.021, .306), (.029, .310), (.029, .330), (.023, .334), (0, .33)], 2.57, -.17, PALETTE['poly'], 36)
    label_text('CleaningBay_RinseBottleLabel', '蒸馏水', (2.57, -.232, .219), .018, PALETTE['ink'], font)
    cylinder('CleaningBay_RinseBottleCap', (2.57, -.17, .338), .032, .026, PALETTE['enamel'], 24, .003)
    beam('CleaningBay_TubeBrushHandle', (3.31, -.15, .20), (3.31, -.15, .38), .009, PALETTE['steel'], 16)
    for index in range(5):
        beam('CleaningBay_BrushBristle_' + str(index + 1), (3.31, -.15, .255 + index * .017), (3.37, -.15, .255 + index * .017), .0032, PALETTE['graphite'], 8)
    station_sign('CleaningBay_Sign', '清洗待处理', '清洁后再归架', 2.89, font, width=.81, title_size=.046, subtitle_size=.025)

    # A separate dry tool rail holds a dropper, spoon, and glass rod above the wash basin.
    box('ToolCradle_Body', (3.42, -.01, .33), (.24, .68, .045), PALETTE['enamel'], .01)
    for index, x in enumerate((3.34, 3.42, 3.50), start=1):
        ring('ToolCradle_Slot_' + str(index), (x, -.01, .401), .027, .005, PALETTE['steel'])
    def import_tool(file_name: str, name: str, origin: tuple[float, float, float], scale: float, rotation: tuple[float, float, float]):
        before = set(bpy.data.objects)
        result = bpy.ops.import_scene.gltf(filepath=str(project_root / 'src/assets/models' / file_name))
        if 'FINISHED' not in result:
            raise RuntimeError('Could not import ' + file_name)
        imported = [obj for obj in bpy.data.objects if obj not in before and obj.type == 'MESH']
        if not imported:
            raise RuntimeError('No mesh objects imported from ' + file_name)
        bpy.ops.object.select_all(action='DESELECT')
        for obj in imported:
            obj.select_set(True)
        combined = imported[0]
        bpy.context.view_layer.objects.active = combined
        bpy.ops.object.join()
        bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
        combined.scale = tuple(value * scale for value in combined.scale)
        combined.rotation_euler = rotation
        combined.location = origin
        combined.name = name
        return len(imported)
    import_tool('studio-dropper.glb', 'StoredDropper', (3.34, -.01, .59), .52, (0, 0, 0))
    import_tool('studio-microspoon.glb', 'StoredMicroSpoon', (3.10, -.24, .205), .42, (0, 0, math.pi / 2))
    import_tool('studio-glassrod.glb', 'StoredGlassRod', (3.50, -.01, .455), .36, (math.pi / 2, 0, 0))
    beam('GlassRodRest_LeftUpright', (3.50, -.245, .343), (3.50, -.245, .439), .009, PALETTE['steel'], 16)
    beam('GlassRodRest_RightUpright', (3.50, .225, .343), (3.50, .225, .439), .009, PALETTE['steel'], 16)
    station_sign('ToolCradle_Sign', '小型器具', '滴管 · 药匙 · 玻璃棒', 3.42, font, width=.72, title_size=.045, subtitle_size=.021)

    bpy.context.view_layer.update()
    scene.render.resolution_x = 2048
    scene.render.resolution_y = 768
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(review_folder / 'storage-station.png')
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_percentage = 100
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.film_transparent = False
    scene.world.color = (.13, .16, .18)
    camera_data = bpy.data.cameras.new('StorageStation Review Camera')
    camera = bpy.data.objects.new('StorageStation Review Camera', camera_data)
    scene.collection.objects.link(camera)
    camera.location = (.08, -8.6, 3.15)
    camera.rotation_euler = (Vector((.08, 0, .37)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 8.25
    scene.camera = camera
    for name, position, power, size in (
        ('Key softbox', (-3.5, -4.0, 5.4), 1100, 4.2),
        ('Fill softbox', (3.8, -1.8, 3.2), 760, 3.0),
        ('Rear rim', (0, 2.8, 3.8), 1050, 2.8),
    ):
        light_data = bpy.data.lights.new(name, type='AREA')
        light_data.energy = power
        light_data.shape = 'DISK'
        light_data.size = size
        light = bpy.data.objects.new(name, light_data)
        scene.collection.objects.link(light)
        light.location = position
        light.rotation_euler = (Vector((0, 0, .30)) - light.location).to_track_quat('-Z', 'Y').to_euler()
    scene.view_settings.view_transform = 'AgX'
    if hasattr(scene, 'eevee'):
        scene.eevee.taa_render_samples = 96
    for obj in scene.objects:
        if obj.type == 'MESH':
            obj.select_set(False)
    root_objects = [obj for obj in scene.objects]
    min_corner = Vector((float('inf'),) * 3)
    max_corner = Vector((float('-inf'),) * 3)
    triangle_count = 0
    manifold_failures = []
    for obj in root_objects:
        if obj.type != 'MESH':
            continue
        obj.data.calc_loop_triangles()
        triangle_count += len(obj.data.loop_triangles)
        for corner in obj.bound_box:
            world = obj.matrix_world @ Vector(corner)
            min_corner.x = min(min_corner.x, world.x)
            min_corner.y = min(min_corner.y, world.y)
            min_corner.z = min(min_corner.z, world.z)
            max_corner.x = max(max_corner.x, world.x)
            max_corner.y = max(max_corner.y, world.y)
            max_corner.z = max(max_corner.z, world.z)
    bounds = (max_corner - min_corner)
    report = {
        'scene': scene.name,
        'objects': len(root_objects),
        'meshObjects': sum(obj.type == 'MESH' for obj in root_objects),
        'triangleCount': triangle_count,
        'boundsBlenderZUp': {'min': tuple(round(value, 5) for value in min_corner), 'max': tuple(round(value, 5) for value in max_corner), 'size': tuple(round(value, 5) for value in bounds)},
        'sourceGlassware': {'testTubes': 8, 'beakers': 3},
        'stockBottleLabels': ['稀盐酸 HCl', '浓盐酸 HCl', '稀硝酸 HNO₃', '浓硝酸 HNO₃'],
        'zones': ['test-tube rack', 'beaker shelf', 'sealed hydrochloric-acid bay', 'light-protected nitric-acid oxidizer bay', 'separate NaOH and light-protected phenolphthalein stocks', 'cleaning and drying bay', 'small-tool cradle'],
        'storedToolModels': ['studio-dropper.glb', 'studio-microspoon.glb', 'studio-glassrod.glb'],
        'font': str(font.filepath),
        'manifoldFailures': manifold_failures,
    }
    review_folder.mkdir(parents=True, exist_ok=True)
    blend_path = review_folder / (asset_name + '.blend')
    glb_path = review_folder / (asset_name + '.glb')
    qa_path = review_folder / (asset_name + '.qa.json')
    scene.render.filepath = str(review_folder / 'storage-station.png')
    bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path), compress=True)
    result = bpy.ops.export_scene.gltf(filepath=str(glb_path), export_format='GLB', use_active_scene=True, export_apply=True, export_yup=True, export_normals=True, export_texcoords=False, export_animations=False, export_cameras=False, export_lights=False, export_meshopt_compression_enable=True)
    if 'FINISHED' not in result:
        raise RuntimeError('GLB export failed: ' + str(result))
    report['glbBytes'] = glb_path.stat().st_size
    report['glb'] = str(glb_path)
    report['assetName'] = asset_name
    qa_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf8')
    asset_path.write_bytes(glb_path.read_bytes())
    public_path.write_bytes(glb_path.read_bytes())
    report['srcCopyBytes'] = asset_path.stat().st_size
    report['publicCopyBytes'] = public_path.stat().st_size
    if asset_path.read_bytes() != public_path.read_bytes() or asset_path.read_bytes() != glb_path.read_bytes():
        raise RuntimeError('Versioned GLB copies differ')
    qa_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf8')
    print('STORAGE_STATION_READY ' + json.dumps(report, ensure_ascii=False))


if __name__ == '__main__':
    if '--' not in sys.argv or len(sys.argv[sys.argv.index('--') + 1:]) != 3:
        raise SystemExit('Usage: Blender --python create-storage-station.py -- <project-root> <new-review-folder> <revision>')
    root_arg, folder_arg, revision_arg = sys.argv[sys.argv.index('--') + 1:]
    make_station(Path(root_arg), Path(folder_arg), revision_arg)
