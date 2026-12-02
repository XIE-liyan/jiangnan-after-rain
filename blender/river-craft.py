"""Build roof, stone and fin-deforming fish geometry for the interactive river street."""
import math
from pathlib import Path
import random
import bpy

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)

def three_to_blender(point):
    x, y, z = point
    return (x, -z, y)

def mesh(name, vertices, faces, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([three_to_blender(v) for v in vertices], [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    for face in data.polygons:
        face.use_smooth = smooth
    return obj

def tile(name, lip, chip):
    vertices = []
    faces = []
    rings, sides = 4, 9
    for row in range(rings):
        f = row / (rings - 1)
        for i in range(sides):
            a = -math.pi / 2 + math.pi * i / (sides - 1)
            x = math.sin(a) * (.46 + .046 * f)
            z = f - .5 + chip * math.exp(-((i - 2) / 1.25) ** 2) * f * f
            y = math.cos(a) * (.91 + .04 * f) + .06 * f * f + lip * f ** 5
            vertices.append((x, y, z))
            if row and i:
                k = row * sides + i
                faces.append((k - sides - 1, k - 1, k, k - sides))
    piece = mesh(name, vertices, faces, True)
    shell = piece.modifiers.new("Kiln-fired thickness", "SOLIDIFY")
    shell.thickness = .092

tile("KilnTile", 0, 0)
tile("EaveTile", .126, 0)
tile("MendedTile", .033, -.14)

def slab(name, seed):
    randomizer = random.Random(seed)
    footprint = [(-.50,-.447),(-.454,-.50),(.445,-.50),(.50,-.449),(.50,.448),(.443,.50),(-.454,.50),(-.50,.442)]
    sides = [(x + randomizer.uniform(-.02,.02), z + randomizer.uniform(-.018,.018)) for x,z in footprint]
    vertices = []
    for y, inset in [(-.50, .98), (.22, 1), (.47, .935)]:
        for x,z in sides:
            vertices.append((x * inset, y + randomizer.uniform(-.09,.09), z * inset))
    vertices.append((0,.43-randomizer.uniform(.03,.19),0))
    faces = [tuple(range(8))]
    for row in range(2):
        for i in range(8):
            next_i = (i+1)%8
            faces.append((row*8+i,row*8+next_i,(row+1)*8+next_i,(row+1)*8+i))
    for i in range(8):
        faces.append((16+(i+1)%8,16+i,24))
    mesh(name,vertices,faces)

for n in range(3):
    slab("OldPaving" + str(n), 17 + n)

def material(name, color, roughness, metallic=0):
    item = bpy.data.materials.new(name)
    item.use_nodes = True
    shader = item.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color,1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return item

belly = material("Fish silver belly",(.30,.34,.27),.48,.11)
flank = material("Fish mottled flank",(.31,.29,.17),.47,.12)
back = material("Fish olive back",(.121,.156,.11),.57,.04)
fin = material("Fish fin",(.24,.147,.083),.64)
eye = material("Fish eye",(.022,.021,.010),.18)
iris = material("Fish iris",(.35,.25,.096),.44,.19)
vertices = []
faces = []
index_material = []
sides = 18
profile = [
    (-.250,.014,.020,-.003),(-.202,.021,.027,0),(-.147,.030,.038,.002),
    (-.082,.044,.050,.003),(-.011,.053,.057,.004),(.059,.052,.050,.001),
    (.117,.041,.041,-.003),(.164,.029,.027,-.006),(.196,.016,.015,-.007),(.200,.005,.005,-.008),
]
for row,(z,w,h,midline) in enumerate(profile):
    for j in range(sides):
        a=j*math.tau/sides
        vertices.append((math.cos(a)*w,midline+math.sin(a)*h,z))
        if row:
            previous=(j+1)%sides
            faces.append(((row-1)*sides+j,(row-1)*sides+previous,row*sides+previous,row*sides+j))
            sy=math.sin(a+math.pi/sides)
            index_material.append(2 if sy>.69 else 0 if sy<-.44 else 1)
faces.append(tuple(range(sides-1,-1,-1)))
index_material.append(1)
faces.append(tuple(range((len(profile)-1)*sides,len(profile)*sides)))
index_material.append(1)

def add_fin(points):
    start=len(vertices)
    vertices.extend(points)
    for i in range(1,len(points)-1):
        faces.append((start,start+i,start+i+1))
        index_material.append(3)

add_fin([(0,.000,-.225),(0,.063,-.337),(0,.034,-.353),(0,-.003,-.302),(0,-.049,-.353),(0,-.058,-.331)])
add_fin([(0,.049,.070),(0,.095,.012),(0,.070,-.064),(0,.043,-.124)])
add_fin([(0,-.029,-.071),(0,-.059,-.108),(0,-.039,-.177)])
for sign in (-1,1):
    add_fin([(.036*sign,-.026,.108),(.084*sign,-.048,.016),(.067*sign,-.043,-.022),(.045*sign,-.025,.005)])
fish=mesh("CanalFish",vertices,faces,True)
for mat in (belly,flank,back,fin,eye,iris):
    fish.data.materials.append(mat)
for p,index in zip(fish.data.polygons,index_material): p.material_index=index
fish.shape_key_add(name="Rest")
for sign,key in [(-1,"TailLeft"),(1,"TailRight")]:
    pose=fish.shape_key_add(name=key)
    for i,(x,y,z) in enumerate(vertices):
        bend=max(0,(.054-z)/.409)
        pose.data[i].co=three_to_blender((x+sign*.115*bend*bend,y,z+.033*bend*bend))
for sign in (-1,1):
    for layer,(mat,radius,x) in enumerate([(iris,.012,.035),(eye,.0063,.045)]):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=8,
            radius=radius,location=three_to_blender((sign*x,.012,.130)))
        ocular=bpy.context.object
        ocular.name="Fish iris" if layer==0 else "Fish pupil"
        ocular.data.materials.append(mat)
        ocular.parent=fish

bpy.ops.export_scene.gltf(filepath=str(root / "public" / "models" / "river-craft.glb"),
    export_format="GLB",export_yup=True,export_apply=True,export_morph=True)
for i,name in enumerate(("KilnTile","EaveTile","MendedTile","OldPaving0","OldPaving1","OldPaving2")):
    bpy.data.objects[name].location = (float(i%3)*1.23,-float(i//3)*1.5,0)
fish.location = (.53,-3.1,.38)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root / "blender" / "河街-瓦石与游鱼.blend"))
