"""Sculpts the leaf on the home page: docs/leaf.sculta -> docs/web/public/leaf.bin.

Needs Sculta 0.5.1 (https://github.com/wrong-nebula/sculta):  SCULTA=/path/to/sculta python3 docs/leaf.py

leaf.bin is gzip: two u32 counts (vertices, indices), the tips of the 18 side veins as 3 f32 each
(left then right for each vein, from the stem), 16 bytes for each vertex, then the u16 indices.
A vertex is: position 3 x i16, flow u16, normal 3 x i8, kind u8, vein i16, t u16. `flow` is how far sap has
come from the stem, `vein` which side vein is nearest (negative on the left), `t` the way to the edge.
"""

import gzip
import json
import math
import os
import pathlib
import struct
import subprocess
import tempfile

HERE = pathlib.Path(__file__).parent
SIDES = (("l", -1), ("r", 1))
KINDS = {"half": 0, "mesh": 1, "link": 1, "twig": 2, "rib": 3}


# The same shapes as in leaf.sculta, to find where on the leaf a vertex is.
def wide(s): return 1.29 * math.sqrt(max(s, 0)) * (1 - s) * (1 + 0.35 * s * (1 - s))
def root(i): return 0.01 + i / 9 * (1.08 - 0.2 * i / 9)
def rise(i): return (1 - root(i)) * 0.42 * min(1, 0.12 + i * 0.3)
def up(i, t): return root(i) + rise(i) * t * (0.55 + 0.45 * t)
def x(s, t, d): return 0.194 * s * (s - 0.62) + d * t * wide(s)
def y(s, t, d): return 0.5 * max(s - 0.35, 0) ** 2 - 0.3 * t * wide(s) - 0.05 * t * t * math.sin(15 * s + 1.3 * d)
def z(s): return 1.806 * s - 0.855


def sculpt(names):
    """Runs Sculta on some parts, few enough for its limit on macro calls, and reads the GLB."""
    source = (HERE / "leaf.sculta").read_text() + "\n".join(names) + "\n"
    with tempfile.TemporaryDirectory() as folder:
        glb = pathlib.Path(folder) / "leaf.glb"
        # The veins lie in the blade, so parts cross on purpose: that is what --no-strict allows.
        run = subprocess.run([os.environ.get("SCULTA", "sculta"), "eval", "--scene", "--no-strict", "--out", glb, "-"],
                             input=source, text=True, capture_output=True)
        if not glb.exists(): raise SystemExit(run.stdout + run.stderr)
        data = glb.read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    doc, body = json.loads(data[20:20 + size]), data[28 + size:]

    def read(index):
        a = doc["accessors"][index]
        view = doc["bufferViews"][a["bufferView"]]
        width = {"SCALAR": 1, "VEC3": 3}[a["type"]]
        code = {5126: "f", 5125: "I", 5123: "H", 5121: "B"}[a["componentType"]]
        step = view.get("byteStride") or width * struct.calcsize(code)
        at = view.get("byteOffset", 0) + a.get("byteOffset", 0)
        rows = [struct.unpack_from(f"<{width}{code}", body, at + step * n) for n in range(a["count"])]
        return rows if width > 1 else [r[0] for r in rows]

    for node in doc["nodes"]:
        if "mesh" not in node: continue
        assert not {"translation", "rotation", "scale", "matrix"} & node.keys(), node["name"]
        for p in doc["meshes"][node["mesh"]]["primitives"]:
            yield node["name"], read(p["attributes"]["POSITION"]), read(p["attributes"]["NORMAL"]), read(p["indices"])


def bake(name, p):
    """(flow, vein, t) of a vertex; glTF has y up, so its height gives `s`."""
    s = (p[1] + 0.855) / 1.806
    if name.startswith("rib"): return s, 0.0, 0.0
    d = -1 if "_l" in name else 1
    t = min(max((p[0] - x(s, 0, d)) * d / max(wide(s), 0.02), 0), 1)
    if name.startswith("twig"): vein = float(name[6:])
    else:
        low, high = -2.0, 10.0
        for _ in range(24):
            mid = (low + high) / 2
            if up(mid, t) < s: low = mid
            else: high = mid
        vein = low
    return root(vein) + t * wide(s), d * (vein + 3), t


def main():
    batches = [[f"rib = rib(1)"] + [f"half_{n} = half({d})" for n, d in SIDES]]
    for n, d in SIDES:
        batches.append([f"twig_{n}{i} = twig({i}, {d})" for i in range(9)])
        for i in range(0, 8, 4):
            batches.append([f"mesh_{n}{k} = mesh({k}, {d})" for k in range(i, i + 4)])
        batches.append([f"link_{n}{k} = link({k}, {d})" for k in range(8)])
    vertices, indices, seen = bytearray(), [], {}
    clip = lambda v, most: max(-most, min(most, round(v * most)))
    for batch in batches:
        for name, points, normals, faces in sculpt(batch):
            slots = []
            for p, n in zip(points, normals):
                flow, vein, t = bake(name, p)
                row = struct.pack("<3hH3bBhH", *(clip(v, 32767) for v in p), round(min(max(flow / 1.6, 0), 1) * 65535),
                                  *(clip(v, 127) for v in n), KINDS[name.split("_")[0]], round(vein * 1024), round(t * 65535))
                if row not in seen:
                    seen[row] = len(vertices) // 16
                    vertices += row
                slots.append(seen[row])
            indices += [slots[f] for f in faces]
    count = len(vertices) // 16
    assert count < 65536, count
    tips = [c for i in range(9) for _, d in SIDES for c in (x(up(i, 1), 1, d), z(up(i, 1)), -y(up(i, 1), 1, d))]
    data = struct.pack("<2I54f", count, len(indices), *tips) + bytes(vertices) + struct.pack(f"<{len(indices)}H", *indices)
    out = HERE / "web/public/leaf.bin"
    out.write_bytes(gzip.compress(data, 9, mtime=0))
    print(f"{count} vertices, {len(indices) // 3} triangles, {out.stat().st_size // 1024} kB")


main()
