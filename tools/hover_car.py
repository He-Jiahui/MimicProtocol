"""Pack the exterior of the pinned CyberCity car. See assets/CREDITS.md for inputs.

python tools/hover_car.py SCRATCH/car.glb assets/models/vehicles.bin
Offline dependencies: numpy==2.5.5, meshoptimizer==0.2.30a0.
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct

from props import CAR_BYTES, CAR_SHA, accessor, checked, section_end

CAR_GLB_SHA = 'ea337409b84de594cc01372b152943ef41c459881980f18087e6cdcc7c402941'
# The opaque canopy hides the seats, instrument screens, cockpit lining and child yoke.
# Keep only exterior materials; group small details by their treatment on the display.
RANGES = [
    ('HULL', ['CC_CarPaint'], 2100),
    ('CNPY', ['CC_CarGlass'], 520),
    ('TRIM', ['CC_CarTrim', 'CC_CarChrome'], 1150),
    ('LENS', ['CC_HeadLight', 'CC_CarNeon'], 820),
    ('TAIL', ['CC_TailLight', 'CC_CarMarker', 'CC_Thruster'], 310),
]


def pack(path):
    data = checked(path, CAR_GLB_SHA)
    import numpy as np
    from meshoptimizer import simplify
    from meshoptimizer.simplifier import SIMPLIFY_PRUNE

    length, = struct.unpack_from('<I', data, 12)
    doc = json.loads(data[20:20 + length])
    buf = memoryview(data)[28 + length:]
    root, = doc['scenes'][doc['scene']]['nodes']
    node = doc['nodes'][root]  # V0_HoverCar uses identity TRS and +X points forward.
    parts = {}
    for p in doc['meshes'][node['mesh']]['primitives']:
        name = doc['materials'][p['material']]['name']
        parts[name] = (accessor(doc, buf, p['attributes']['POSITION']),
                       accessor(doc, buf, p['attributes']['NORMAL']),
                       accessor(doc, buf, p['indices']).ravel())
    exterior = np.vstack([parts[name][0] for _, names, _ in RANGES for name in names])
    bounds = exterior.min(axis=0).astype(float), exterior.max(axis=0).astype(float)
    section = bytearray(b'HOV1' + struct.pack('<H', len(RANGES)))
    for tag, names, target in RANGES:
        locations, normals, faces, offset = [], [], [], 0
        for name in names:
            pos, nrm, idx = parts[name]
            locations.append(pos)
            normals.append(nrm)
            faces.append(idx.astype(np.uint32) + offset)
            offset += len(pos)
        pos, nrm, idx = np.vstack(locations), np.vstack(normals), np.concatenate(faces)
        result = np.empty_like(idx)
        count = simplify(result, idx, pos, target_index_count=target * 3, target_error=0.0035, options=SIMPLIFY_PRUNE)
        used, local = np.unique(result[:count], return_inverse=True)
        # Normalize all parts together. Inverse-scale lighting restores the source normals.
        lo, hi = bounds
        xyz = np.rint(32766 * ((pos[used] - lo) / (hi - lo) - 0.5)).astype('<i2')
        norm = nrm[used] * (hi - lo)
        norm = np.rint(127 * norm / np.linalg.norm(norm, axis=1)[:, None]).astype('i1')
        vertices = np.empty(len(used), dtype=[('xyz', '<i2', 3), ('normal', 'i1', 3)])
        vertices['xyz'], vertices['normal'] = xyz, norm
        packed = struct.pack('<HH', len(used), count) + vertices.tobytes() + local.astype('<u2').tobytes()
        section += tag.encode('ascii') + packed
        print(f'{tag}: {len(idx)//3} -> {count//3} triangles, {len(packed)} bytes')
    return section


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('glb', type=Path)
    parser.add_argument('pack', type=Path)
    args = parser.parse_args()
    section = pack(args.glb)
    city = args.pack.read_bytes()
    if hashlib.sha256(city[:CAR_BYTES]).hexdigest() != CAR_SHA:
        raise ValueError('Unexpected original CAR1 ranges')
    at = section_end(city, CAR_BYTES, b'PRP1')
    if at != len(city) and section_end(city, at, b'HOV1') != len(city):
        raise ValueError('Unexpected data after the hover display')
    args.pack.write_bytes(city[:at] + section)
