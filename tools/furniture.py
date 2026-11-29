"""Pack the verified tower interiors: python -B tools/furniture.py SCRATCH assets

Offline only: numpy==2.5.5, meshoptimizer==0.2.30a0, Pillow==13.0.0.
Each item's material ranges share bounds so the original parts stay registered.
"""
from io import BytesIO
import hashlib
import json
from pathlib import Path
import struct
import sys

import numpy as np
from PIL import Image
from meshoptimizer import simplify, SIMPLIFY_PRUNE
from props import checked, encode_part, mesh

# Disk tag, triangle budget, optional node and material full-match selectors.
MODELS = {
    'metal_office_desk': [('DESK', 620)],
    'steel_frame_shelves_01': [('RCK1', 380)],
    'steel_frame_shelves_02': [('RCK2', 380)],
    'steel_frame_shelves_03': [('RCK3', 650)],
    'modern_ceiling_lamp_01': [('CORD', 160, '.*', 'modern_ceiling_lamp_01'), ('GLOW', 220, '.*', '.*_glass')],
    'mounted_fluorescent_lights': [('RAIL', 100, '.*_b', 'mounted_fluorescent_lights'), ('TUBE', 100, '.*_b', '.*_glass')],
    'metal_stool_02': [('STUL', 360)],
    'CoffeeCart_01': [('CART', 620, '.*_cart'), ('BREW', 900, '.*_props'), ('CUPS', 220, '.*_mugs')],
    'WetFloorSign_01': [('SIGN', 170)],
    'wall_clock': [('DIAL', 320, 'wall_clock', 'wall_clock'), ('HAND', 120, '.*_hand')],
    'cardboard_box_01': [('BOXX', 180)],
    'modern_arm_chair_01': [('LEGS', 200, '.*', '.*_legs'), ('ARMS', 650, '.*', '.*_pillow')],
    'mid_century_lounge_chair': [('LNGE', 750)],
    'sofa_02': [('SOFA', 680)],
    'modern_coffee_table_01': [('TBL1', 360)],
    'modern_coffee_table_02': [('BASE', 300, '.*', '.*_base'), ('TBL2', 400, '.*', '.*_wood')],
    'modern_wooden_cabinet': [('CBNT', 720)],
}


def bookcase(width=1.62, height=1.96, depth=.39, shelves=3):
    """Reduced flat-back, two-column cabinet and bound volumes. Units are metres."""
    boards, books = [], []
    t, plinth = .038, .11
    boards.append((0, 0, 0, width, plinth, depth))
    boards.append((0, height - .06, 0, width, height, depth))
    boards.append((t, plinth, 0, width - t, height - .06, .018))
    for x in (0, (width - t) / 2, width - t):
        boards.append((x, plinth, .018, x + t, height - .06, depth))
    pitch = (height - plinth - .06) / (shelves + 1)
    for row in range(shelves + 1):
        y = plinth + row * pitch
        if row:
            boards.append((t, y - t, .018, width - t, y, depth - .015))
        for col in range(2):
            x = t + col * width / 2 + .015
            for i in range(3 + (row + col) % 3):
                w = .065 + .018 * ((i + row) % 3)
                books.append((x, y, depth - .235, x + w, y + pitch * (.64 + .08 * ((i + col) % 4)), depth - .03))
                x += w + .009

    def boxes(rects):
        v, f = [], []
        for x, y, z, X, Y, Z in rects:
            at = len(v)
            v.extend([(x,y,z),(X,y,z),(X,Y,z),(x,Y,z),(x,y,Z),(X,y,Z),(X,Y,Z),(x,Y,Z)])
            for a,b,c,d in [(3,2,1,0),(4,5,6,7),(0,4,7,3),(1,2,6,5),(3,7,6,2),(0,1,5,4)]:
                f.extend([[at+a,at+b,at+c],[at+a,at+c,at+d]])
        return np.array(v), np.array(f)
    return [('CASE', 800, *boxes(boards)), ('BOOK', 800, *boxes(books))]


def pack(source, assets):
    pins = json.loads(Path(__file__).with_name('furniture-sources.json').read_text())
    def read(name):
        return checked(source / name, pins[name])
    out = bytearray()
    count = 0
    def add(asset, groups):
        nonlocal count
        points = np.vstack([p for _, _, p, _ in groups]); bounds = (points.min(axis=0), points.max(axis=0))
        for tag, target, p, f in groups:
            source_count = len(f)
            if source_count > target:
                indices = np.ascontiguousarray(f.ravel(), dtype=np.uint32)
                reduced = np.empty_like(indices)
                size = simplify(reduced, indices, np.ascontiguousarray(p, dtype=np.float32),
                                target_index_count=target * 3, target_error=.018, options=SIMPLIFY_PRUNE)
                f = reduced[:size].reshape(-1, 3)
            # Encode the surviving silhouette with hard edges and size-correct normals.
            data, n, _, _ = encode_part(p, f, bounds)
            record = tag.encode('ascii') + data
            out.extend(record); count += 1
            print(asset, tag, source_count, n, len(record), hashlib.sha256(record).hexdigest())
    for asset, specs in MODELS.items():
        doc = json.loads(read(f'{asset}/{asset}_1k.gltf')); buf = read(f"{asset}/{doc['buffers'][0]['uri']}")
        add(asset, [(tag, target, *mesh(doc, buf, *(filters + ['.*','.*'])[:2])) for tag, target, *filters in specs])
    add('BookcaseThreeJS', bookcase())
    (assets / 'models/furniture.bin').write_bytes(b'FUR1' + struct.pack('<H', count) + out)
    # The detail shader expects colour modulation around 0.5 and normal XY in the
    # projected U,V basis. V points down on vertical faces, so invert OpenGL Y.
    for asset, label in [('Wood027', 'wood'), ('Leather025', 'leather')]:
        def image(channel):
            blob = read(f'bookcase/{asset}_1K-JPG_{channel}.jpg')
            return np.array(Image.open(BytesIO(blob)).convert('RGB').resize((256,256), Image.Resampling.LANCZOS))
        col = image('Color').astype(float); col = (col * (128 / col.mean(axis=(0,1)))).clip(0,255).astype('uint8')
        nr = image('NormalGL'); nr[:,:,1] = 255 - nr[:,:,1]; nr[:,:,2] = image('Roughness')[:,:,0]
        for suffix, values in [('color', col), ('nr', nr)]:
            Image.fromarray(values).save(assets / f'textures/meridian/furniture-{label}-{suffix}.webp', lossless=True, method=6)


if __name__ == '__main__':
    pack(*map(Path, sys.argv[1:]))
