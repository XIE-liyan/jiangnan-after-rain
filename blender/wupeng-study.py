"""Build the close-up Wupeng asset with Blender 4.5 and export its GLB.
Run with Blender Python or with bpy, numpy and Pillow in an isolated environment.
Geometry is authored in the viewer's coordinates and converted to Blender Z-up.
"""
from pathlib import Path
import math
import tempfile

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSET = ROOT / "public/models/wupeng-detail.glb"
SOURCE = ROOT / "blender/乌篷船-材质试点.blend"
SIZE = 512
TAU = math.tau
rng = np.random.default_rng(447)
bpy.ops.wm.read_factory_settings(use_empty=True)

def convert(xyz):
    x,y,z = xyz
    return (x, -z, y)

def make_group(name, parent=None):
    item = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(item)
    item.parent = parent
    return item

boat = make_group("Wupeng")
hull = make_group("PilotHull", boat)
roof = make_group("WovenCanopy", boat)
fittings = make_group("Fittings", boat)
passenger = make_group("PilotBoatman", boat)
oar = make_group("PilotOar", boat)
upper_arm = make_group("PilotUpperSleeve", boat)
forearm = make_group("PilotForeSleeve", boat)
hand = make_group("PilotHand", boat)
rope = make_group("PilotRope", boat)

axis=(np.arange(SIZE)+.5)/SIZE
U,V=np.meshgrid(axis,axis)
grain_source = np.asarray(Image.open(ROOT/"public/materials/wood.jpg").resize((SIZE,SIZE)), np.float32)/255
grain = grain_source[...,0].T
wood_height = grain_source[...,1].T
tile_noise = rng.normal(0,.105,(SIZE,SIZE))
weft_wave = np.cos(TAU*(U*91 + .12*np.sin(V*TAU*7)))
warp_wave = np.cos(TAU*(V*74 + .10*np.sin(U*TAU*6)))
phase = (np.floor(U*91)+np.floor(V*74)) % 2
weave = np.where(phase, .65*weft_wave+.35*warp_wave, .35*weft_wave+.65*warp_wave)
slub = np.sin(TAU*(56*V+.19*np.sin(U*TAU*9)))*.22
fabric = .55*warp_wave+.28*weft_wave+slub
stain = .53*np.sin(TAU*(U*3+V*2))+.31*np.cos(TAU*(U*7-V*5))+.16*np.cos(TAU*(U*17+V*13))

def save_map(path, array, srgb):
    image = np.clip(array,0,1)
    Image.fromarray((image*255+.5).astype(np.uint8)).save(path, quality=93, subsampling=0)
    tex = bpy.data.images.load(str(path),check_existing=True)
    tex.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    tex.pack()
    return tex

def shader(name, color, roughness, metal=0, emission=0):
    material=bpy.data.materials.new(name)
    material.use_nodes=True
    material.diffuse_color=(*color,1)
    node=material.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value=(*color,1)
    node.inputs["Roughness"].default_value=roughness
    node.inputs["Metallic"].default_value=metal
    if emission:
        node.inputs["Emission Color"].default_value=(1.0,.50,.18,1)
        node.inputs["Emission Strength"].default_value=emission
    return material

def mapped(name, tone, roughness, pattern, depth, metallic=0):
    material=shader(name, (.35,.25,.17), roughness, metallic)
    nodes=material.node_tree.nodes
    links=material.node_tree.links
    node=nodes.get("Principled BSDF")
    if pattern=="wood":
        signal=(grain-.5)*.63+.13*stain+tile_noise*.09
        height=wood_height*.65+grain*.22+.13*stain
    elif pattern=="weave":
        signal=.27*weave+.15*stain+tile_noise*.22
        height=.54+.27*weave+.065*stain
    elif pattern=="linen":
        signal=.18*fabric+.20*stain+tile_noise*.12
        height=.53+.24*fabric+.095*stain
    else:
        signal=.18*stain+tile_noise*.40
        height=.50+.15*stain+tile_noise*.25
    color=np.asarray(tone,np.float32)[None,None,:]*(1+signal[...,None])
    ddx=(np.roll(height,-1,1)-np.roll(height,1,1))*depth
    ddy=(np.roll(height,1,0)-np.roll(height,-1,0))*depth
    normals=np.stack([ddx,ddy,np.ones_like(ddx)],axis=-1)
    normals/=np.linalg.norm(normals,axis=-1,keepdims=True)
    rough=np.clip(roughness + stain*.053 - signal*.18, .16,.97)
    # Green is glTF roughness and blue is metallic.
    packed=np.stack([np.ones_like(rough),rough,np.full_like(rough,metallic)],axis=-1)
    for label, array, extension, srgb in [
        ("Color",color,"jpg",True),("Normal",normals*.5+.5,"png",False),("Roughness",packed,"jpg",False),
    ]:
        img=nodes.new("ShaderNodeTexImage")
        img.label=label
        img.location=(-630, 220-300*["Color","Normal","Roughness"].index(label))
        img.image=save_map(Path(tmp)/f"{name}-{label}.{extension}",array,srgb)
        if label=="Color":
            links.new(img.outputs["Color"],node.inputs["Base Color"])
        elif label=="Normal":
            normal=nodes.new("ShaderNodeNormalMap")
            normal.inputs["Strength"].default_value=.79
            links.new(img.outputs["Color"],normal.inputs["Color"])
            links.new(normal.outputs["Normal"],node.inputs["Normal"])
        else:
            split=nodes.new("ShaderNodeSeparateColor")
            links.new(img.outputs["Color"],split.inputs["Color"])
            links.new(split.outputs["Green"],node.inputs["Roughness"])
            links.new(split.outputs["Blue"],node.inputs["Metallic"])
    return material

temp = tempfile.TemporaryDirectory(prefix="wupeng-pbr-")
tmp = temp.name
dark_wood=mapped("01 hull · oxidized wood",(.27,.166,.112),.56,"wood",2.2)
warm_wood=mapped("02 deck · worn fir",(.49,.336,.218),.62,"wood",2.45)
wet_edge=mapped("03 worn edges · polished wood",(.421,.257,.149),.40,"wood",1.56)
black_bamboo=mapped("04 canopy · oiled woven bamboo",(.175,.164,.129),.58,"weave",1.24)
straw=mapped("05 reeds · basket and hats",(.574,.447,.274),.78,"weave",1.6)
linen=mapped("06 indigo · woven canvas",(.249,.348,.378),.88,"linen",.98)
hemp=mapped("07 unbleached hemp",(.481,.401,.297),.90,"weave",1)
stoneware=mapped("08 Yixing · fired clay",(.479,.275,.206),.61,"clay",.58)
celadon=mapped("09 celadon · crackled glaze",(.433,.532,.437),.32,"clay",.38)
patina=shader("Oxidized bronze",(.34,.185,.079),.40,.66)
metal=shader("Old iron",(.104,.091,.070),.43,.65)
seam=shader("Tar in seams",(.047,.028,.018),.79)
twine=shader("Natural binding",(.432,.29,.144),.82)
thread=shader("Indigo hem",(.075,.136,.151),.89)
coat=mapped("10 boatman's jacket",(.243,.350,.355),.91,"linen",1.0)
pants=shader("Anthracite cotton",(.093,.119,.115),.91)
skin=shader("Hands · weathered skin",(.405,.254,.168),.78)
hair=shader("Hair",(.086,.072,.049),.81)
glow=shader("LampGlass",(.76,.59,.36),.38, emission=.72)
flame=shader("LampFlame",(.87,.42,.076),.32, emission=1.4)

def geo(name, parent, verts, faces, material, uv=None, smooth=False):
    data=bpy.data.meshes.new(name)
    data.from_pydata([convert(v) for v in verts], [], faces)
    data.update()
    obj=bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.parent=parent
    data.materials.append(material)
    if uv is not None:
        layer=data.uv_layers.new(name="UVMap")
        for loop in data.loops:
            layer.data[loop.index].uv=uv[loop.vertex_index]
    for poly in data.polygons:
        poly.use_smooth=smooth
    return obj

def transform(obj, parent, material):
    obj.parent=parent
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj

def cube(name, parent, pos, size, material, bevel=.004, rotation=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=convert(pos))
    obj=transform(bpy.context.object,parent,material)
    obj.name=name
    obj.scale=(size[0],size[2],size[1])
    obj.rotation_euler.z=rotation
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=obj.modifiers.new("Worn edges","BEVEL")
        mod.width=bevel
        mod.segments=2
        mod.limit_method="ANGLE"
        obj.modifiers.new("Face normals","WEIGHTED_NORMAL")
    return obj

def oval(name,parent,pos,scale,material,segments=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=12,location=convert(pos))
    obj=transform(bpy.context.object,parent,material)
    obj.name=name
    obj.scale=(scale[0],scale[2],scale[1])
    for face in obj.data.polygons: face.use_smooth=True
    return obj

def poly_tubes(name,parent,paths,radius,material,sides=6):
    verts=[]; faces=[]; uv=[]
    for points in paths:
        points=np.asarray(points,float)
        distance=np.r_[0,np.cumsum(np.linalg.norm(np.diff(points,axis=0),axis=1))]
        start=len(verts)
        for i,p in enumerate(points):
            tangent=points[min(i+1,len(points)-1)]-points[max(i-1,0)]
            tangent/=np.linalg.norm(tangent)+1e-9
            ref=np.array([0,1,0] if abs(tangent[1])<.90 else [1,0,0])
            side=np.cross(tangent,ref)
            side/=np.linalg.norm(side)+1e-9
            other=np.cross(tangent,side)
            for j in range(sides+1):
                angle=j*TAU/sides
                verts.append(tuple(p+radius*(math.cos(angle)*side+math.sin(angle)*other)))
                uv.append((distance[i]*2,j/sides))
        for i in range(len(points)-1):
            for j in range(sides):
                at=start+i*(sides+1)+j
                faces.append((at,at+1,at+sides+2,at+sides+1))
    return geo(name,parent,verts,faces,material,uv,True)

def line(name,parent,points,radius,material,sides=7):
    return poly_tubes(name,parent,[points],radius,material,sides)

def lathe(name,parent,pos,profile,material,sides=36):
    verts=[]; faces=[]; uv=[]
    for i,(r,h) in enumerate(profile):
        for j in range(sides+1):
            theta=j*TAU/sides
            verts.append((pos[0]+math.cos(theta)*r,pos[1]+h,pos[2]+math.sin(theta)*r))
            uv.append((j/sides,i/(len(profile)-1)))
    for i in range(len(profile)-1):
        for j in range(sides):
            p=i*(sides+1)+j
            faces.append((p,p+sides+1,p+sides+2,p+1))
    return geo(name,parent,verts,faces,material,uv,True)

# Each strake is a shaped strip with a dark seam, not a flat overlay on the hull.
def widths(t):
    return .009 + .481*math.sin(math.pi*t)**.66*(1+.052*math.sin(t*TAU+.75))

def sheer(t):
    return .214 + .154*abs(2*t-1)**2.44

def z_at(t):
    return -1.79+3.63*t

samples=np.linspace(0,1,91)
fractions=[.46,.66,.80,.92,.986,1]
levels=[-.181,-.114,-.052,.021,.105,.214]
for sign in [-1,1]:
    for i in range(len(levels)-1):
        verts=[]; uv=[]; faces=[]
        for j,t in enumerate(samples):
            for row in [0,1]:
                k=i+row
                w=widths(t)*fractions[k]+.004*(1-row)
                end_lift=(sheer(t)-.214)*(.35+.13*k)
                verts.append((sign*w,levels[k]+end_lift+.002*(1-row),z_at(t)))
                uv.append((float(t)*1.78,(i+row)/5+.088*sign))
            if j>0: faces.append((2*j-2,2*j,2*j+1,2*j-1) if sign<0 else (2*j-1,2*j+1,2*j,2*j-2))
        geo(f"Strake {sign:+d} / {i+1}",hull,verts,faces,dark_wood if i!=4 else wet_edge,uv,True)
    path=[(sign*widths(t),sheer(t),z_at(t)) for t in samples]
    line(f"Rounded gunwale {sign:+d}",hull,path,.021,wet_edge,10)
    for k in [2,3,4]:
        line(f"Caulked seam {sign:+d} {k}",hull,
             [(sign*(widths(t)*fractions[k]+.004),levels[k]+(sheer(t)-.214)*(.35+.13*k),z_at(t)) for t in samples],
             .0033,seam,6)
    inner=[(sign*widths(t)*.942,sheer(t)-.024,z_at(t)*.993) for t in samples]
    line("Inwale",hull,inner,.016,warm_wood,9)
    for z in np.linspace(-1.63,1.69,22):
        t=(z+1.79)/3.63
        oval("Wood peg",hull,(sign*(widths(t)-.007),sheer(t)+.018,z),(.006,.004,.007),metal,10)

for i,z in enumerate(np.arange(-1.56,1.66,.122)):
    t=(z+1.79)/3.63
    span=widths(t)*1.78
    floor_y=.154+.020*abs(2*t-1)**2
    cube("Removable floorboard",hull,(0,floor_y,z),(span,.023,.116),warm_wood if i%4 else wet_edge,.003)
for z in [-1.24,-1.03,.935,1.126]:
    t=(z+1.79)/3.63
    width=widths(t)*1.78
    cube("Thwart",hull,(0,.236,z),(width,.044,.147),warm_wood,.009)
    for side in [-1,1]:
        cube("Thwart block",hull,(side*(width/2-.06),.192,z),(.105,.065,.120),dark_wood,.003)
line("Bow seam",hull,[(0,-.163,-1.55),(0,-.087,-1.67),(0,.107,-1.77),(0,.352,-1.79)],.019,dark_wood)

def arch(alpha,z, extra=0):
    ripple=.003*math.sin(z*43+alpha*5)+.0035*math.sin(z*12-alpha*4)
    return ((.431+extra)*math.cos(alpha),.259+(.541+extra+ripple)*math.sin(alpha),z)

for panel in range(6):
    verts=[]; faces=[]; uv=[]
    z0=-.851+panel*.28
    z1=z0+.286
    for row,z in enumerate(np.linspace(z0,z1,12)):
        for j,a in enumerate(np.linspace(0,math.pi,42)):
            verts.append(arch(a,z,.002*math.sin(panel*2)))
            uv.append((j/41,float(z+.86)/1.66))
            if row and j:
                k=row*42+j
                faces.append((k-43,k-42,k,k-1))
    sheet=geo(f"Handwoven roof panel {panel+1}",roof,verts,faces,black_bamboo,uv,True)
    shell=sheet.modifiers.new("Bamboo mat thickness","SOLIDIFY")
    shell.thickness=.007
for n,z in enumerate(np.linspace(-.854,.833,12)):
    scan=np.linspace(0,math.pi,44)
    line("Exposed inner hoop",roof,[arch(a,z,-.012) for a in scan],.011 if n in (0,11) else .008,warm_wood,8)
    if n%2==0 or n==11:
        line("Canvas-bound seam",roof,[arch(a,z,.006) for a in scan],.0056,twine,7)
for x in [-.428,.428]:
    line("Longitudinal bamboo binding",roof,[(x,.265,-.87),(x,.266,.85)],.009,twine,8)

# A rolled rain curtain above the rear opening, with tied ends.
line("Rolled indigo curtain",roof,
    [(-.277,.661,.833),(-.156,.729,.843),(0,.754,.843),(.153,.734,.843),(.273,.670,.835)],.034,linen,11)
for x in [-.224, .228]:
    y=.69
    line("Curtain lashing",roof,[(x,y+.08,.82),(x-.011,y+.041,.875),(x+.006,y-.030,.849),
         (x+.013,y+.018,.825),(x,y+.06,.814)],.004,hemp,7)
    line("Hanging tie",roof,[(x,y+.009,.875),(x+.02,y-.06,.899),(x+.011,y-.098,.881)],.0039,hemp,7)

# Furnishings under the stern-facing opening.
cube("Interior bench",fittings,(.041,.245,.143),(.58,.055,.193),warm_wood,.010)
for side in [-1,1]:
    cube("Bench supports",fittings,(side*.21,.183,.14),(.051,.096,.139),dark_wood)
cube("Tea tray",fittings,(.071,.19,.555),(.397,.035,.252),dark_wood,.007)
for side in [-1,1]:
    cube("Tray raised edge",fittings,(.071+side*.191,.215,.555),(.021,.030,.251),wet_edge,.003)
    cube("Tray raised end",fittings,(.071,.214,.555+side*.119),(.384,.028,.016),wet_edge,.003)
pot_x,pot_y,pot_z=.058,.211,.541
lathe("Earthenware kettle",fittings,(pot_x,pot_y,pot_z),
      [(.001,0),(.060,0),(.072,.016),(.082,.044),(.078,.079),(.055,.105),(.041,.117),(.033,.117),(.039,.093)],stoneware)
lathe("Kettle lid with knob",fittings,(pot_x,pot_y+.107,pot_z),
      [(.003,0),(.052,0),(.052,.008),(.037,.015),(.014,.017),(.010,.026),(.017,.033),(.017,.038),(.001,.040)],stoneware)
line("Pull handle",fittings,[(pot_x-.056,pot_y+.074,pot_z-.044),(pot_x-.10,pot_y+.117,pot_z-.047),
     (pot_x-.112,pot_y+.151,pot_z-.029),(pot_x-.102,pot_y+.158,pot_z+.017),
     (pot_x-.077,pot_y+.128,pot_z+.049),(pot_x-.055,pot_y+.076,pot_z+.047)],.0094,stoneware,9)
line("Kettle spout",fittings,[(pot_x+.054,pot_y+.050,pot_z),(pot_x+.089,pot_y+.063,pot_z+.022),
     (pot_x+.110,pot_y+.107,pot_z+.037),(pot_x+.123,pot_y+.117,pot_z+.041)],.014,stoneware,10)
for j,(x,z) in enumerate([(.201,.603),(.141,.660)]):
    lathe(f"Celadon cup {j+1}",fittings,(x,.212,z),
          [(.001,0),(.020,0),(.020,.009),(.030,.022),(.038,.044),(.037,.052),(.032,.052),(.029,.041),(.015,.012),(.001,.010)],celadon,32)
    lathe("Tea inside cup",fittings,(x,.212,z),[(.001,.032),(.029,.032)],stoneware,24)

# Brass base, mica panels, inner flame and metal ribs share the original light position.
lx,ly,lz=-.120,.210,.620
lathe("Lamp bronze foot",fittings,(lx,ly,lz),
      [(.001,0),(.069,0),(.078,.011),(.078,.022),(.058,.034),(.054,.046)],patina)
lamp_glass=lathe("PilotLampGlow",fittings,(lx,ly,lz),
      [(.050,.045),(.055,.063),(.052,.140),(.048,.157)],glow,10)
lathe("Lamp gallery",fittings,(lx,ly,lz),
      [(.050,.151),(.061,.151),(.061,.167),(.046,.178),(.020,.190),(.014,.190)],metal)
for i in range(8):
    a=TAU*i/8
    line("Lamp frame",fittings,[(lx+.059*math.cos(a),ly+.043,lz+.059*math.sin(a)),
      (lx+.054*math.cos(a),ly+.170,lz+.054*math.sin(a))],.0026,patina,6)
line("Folding lamp handle",fittings,[(lx+.052*math.cos(a),ly+.182+.056*math.sin(a),lz) for a in np.linspace(0,math.pi,23)],
     .0038,patina,7)
oval("PilotWickFlame",fittings,(lx,ly+.090,lz),(.010,.029,.010),flame,18)

# Basket shifted away from the seated boatman's back, with a real open rim and bound lid.
bx,by,bz=.178,.161,1.38
lathe("Woven carry basket",fittings,(bx,by,bz),
      [(.001,0),(.077,0),(.088,.027),(.097,.128),(.105,.161),(.106,.178),(.094,.178),(.081,.149),(.073,.018)],straw)
for y,r in [(.019,.086),(.066,.091),(.114,.096),(.166,.106),(.18,.107)]:
    line("Basket cord band",fittings,[(bx+r*math.cos(a),by+y,bz+r*math.sin(a)) for a in np.linspace(0,TAU,49)],.0047,twine)
line("Basket arched handle",fittings,[(bx+.099*math.cos(a),by+.173+.081*math.sin(a),bz+.031) for a in np.linspace(0,math.pi,26)],.007,hemp)
verts=[];faces=[];uv=[]
for row in range(13):
    for col in range(15):
        u=col/14;v=row/12
        x=bx+(u-.5)*.246
        z=bz+(v-.5)*.205
        fold=.012*math.sin(u*TAU*3+v*3)*math.sin(math.pi*v)+.010*math.sin(v*TAU*2)
        drape=.053*max(0,(abs(u-.46)-.30)*4)**2
        verts.append((x,by+.183+fold-drape,z))
        uv.append((u,v))
        if row and col:
            k=row*15+col
            faces.append((k-16,k-1,k,k-15))
fabric_lid=geo("Folded indigo basket cover",fittings,verts,faces,linen,uv,True)
fabric_lid.modifiers.new("Cloth thickness","SOLIDIFY").thickness=.003
line("Lid sewn hem",fittings,[verts[i] for i in list(range(15))+list(range(29,195,15))+list(range(193,179,-1))+list(range(165,-1,-15))],.0028,thread)

def conical_hat(name,parent,center,r,h):
    x,y,z=center
    lathe(name,parent,(x,y,z),[(r,0),(r*.95,.011),(r*.78,h*.39),(r*.52,h*.72),(r*.23,h*.93),(.009,h)],straw)
    for row in range(3):
        rad=r*(1-row*.11)
        line("Straw hat edge binding",parent,[(x+rad*math.cos(a),y+.012*row,z+rad*math.sin(a)) for a in np.linspace(0,TAU,57)],
             .0033,hemp,6)
    ps=[]
    for a in np.linspace(0,TAU,32,endpoint=False):
        ps.append([(x+rad*math.cos(a),y+yy,z+rad*math.sin(a)) for rad,yy in
                  [(r*.94,.011),(r*.72,h*.46),(r*.45,h*.78),(r*.23,h*.93)]])
    poly_tubes("Radiating straw fibers",parent,ps,.00165,twine,5)

conical_hat("Spare rain hat",fittings,(.006,.251,-1.15),.164,.095)
for side in [-1,1]:
    for lap in range(3):
        line("Mooring rope coil",fittings,
             [((.074+.019*lap)*math.cos(a),.170+lap*.008,
               -1.42+( .066+.019*lap)*math.sin(a)+side*.002) for a in np.linspace(.18,TAU-.10,40)],
             .0084,hemp,7)
line("Bow tie eye",fittings,[(.041,.258,-1.63),(.038,.302,-1.63),(.076,.315,-1.63),(.103,.262,-1.63)],.009,patina)
for i in range(3):
    path=[(.0069*math.cos(TAU*(5.5*y+i/3)),y,.0069*math.sin(TAU*(5.5*y+i/3))) for y in np.linspace(-.5,.5,78)]
    line("Twisted hemp strand",rope,path,.0053,hemp,7)

# A local pivot compatible with the website's oar animation.
line("Shaped sculling shaft",oar,[(-.334,.013,0),(-.15,.010,0),(.24,0,0),(.66,-.006,.013),
      (.96,-.025,.028)],.0185,wet_edge,11)
oval("Flattened oar blade",oar,(1.107,-.023,.034),(.226,.016,.067),warm_wood,24)
line("Oar blade spine",oar,[(.918,-.008,.03),(1.06,-.006,.032),(1.26,-.012,.033)],.0064,wet_edge,7)
for a in np.linspace(-.30,-.17,7):
    line("Oar grip wrap",oar,[(a,.010+.021*math.cos(t),.021*math.sin(t)) for t in np.linspace(0,TAU,22)],.0028,hemp,6)

# The seated figure is divided between a static costume and dynamically aligned sleeves.
oval("Seated hips",passenger,(-.145,.28,1.20),(.148,.069,.128),pants)
oval("Quilted indigo jacket",passenger,(-.150,.462,1.292),(.133,.186,.102),coat)
oval("Shoulder yoke",passenger,(-.143,.574,1.28),(.154,.061,.092),coat)
oval("Collar",passenger,(-.142,.614,1.256),(.072,.029,.060),linen)
oval("Neck",passenger,(-.144,.662,1.249),(.040,.062,.039),skin)
oval("Head",passenger,(-.143,.730,1.234),(.065,.086,.067),skin)
oval("Nose",passenger,(-.143,.729,1.166),(.018,.023,.021),skin,16)
oval("Hair beneath straw hat",passenger,(-.143,.771,1.249),(.067,.036,.060),hair)
for side in [-1,1]:
    oval("Ear",passenger,(-.143+side*.064,.72,1.244),(.012,.022,.013),skin,14)
    oval("Bent trousers",passenger,(-.145+side*.071,.292,1.082),(.070,.066,.155),pants)
    oval("Shin",passenger,(-.145+side*.071,.248,.975),(.045,.070,.055),pants)
    oval("Cloth shoe",passenger,(-.145+side*.073,.210,.934),(.043,.032,.075),hair,16)
    line("Turned cloth cuff",passenger,[(-.145+side*.071+.045*math.cos(a),.245,.984+.046*math.sin(a)) for a in np.linspace(0,TAU,25)],
         .0045,linen)
conical_hat("Boatman's woven straw hat",passenger,(-.147,.768,1.24),.161,.098)
for i in range(5):
    line("Jacket stitch and fold",passenger,[(-.229+i*.034,.337,1.354),(-.225+i*.036,.391,1.379),
         (-.229+i*.035,.430,1.389)],.0023,linen)
line("Resting sleeve upper",passenger,[(-.249,.578,1.278),(-.292,.480,1.225),(-.298,.415,1.210)],.040,coat,9)
line("Resting sleeve lower",passenger,[(-.298,.415,1.210),(-.275,.366,1.129),(-.243,.326,1.068)],.030,coat,9)
oval("Resting hand",passenger,(-.24,.324,1.053),(.034,.024,.036),skin,16)

for group, r in [(upper_arm,.038),(forearm,.029)]:
    lathe(group.name+" padded cloth",group,(0,0,0),[(r*.84,-.5),(r,.37),(r*.83,.5)],coat,18)
    lathe(group.name+" turned cuff",group,(0,0,0),[(r*.91,-.48),(r*.96,-.39)],linen,16)
oval("Hand closed around oar",hand,(0,0,0),(.033,.024,.030),skin,20)
for i in range(3):
    line("Knuckle crease",hand,[(-.012+i*.011,.016,.022),(-.010+i*.011,.021,.013)],.0015,skin,5)

# Pose the editable scene for inspection, then export matching local pivot pieces.
pose_groups=[oar,upper_arm,forearm,hand,rope]
for obj in pose_groups:
    obj["animated_attachment"] = True

def point_group(group,start,end):
    a,b=Vector(convert(start)),Vector(convert(end))
    group.location=(a+b)*.5
    group.rotation_mode="QUATERNION"
    group.rotation_quaternion=Vector((0,0,1)).rotation_difference((b-a).normalized())
    group.scale.z=(b-a).length

oar.location=convert((.29,.31,1.07))
oar.rotation_euler.z=-.31
oar.rotation_euler.y=-.13
point_group(upper_arm,(-.015,.58,1.265),(.074,.427,1.286))
point_group(forearm,(.074,.427,1.286),(.049,.286,1.149))
hand.location=convert((.049,.286,1.149))
point_group(rope,(.07,.273,-1.638),(.52,.57,-1.80))

bpy.context.scene.unit_settings.system="METRIC"
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=="VIEW_3D" and area.spaces.active.region_3d:
            view=area.spaces.active.region_3d
            view.view_location=Vector((0,0,.35))
            view.view_distance=4.35
            view.view_rotation=Vector((2.5,2.8,1.5)).to_track_quat('Z','Y')
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE))
for obj in pose_groups:
    obj.location=(0,0,0)
    obj.scale=(1,1,1)
    obj.rotation_mode="XYZ"
    obj.rotation_euler=(0,0,0)

# Merge materials inside each assembly for the web asset. The saved .blend stays editable.
bpy.context.view_layer.update()
for group in [hull,roof,fittings,passenger,*pose_groups]:
    batches={}
    for obj in list(group.children):
        if obj.type!="MESH" or obj.name=="PilotLampGlow" or obj.name=="PilotWickFlame":
            continue
        batches.setdefault(obj.data.materials[0].name,[]).append(obj)
    for material,objects in batches.items():
        if len(objects)==1:
            continue
        # Apply thickness/bevel before joining different parts.
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            bpy.context.view_layer.objects.active=obj
            for mod in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
            obj.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]
        bpy.ops.object.join()
        objects[0].name=group.name+" / "+material

bpy.ops.export_scene.gltf(filepath=str(ASSET),export_format="GLB",
    export_yup=True,export_apply=True,export_materials="EXPORT",export_extras=True)
print(f"Blender {bpy.app.version_string} exported {ASSET.stat().st_size:,} bytes to {ASSET}")
