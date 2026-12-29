# Blender 3.6+ — procedural Paraguayan NPC pack
# Run: blender --background --python blender/generate_npc_pack.py
# Creates high-smoothness humanoid GLB assets with procedural skin and fabric shaders.
import bpy, math, os, random
from mathutils import Vector
random.seed(31)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)

def shader(name, color, rough=.82, metallic=0.0, fabric=False):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    n=m.node_tree.nodes; links=m.node_tree.links; p=n.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1); p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metallic
    noise=n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value=95 if fabric else 42
    noise.inputs['Detail'].default_value=3; noise.inputs['Roughness'].default_value=.72
    bump=n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value=.13 if fabric else .075; bump.inputs['Distance'].default_value=.018
    links.new(noise.outputs['Fac'],bump.inputs['Height']); links.new(bump.outputs['Normal'],p.inputs['Normal'])
    return m
skin_palette=[(.42,.20,.12),(.57,.31,.19),(.69,.43,.29),(.78,.56,.39),(.32,.15,.10)]
skin_mats=[shader('Piel tono '+str(i),c,.76) for i,c in enumerate(skin_palette)]
hair_mats=[shader('Cabello oscuro',(.035,.025,.02)),shader('Cabello castaño',(.12,.065,.035)),shader('Cabello canoso',(.28,.26,.22))]
cloths=[shader('Algodon azul',(.08,.16,.25),.94,fabric=True),shader('Algodon tierra',(.35,.20,.12),.95,fabric=True),shader('Algodon claro',(.72,.66,.52),.95,fabric=True),shader('Algodon verde',(.12,.25,.17),.95,fabric=True),shader('Lona roja',(.42,.09,.055),.95,fabric=True)]
shoe=shader('Cuero calzado',(.045,.04,.035),.8); metal=shader('Metal termo',(.38,.4,.38),.28,.72)
white=shader('Ojos',(.88,.83,.72),.4); iris=shader('Iris',(.08,.045,.025),.4)
wood=shader('Madera guitarra',(.32,.12,.035),.45)
def uv(name,loc,scale,material,segments=32,rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1, location=loc)
    o=bpy.context.object; o.name=name; o.scale=scale; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(material)
    for p in o.data.polygons:p.use_smooth=True
    return o
def cyl(name,loc,radius,depth,material,vertices=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius,depth=depth,location=loc)
    o=bpy.context.object;o.name=name;o.data.materials.append(material)
    bevel=o.modifiers.new('Micro bevel','BEVEL');bevel.width=.025;bevel.segments=3
    o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');return o
def limb(name,a,b,r,material):
    mid=(Vector(a)+Vector(b))/2; direction=Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=16,radius=1,location=mid)
    o=bpy.context.object;o.name=name;o.scale=(r,direction.length/2+r,r);o.rotation_mode='QUATERNION';o.rotation_quaternion=direction.to_track_quat('Y','Z')
    o.data.materials.append(material)
    for p in o.data.polygons:p.use_smooth=True
    return o
def human(prefix, skin, shirt, trousers, hair, gender='M', hat=False, prop=None, beard=False):
    objs=[]
    objs.append(uv(prefix+' torso',(0,1.35,0),(.34,.48,.22),shirt))
    objs.append(uv(prefix+' neck',(0,1.78,0),(.12,.18,.12),skin))
    objs.append(uv(prefix+' head',(0,1.99,0),(.245,.31,.23),skin))
    # ears, eye whites, iris, nose, lips
    for s in (-1,1):
        objs.append(uv(prefix+' ear',(s*.245,2.0,0),(.055,.085,.045),skin))
        objs.append(uv(prefix+' eye',(s*.09,2.035,-.205),(.045,.027,.018),white))
        objs.append(uv(prefix+' pupil',(s*.09,2.035,-.222),(.018,.019,.01),iris,20,12))
    objs.append(uv(prefix+' nose',(0,1.96,-.235),(.04,.075,.045),skin))
    objs.append(uv(prefix+' mouth',(0,1.85,-.218),(.065,.014,.012),hair))
    objs.append(uv(prefix+' hair cap',(0,2.18,.015),(.255,.15,.245),hair))
    objs.append(uv(prefix+' hair back',(0,2.0,.17),(.23,.24,.09),hair))
    if beard: objs.append(uv(prefix+' beard',(0,1.78,-.13),(.16,.12,.12),hair))
    if hat:
        objs.append(uv(prefix+' hat crown',(0,2.27,0),(.25,.11,.25),cloths[2]))
        objs.append(uv(prefix+' hat brim',(0,2.22,0),(.34,.035,.31),cloths[2]))
    for s in (-1,1):
        objs.append(limb(prefix+' arm upper',(s*.31,1.58,0),(s*.4,1.16,-.015),.12,shirt))
        objs.append(limb(prefix+' forearm',(s*.4,1.16,-.015),(s*.43,.91,-.08),.085,skin))
        objs.append(uv(prefix+' hand',(s*.43,.88,-.08),(.085,.09,.07),skin))
        objs.append(limb(prefix+' leg',(s*.16,.96,0),(s*.18,.27,0),.14,trousers))
        objs.append(uv(prefix+' shoe',(s*.18,.12,-.07),(.13,.09,.22),shoe))
    if gender=='F':
        bpy.ops.mesh.primitive_cone_add(vertices=32,radius1=.4,radius2=.22,depth=.62,location=(0,.75,0))
        skirt=bpy.context.object;skirt.name=prefix+' falda';skirt.data.materials.append(trousers);objs.append(skirt)
    if prop=='terere':
        objs.append(cyl(prefix+' termo',(.52,.95,-.08),.115,.62,metal))
        objs.append(uv(prefix+' guampa',(-.42,.99,-.12),(.12,.13,.12),wood))
        objs.append(cyl(prefix+' bombilla',(-.42,1.14,-.12),.012,.24,metal,10))
    if prop=='guitar':
        objs.append(uv(prefix+' guitarra cuerpo',(.42,1.02,-.12),(.18,.27,.07),wood))
        objs.append(cyl(prefix+' guitarra mastil',(.42,1.34,-.12),.035,.62,wood,12))
    if prop=='basket':
        objs.append(uv(prefix+' canasto',(.42,.9,-.12),(.25,.18,.2),shader(prefix+' mimbre',(.42,.25,.1),.95, fabric=True)))
    # Parent objects into a single exportable character collection, preserving meshes.
    coll=bpy.data.collections.new(prefix);bpy.context.scene.collection.children.link(coll)
    root=bpy.data.objects.new(prefix+' root',None);coll.objects.link(root)
    for o in objs:
        for c in list(o.users_collection):c.objects.unlink(o)
        coll.objects.link(o);o.parent=root
    return root

specs=[
 ('Vendedor_terere',0,3,0,1,'M',True,'terere',False),
 ('Chipera',2,4,1,1,'F',True,'basket',False),
 ('Estudiante',3,2,0,0,'F',False,None,False),
 ('Albanil',1,1,1,0,'M',True,None,False),
 ('Musico',2,0,1,1,'M',False,'guitar',False),
 ('Artesana',1,3,1,1,'F',False,'basket',False),
 ('Vecino',0,0,0,0,'M',False,None,True),
 ('Mangore_recreacion',2,1,0,1,'M',False,'guitar',True),
 ('Flores_recreacion',1,0,1,0,'M',False,None,False)
]
for spec in specs:human(spec[0],skin_mats[spec[1]],cloths[spec[2]],cloths[spec[3]],hair_mats[spec[4]],spec[5],spec[6],spec[7],spec[8])
# Export all generated figures together; historical figures are artistic educational reconstructions.
bpy.ops.object.select_all(action='SELECT')
out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'paraguay_npc_pack.glb')
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',use_selection=True,export_apply=True)
print('NPC pack exported:',out)
