"""Pack Kenney Car Kit 3.1: python3 tools/vehicles.py 'Car Kit/Models/OBJ format'."""
import argparse
import hashlib
import math
from pathlib import Path
import struct

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {'sedan': '0dd59d0baf81f4e4a3def755bc30ba1c74567c6ad1a6b9a53c79695c427654ee',
           'taxi': '06cc3743f76b8daf7c44e2931b86c7516949e60a7ebebe134e2c0f0a00445979'}


def material(group, uv, y):
    # OBJ UVs index columns and rows of the kit palette; substitute Meridian materials.
    col, row = int(uv[0] * 8), int(uv[1] * 4)
    if group.startswith('wheel'):
        return 3 if col == 2 else 2
    if row == 2:
        return 0  # enamel
    if row == 0:
        return {0: 1, 1: 4, 2: 5}[col]  # glass, headlights, tail lights
    return 6 if y > 1.30 else 2  # roof sign or grille, trim and plates


def pack(path):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != SOURCES[path.stem]:
        raise ValueError(f'Unexpected revision of {path.name}; see assets/CREDITS.md')
    positions, normals, uvs, parts = [], [], [], [[] for _ in range(7)]
    for line in data.decode().splitlines():
        tok = line.split()
        if not tok:
            continue
        if tok[0] == 'g':
            group = tok[1]
        elif tok[0] == 'v':
            positions.append(tuple(map(float, tok[1:4])))
        elif tok[0] == 'vn':
            normals.append(tuple(map(float, tok[1:4])))
        elif tok[0] == 'vt':
            uvs.append(tuple(map(float, tok[1:3])))
        elif tok[0] == 'f':
            a, b, c = [tuple(int(s) - 1 for s in v.split('/')) for v in tok[1:]]
            vertices = (a, b, c)
            y = sum(positions[p][1] for p, _, _ in vertices) / 3
            part = material(group, uvs[a[1]], y)
            parts[part].extend((p, n) for p, _, n in vertices)
    lo, hi = [list(map(f, zip(*positions))) for f in (min, max)]
    size = [b - a for a, b in zip(lo, hi)]
    out = bytearray()
    for part in parts:
        unique = dict.fromkeys(part)
        out += struct.pack('<HH', len(unique), len(part))
        for index, (p, n) in enumerate(unique):
            unique[p, n] = index
            xyz = [round(32766 * ((positions[p][k] - lo[k]) / size[k] - 0.5)) for k in range(3)]
            normal = [a * b for a, b in zip(normals[n], size)]
            out += struct.pack('<3h3b', *xyz, *(round(a / math.hypot(*normal) * 127) for a in normal))
        out += struct.pack(f'<{len(part)}H', *(unique[key] for key in part))
    return out


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source_dir', type=Path)
    args = parser.parse_args()
    path = ROOT / 'assets/models/vehicles.bin'
    cars = b'CAR1' + b''.join(pack(args.source_dir / (name + '.obj')) for name in SOURCES)
    # tools/props.py owns the PRP1 trailer. Rebuilding cars must not discard it.
    trailer = path.read_bytes()[len(cars):] if path.exists() else b''
    if trailer and not trailer.startswith(b'PRP1'):
        raise ValueError('Unexpected outdoor mesh trailer')
    path.write_bytes(cars + trailer)
