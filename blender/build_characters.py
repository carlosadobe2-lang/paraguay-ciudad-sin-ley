# Converts Microsoft Rocketbox avatars (MIT) into browser-ready GLB files with animations.
# Usage: blender --background --factory-startup --python-exit-code 1 --python blender/build_characters.py -- <rocketbox_dir> <out_dir>
import bpy, os, sys, glob

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
os.makedirs(out, exist_ok=True)

AVATARS = {f'male{i}': f'Adults/Male_Adult_{i:02d}' for i in range(1, 6)}
AVATARS.update({f'female{i}': f'Adults/Female_Adult_{i:02d}' for i in range(1, 6)})
AVATARS['police'] = 'Professions/Police_Male_01'
CLIPS = {
    'idle': 'all_animations_max_motextr_static/{g}_idle_neutral_01',
    'walk': 'all_animations_max_motextr_xy/{g}_walk_neutral',
    'run': 'all_animations_max_motextr_xy/{g}_run_neutral',
    'talk': 'all_animations_max_motextr_static/{g}_gestic_talk_neutral_01',
}

def import_fbx(path):
    before = set(bpy.data.objects)
    if bpy.app.version >= (4, 5):
        bpy.ops.wm.fbx_import(filepath=path)  # built-in importer (the old add-on is broken on 5.0)
    else:
        bpy.ops.import_scene.fbx(filepath=path)
    return [o for o in bpy.data.objects if o not in before]

def load_image(path, data=False):
    img = bpy.data.images.load(path)
    if data:
        img.colorspace_settings.name = 'Non-Color'  # before reading pixels: it drops the buffer
    w, h = img.size
    img.pixels[0]  # force the file to be read
    if max(w, h) > 1024:
        img.scale(1024, max(1, round(1024 * h / w)))
    return img

def as_jpeg(img, tmp, name):
    img.filepath_raw = os.path.join(tmp, name + '.jpg')
    img.file_format = 'JPEG'
    img.save()
    jpg = bpy.data.images.load(img.filepath_raw)
    jpg.colorspace_settings.name = img.colorspace_settings.name
    return jpg

def rebuild_material(mat, textures, tmp):
    """Plain glTF PBR material: base colour + normal (+ alpha for hair and lashes)."""
    key = mat.name.split('.')[0].lower()
    color = os.path.join(textures, key + '_color.tga')
    if not os.path.isfile(color):
        print('WARNING no texture for material', mat.name)
        return
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    output = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = .72
    links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])
    base = nodes.new('ShaderNodeTexImage')
    cutout = 'opacity' in key
    image = load_image(color)
    base.image = image if cutout else as_jpeg(image, tmp, key + '_color')
    links.new(base.outputs['Color'], bsdf.inputs['Base Color'])
    if cutout:
        clip = nodes.new('ShaderNodeMath')  # rounded alpha is exported as glTF alphaMode MASK
        clip.operation = 'ROUND'
        links.new(base.outputs['Alpha'], clip.inputs[0])
        links.new(clip.outputs[0], bsdf.inputs['Alpha'])
        mat.use_backface_culling = False
    normal = os.path.join(textures, key + '_normal.tga')
    if os.path.isfile(normal) and not cutout:
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = as_jpeg(load_image(normal, data=True), tmp, key + '_normal')
        bump = nodes.new('ShaderNodeNormalMap')
        links.new(tex.outputs['Color'], bump.inputs['Color'])
        links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

def curve_sets(action):
    """F-curve collections of an action, for both layered (Blender 4.4+) and legacy actions."""
    if hasattr(action, 'layers') and len(action.layers):
        return [bag.fcurves for layer in action.layers for strip in layer.strips for bag in strip.channelbags]
    return [action.fcurves]

def remove_root_motion(action):
    """The game moves the character itself, so strip the linear drift of every bone position."""
    start, end = action.frame_range
    if end <= start:
        return
    for curves, curve in [(c, f) for c in curve_sets(action) for f in list(c)]:
        if not curve.data_path.startswith('pose.bones'):
            curves.remove(curve)  # armature object transform
            continue
        if not curve.data_path.endswith('location'):
            continue
        drift = curve.evaluate(end) - curve.evaluate(start)
        for key in curve.keyframe_points:
            offset = drift * (key.co.x - start) / (end - start)
            key.co.y -= offset
            key.handle_left.y -= offset
            key.handle_right.y -= offset
        curve.update()

for name, folder in AVATARS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    base = os.path.join(src, 'Assets', 'Avatars', folder)
    tmp = os.path.join(bpy.app.tempdir, name)
    os.makedirs(tmp, exist_ok=True)
    objects = import_fbx(os.path.join(base, 'Export', os.path.basename(folder) + '.fbx'))
    armature = next(o for o in objects if o.type == 'ARMATURE')
    for mat in list(bpy.data.materials):
        rebuild_material(mat, os.path.join(base, 'Textures'), tmp)
    armature.animation_data_clear()
    armature.animation_data_create()
    gender = 'f' if name.startswith('female') else 'm'
    for clip, path in CLIPS.items():
        before = set(bpy.data.actions)
        imported = import_fbx(os.path.join(src, 'Assets', 'Animations', path.format(g=gender) + '.max.fbx'))
        rig = next(o for o in imported if o.type == 'ARMATURE')
        action = rig.animation_data.action
        for obj in imported:
            bpy.data.objects.remove(obj, do_unlink=True)
        for extra in set(bpy.data.actions) - before - {action}:
            bpy.data.actions.remove(extra)
        action.name = clip
        remove_root_motion(action)
        track = armature.animation_data.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, int(action.frame_range[0]), action)
        if getattr(action, 'slots', None):
            strip.action_slot = action.slots[0]
        track.mute = False
    target = os.path.join(out, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=target, export_format='GLB', export_animations=True,
                              export_animation_mode='NLA_TRACKS', export_image_format='AUTO')
    print('CHARACTER_OK', name, os.path.getsize(target))
