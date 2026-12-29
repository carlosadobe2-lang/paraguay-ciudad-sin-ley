# Optimize rigged CC0 characters for real-time browser use without removing skin weights.
# Usage: blender --background --python-exit-code 1 --python blender/optimize_cc0_character.py -- input.glb output.glb
import bpy, os, sys, math

src, dst = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

mesh_objects = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if not mesh_objects:
    raise RuntimeError('No mesh objects in CC0 character: ' + src)

before = sum(len(o.data.polygons) for o in mesh_objects)
target_total = 42000
for obj in mesh_objects:
    count = len(obj.data.polygons)
    if count <= 12000:
        continue
    ratio = min(1.0, max(.08, (target_total * count / max(before, 1)) / count))
    dec = obj.modifiers.new('Realtime_LOD', 'DECIMATE')
    dec.ratio = ratio
    dec.use_collapse_triangulate = True
    # Decimate before the armature modifier so weights and animation remain live.
    armature_index = next((i for i, m in enumerate(obj.modifiers) if m.type == 'ARMATURE'), None)
    dec_index = len(obj.modifiers) - 1
    if armature_index is not None and dec_index > armature_index:
        obj.modifiers.move(dec_index, armature_index)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=dec.name)
    obj.select_set(False)

# 1K maps are ample for in-game pedestrians and substantially reduce download/memory.
for image in bpy.data.images:
    if image.size[0] > 1024 or image.size[1] > 1024:
        scale = 1024 / max(image.size)
        image.scale(max(1, round(image.size[0] * scale)), max(1, round(image.size[1] * scale)))
    if image.source == 'FILE':
        try:
            image.pack()
        except Exception:
            pass

after = sum(len(o.data.polygons) for o in mesh_objects)
os.makedirs(os.path.dirname(dst) or '.', exist_ok=True)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_animations=True,
                          export_image_format='AUTO', export_skins=True)
if not os.path.isfile(dst) or os.path.getsize(dst) < 100000:
    raise RuntimeError('Optimized GLB missing or too small: ' + dst)
print('CC0_CHARACTER_OPTIMIZED', os.path.basename(dst), 'triangles', before, '->', after,
      'bytes', os.path.getsize(dst))
