"""
Builds one room's furniture set in Blender, headless:

    blender -b --factory-startup -P scripts/rooms/build.py -- living [--samples 128] [--preview]

1. Opens every model of layouts/<room>.json from scripts/rooms/.cache (fetch.mjs first);
   a style other than moderne is its own layout, built as its own room: `-- living-riad`
   reads layouts/living-riad.json and writes out/living-riad.* (one file per style),
   joins each into one object, scales and places it in the studio's room.
2. Puts up the room's shell (floor, walls with the window, ceiling) for the bake only.
3. Gives the set a second UV set ("lightmap") packed into one atlas and bakes ambient
   occlusion into it with Cycles: the furniture darkens where it meets the floor, the wall
   and itself. The atlas becomes each material's occlusion texture (texCoord 1).
   Pieces whose id starts "lived-" are the lived-in décor level's extras: the rest is baked
   without them, then they are baked with everything in place.
4. Bakes a soft contact shadow under each piece standing on the floor, on a plane that is a
   child of the piece, so the studio's Fit can move or hide piece and shadow together.
5. Renders a 360° light probe from where the mirror hangs (rooms/<room>-probe.hdr).
6. Exports scripts/rooms/out/<room>.glb (the set only), for pack.mjs.

Coordinates: the studio is y-up with the mirror wall at z = 0 and the room towards +z;
Blender is z-up. A studio point (x, y, z) is Blender (x, -z, y); the glTF exporter's y-up
conversion turns it back.
"""

import json
import math
import os
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ROOM = argv[0] if argv else "living"
SAMPLES = int(argv[argv.index("--samples") + 1]) if "--samples" in argv else 128
PREVIEW = "--preview" in argv
ATLAS = 1024
SHADOW_ATLAS = 512
OUT = os.path.join(HERE, "out")
os.makedirs(OUT, exist_ok=True)

layout = json.load(open(os.path.join(HERE, "layouts", f"{ROOM}.json")))
room = layout["room"]
W, H, D = room["W"], room["H"], room["D"]


def bl(x, y, z):
    """studio (x, y, z) to Blender"""
    return Vector((x, -z, y))


# ── scene ────────────────────────────────────────────────────

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
cy = scene.cycles
cy.samples = SAMPLES
cy.use_denoising = True
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    cy.device = "GPU"
except Exception as e:  # CPU is fine, only slower
    print("cycles: CPU", e)

world = bpy.data.worlds.new("sky")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.75, 0.82, 0.9, 1)
bg.inputs["Strength"].default_value = 1.6

sys.path.insert(0, HERE)
import proc  # noqa: E402  (after the factory reset: it holds on to this scene)


def material(name, color, rough=0.9):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    return m


def quad(name, corners, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(c) for c in corners], [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.data.materials.append(mat)
    return ob


# ── the shell, for the bake only ─────────────────────────────

shell = []
wall_m = material("shell-wall", (0.86, 0.82, 0.76))
floor_m = material("shell-floor", (0.55, 0.4, 0.28), 0.7)
ceil_m = material("shell-ceiling", (0.92, 0.9, 0.86))
shell.append(quad("floor", [bl(-W / 2, 0, 0), bl(W / 2, 0, 0), bl(W / 2, 0, D), bl(-W / 2, 0, D)], floor_m))
shell.append(quad("ceiling", [bl(-W / 2, H, 0), bl(-W / 2, H, D), bl(W / 2, H, D), bl(W / 2, H, 0)], ceil_m))
shell.append(quad("mirror-wall", [bl(-W / 2, 0, 0), bl(-W / 2, H, 0), bl(W / 2, H, 0), bl(W / 2, 0, 0)], wall_m))
shell.append(quad("left", [bl(-W / 2, 0, 0), bl(-W / 2, 0, D), bl(-W / 2, H, D), bl(-W / 2, H, 0)], wall_m))
shell.append(quad("right", [bl(W / 2, 0, 0), bl(W / 2, H, 0), bl(W / 2, H, D), bl(W / 2, 0, D)], wall_m))
# the window wall, with the window cut out of it
(wx, wy), (ww, wh) = room["window"]["at"], room["window"]["size"]
x0, x1, y0, y1 = wx - ww / 2, wx + ww / 2, wy - wh / 2, wy + wh / 2
for name, (a, b, c, d) in {
    "far-left": ((-W / 2, 0), (x0, 0), (x0, H), (-W / 2, H)),
    "far-right": ((x1, 0), (W / 2, 0), (W / 2, H), (x1, H)),
    "far-below": ((x0, 0), (x1, 0), (x1, y0), (x0, y0)),
    "far-above": ((x0, y1), (x1, y1), (x1, H), (x0, H)),
}.items():
    shell.append(quad(name, [bl(p[0], p[1], D) for p in (a, d, c, b)], wall_m))
# daylight through the window: the sky, and a sun from behind it
lamp = bpy.data.lights.new("window", "AREA")
lamp.shape = "RECTANGLE"
lamp.size, lamp.size_y = ww, wh
lamp.energy = 1800
lamp.color = (0.9, 0.95, 1.0)
win = bpy.data.objects.new("window", lamp)
scene.collection.objects.link(win)
win.location = bl(wx, wy, D + 0.02)
win.rotation_euler = (math.radians(-90), 0, 0)  # facing into the room (+y in Blender is -z studio)
sun = bpy.data.lights.new("sun", "SUN")
sun.energy = 4
sun.angle = math.radians(2)
sun_ob = bpy.data.objects.new("sun", sun)
scene.collection.objects.link(sun_ob)
sun_ob.rotation_euler = (math.radians(50), 0, math.radians(15))


# ── the set ──────────────────────────────────────────────────

def bounds(ob):
    pts = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def load(model, part=None):
    path = os.path.join(HERE, ".cache", model, f"{model}.gltf")
    if not os.path.exists(path):
        sys.exit(f"missing {path}: run node scripts/rooms/fetch.mjs")
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == "MESH"]
    if part:  # a file with several variants side by side: keep the one named
        keep = [o for o in meshes if o.name.startswith(part)]
        if not keep:
            sys.exit(f"{model}: no object named {part} (has {', '.join(o.name for o in meshes)})")
        for o in meshes:
            if o not in keep:
                bpy.data.objects.remove(o, do_unlink=True)
        new = [o for o in bpy.data.objects if o not in before]
        meshes = keep
    # flatten: every mesh in world space, no parents, then one object
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    for o in new:
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # keep only the first UV set: the lightmap becomes the second
    while len(ob.data.uv_layers) > 1:
        ob.data.uv_layers.remove(ob.data.uv_layers[-1])
    return ob


pieces = {}
cloths = []  # draped after everything else is in place: they fall on it
for p in layout["pieces"]:
    if p.get("cloth"):
        cloths.append(p)
        continue
    # "proc": a piece drawn by proc.py at its real size; else a model from .cache
    ob = proc.build(p["proc"], p.get("args")) if p.get("proc") else load(p["model"], p.get("part"))
    ob.name = p["id"]
    ob.data.name = p["id"]
    if p.get("turn"):  # a model built facing sideways: turn it to face -y (Blender's front) first
        ob.matrix_world = Matrix.Rotation(math.radians(p["turn"]), 4, "Z")
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    lo, hi = bounds(ob)
    size = hi - lo
    # Blender x = width, y = depth, z = height
    dim = {"width": size.x, "depth": size.y, "height": size.z}
    key, target = next(iter(p["fit"].items())) if p.get("fit") else ("height", dim["height"])
    s = target / dim[key]
    # pivot at the footprint centre, on the ground
    pivot = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    rot = math.radians(p.get("rot", 0)) + (math.pi if p.get("face") == "wall" else 0)
    ob.matrix_world = Matrix.Rotation(rot, 4, "Z") @ Matrix.Scale(s, 4) @ Matrix.Translation(-pivot)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    x, y, z = p["at"]
    if isinstance(y, str):  # "top:<id>": standing on another piece
        y = bounds(pieces[y.split(":")[1]])[1].z
    lo, hi = bounds(ob)
    if p.get("against") == "wall":  # its back on the mirror wall, at z
        z = z + (hi.y - lo.y) / 2
    ob.location = bl(x, y, z)
    pieces[p["id"]] = ob
    print(f"{p['id']}: {p.get('model') or p['proc']} x{s:.3f} -> {[round(v, 3) for v in (hi - lo)]}")



def drape(p, extra=()):
    """A throw, a towel, a jacket: a sheet of cloth dropped from `at` (its centre, studio
    coordinates, `rot` degrees about the vertical) onto the pieces already placed, simulated
    until it settles, so it folds over a sofa's arm or a chair's back the way fabric does.
    "cloth": {"size": [w, d] metres, "mat": a proc material, "thick": metres, "frames": n,
              "on": what it lands on, "hang": metres over its front edge (see the loop below),
              "pin": metres of its back end held in place}"""
    c = p["cloth"]
    w, d = c["size"]
    res = c.get("res", 0.035)  # metres between the sheet's vertices
    nx, ny = max(4, round(w / res)), max(4, round(d / res))
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=nx, y_subdivisions=ny, size=1, calc_uvs=True)
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = p["id"]
    tile = c.get("tile", 0.5)
    for v in ob.data.vertices:
        v.co.x *= w
        v.co.y *= d
    for loop in ob.data.uv_layers[0].data:
        loop.uv = (loop.uv.x * w / tile, loop.uv.y * d / tile)
    # "pin": metres of its back end held where they lie. Blender's cloth barely grips what it
    # lands on, so a throw hanging over a console's front slides off whole; held, the part on
    # top stays as friction would keep it, and the rest falls over the edge.
    pin = c.get("pin", 0)
    held = [v.index for v in ob.data.vertices if v.co.y > d / 2 - pin] if pin else []
    # a little unevenness, so it does not fall as a perfect plane and fold in straight lines
    # (none on the held part: it lies flat on its support)
    rng = np.random.default_rng(len(p["id"]) * 7 + int(w * 100))
    hold = set(held)
    for v in ob.data.vertices:
        if v.index not in hold:
            v.co.z += 0.012 * math.sin(v.co.x * 9 + v.co.y * 4) + rng.normal(0, 0.002)
    if held:
        ob.vertex_groups.new(name="pin").add(held, 1.0, "REPLACE")
    x, y, z = p["at"]
    ob.matrix_world = Matrix.Translation(bl(x, y, z)) @ Matrix.Rotation(math.radians(p.get("rot", 0)), 4, "Z") @ Matrix.Rotation(math.radians(c.get("tilt", 0)), 4, "X")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.materials.append(proc.mats()[c["mat"]])
    colliders = list(pieces.values()) + stops + list(extra)
    for o in colliders:
        if not any(m.type == "COLLISION" for m in o.modifiers):
            o.modifiers.new("collision", "COLLISION")
            o.collision.thickness_outer = 0.004
            o.collision.cloth_friction = 8
    cl = ob.modifiers.new("cloth", "CLOTH")
    st = cl.settings
    st.quality = 8
    st.mass = c.get("mass", 0.25)
    st.tension_stiffness = st.compression_stiffness = 12
    st.shear_stiffness = 6
    st.bending_stiffness = c.get("bend", 0.4)
    st.air_damping = 2
    if held:
        st.vertex_group_mass = "pin"
    cs = cl.collision_settings
    cs.collision_quality = 4
    cs.distance_min = 0.006
    cs.use_self_collision = True
    cs.self_distance_min = 0.005
    frames = c.get("frames", 70)
    cl.point_cache.frame_start, cl.point_cache.frame_end = 1, frames
    scene.frame_start, scene.frame_end = 1, frames
    for f in range(1, frames + 1):
        scene.frame_set(f)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier=cl.name)
    scene.frame_set(1)
    so = ob.modifiers.new("thick", "SOLIDIFY")
    so.thickness = c.get("thick", 0.008)
    so.offset = 1
    bpy.ops.object.modifier_apply(modifier=so.name)
    for poly in ob.data.polygons:
        poly.use_smooth = True
    lo, hi = bounds(ob)
    print(f"{p['id']}: cloth {w}x{d} on {c['mat']} -> settled {[round(v, 3) for v in (hi - lo)]}, low {lo.z:.3f}")
    return ob


def stop(name, centre, size):
    """A solid block for the cloth to land on, never exported. The shell's floor and walls are
    single faces that face away from the room (quad()'s winding), and Blender's cloth passes
    straight through a face from its back: a throw that hangs past the sofa arm would fall
    through the floor and drag the rest with it."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return ob


T = 0.3  # the blocks' thickness, behind each surface
stops = [
    stop("stop-floor", bl(0, -T / 2, D / 2), (W + 2 * T, D + 2 * T, T)),
    stop("stop-mirror-wall", bl(0, H / 2, -T / 2), (W + 2 * T, T, H)),
    stop("stop-left", bl(-W / 2 - T / 2, H / 2, D / 2), (T, D, H)),
    stop("stop-right", bl(W / 2 + T / 2, H / 2, D / 2), (T, D, H)),
] if cloths else []
for p in cloths:
    # "on": what it rests on, filled solid for the drape, then removed. A piece id: a scanned
    # top can be open carving or a single face the cloth slips through. Or a block
    # {"at": centre, "size": [w, h, d]} in studio metres: a surface drawn in code (rooms.tsx),
    # such as the bathroom's counter slab, which the set does not hold.
    # "hang": metres to hang over its front edge, whatever the piece's real depth.
    on = []
    rest = p["cloth"].get("on")
    if isinstance(rest, str):
        bpy.context.view_layer.update()  # pieces were moved by .location: refresh matrix_world
        lo, hi = bounds(pieces[rest])
        on.append(stop(f"stop-{p['id']}", (lo + hi) / 2, hi - lo))
        top, front = hi.z, -lo.y  # Blender y is -z: the front is the lowest y
    elif rest:
        w, h, d = rest["size"]
        on.append(stop(f"stop-{p['id']}", bl(*rest["at"]), (w, d, h)))
        top, front = rest["at"][1] + h / 2, rest["at"][2] + d / 2
    if on and "hang" in p["cloth"]:
        # laid on the top, clear of the wall, the part on the top held (a few cm short of the
        # edge, so it bends over it), the rest let go past the front
        c = p["cloth"]
        d, hang = c["size"][1], c["hang"]
        p = {**p, "at": [p["at"][0], top + 0.008, front + hang - d / 2],
             "cloth": {**c, "pin": c.get("pin", d - hang - 0.06)}}
    pieces[p["id"]] = drape(p, on)
    for o in on:
        bpy.data.objects.remove(o, do_unlink=True)
for o in stops:
    bpy.data.objects.remove(o, do_unlink=True)
for o in list(pieces.values()) + list(bpy.data.objects):
    for m in [m for m in o.modifiers if m.type == "COLLISION"]:
        o.modifiers.remove(m)

set_obs = list(pieces.values())


# ── lightmap UVs, one atlas ──────────────────────────────────

bpy.ops.object.select_all(action="DESELECT")
for ob in set_obs:
    uv = ob.data.uv_layers.new(name="lightmap")
    ob.data.uv_layers.active = uv
    ob.select_set(True)
bpy.context.view_layer.objects.active = set_obs[0]
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=1.0, scale_to_bounds=False)
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.pack_islands(margin=0.004, rotate=True, scale=True)
bpy.ops.object.mode_set(mode="OBJECT")


# ── bake ambient occlusion into the atlas ────────────────────

def bake_into(obs, image, use_clear=True, distance=0.6, uv_name="lightmap"):
    """Bakes AO from everything visible onto `obs`, into `image` through `uv_name`."""
    added = []
    for ob in obs:
        for slot in ob.material_slots:
            nt = slot.material.node_tree
            n = nt.nodes.new("ShaderNodeTexImage")
            n.image = image
            uvn = nt.nodes.new("ShaderNodeUVMap")
            uvn.uv_map = uv_name
            nt.links.new(uvn.outputs["UV"], n.inputs["Vector"])
            nt.nodes.active = n
            added.append((nt, n, uvn))
        ob.data.uv_layers.active = ob.data.uv_layers[uv_name]
    bpy.ops.object.select_all(action="DESELECT")
    for ob in obs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    world.light_settings.distance = distance
    scene.render.bake.margin = 4
    scene.render.bake.use_clear = use_clear
    bpy.ops.object.bake(type="AO", margin=4, use_clear=use_clear)
    for nt, n, uvn in added:
        nt.nodes.remove(n)
        nt.nodes.remove(uvn)
    for ob in obs:
        ob.data.uv_layers.active = ob.data.uv_layers[0]


# materials shared between pieces are split, so each piece's atlas link is its own
for ob in set_obs:
    for slot in ob.material_slots:
        if slot.material.users > 1:
            slot.material = slot.material.copy()

ao = bpy.data.images.new(f"{ROOM}-ao", ATLAS, ATLAS, alpha=False, float_buffer=False)
ao.colorspace_settings.name = "Non-Color"
# The lived-in pieces (ids "lived-…": books, a tea set, a basket) show only at the studio's
# "lived-in" décor level, so the rest of the set is baked without them (no shadow of a book that
# is not there), then they are baked into their own islands of the same atlas with all in place.
lived = [ob for ob in set_obs if ob.name.startswith("lived-")]
styled = [ob for ob in set_obs if ob not in lived]
print("baking AO …")
for ob in lived:
    ob.hide_render = True
bake_into(styled, ao, distance=0.6)
for ob in lived:
    ob.hide_render = False
if lived:
    bake_into(lived, ao, use_clear=False, distance=0.6)
ao.filepath_raw = os.path.join(OUT, f"{ROOM}-ao.png")
ao.file_format = "PNG"
ao.save()


# The atlas is not wired into the materials here: Blender's exporter would merge it into each
# material's roughness texture (one 1K copy per material). pack.mjs attaches the one atlas to
# every material as its occlusion texture, on the second UV set, instead.
for ob in set_obs:
    for slot in ob.material_slots:
        nt = slot.material.node_tree
        for n in [n for n in nt.nodes if n.type == "GROUP" and n.node_tree and n.node_tree.name == "glTF Material Output"]:
            nt.nodes.remove(n)


# ── contact shadows under what stands on the floor ───────────

shadow_img = bpy.data.images.new(f"{ROOM}-shadow", SHADOW_ATLAS, SHADOW_ATLAS, alpha=False)
shadow_img.colorspace_settings.name = "Non-Color"
grounded = [ob for ob in set_obs if bounds(ob)[0].z < 0.02]
cells = math.ceil(math.sqrt(len(grounded)))
shadow_planes = []
shadow_m = bpy.data.materials.new(f"{ROOM}-shadow")
shadow_m.use_nodes = True
for i, ob in enumerate(grounded):
    lo, hi = bounds(ob)
    grow = 0.25 + 0.15 * max(hi.z - lo.z, 0)
    x0, x1 = lo.x - grow, hi.x + grow
    y0, y1 = lo.y - grow, hi.y + grow
    # stay inside the room: no shadow through the walls
    x0, x1 = max(x0, -W / 2), min(x1, W / 2)
    y1, y0 = min(y1, 0), max(y0, -D)
    me = bpy.data.meshes.new(f"{ob.name}-shadow")
    me.from_pydata([(x0, y0, 0.003), (x1, y0, 0.003), (x1, y1, 0.003), (x0, y1, 0.003)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name="shadow")
    cu, cv = i % cells, i // cells
    pad = 0.04 / cells
    u0, v0, u1, v1 = cu / cells + pad, cv / cells + pad, (cu + 1) / cells - pad, (cv + 1) / cells - pad
    for li, (u, v) in zip(range(4), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
        uv.data[li].uv = (u, v)
    sp = bpy.data.objects.new(f"{ob.name}-shadow", me)
    scene.collection.objects.link(sp)
    sp.data.materials.append(shadow_m)
    shadow_planes.append((ob, sp))

# each plane sees only its own piece (and the shell); the floor itself is hidden so the plane
# is not occluded by the floor it lies on
floor_ob = bpy.data.objects["floor"]
for i, (ob, sp) in enumerate(shadow_planes):
    for other in set_obs:
        other.hide_render = other is not ob
    floor_ob.hide_render = True
    print(f"baking shadow {ob.name} …")
    bake_into([sp], shadow_img, use_clear=(i == 0), distance=0.9, uv_name="shadow")
for other in set_obs:
    other.hide_render = False
floor_ob.hide_render = False

# AO (white = open) to a black shadow with alpha, softened at the plane's edges
px = np.array(shadow_img.pixels[:], dtype=np.float32).reshape(SHADOW_ATLAS, SHADOW_ATLAS, 4)
dark = np.clip((1 - px[..., 0]) * 1.15, 0, 0.85)
# fade each cell to nothing towards its border, so no plane shows an edge
uv = (np.arange(SHADOW_ATLAS) + 0.5) / SHADOW_ATLAS * cells
f = np.minimum(uv % 1, 1 - uv % 1) / 0.5  # 0 at a cell's border, 1 at its centre
edge = np.clip((f - 0.08) / 0.35, 0, 1)
edge = edge * edge * (3 - 2 * edge)
dark *= edge[:, None] * edge[None, :]
rgba = np.zeros_like(px)
rgba[..., 3] = dark
shadow_out = bpy.data.images.new(f"{ROOM}-shadow-rgba", SHADOW_ATLAS, SHADOW_ATLAS, alpha=True)
shadow_out.pixels = rgba.ravel()
shadow_out.filepath_raw = os.path.join(OUT, f"{ROOM}-shadow.png")
shadow_out.file_format = "PNG"
shadow_out.save()

nt = shadow_m.node_tree
p = nt.nodes["Principled BSDF"]
p.inputs["Base Color"].default_value = (0, 0, 0, 1)
p.inputs["Roughness"].default_value = 1
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = shadow_out
nt.links.new(tex.outputs["Alpha"], p.inputs["Alpha"])
shadow_m.surface_render_method = "BLENDED"

for ob, sp in shadow_planes:
    sp.parent = ob
    sp.matrix_parent_inverse = ob.matrix_world.inverted()


# ── the light probe, from the mirror ─────────────────────────

cam_data = bpy.data.cameras.new("probe")
cam_data.type = "PANO"
cam_data.panorama_type = "EQUIRECTANGULAR"
cam = bpy.data.objects.new("probe", cam_data)
scene.collection.objects.link(cam)
cam.location = bl(0, 1.5, 0.08)
# three.js reads an equirect with its centre at +x: point the camera there
cam.rotation_euler = (math.radians(90), 0, math.radians(-90))
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = 512, 256
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "HDR"
scene.render.filepath = os.path.join(OUT, f"{ROOM}-probe.hdr")
cy.samples = max(64, SAMPLES // 2)
for ob in lived:  # the probe shows the room as furnished, the default level
    ob.hide_render = True
print("rendering probe …")
bpy.ops.render.render(write_still=True)
for ob in lived:
    ob.hide_render = False

if PREVIEW:
    # a look from the mirror into the room, to check the placement by eye
    cam_data.type = "PERSP"
    cam_data.lens = 18
    cam.location = bl(0, 1.55, 0.3)
    cam.rotation_euler = (math.radians(88), 0, math.radians(180))
    scene.render.resolution_x, scene.render.resolution_y = 1200, 700
    scene.render.image_settings.file_format = "JPEG"
    scene.render.filepath = os.path.join(OUT, f"{ROOM}-preview.jpg")
    bpy.ops.render.render(write_still=True)
    cam.location = bl(0.4, 1.55, 4.9)
    cam.rotation_euler = (math.radians(84), 0, 0)
    scene.render.filepath = os.path.join(OUT, f"{ROOM}-preview-wall.jpg")
    bpy.ops.render.render(write_still=True)
    # what the studio shows first (lib/camera.ts HOME), lived-in: the cues a client sees must be here
    cam_data.sensor_fit = "VERTICAL"
    cam_data.angle_y = math.radians(45)
    cam.location = bl(0.94, 1.6, 4.19)
    cam.rotation_euler = (bl(0, 1.35, 0) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(OUT, f"{ROOM}-preview-home.jpg")
    scene.view_settings.exposure += 2.5  # the preview has no studio lights: lift it to see
    bpy.ops.render.render(write_still=True)
    scene.view_settings.exposure -= 2.5


# ── export the set ───────────────────────────────────────────

bpy.ops.object.select_all(action="DESELECT")
for ob in set_obs:
    ob.select_set(True)
for _, sp in shadow_planes:
    sp.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, f"{ROOM}.glb"),
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_extras=False,
    export_cameras=False,
    export_lights=False,
)
print("done", os.path.join(OUT, f"{ROOM}.glb"))
