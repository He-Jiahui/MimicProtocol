"""Append reduced outdoor fixtures to the original CAR1 ranges.

python tools/props.py SCRATCH/raw assets/models/vehicles.bin
Offline build dependencies: numpy==2.5.5, fast-simplification==0.2.0.
Use the Poly Haven files API's 1k glTF and its referenced .bin (no images).
"""

import argparse
import hashlib
import json
from pathlib import Path
import re
import struct

HERE = Path(__file__).parent
CAR_BYTES = 60468
CAR_SHA = "9782338b517dadc567e240246b9d4dce191f00c127050c907a61c4319a062623"
# Four-byte range id, API id, included scene nodes (full match), triangle target.
PARTS = [
    ("HOLE", "water_manhole_cover", ".*", 1200),
    ("CORD", "concrete_road_barrier_02", ".*", 260),
    ("SACK", "trashbag", ".*", 540),
    ("LAMP", "street_lamp_02", ".*", 760),
    ("SLAT", "modular_street_seating", "seat|seat_back", 340),
    ("LEGS", "modular_street_seating", "crossbar|legs_.*|suspended_support_01|back_support_.*|arm_rest_.*", 480),
    ("HYDR", "fire_hydrant", "fire_hydrant(?:_cap_0[123]|_chain)?", 2300),
    ("CAB1", "utility_box_01", ".*", 220),
    ("CAB2", "utility_box_02", ".*", 220),
    ("BINS", "metal_trash_can", "metal_trash_can(?:_handle_.*|_lid)?", 340),
    ("SCON", "security_light", ".*", 260),
    ("CLAY", "planter_pot_clay", ".*", 220),
    ("FLOD", "flood_lights", "flood_lights_floor_single_a_(?:light|support|handle)", 540),
    ("DOLY", "hand_truck", ".*", 500),
    ("CART", "industrial_storage_cart", ".*", 720),
    ("DRUM", "barrel_03", ".*", 200),
]


def checked(path, sha):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != sha:
        raise ValueError(f"Unexpected SHA-256 for {path.name}")
    return data


def accessor(doc, buf, i):
    import numpy as np

    a = doc["accessors"][i]
    view = doc["bufferViews"][a["bufferView"]]
    dtype = np.dtype({5126: "<f4", 5123: "<u2", 5125: "<u4"}[a["componentType"]])
    n = {"SCALAR": 1, "VEC3": 3}[a["type"]]
    return np.ndarray(
        (a["count"], n),
        dtype,
        buf,
        view.get("byteOffset", 0) + a.get("byteOffset", 0),
        (view.get("byteStride", dtype.itemsize * n), dtype.itemsize),
    )


def mesh(doc, buf, pattern, material=None):
    import numpy as np

    points, triangles, offset = [], [], 0
    for index in doc["scenes"][doc.get("scene", 0)]["nodes"]:
        node = doc["nodes"][index]
        if "mesh" not in node or not re.fullmatch(pattern, node["name"]):
            continue
        assert not node.get("children") and "matrix" not in node  # All pinned scenes are flat TRS.
        q = np.array(node.get("rotation", [0, 0, 0, 1]))
        xyz = q[:3]
        for p in doc["meshes"][node["mesh"]]["primitives"]:
            name = doc["materials"][p["material"]]["name"]
            if material is not None and not re.fullmatch(material, name):
                continue
            if material is None and name.endswith(("_glass", "_bulb")):
                continue  # The raid emitter supplies the lens and its light.
            v = accessor(doc, buf, p["attributes"]["POSITION"]) * np.array(node.get("scale", [1.0, 1.0, 1.0]))
            v += 2 * np.cross(xyz, np.cross(xyz, v) + q[3] * v)
            v += node.get("translation", [0, 0, 0])
            points.append(v)
            triangles.append(accessor(doc, buf, p["indices"]).astype(np.int32).reshape(-1, 3) + offset)
            offset += len(v)
    pts, weld = np.unique(np.vstack(points).round(7), axis=0, return_inverse=True)
    return pts, weld[np.vstack(triangles)].astype(np.int32)


def reduce_part(pos, faces, target):
    import numpy as np
    from fast_simplification import simplify

    # Reduce disconnected pieces separately: the cart's wheels and the hydrant's caps
    # otherwise disappear before the many tiny fasteners and chain links do.
    parent = list(range(len(pos)))

    def root(i):
        while i != parent[i]:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for a, b, c in faces:
        a, b, c = root(a), root(b), root(c)
        parent[b] = parent[c] = a
    groups = {}
    for tri in faces:
        groups.setdefault(root(tri[0]), []).append(tri)
    islands = []
    for tris in groups.values():
        verts, local = np.unique(tris, return_inverse=True)
        v = pos[verts]
        f = local.reshape(-1, 3)
        area = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1).sum()
        if area > 1e-9:
            islands.append((v, f, area**0.65))
    total = sum(weight for _, _, weight in islands)
    points, triangles, offset = [], [], 0
    for v, f, weight in islands:
        count = max(12, round(target * weight / total))
        if len(f) > count:
            v, f = simplify(v, f.astype(np.int32), target_count=count, agg=5)
        if len(f):
            points.append(v)
            triangles.append(f + offset)
            offset += len(v)
    return encode_part(np.vstack(points), np.vstack(triangles))


def encode_part(pos, faces, bounds=None):
    import numpy as np

    # Rebuild normals in metres; preserve hard edges at sheet-metal folds.
    pts = pos[faces]
    area = np.cross(pts[:, 1] - pts[:, 0], pts[:, 2] - pts[:, 0])
    length = np.linalg.norm(area, axis=1)
    valid = length > 1e-12
    faces, area = faces[valid], area[valid]
    unit = area / length[valid, None]
    adjacent = [[] for _ in pos]
    for i, tri in enumerate(faces):
        for j in tri:
            adjacent[j].append(i)
    lo, hi = bounds if bounds is not None else (pos.min(axis=0), pos.max(axis=0))
    size = hi - lo
    xyz = np.rint(32766 * ((pos - lo) / size - 0.5)).astype(int)
    vertices, indices = {}, []
    for i, tri in enumerate(faces):
        for j in tri:
            group = adjacent[j]
            smooth = (unit[group] @ unit[i]) > 0.70
            normal = area[group][smooth].sum(axis=0) * size
            key = struct.pack("<3h3b", *xyz[j], *np.rint(127 * normal / np.linalg.norm(normal)).astype(int))
            indices.append(vertices.setdefault(key, len(vertices)))
    assert len(faces) <= 4000 and len(indices) <= 65535
    return (
        struct.pack("<HH", len(vertices), len(indices))
        + b"".join(vertices)
        + struct.pack(f"<{len(indices)}H", *indices),
        len(faces),
        lo.round(4).tolist(),
        hi.round(4).tolist(),
    )


def section_end(data, start, magic):
    if data[start:start + 4] != magic:
        raise ValueError(f"Missing {magic!r} mesh section")
    count, = struct.unpack_from("<H", data, start + 4)
    at = start + 6
    for _ in range(count):
        verts, indices = struct.unpack_from("<HH", data, at + 4)
        at += 8 + verts * 9 + indices * 2
    if at > len(data):
        raise ValueError(f"Incomplete {magic!r} mesh section")
    return at


def build(source, output):
    existing = output.read_bytes()
    cars = existing[:CAR_BYTES]
    pins = json.loads((HERE / "props-sources.json").read_text())
    if hashlib.sha256(cars).hexdigest() != CAR_SHA:
        raise ValueError("Unexpected original CAR1 ranges")
    trailer = bytearray(b"PRP1" + struct.pack("<H", len(PARTS)))
    for tag, asset, pattern, target in PARTS:
        folder = source / asset
        filename = asset + "_1k.gltf"
        doc = json.loads(checked(folder / filename, pins[asset][filename]))
        filename = doc["buffers"][0]["uri"]
        buf = checked(folder / filename, pins[asset][filename])
        p, f = mesh(doc, buf, pattern)
        data, n, lo, hi = reduce_part(p, f, target)
        trailer += tag.encode("ascii") + data
        print(tag, asset, len(f), n, lo, hi)
    end = section_end(existing, CAR_BYTES, b"PRP1") if len(existing) > CAR_BYTES else CAR_BYTES
    output.write_bytes(cars + trailer + existing[end:])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("pack", type=Path)
    args = parser.parse_args()
    build(args.source, args.pack)
