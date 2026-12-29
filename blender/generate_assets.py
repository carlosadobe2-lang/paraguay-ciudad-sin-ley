# Blender 3.6+ — kit modular de props urbanos para Paraguay: Ciudad Sin Ley
# Ejecutar: blender --background --python blender/generate_assets.py
import bpy, math, os
from mathutils import Vector
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
def mat(name, color, rough=.82, metal=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    return m
stucco=mat('Revoque gastado crema',(0.62,.48,.34)); coral=mat('Revoque terracota',(.48,.19,.12))
iron=mat('Hierro pintado',(0.07,.09,.085),.6,.65); zinc=mat('Chapa galvanizada',(.32,.36,.36),.48,.7)
glass=mat('Vidrio oscuro',(.035,.085,.1),.18,.35); canvas=mat('Lona de toldo',(.72,.25,.12))
def cube(name,loc,scale,material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o=bpy.context.object; o.name=name; o.dimensions=scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(material)
    bevel=o.modifiers.new('Bordes suavizados','BEVEL'); bevel.width=.035; bevel.segments=2
    o.modifiers.new('Normales ponderadas','WEIGHTED_NORMAL'); return o
# Fachada de comercio de dos niveles
cube('Fachada local',(0,3,0),(8,6,5),stucco)
cube('Franja superior',(0,6.1,0),(8.2,.22,5.2),coral)
cube('Abertura comercial',(0,1.5,2.54),(5.8,2.8,.12),glass)
cube('Cartel comercial',(0,3.4,2.7),(6.4,.9,.18),iron)
# Balcón y baranda
cube('Losa balcón',(0,4.35,2.9),(7,.18,.85),iron)
cube('Pasamanos',(0,4.95,3.25),(7,.09,.09),iron)
for i in range(25): cube('Barrote balcón',(-3.35+i*.28,4.65,3.25),(.045,.58,.045),iron)
# Toldito rayado
for i in range(12):
    o=cube('Toldo lona',(-2.75+i*.5,2.85,3.1),(.48,.12,1.15),canvas if i%2 else zinc)
    o.rotation_euler[0]=math.radians(-12)
# Poste y transformador
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.14, depth=10, location=(6,5,0))
pole=bpy.context.object; pole.name='Poste hormigón'; pole.data.materials.append(stucco)
cube('Cruceta',(6,9.7,0),(1.5,.12,.12),iron)
cube('Transformador',(6,10.25,0),(.65,.8,.65),zinc)
# Tanque de agua elevado
bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=.8, depth=1.5, location=(-2,7,0))
tank=bpy.context.object; tank.name='Tanque de agua'; tank.data.materials.append(zinc)
# Export kit GLB junto al script
bpy.ops.object.select_all(action='SELECT')
out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'paraguay_street_kit.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True)
print('Exportado:',out)
