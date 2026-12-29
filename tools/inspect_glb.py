#!/usr/bin/env python3
"""Prints size, triangles, nodes and textures of GLB files (used in the build log)."""
import json, struct, sys
allow_locomotion_only = '--allow-locomotion-only' in sys.argv
paths = [p for p in sys.argv[1:] if p != '--allow-locomotion-only']
for path in paths:
    data = open(path, 'rb').read()
    if data[:4] != b'glTF':
        print('GLB', path, 'NOT A GLB', data[:60]); continue
    n = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20 + n])
    acc = doc.get('accessors', [])
    lo, hi, tris = [1e9] * 3, [-1e9] * 3, 0
    for mesh in doc.get('meshes', []):
        for p in mesh['primitives']:
            a = acc[p['attributes']['POSITION']]
            lo = [min(x, y) for x, y in zip(lo, a.get('min', lo))]
            hi = [max(x, y) for x, y in zip(hi, a.get('max', hi))]
            tris += acc[p['indices']]['count'] // 3 if 'indices' in p else a['count'] // 3
    animations = doc.get('animations', [])
    clips = {a.get('name', '').lower() for a in animations}
    channels = sum(len(a.get('channels', [])) for a in animations)
    print('GLB', path, len(data), 'tris', tris, 'local', [round(h - l, 2) for l, h in zip(lo, hi)],
          'images', len(doc.get('images', [])), 'animations', sorted(clips), 'channels', channels,
          'ext', doc.get('extensionsRequired', []),
          'nodes', [x.get('name') for x in doc.get('nodes', [])][:14])
    # How much each clip really moves: duration and rotation channels whose values change.
    blob = data[20 + n + 8:]
    def values(index):
        a = acc[index]; view = doc['bufferViews'][a['bufferView']]
        size = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        if a['componentType'] != 5126:
            return []
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        flat = struct.unpack_from('<%df' % (a['count'] * size), blob, start)
        return [flat[i:i + size] for i in range(0, len(flat), size)]
    for clip in animations:
        seconds, moving, total = 0, 0, 0
        for channel in clip['channels']:
            sampler = clip['samplers'][channel['sampler']]
            seconds = max(seconds, acc[sampler['input']].get('max', [0])[0])
            if channel['target']['path'] != 'rotation':
                continue
            keys = values(sampler['output']); total += 1
            if keys and max(abs(x - y) for key in keys for x, y in zip(key, keys[0])) > .02:
                moving += 1
        if '/characters/' in path.replace('\\', '/'):
            print('CLIP', path.rsplit('/', 1)[-1], clip.get('name'), 'seconds', round(seconds, 2), 'moving', moving, 'of', total)
    normalized = path.replace('\\\\', '/')
    required = {'walk', 'run'} if allow_locomotion_only and 'cc0-' in path else {'idle', 'walk', 'run', 'talk'}
    if '/characters/' in normalized and not required.issubset(clips):
        raise SystemExit('Character GLB is missing required clips: ' + path + ' -> ' + repr(sorted(clips)))
    if '/characters/' in normalized and channels < 20:
        raise SystemExit('Character GLB has too few animation channels: ' + path)
