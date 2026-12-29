#!/usr/bin/env python3
"""Prints size, triangles, nodes and textures of GLB files (used in the build log)."""
import json, struct, sys
for path in sys.argv[1:]:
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
    normalized = path.replace('\\\\', '/')
    if '/characters/' in normalized and not {'idle', 'walk', 'run', 'talk'}.issubset(clips):
        raise SystemExit('Character GLB is missing required clips: ' + path + ' -> ' + repr(sorted(clips)))
    if '/characters/' in normalized and channels < 20:
        raise SystemExit('Character GLB has too few animation channels: ' + path)
