# Blender 3.6+ — convert the supplied character into the browser-ready reference pack.
# Put the supplied file at blender/Walker_in_Black_Jacke_1110034008.blend, then run:
# blender --background blender/Walker_in_Black_Jacke_1110034008.blend --python blender/build_reference_pack.py
import bpy, os, math
from mathutils import Vector

EXPECTED = "Walker_in_Black_Jacke_1110034008.blend"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "paraguay_reference_pack.glb")

source = bpy.data.filepath
if not source or not os.path.isfile(source):
    source = os.path.join(os.path.dirname(os.path.abspath(__file__)), EXPECTED)
if not os.path.isfile(source):
    raise FileNotFoundError(
        "No se encontró el .blend de referencia. Copialo a blender/" + EXPECTED
    )

# When launched from a different .blend, load the user's source scene first.
if os.path.abspath(bpy.data.filepath) != os.path.abspath(source):
    bpy.ops.wm.open_mainfile(filepath=source)

bpy.context.scene.render.engine = 'BLENDER_EEVEE_NEXT'
bpy.ops.object.select_all(action='DESELECT')
assets = [o for o in bpy.context.scene.objects if o.type in {'MESH', 'ARMATURE'}]
if not assets:
    raise RuntimeError("El archivo de referencia no contiene mallas ni armature exportables.")

# Evaluate world-space bounds so the character is normalized without assuming its origin.
deps = bpy.context.evaluated_depsgraph_get()
points = []
for obj in assets:
    if obj.type == 'MESH':
        evaluated = obj.evaluated_get(deps)
        mesh = evaluated.to_mesh()
        try:
            points.extend([evaluated.matrix_world @ v.co for v in mesh.vertices])
        finally:
            evaluated.to_mesh_clear()
    else:
        points.extend([obj.matrix_world @ Vector(corner) for corner in obj.bound_box])
if not points:
    raise RuntimeError("No se pudieron calcular los límites del personaje.")
min_v = Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
max_v = Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
height = max_v.y - min_v.y
if height < 0.05:
    raise RuntimeError("La altura del modelo es inválida; revisá la escala y las mallas.")

# Preserve all original object transforms and hierarchy under one normalized root.
root = bpy.data.objects.new("Paraguay_Reference_Character", None)
bpy.context.scene.collection.objects.link(root)
root.empty_display_type = 'PLAIN_AXES'
root.location = ((min_v.x + max_v.x) / 2.0, min_v.y, (min_v.z + max_v.z) / 2.0)
scale = 2.18 / height
root.scale = (scale, scale, scale)
for obj in assets:
    world = obj.matrix_world.copy()
    obj.parent = root
    obj.matrix_world = world
    obj.select_set(True)
root.select_set(True)
bpy.context.view_layer.objects.active = root

# Keep original UVs, materials, normals, mesh topology and armature data.
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    use_selection=True,
    export_apply=False,
    export_yup=True,
    export_animations=True,
    export_skins=True,
    export_materials='EXPORT',
    export_image_format='AUTO'
)
if not os.path.isfile(OUT) or os.path.getsize(OUT) < 10000:
    raise RuntimeError("La exportación GLB no se generó o parece incompleta.")
print("REFERENCE_PACK_OK", OUT, os.path.getsize(OUT), "bytes")
