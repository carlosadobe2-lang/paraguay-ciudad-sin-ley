# Converts Microsoft Rocketbox avatars (MIT) into browser-ready GLB files with animations.
# Usage: blender --background --factory-startup --python-exit-code 1 --python blender/build_characters.py -- <rocketbox_dir> <out_dir>
import bpy, os, sys
import numpy as np

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
os.makedirs(out, exist_ok=True)

# Keep only one fallback rig per gender plus police. High-detail CC0 models are
# the primary crowd; building ten duplicate Rocketbox variants made CI needlessly slow.
AVATARS = {
    'male1': 'Adults/Male_Adult_01',
    'male2': 'Adults/Male_Adult_04',
    'male3': 'Adults/Male_Adult_09',
    'female1': 'Adults/Female_Adult_15',  # vendor: blouse and black skirt
    'female2': 'Adults/Female_Adult_03',
    'female3': 'Adults/Female_Adult_10',
    'police': 'Professions/Police_Male_01',
}
PLAYER = 'male1'  # repainted: red / cream / navy hoodie and black shorts
CLIPS = {
    'idle': 'all_animations_max_motextr_static/{g}_idle_neutral_01',
    'walk': 'all_animations_max_motextr_xy/{g}_walk_neutral',
    'run': 'all_animations_max_motextr_xy/{g}_run_neutral',
    'talk': 'all_animations_max_motextr_static/{g}_gestic_talk_neutral_01',
}
# Extra idle and fast locomotion clips give every pedestrian more natural variation.
CROWD_CLIPS = {
    'idle_breathe': 'all_animations_max_motextr_static/{g}_idle_breathe_01',
    'idle_breathe_02': 'all_animations_max_motextr_static/{g}_idle_breathe_02',
    'idle_neutral_02': 'all_animations_max_motextr_static/{g}_idle_neutral_02',
    'idle_nervous': 'all_animations_max_motextr_static/{g}_idle_nervous_01',
    'idle_waiting': 'all_animations_max_motextr_static/{g}_idle_waiting_01',
    'idle_look_around': 'all_animations_max_motextr_static/{g}_idle_look_around_01',
    'walk_cool': 'all_animations_max_motextr_xy/{g}_walk_cool_01',
    'walk_stroll': 'all_animations_max_motextr_xy/{g}_walk_stroll_01',
    'walk_slow': 'all_animations_max_motextr_xy/{g}_walk_slow_01',
    'run_slow': 'all_animations_max_motextr_xy/{g}_run_slow_01',
    'walk_fast': 'all_animations_max_motextr_xy/{g}_walk_fast_01',
    'run_fast': 'all_animations_max_motextr_xy/{g}_run_fast_01',
}
# Extra full-body transitions are baked onto the protagonist's exact Rocketbox rig.
PLAYER_CLIPS = {
    'idle_breathe': 'all_animations_max_motextr_static/{g}_idle_breathe_01',
    'crouch_idle': 'all_animations_max_motextr_static/{g}_crouch_idle',
    'walk_fast': 'all_animations_max_motextr_xy/{g}_walk_fast_01',
    'run_fast': 'all_animations_max_motextr_xy/{g}_run_fast_01',
    'walk_start': 'all_animations_max_motextr_xy/{g}_walk_start',
    'walk_stop': 'all_animations_max_motextr_xy/{g}_walk_stop',
    'run_start': 'all_animations_max_motextr_xy/{g}_run_start',
    'run_stop': 'all_animations_max_motextr_xy/{g}_run_stop',
    'crouch_in': 'all_animations_max_motextr_xy/{g}_crouch_in',
    'crouch_out': 'all_animations_max_motextr_xy/{g}_crouch_out',
    'turn_left_90': 'all_animations_max_motextr_xyz/{g}_turn_left_90',
    'turn_right_90': 'all_animations_max_motextr_xyz/{g}_turn_right_90',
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

def repaint_outfit(armature, meshes):
    """Recolours the body texture: hoodie bands on torso and arms, black shorts to the knee."""
    bone_z = lambda name: next((armature.matrix_world @ b.head_local).z for b in armature.data.bones if b.name.endswith(name))
    hip, neck, knee = bone_z('Pelvis'), bone_z('Neck'), bone_z('L Calf')
    done = 0
    for mesh in meshes:
        uv = mesh.data.uv_layers.active
        if uv is None:
            continue
        for slot, material in enumerate(mesh.data.materials):
            if 'body' not in material.name.lower():
                continue
            bsdf = next(n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            image = bsdf.inputs['Base Color'].links[0].from_node.image
            w, h = image.size
            pixels = np.empty(w * h * 4, dtype=np.float32)
            image.pixels.foreach_get(pixels)
            pixels = pixels.reshape(h, w, 4)
            source = pixels.copy()
            names = [g.name for g in mesh.vertex_groups]
            mesh.data.calc_loop_triangles()
            for tri in mesh.data.loop_triangles:
                if tri.material_index != slot:
                    continue
                weights = {}
                for vi in tri.vertices:
                    for g in mesh.data.vertices[vi].groups:
                        weights[names[g.group]] = weights.get(names[g.group], 0) + g.weight
                bone = max(weights, key=weights.get) if weights else ''
                z = sum((mesh.matrix_world @ mesh.data.vertices[vi].co).z for vi in tri.vertices) / 3
                torso = any(k in bone for k in ('Spine', 'Clavicle', 'UpperArm', 'Forearm'))
                if torso:
                    t = (z - hip) / (neck - hip)
                    colour = (.56, .09, .08) if t > .56 else (.83, .77, .64) if t > .30 else (.06, .09, .19)
                elif any(k in bone for k in ('Pelvis', 'Thigh')) and z > knee + .02:
                    colour = (.05, .05, .055)
                else:
                    continue
                p = np.array([(uv.data[i].uv.x % 1 * w, uv.data[i].uv.y % 1 * h) for i in tri.loops])
                x0, y0 = np.maximum(np.floor(p.min(axis=0)).astype(int) - 1, 0)
                x1, y1 = np.minimum(np.ceil(p.max(axis=0)).astype(int) + 1, (w, h))
                gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
                (ax, ay), (bx, by), (cx, cy) = p
                det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
                if abs(det) < 1e-9:
                    continue
                l1 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / det
                l2 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / det
                inside = (l1 >= -.04) & (l2 >= -.04) & (1 - l1 - l2 >= -.04)
                lum = source[y0:y1, x0:x1, :3].mean(axis=2)
                shade = np.clip(.55 + lum * .7, .5, 1.15)[..., None]  # keep folds and seams
                region = pixels[y0:y1, x0:x1, :3]
                region[inside] = np.clip(shade * np.array(colour, dtype=np.float32), 0, 1)[inside]
                done += 1
            image.pixels.foreach_set(pixels.ravel())
            image.pack()
    print('OUTFIT_OK triangles', done)

def curve_sets(action):
    """F-curve collections of an action, for both layered (Blender 4.4+) and legacy actions."""
    if hasattr(action, 'layers') and len(action.layers):
        collections = []
        for layer in action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    curves = getattr(bag, 'fcurves', None)
                    if curves is not None:
                        collections.append(curves)
        return collections
    curves = getattr(action, 'fcurves', None)
    return [curves] if curves is not None else []

def action_bone_names(action):
    names = set()
    for curves in curve_sets(action):
        for curve in curves:
            if curve.data_path.startswith('pose.bones['):
                names.add(curve.data_path.split('pose.bones[', 1)[1].split(']', 1)[0].strip('"'))
    return names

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
    if name == PLAYER:
        repaint_outfit(armature, [o for o in objects if o.type == 'MESH'])
    armature.animation_data_clear()
    armature.animation_data_create()
    gender = 'f' if name.startswith('female') else 'm'
    clip_set = dict(CLIPS)
    clip_set.update(CROWD_CLIPS)
    if name == PLAYER:
        clip_set.update(PLAYER_CLIPS)
    for clip, path in clip_set.items():
        before = set(bpy.data.actions)
        imported = import_fbx(os.path.join(src, 'Assets', 'Animations', path.format(g=gender) + '.max.fbx'))
        rig = next((o for o in imported if o.type == 'ARMATURE'), None)
        action = rig.animation_data.action if rig and rig.animation_data else None
        if action is None:
            raise RuntimeError('Animation import produced no action: ' + clip + ' (' + path.format(g=gender) + ')')
        # FBX actions can contain slots for the armature plus helper objects.
        # Keep the exact slot Blender assigned to the imported armature, not an arbitrary helper slot.
        source_slot = getattr(rig.animation_data, 'action_slot', None)
        if getattr(action, 'slots', None) and source_slot is None:
            raise RuntimeError('Imported action has slots but no active armature slot: ' + clip)
        source_bones = action_bone_names(action)
        target_bones = {bone.name for bone in armature.data.bones}
        shared_bones = source_bones & target_bones
        if len(shared_bones) < 8:
            raise RuntimeError('Animation rig does not match avatar for ' + clip + ': ' + str(len(shared_bones)) + ' shared bones')
        if not any(len(curves) for curves in curve_sets(action)):
            raise RuntimeError('Animation has no F-curves: ' + clip)
        if name == 'male1':
            bone = rig.pose.bones.get('Bip01 L Thigh')
            first, last = (int(v) for v in action.frame_range)
            poses = []
            for frame in (first, (first + last) // 2):
                bpy.context.scene.frame_set(frame)
                poses.append([round(v, 3) for v in bone.matrix_basis.to_quaternion()] if bone else None)
            slots = []
            for slot in getattr(action, 'slots', []):
                count = rotations = 0
                try:
                    for layer in action.layers:
                        for action_strip in layer.strips:
                            bag = action_strip.channelbag(slot)
                            if bag:
                                for fc in bag.fcurves:
                                    if fc.data_path.startswith('pose.bones['):
                                        count += 1
                                        rotations += int(fc.data_path.endswith(('rotation_quaternion', 'rotation_euler', 'rotation_axis_angle')))
                except Exception as exc:
                    print('SLOT_INSPECT_WARNING', clip, slot.identifier, repr(exc))
                slots.append((slot.identifier, slot.target_id_type, count, rotations))
            print('SOURCE', clip, 'frames', first, last, 'thigh', poses, 'slots', slots, 'mode', bone.rotation_mode if bone else None)
        for obj in imported:
            bpy.data.objects.remove(obj, do_unlink=True)
        for extra in set(bpy.data.actions) - before - {action}:
            bpy.data.actions.remove(extra)
        action.name = clip
        remove_root_motion(action)
        track = armature.animation_data.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, int(action.frame_range[0]), action)
        if source_slot is not None:
            strip.action_slot = source_slot
        track.mute = False
    if len(armature.animation_data.nla_tracks) != len(clip_set):
        raise RuntimeError('Animation track count mismatch for ' + name + ': ' + str(len(armature.animation_data.nla_tracks)) + ' != ' + str(len(clip_set)))
    target = os.path.join(out, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=target, export_format='GLB', export_animations=True,
                              export_animation_mode='ACTIONS', export_image_format='AUTO')
    if not os.path.isfile(target) or os.path.getsize(target) < 100000:
        raise RuntimeError('GLB export missing or unexpectedly small: ' + target)
    print('CHARACTER_OK', name, os.path.getsize(target), 'tracks', len(armature.animation_data.nla_tracks))
