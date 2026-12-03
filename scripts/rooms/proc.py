"""
The pieces build.py draws itself, for the styles whose furniture no free model library has
(a Riad's seddari banquette, leather poufs, a brass tray table, a kilim, a carved cedar console;
a Japandi fluted oak sideboard, low linen sofa, low oak table, floor cushions and jute rug).

A layout piece with "proc": "<name>" (and its "args") is built here instead of loaded. Each
builder returns one mesh object in Blender units (metres), its footprint centred on the origin,
standing on z = 0, its front towards -y (as build.py expects of a loaded model), with UV set 0
laid out at the real size of its surfaces so a scan repeats at its true scale.

Materials are image textures only (the glTF exporter keeps nothing else): CC0 surface scans
(sources.json "textures", fetched to .cache/tex/) recoloured here, a kilim drawn here, and the
carving: one height field of a carved eight-point star lattice (khatam), turned into a normal map
here, which the cedar panels and the engraved tray use, and the studio's code-built cedar too
(public/materials/cedar-carving-normal.webp, written by pack.mjs).
"""

import math
import os

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, ".cache", "tex")
OUT = os.path.join(HERE, "out")
TEX_OUT = os.path.join(OUT, "tex")
os.makedirs(TEX_OUT, exist_ok=True)

scene = bpy.context.scene


# ── images ───────────────────────────────────────────────────

def _save(name, rgba, size=None, color=True):
    """rgba: float array (h, w, 4), row 0 at the bottom (Blender's order)"""
    h, w = rgba.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.colorspace_settings.name = "sRGB" if color else "Non-Color"
    img.pixels = rgba.astype(np.float32).ravel()
    img.filepath_raw = os.path.join(TEX_OUT, f"{name}.png")
    img.file_format = "PNG"
    img.save()
    return img


def _read(path, color):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = "sRGB" if color else "Non-Color"
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    return img, px


def recoloured(scan, name, rgb, contrast=1.0):
    """A scan's colour map turned to `rgb` (sRGB 0-1), keeping its weave: its light and dark
    become the new colour's, around the scan's mean brightness."""
    _, px = _read(os.path.join(TEX, scan, "color.jpg"), True)
    lum = px[..., :3] @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    k = 1 + (lum / max(lum.mean(), 1e-4) - 1) * contrast
    out = np.empty_like(px)
    out[..., :3] = np.clip(k[..., None] * np.array(rgb, dtype=np.float32), 0, 1)
    out[..., 3] = 1
    return _save(name, out, px.shape[0])


def scan_map(scan, which):
    img = bpy.data.images.load(os.path.join(TEX, scan, f"{which}.jpg"), check_existing=True)
    img.colorspace_settings.name = "Non-Color"
    return img


def _smooth(x, e0, e1):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def carving_height(n=512):
    """One tile of a carved cedar lattice: an eight-point star (two squares, one turned 45°)
    with a raised strap round it, a rosette in its heart, and the straps running on to the
    neighbouring tiles' stars along the diagonals. Heights 0 (cut deepest) to 1 (the face)."""
    t = (np.arange(n) + 0.5) / n - 0.5
    u, v = np.meshgrid(t, t)
    sq = np.maximum(np.abs(u), np.abs(v))
    r = (u - v) / math.sqrt(2), (u + v) / math.sqrt(2)
    sq45 = np.maximum(np.abs(r[0]), np.abs(r[1]))
    star = np.minimum(sq, sq45) - 0.27  # 0 on the star's outline
    # a strap is a rounded bead, so the light rolls over it
    bead = lambda d, w: np.sqrt(np.clip(1 - (d / w) ** 2, 0, 1))
    strap = bead(star, 0.035)
    # the lattice between stars: the diagonals, from corner to corner
    diag = np.minimum(np.abs(np.abs(u) - np.abs(v)), 1)
    outside = star > 0
    link = bead(diag / math.sqrt(2), 0.035) * outside
    # the rosette: eight petals round a boss
    rr = np.hypot(u, v)
    ang = np.arctan2(v, u)
    petal = (0.5 + 0.5 * np.cos(8 * ang)) * (1 - _smooth(rr, 0.06, 0.15))
    boss = 1 - _smooth(rr, 0.03, 0.05)
    # the ground between the straps is dished: cut down, deepest in the middle of each field
    field = 0.2 + 0.25 * _smooth(np.abs(star), 0.03, 0.14)
    h = np.maximum.reduce([field, 0.2 + 0.8 * strap, 0.2 + 0.8 * link, 0.4 + 0.4 * petal * (star < 0), boss * 0.9])
    # a gouge leaves soft edges: blur a little (wrapping, so the tile still repeats)
    for _ in range(3):
        h = sum(np.roll(np.roll(h, dy, 0), dx, 1) for dy in (-2, 0, 2) for dx in (-2, 0, 2)) / 9
    return h


def normal_from_height(h, strength):
    """tangent-space normal (OpenGL), wrapping at the edges so the tile repeats"""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    ln = np.sqrt(dx * dx + dy * dy + 1)
    out = np.empty(h.shape + (4,), dtype=np.float32)
    out[..., 0] = -dx / ln * 0.5 + 0.5
    out[..., 1] = -dy / ln * 0.5 + 0.5
    out[..., 2] = 1 / ln * 0.5 + 0.5
    out[..., 3] = 1
    return out


_cache = {}


def carving_normal():
    if "carving" not in _cache:
        h = carving_height()
        img = _save("cedar-carving-normal", normal_from_height(h, 40), h.shape[0], color=False)
        _cache["carving"] = img
    return _cache["carving"]


def kilim(n=1024):
    """A flat-woven kilim: rows of stepped diamonds in madder, indigo and saffron on ivory,
    a border band, and the weft's fine stripes."""
    ivory, madder, indigo, saffron, umber = (np.array(c, dtype=np.float32) for c in (
        (0.86, 0.80, 0.68), (0.55, 0.16, 0.10), (0.16, 0.20, 0.33), (0.80, 0.56, 0.18), (0.28, 0.17, 0.11)))
    y, x = np.mgrid[0:n, 0:n] / n
    out = np.empty((n, n, 3), dtype=np.float32)
    out[:] = madder
    # the field: stepped diamonds, 4 across and 6 down, stepped to the weave
    step = 1 / 96
    fx, fy = np.floor(x / step) * step, np.floor(y / step) * step
    cx, cy = (fx * 4) % 1 - 0.5, (fy * 6) % 1 - 0.5
    d = np.abs(cx) + np.abs(cy)
    out[d < 0.42] = ivory
    out[d < 0.3] = indigo
    out[d < 0.18] = saffron
    out[d < 0.07] = umber
    # the border: a band of ivory with small madder teeth, then umber
    edge = np.minimum.reduce([x, y, 1 - x, 1 - y])
    out[edge < 0.08] = ivory
    teeth = (np.abs(((fx + fy) * 24) % 1 - 0.5) < 0.2) & (edge < 0.08) & (edge > 0.035)
    out[teeth] = madder
    out[edge < 0.03] = umber
    # weft stripes and a little wear
    rng = np.random.default_rng(7)
    weft = 0.94 + 0.06 * np.sin(y * n * math.pi * 0.5) + rng.normal(0, 0.025, (n, n))
    out *= weft[..., None]
    rgba = np.concatenate([np.clip(out, 0, 1), np.ones((n, n, 1), np.float32)], axis=2)
    return _save("kilim-color", rgba, n)


# ── materials ────────────────────────────────────────────────

def textured(name, color=None, rgb=(0.8, 0.8, 0.8), rough=0.8, rough_map=None, normal=None, normal_strength=1.0, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if color is not None:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = color
        nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
    else:
        p.inputs["Base Color"].default_value = (*rgb, 1)
    if rough_map is not None:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = rough_map
        nt.links.new(t.outputs["Color"], p.inputs["Roughness"])
    if normal is not None:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = normal
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal_strength
        nt.links.new(t.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    return m


def scanned(name, scan, rgb, contrast=1.0, normal_strength=1.0):
    return textured(name, color=recoloured(scan, f"{name}-color", rgb, contrast),
                    rough_map=scan_map(scan, "rough"), normal=scan_map(scan, "normal"), normal_strength=normal_strength)


def mats():
    if "mats" not in _cache:
        _cache["mats"] = {
            "cedar": scanned("cedar", "japanese_cedar_planks", (0.42, 0.25, 0.14), 0.8),
            "carved": textured("cedar-carved", color=recoloured("japanese_cedar_planks", "cedar-carved-color", (0.38, 0.22, 0.12), 0.5),
                               rough=0.7, normal=carving_normal(), normal_strength=1.0),
            "velvet": scanned("velvet", "velour_velvet", (0.48, 0.17, 0.11), 1.0),
            "jacquard": scanned("jacquard", "quatrefoil_jacquard_fabric", (0.80, 0.55, 0.20), 1.2),
            "leather": textured("leather", color=bpy.data.images.load(os.path.join(TEX, "fabric_leather_02", "color.jpg")),
                                rough_map=scan_map("fabric_leather_02", "rough"), normal=scan_map("fabric_leather_02", "normal")),
            "brass": textured("brass", rgb=(0.80, 0.60, 0.30), rough=0.3, metal=1.0, normal=carving_normal(), normal_strength=0.25),
            "brass-plain": textured("brass-plain", rgb=(0.80, 0.60, 0.30), rough=0.35, metal=1.0),
            "kilim": textured("kilim", color=kilim(), rough=1.0, normal=scan_map("quatrefoil_jacquard_fabric", "normal"), normal_strength=0.5),
            # Japandi: pale oak, oatmeal linen, a charcoal linen, a jute weave
            "oak": scanned("oak", "white_oak_veneer", (0.74, 0.60, 0.44), 0.8, 0.6),
            "oak-dark": scanned("oak-dark", "white_oak_veneer", (0.30, 0.22, 0.16), 0.9, 0.6),
            "linen": scanned("linen", "rough_linen", (0.78, 0.73, 0.64), 0.8),
            "linen-charcoal": scanned("linen-charcoal", "rough_linen", (0.36, 0.33, 0.30), 0.8),
            "jute": scanned("jute", "hessian_380", (0.62, 0.52, 0.38), 1.1),
            # Minimal: pale limestone, warm white linen, a stone-grey linen, cream wool, matte black steel
            "stone": scanned("stone", "clay_plaster", (0.84, 0.80, 0.73), 0.5, 0.5),
            "linen-white": scanned("linen-white", "rough_linen", (0.90, 0.87, 0.81), 0.7),
            "linen-stone": scanned("linen-stone", "rough_linen", (0.66, 0.62, 0.56), 0.8),
            "wool": scanned("wool", "rough_linen", (0.86, 0.83, 0.77), 0.5, 0.6),
            "steel": textured("steel", rgb=(0.035, 0.035, 0.035), rough=0.5, metal=0.6),
            # the lived-in throws of the Moderne sets: a rust linen. Colour map only: the scan's
            # normal and roughness maps cost 540 KB, pushed the living set over its 5 MB budget,
            # and do not show at studio distance; the draped folds carry the shape.
            "linen-rust": textured("linen-rust", color=recoloured("rough_linen", "linen-rust-color", (0.56, 0.28, 0.17), 0.9), rough=0.9),
        }
    return _cache["mats"]


# ── geometry ─────────────────────────────────────────────────

class Part:
    """Gathers boxes, lathes and such into one bmesh, each face with its material slot and
    UV set 0 at world scale (`tile` metres per repeat of its texture)."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        # 1 on verts already placed: bmesh ops use .tag themselves, so it can't mark them
        self.placed = self.bm.verts.layers.int.new("placed")
        self.slots = []

    def slot(self, m):
        if m not in self.slots:
            self.slots.append(m)
        return self.slots.index(m)

    def _project(self, faces, tile, mat):
        """box projection: each face takes the two axes across its normal"""
        i = self.slot(mat)
        for f in faces:
            f.material_index = i
            n = f.normal
            ax = max(range(3), key=lambda k: abs(n[k]))
            a, b = [(1, 2), (0, 2), (0, 1)][ax]
            for loop in f.loops:
                co = loop.vert.co
                loop[self.uv].uv = (co[a] / tile, co[b] / tile)

    def box(self, at, size, mat, tile=0.5, bevel=0.0, segments=2, rot=None):
        res = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = res["verts"]
        bmesh.ops.scale(self.bm, vec=Vector(size), verts=verts)
        if bevel > 0:
            edges = list({e for v in verts for e in v.link_edges})
            bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=segments, affect="EDGES", profile=0.5)
        # this box's verts, bevelled or not: everything not yet placed
        new = [v for v in self.bm.verts if not v[self.placed]]
        if rot is not None:
            bmesh.ops.rotate(self.bm, verts=new, cent=Vector((0, 0, 0)), matrix=rot)
        bmesh.ops.translate(self.bm, vec=Vector(at), verts=new)
        faces = list({f for v in new for f in v.link_faces})
        self.bm.normal_update()
        self._project(faces, tile, mat)
        for v in new:
            v[self.placed] = 1
        return faces

    def lathe(self, profile, mat, at=(0, 0, 0), segments=40, tile=0.5, cap_top=True):
        """profile: [(r, z)] from bottom to top; u runs round at its true length"""
        rings = []
        for r, z in profile:
            rings.append([self.bm.verts.new((at[0] + r * math.cos(2 * math.pi * k / segments),
                                             at[1] + r * math.sin(2 * math.pi * k / segments), at[2] + z))
                          for k in range(segments)])
        faces = []
        i = self.slot(mat)
        # along the profile, at its true length, for v
        vs = [0.0]
        for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
            vs.append(vs[-1] + math.hypot(r1 - r0, z1 - z0))
        for j in range(len(rings) - 1):
            for k in range(segments):
                k1 = (k + 1) % segments
                f = self.bm.faces.new((rings[j][k], rings[j][k1], rings[j + 1][k1], rings[j + 1][k]))
                f.material_index = i
                rmid = max((profile[j][0] + profile[j + 1][0]) / 2, 0.05)
                circ = 2 * math.pi * rmid
                for loop, (kk, jj) in zip(f.loops, ((k, j), (k + 1, j), (k + 1, j + 1), (k, j + 1))):
                    loop[self.uv].uv = (kk / segments * circ / tile, vs[jj] / tile)
                faces.append(f)
        if cap_top and profile[-1][0] > 0:
            f = self.bm.faces.new(rings[-1])
            f.material_index = i
            for loop in f.loops:
                loop[self.uv].uv = (loop.vert.co.x / tile, loop.vert.co.y / tile)
            faces.append(f)
        for ring in rings:
            for v in ring:
                v[self.placed] = 1
        return faces

    def finish(self, smooth=False):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
        self.bm.normal_update()
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.slots:
            me.materials.append(m)
        if smooth:
            for poly in me.polygons:
                poly.use_smooth = True
        ob = bpy.data.objects.new(self.name, me)
        scene.collection.objects.link(ob)
        return ob


# ── the pieces ───────────────────────────────────────────────

def cedar_console(width=1.3, depth=0.4, height=0.84):
    """A cedar console: a top with a moulded edge, a carcass with two carved doors between
    stiles, on a plinth with short feet."""
    m = mats()
    p = Part("cedar_console")
    top = 0.04
    p.box((0, 0, height - top / 2), (width, depth, top), m["cedar"], bevel=0.008)
    body_w, body_d, z0 = width - 0.08, depth - 0.05, 0.14
    zb = height - top
    p.box((0, 0.01, (z0 + zb) / 2), (body_w, body_d, zb - z0), m["cedar"])
    # the carved doors, a little proud of the carcass, framed by stiles and rails
    door_w = (body_w - 0.12) / 2
    fy = -body_d / 2 + 0.01 - 0.006
    for sx in (-1, 1):
        p.box((sx * (door_w / 2 + 0.02), fy, (z0 + zb) / 2), (door_w, 0.012, zb - z0 - 0.08), m["carved"], tile=0.22)
    p.box((0, fy - 0.004, (z0 + zb) / 2), (0.03, 0.02, zb - z0 - 0.04), m["cedar"])
    # a brass ring pull on each door
    for sx in (-1, 1):
        p.box((sx * 0.06, fy - 0.014, (z0 + zb) / 2 + 0.05), (0.012, 0.012, 0.05), m["brass-plain"])
    # plinth and feet
    p.box((0, 0.01, z0 - 0.02), (body_w + 0.02, body_d + 0.02, 0.04), m["cedar"], bevel=0.005)
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.box((sx * (body_w / 2 - 0.04), 0.01 + sy * (body_d / 2 - 0.04), 0.05), (0.06, 0.06, 0.1), m["cedar"])
    return p.finish()


def seddari(length=2.5, depth=0.8, cushions=4):
    """A Moroccan banquette: a cedar base, a velvet mattress, saffron jacquard back cushions
    leaning on the wall behind (+y), and a bolster at each end."""
    m = mats()
    p = Part("seddari")
    base = 0.12
    p.box((0, 0, base / 2), (length, depth, base), m["cedar"], bevel=0.006)
    seat = 0.2
    p.box((0, 0, base + seat / 2), (length - 0.02, depth - 0.02, seat), m["velvet"], tile=0.6, bevel=0.05, segments=3)
    cw = (length - 0.04) / cushions
    tilt = Matrix.Rotation(math.radians(-12), 3, "X")
    for i in range(cushions):
        x = -length / 2 + 0.02 + cw * (i + 0.5)
        p.box((x, depth / 2 - 0.13, base + seat + 0.21), (cw - 0.02, 0.17, 0.44), m["jacquard"], tile=0.45, bevel=0.07, segments=3, rot=tilt)
    # bolsters lying across the ends
    for sx in (-1, 1):
        prof = [(0, 0), (0.1, 0.0), (0.115, 0.03), (0.115, depth - 0.3), (0.1, depth - 0.27), (0, depth - 0.27)]
        faces = p.lathe(prof, m["velvet"], segments=24, tile=0.6, cap_top=False)
        verts = list({v for f in faces for v in f.verts})
        bmesh.ops.rotate(p.bm, verts=verts, cent=Vector((0, 0, 0)), matrix=Matrix.Rotation(math.radians(-90), 3, "X"))
        bmesh.ops.translate(p.bm, vec=Vector((sx * (length / 2 - 0.13), -depth / 2 + 0.08, base + seat + 0.1)), verts=verts)
    return p.finish(smooth=True)


def pouf(diameter=0.5, height=0.34):
    """A round leather pouf: full sides bulging, a soft crown."""
    m = mats()
    p = Part("pouf")
    r = diameter / 2
    prof = []
    for i in range(11):
        t = i / 10
        prof.append((r * (0.9 + 0.1 * math.sin(math.pi * t)), height * 0.88 * t))
    for i in range(1, 7):
        t = i / 6
        prof.append((r * 0.9 * math.cos(t * math.pi / 2) ** 0.7, height * 0.88 + height * 0.12 * math.sin(t * math.pi / 2)))
    prof[-1] = (0, height)
    p.lathe([(0, 0)] + prof, m["leather"], segments=40, tile=0.6, cap_top=False)
    return p.finish(smooth=True)


def tray_table(diameter=0.72, height=0.46):
    """An engraved brass tray on a folding cedar stand (two pairs of crossed legs)."""
    m = mats()
    p = Part("tray_table")
    r = diameter / 2
    # the tray: a flat disc with a raised rim
    prof = [(0, height - 0.004), (r - 0.03, height - 0.004), (r, height + 0.01), (r + 0.004, height + 0.032),
            (r - 0.004, height + 0.032), (r - 0.012, height + 0.012), (r - 0.034, height + 0.002), (0, height + 0.002)]
    p.lathe(prof, m["brass"], segments=56, tile=0.24, cap_top=False)
    # the stand: four legs, crossed in pairs, under the tray
    leg = math.hypot(height - 0.01, r * 1.1)
    lean = math.atan2(r * 1.1, height - 0.01)
    for axis in ("X", "Y"):
        for s in (-1, 1):
            rot = Matrix.Rotation(s * lean, 3, "Y" if axis == "X" else "X")
            p.box((0, 0, (height - 0.01) / 2), (0.03, 0.03, leg), m["cedar"], tile=0.4, rot=rot)
    # straps holding each pair at the top
    for axis in ("X", "Y"):
        size = (r * 1.2, 0.02, 0.05) if axis == "X" else (0.02, r * 1.2, 0.05)
        for s in (-1, 1):
            off = (0, s * r * 0.55, height - 0.04) if axis == "X" else (s * r * 0.55, 0, height - 0.04)
            p.box(off, size, m["cedar"], tile=0.4)
    return p.finish()


def kilim_rug(width=2.6, depth=1.7):
    m = mats()
    p = Part("kilim")
    faces = p.box((0, 0, 0.003), (width, depth, 0.006), m["kilim"], tile=1)
    # the weave once across the rug: its own UVs, 0-1 over the top
    for f in faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[p.uv].uv = (co.x / width + 0.5, co.y / depth + 0.5)
    return p.finish()


# ── Japandi ──────────────────────────────────────────────────

def oak_sideboard(width=1.3, depth=0.4, height=0.84):
    """A pale oak sideboard on slender legs, its doors fluted: a row of rounded vertical
    slats, with a dark oak shadow gap where the two doors meet."""
    m = mats()
    p = Part("oak_sideboard")
    top, legs = 0.03, 0.2
    p.box((0, 0, height - top / 2), (width, depth, top), m["oak"], tile=1.2, bevel=0.004)
    body_w, body_d = width - 0.02, depth - 0.02
    zb = height - top
    p.box((0, 0.01, (legs + zb) / 2), (body_w, body_d - 0.02, zb - legs), m["oak"], tile=1.2)
    fy = -body_d / 2 + 0.01 - 0.008
    slat, gap = 0.028, 0.006
    n = int((body_w - 0.04) / (slat + gap))
    x0 = -(n * (slat + gap) - gap) / 2 + slat / 2
    for i in range(n):
        x = x0 + i * (slat + gap)
        if abs(x) < (slat + gap) / 2:
            continue
        p.box((x, fy, (legs + zb) / 2), (slat, 0.016, zb - legs - 0.02), m["oak"], tile=0.9, bevel=0.006, segments=2)
    p.box((0, fy + 0.004, (legs + zb) / 2), (slat + gap, 0.012, zb - legs - 0.02), m["oak-dark"], tile=0.5)
    # the legs, a little in from the corners, slightly splayed
    for sx in (-1, 1):
        for sy in (-1, 1):
            rot = Matrix.Rotation(math.radians(4 * sx), 3, "Y") @ Matrix.Rotation(math.radians(-4 * sy), 3, "X")
            p.box((sx * (body_w / 2 - 0.06), 0.01 + sy * (body_d / 2 - 0.05), legs / 2 + 0.002), (0.034, 0.034, legs + 0.004), m["oak"], tile=0.6, rot=rot)
    return p.finish()


def low_sofa(length=2.2, depth=0.9):
    """A low sofa: an oak plinth frame on short legs, oatmeal linen seat and back cushions,
    rolled linen arms, and a charcoal linen cushion."""
    m = mats()
    p = Part("low_sofa")
    frame_h, legs = 0.1, 0.08
    p.box((0, 0, legs + frame_h / 2), (length, depth, frame_h), m["oak"], tile=1.2, bevel=0.01)
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.box((sx * (length / 2 - 0.08), sy * (depth / 2 - 0.08), legs / 2), (0.05, 0.05, legs), m["oak"], tile=0.6)
    z = legs + frame_h
    # the base under the cushions, and the back, wrapped in linen
    p.box((0, 0.02, z + 0.06), (length - 0.04, depth - 0.04, 0.12), m["linen"], tile=0.7, bevel=0.03, segments=3)
    p.box((0, depth / 2 - 0.1, z + 0.3), (length - 0.04, 0.18, 0.48), m["linen"], tile=0.7, bevel=0.06, segments=3)
    for sx in (-1, 1):
        p.box((sx * (length / 2 - 0.1), 0.02, z + 0.2), (0.18, depth - 0.06, 0.34), m["linen"], tile=0.7, bevel=0.07, segments=3)
    seat_w = (length - 0.42) / 2
    for sx in (-1, 1):
        p.box((sx * (seat_w / 2 + 0.005), -0.06, z + 0.2), (seat_w - 0.01, depth - 0.3, 0.16), m["linen"], tile=0.7, bevel=0.06, segments=3)
        tilt = Matrix.Rotation(math.radians(-10), 3, "X")
        p.box((sx * (seat_w / 2 + 0.005), depth / 2 - 0.26, z + 0.45), (seat_w - 0.02, 0.16, 0.38), m["linen"], tile=0.7, bevel=0.07, segments=3, rot=tilt)
    tilt = Matrix.Rotation(math.radians(-18), 3, "X") @ Matrix.Rotation(math.radians(12), 3, "Z")
    p.box((-length / 2 + 0.45, depth / 2 - 0.38, z + 0.42), (0.42, 0.13, 0.4), m["linen-charcoal"], tile=0.35, bevel=0.08, segments=3, rot=tilt)
    return p.finish(smooth=True)


def low_table(width=1.1, depth=0.6, height=0.34):
    """A low oak table: a thick top with softened edges on four block legs."""
    m = mats()
    p = Part("low_table")
    top = 0.05
    p.box((0, 0, height - top / 2), (width, depth, top), m["oak"], tile=1.2, bevel=0.012, segments=3)
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.box((sx * (width / 2 - 0.09), sy * (depth / 2 - 0.09), (height - top) / 2), (0.07, 0.07, height - top), m["oak"], tile=0.6, bevel=0.004)
    return p.finish()


def zabuton(size=0.6, height=0.09):
    """A floor cushion in charcoal linen, plump and square."""
    m = mats()
    p = Part("zabuton")
    p.box((0, 0, height / 2), (size, size, height), m["linen-charcoal"], tile=0.6, bevel=0.035, segments=4)
    return p.finish(smooth=True)


def jute_rug(width=2.6, depth=1.8):
    """A flat jute rug with a linen border."""
    m = mats()
    p = Part("jute_rug")
    b = 0.07
    p.box((0, 0, 0.004), (width - 2 * b, depth - 2 * b, 0.008), m["jute"], tile=0.5)
    for sy in (-1, 1):
        p.box((0, sy * (depth / 2 - b / 2), 0.004), (width, b, 0.008), m["linen"], tile=0.5)
    for sx in (-1, 1):
        p.box((sx * (width / 2 - b / 2), 0, 0.004), (b, depth - 2 * b, 0.008), m["linen"], tile=0.5)
    return p.finish()


# ── Minimal ──────────────────────────────────────────────────

def stone_console(width=1.3, depth=0.38, height=0.8):
    """A limestone console, one block on a black plinth set back into a shadow gap, with a
    thin vertical reveal where its two doors meet."""
    m = mats()
    p = Part("stone_console")
    plinth = 0.07
    p.box((0, 0.02, plinth / 2), (width - 0.08, depth - 0.08, plinth), m["steel"], tile=0.6)
    p.box((0, 0, (plinth + height) / 2), (width, depth, height - plinth), m["stone"], tile=1.4, bevel=0.003)
    p.box((0, -depth / 2 - 0.001, (plinth + height) / 2 - 0.02), (0.008, 0.004, height - plinth - 0.08), m["steel"], tile=0.5)
    return p.finish()


def block_sofa(length=2.3, depth=0.95):
    """A low, square-armed sofa in warm white linen on a recessed black plinth: a deep seat,
    loose back cushions, and one stone-grey cushion."""
    m = mats()
    p = Part("block_sofa")
    plinth = 0.06
    p.box((0, 0.02, plinth / 2), (length - 0.1, depth - 0.1, plinth), m["steel"], tile=0.6)
    z = plinth
    p.box((0, 0, z + 0.12), (length, depth, 0.24), m["linen-white"], tile=0.7, bevel=0.025, segments=3)
    p.box((0, depth / 2 - 0.09, z + 0.42), (length, 0.18, 0.4), m["linen-white"], tile=0.7, bevel=0.03, segments=3)
    arm = 0.2
    for sx in (-1, 1):
        p.box((sx * (length / 2 - arm / 2), 0, z + 0.31), (arm, depth, 0.38), m["linen-white"], tile=0.7, bevel=0.03, segments=3)
    seat_w = (length - 2 * arm) / 2
    for sx in (-1, 1):
        p.box((sx * seat_w / 2, -0.07, z + 0.32), (seat_w - 0.01, depth - 0.2, 0.16), m["linen-white"], tile=0.7, bevel=0.05, segments=3)
        tilt = Matrix.Rotation(math.radians(-8), 3, "X")
        p.box((sx * seat_w / 2, depth / 2 - 0.27, z + 0.58), (seat_w - 0.02, 0.18, 0.42), m["linen-white"], tile=0.7, bevel=0.06, segments=3, rot=tilt)
    tilt = Matrix.Rotation(math.radians(-15), 3, "X") @ Matrix.Rotation(math.radians(-10), 3, "Z")
    p.box((length / 2 - arm - 0.3, depth / 2 - 0.42, z + 0.52), (0.45, 0.13, 0.45), m["linen-stone"], tile=0.35, bevel=0.08, segments=3, rot=tilt)
    return p.finish(smooth=True)


def wool_rug(width=2.8, depth=2.0):
    """A flat cream wool rug, no border."""
    m = mats()
    p = Part("wool_rug")
    p.box((0, 0, 0.005), (width, depth, 0.01), m["wool"], tile=0.4, bevel=0.003)
    return p.finish()


# ── beds (bedroom) ───────────────────────────────────────────
# Each bed is built with its head at +y and its foot towards -y (Blender's front), width
# across x; the layout turns it so its head is on the room's left wall.

def _bedding(p, m, width, length, z, duvet, pillow, accent, throw):
    """A made bed on a deck at height z: a mattress, a duvet turned back at the head, two
    sleeping pillows and two accent pillows leaning on them, and a throw across the foot."""
    head = length / 2 - 0.06
    mw, ml, mh = width - 0.04, length - 0.12, 0.22
    p.box((0, -0.03, z + mh / 2), (mw, ml, mh), m["linen-white"], tile=0.8, bevel=0.04, segments=3)
    zt = z + mh
    # the duvet over the lower three quarters, falling a little over the sides and the foot
    dl = ml * 0.74
    dy = -0.03 - ml / 2 + dl / 2 - 0.02
    p.box((0, dy, zt - 0.06), (mw + 0.06, dl + 0.04, 0.14), m[duvet], tile=0.8, bevel=0.05, segments=3)
    # the turned-back fold
    p.box((0, dy + dl / 2 - 0.12, zt + 0.025), (mw + 0.05, 0.24, 0.05), m[duvet], tile=0.8, bevel=0.022, segments=3)
    tilt = Matrix.Rotation(math.radians(22), 3, "X")
    pw = (mw - 0.1) / 2
    for sx in (-1, 1):
        p.box((sx * (pw / 2 + 0.02), head - 0.2, zt + 0.1), (pw, 0.16, 0.42), m["linen-white"], tile=0.6, bevel=0.07, segments=3, rot=tilt)
    tilt = Matrix.Rotation(math.radians(16), 3, "X")
    for sx in (-1, 1):
        p.box((sx * (pw / 2 - 0.02), head - 0.38, zt + 0.12), (pw * 0.72, 0.13, 0.36), m[accent], tile=0.4, bevel=0.06, segments=3, rot=tilt)
    # the throw across the foot, hanging over its end
    fy = -0.03 - ml / 2
    p.box((0, fy + 0.25, zt + 0.08 - 0.06 + 0.012), (mw + 0.1, 0.5, 0.03), m[throw], tile=0.5, bevel=0.012, segments=2)
    p.box((0, fy - 0.015, zt - 0.1), (mw + 0.1, 0.03, 0.34), m[throw], tile=0.5, bevel=0.012, segments=2)


def riad_bed(width=1.6, length=2.1):
    """A cedar bed: a deep plinth, a tall carved cedar headboard between two posts under a
    moulded crest rail; white linen with a velvet throw and saffron jacquard pillows."""
    m = mats()
    p = Part("riad_bed")
    base = 0.32
    p.box((0, -0.02, 0.06), (width - 0.06, length - 0.1, 0.12), m["cedar"], tile=0.6)
    p.box((0, -0.02, 0.12 + (base - 0.12) / 2), (width + 0.04, length - 0.04, base - 0.12), m["cedar"], tile=0.8, bevel=0.008)
    hy, hh = length / 2 - 0.03, 1.25
    p.box((0, hy, 0.12 + (hh - 0.12) / 2), (width - 0.04, 0.03, hh - 0.12), m["carved"], tile=0.32)
    for sx in (-1, 1):
        p.box((sx * (width / 2 + 0.01), hy, hh / 2 + 0.03), (0.08, 0.08, hh + 0.06), m["cedar"], tile=0.6, bevel=0.006)
    p.box((0, hy, hh + 0.02), (width + 0.14, 0.1, 0.07), m["cedar"], tile=0.8, bevel=0.012, segments=2)
    p.box((0, hy, hh + 0.075), (width + 0.06, 0.07, 0.04), m["cedar"], tile=0.8, bevel=0.008)
    _bedding(p, m, width, length, base, "linen-white", "linen-white", "jacquard", "velvet")
    return p.finish(smooth=False)


def japandi_bed(width=1.6, length=2.1):
    """A low oak platform bed, its deck a hand wider than the mattress all round, with a low
    oak headboard panel; oatmeal linen and a charcoal throw."""
    m = mats()
    p = Part("japandi_bed")
    deck, rim = 0.2, 0.09
    p.box((0, 0, 0.04), (width - 0.1, length - 0.1, 0.08), m["oak-dark"], tile=0.6)
    p.box((0, -0.01, 0.08 + (deck - 0.08) / 2), (width + 2 * rim, length + rim, deck - 0.08), m["oak"], tile=1.2, bevel=0.01, segments=2)
    hy = length / 2 + rim / 2 - 0.02
    p.box((0, hy, deck + 0.36), (width + 2 * rim, 0.05, 0.72), m["oak"], tile=1.2, bevel=0.01, segments=2)
    _bedding(p, m, width, length, deck, "linen", "linen-white", "linen-charcoal", "linen-charcoal")
    return p.finish(smooth=False)


def minimal_bed(width=1.6, length=2.1):
    """An upholstered bed in stone-grey linen on a recessed black plinth, with a tall, plain
    headboard; white linen and a cream wool throw."""
    m = mats()
    p = Part("minimal_bed")
    plinth, base = 0.06, 0.34
    p.box((0, 0, plinth / 2), (width - 0.12, length - 0.14, plinth), m["steel"], tile=0.6)
    p.box((0, -0.02, plinth + (base - plinth) / 2), (width + 0.06, length - 0.02, base - plinth), m["linen-stone"], tile=0.8, bevel=0.025, segments=3)
    hy, hh = length / 2 + 0.02, 1.1
    p.box((0, hy, hh / 2 + 0.02), (width + 0.1, 0.1, hh), m["linen-stone"], tile=0.8, bevel=0.035, segments=3)
    _bedding(p, m, width, length, base, "linen-white", "linen-white", "linen-stone", "wool")
    return p.finish(smooth=False)


BUILDERS = {"cedar_console": cedar_console, "seddari": seddari, "pouf": pouf, "tray_table": tray_table, "kilim": kilim_rug,
            "oak_sideboard": oak_sideboard, "low_sofa": low_sofa, "low_table": low_table, "zabuton": zabuton, "jute_rug": jute_rug,
            "stone_console": stone_console, "block_sofa": block_sofa, "wool_rug": wool_rug,
            "riad_bed": riad_bed, "japandi_bed": japandi_bed, "minimal_bed": minimal_bed}


def build(name, args=None):
    if name not in BUILDERS:
        raise SystemExit(f"proc: no builder {name} (has {', '.join(BUILDERS)})")
    for v in bpy.data.objects:
        v.select_set(False)
    return BUILDERS[name](**(args or {}))
