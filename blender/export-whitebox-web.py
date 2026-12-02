"""Export the 环河街镇 whitebox for the web play test.
  Blender -b 江南水乡整体白模/江南水乡-环河街镇.blend --python export-whitebox-web.py
Writes, without touching the .blend:
  public/models/whitebox/town-white.glb   grey materials, Draco, collection instances realised,
                                          the MTree willow decimated to ~4 %
  public/models/whitebox/water-mask.json  0.5 m grid of navigable water in three.js axes
                                          (x, z = -blender y), plus landing spots
Water is where a ray cast down from 1.0 m (between water level 0 and the 1.82 m street)
first hits a water-material surface; banks, steps, piers and hulls block it. A cell is also
dry when something lies less than 2.3 m above the water (the street slabs run over the water
plane, and the low ends of bridge arches), so boats and the swimming koi stay in open canal.
MASK_ONLY=1 rewrites only water-mask.json.
"""
import base64
import json
import math
import os
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), 'public', 'models', 'whitebox')
os.makedirs(OUT, exist_ok=True)
CELL = .5
sc = bpy.context.scene

# Realise collection instances so the exporter and the ray casts see real geometry.
bpy.ops.object.select_all(action='DESELECT')
for o in list(sc.objects):
    if o.instance_type == 'COLLECTION' and o.instance_collection:
        o.hide_set(False)
        o.select_set(True)
if bpy.context.selected_objects:
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.duplicates_make_real(use_base_parent=True, use_hierarchy=True)
for o in list(sc.objects):
    if o.type in {'CAMERA', 'LIGHT'}:
        bpy.data.objects.remove(o, do_unlink=True)
# The MTree willow alone is 5.1 M triangles.
for o in sc.objects:
    if o.type == 'MESH' and len(o.data.polygons) > 1_000_000:
        m = o.modifiers.new('web', 'DECIMATE')
        m.ratio = .04
        print('DECIMATE', o.name, len(o.data.polygons))

bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
WATER = {o.name for o in sc.objects if o.type == 'MESH'
         and any(m and 'water' in m.name.lower() for m in o.data.materials)}
print('WATER', sorted(WATER))

xs, ys = [], []
for o in sc.objects:
    if o.type == 'MESH' and o.visible_get():
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            xs.append(w.x); ys.append(w.y)
x0, x1 = math.floor(min(xs)), math.ceil(max(xs))
y0, y1 = math.floor(min(ys)), math.ceil(max(ys))
nx, ny = int((x1 - x0) / CELL), int((y1 - y0) / CELL)
down = Vector((0, 0, -1))
# Grid rows follow three.js z (= -blender y), increasing; columns follow x.
z0 = -y1
bits = bytearray(nx * ny)
water = 0
for j in range(ny):
    by = y1 - (j + .5) * CELL
    for i in range(nx):
        bx = x0 + (i + .5) * CELL
        hit, loc, nrm, idx, obj, mat = sc.ray_cast(dg, Vector((bx, by, 1.0)), down, distance=3)
        if hit and obj.name in WATER:
            over, oloc, *_ = sc.ray_cast(dg, Vector((bx, by, .25)), Vector((0, 0, 1)), distance=2.05)
            if over:
                continue
            bits[j * nx + i] = 1
            water += 1
print('MASK', nx, ny, 'water cells', water)

# Landing steps down to the water, used for the spawn and the moored boat.
landings = []
for o in sc.objects:
    if o.type == 'MESH' and ('埠头' in o.name or '候渡' in o.name or '下水踏步' in o.name):
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        c = sum(bb, Vector()) / 8
        landings.append({'name': o.name, 'x': round(c.x, 2), 'z': round(-c.y, 2),
                         'top': round(max(v.z for v in bb), 2)})
print('LANDINGS', landings)

with open(os.path.join(OUT, 'water-mask.json'), 'w') as f:
    json.dump({'cell': CELL, 'x0': x0, 'z0': z0, 'nx': nx, 'ny': ny, 'waterY': 0.0,
               'street': 1.82, 'landings': landings,
               'bits': base64.b64encode(bytes(bits)).decode()}, f, ensure_ascii=False)

if os.environ.get('MASK_ONLY'):
    raise SystemExit(0)
bpy.ops.object.select_all(action='DESELECT')
for o in sc.objects:
    if o.type in {'MESH', 'EMPTY'} and o.visible_get():
        o.select_set(True)
glb = os.path.join(OUT, 'town-white.glb')
bpy.ops.export_scene.gltf(
    filepath=glb, export_format='GLB', use_selection=True, export_apply=True,
    export_yup=True, export_materials='EXPORT', export_image_format='NONE',
    export_animations=False, export_skins=False, export_morph=False,
    export_lights=False, export_cameras=False, export_extras=False,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
    export_draco_position_quantization=14, export_draco_normal_quantization=8,
    export_draco_texcoord_quantization=10,
)
print('GLB', glb, os.path.getsize(glb))
