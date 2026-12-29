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
    print('GLB', path, len(data), 'tris', tris, 'local', [round(h - l, 2) for l, h in zip(lo, hi)],
          'images', len(doc.get('images', [])), 'ext', doc.get('extensionsRequired', []),
          'nodes', [x.get('name') for x in doc.get('nodes', [])][:14],
          'roots', [{k: v for k, v in x.items() if k in ('rotation', 'scale')} for x in doc.get('nodes', [])][:3])
