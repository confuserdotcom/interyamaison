"""
Renders catalogue pictures from a worklist, in Blender, headless (CON-142, docs/catalogue/RENDERS.md):

    npm run catalogue:worklist -- --test miroir-rond-led --out worklist.json
    blender -b --factory-startup -P scripts/renders/render.py -- worklist.json out/lune [--samples 96] [--shots packshot,room] [--preview]
    node scripts/catalogue/import-batch.mjs out/lune            (checks; add --upload to propose them)

1. Reads the worklist: each item names a product, a shot, what the picture must show, its smallest
   size, and for a mirror its `model` (outline in metres, frame, light), the one the 3D studio draws.
2. Merges what does not need a picture of its own: a studio shot (packshot, angle, macro) of a
   piece whose sizes all have the same proportions is rendered once, at the middle size, and its
   `shows` leaves the size out; ADR 0013's matching rule then shows it for every size. The room
   shot keeps the size, because there the size is what the picture is for.
3. Builds each scene and renders it with Cycles at the size the batch checks ask for:
   - packshot: straight on, warm cream backdrop, one soft key light from the left and a fill;
   - angle: three-quarter view from 30 degrees on a limewash wall;
   - macro: close on the edge, shallow depth of field, the light on the wall;
   - room: the studio's own bathroom set (public/rooms/bath.glb, built by scripts/rooms/build.py),
     the mirror hung above the vanity at its real size.
4. Writes `batch.json` next to the pictures (pipeline, version, items with file and sha256), so the
   folder goes through import-batch.mjs as it is. A picture already rendered from the same inputs
   is not rendered again (its name carries the inputs' hash).

Only mirrors are drawn for now; other items are listed as skipped. --preview renders small and
fast into <out>/preview without a batch.json, to check a scene. Coordinates: Blender is z-up; the
wall is the plane y = 0, the room is towards -y, as the studio's set once imported.
"""

import hashlib
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

PIPELINE = "blender-interya"
VERSION = "0.1.0"
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STUDIO_SHOTS = ("packshot", "angle", "macro")
# the scenes themselves: a change to this file renders again, even at the same VERSION
with open(__file__, "rb") as _f:
    SCENE = hashlib.sha256(_f.read()).hexdigest()[:16]
# the LED's colour temperature per tone (lib/mirror.ts toneIds)
KELVIN = {"warm": 3000, "neutral": 4000, "cool": 6000}
# frame colours, close to the studio's (components/studio/materials.ts)
FRAME = {"brass": ("#a8865a", 1.0, 0.32), "black": ("#2b2420", 0.0, 0.5), "oak": ("#c9a77c", 0.0, 0.6), "walnut": ("#7a5238", 0.0, 0.55), "white": ("#efeae2", 0.0, 0.5)}


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    pos = [x for i, x in enumerate(a) if not x.startswith("--") and (i == 0 or a[i - 1] not in ("--samples", "--shots", "--slug"))]
    if len(pos) < 2:
        sys.exit("usage: blender -b --factory-startup -P scripts/renders/render.py -- <worklist.json> <out-dir> [--samples N] [--shots a,b] [--slug s] [--preview]")
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    return {
        "worklist": pos[0], "out": pos[1], "samples": int(opt("--samples", "96")),
        "shots": opt("--shots", ",".join(STUDIO_SHOTS + ("room",))).split(","), "slug": opt("--slug", None), "preview": "--preview" in a,
    }


def lin(hex_):
    """an sRGB #rrggbb as Blender's linear RGBA"""
    c = [int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


# ---------- the jobs: worklist items, merged where one picture covers several ----------

def jobs(worklist, opts):
    items = [it for it in worklist["items"] if it["shot"] in opts["shots"] and (not opts["slug"] or it["slug"] == opts["slug"])]
    skipped = [it for it in items if (it.get("model") or {}).get("kind") != "mirror"]
    groups = {}
    for it in items:
        if it in skipped:
            continue
        sizeless = {k: v for k, v in it["shows"].items() if k != "size"}
        groups.setdefault((it["slug"], it["shot"], json.dumps(sizeless, sort_keys=True)), []).append(it)
    out = []
    for (slug, shot, sizeless), members in groups.items():
        ratios = {round(it["model"]["width"] / it["model"]["height"], 3) for it in members}
        if shot in STUDIO_SHOTS and len(ratios) == 1:
            # every size of this look has the same proportions: the middle one stands for all
            out.append((members[len(members) // 2], json.loads(sizeless)))
        else:
            out.extend((it, dict(it["shows"])) for it in members)
    return out, skipped


def inputs_key(it, shows):
    """what the picture depends on; the same inputs give the same file, so it is not rendered twice"""
    blob = json.dumps({"v": VERSION, "scene": SCENE, "shot": it["shot"], "shows": shows, "model": it["model"], "w": it["w"], "h": it["h"]}, sort_keys=True)
    return hashlib.sha256(blob.encode()).hexdigest()


# ---------- the scene ----------

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("METAL", "OPTIX", "CUDA", "HIP"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            if any(d.type == kind for d in prefs.devices):
                for d in prefs.devices:
                    d.use = True
                s.cycles.device = "GPU"
                break
        except TypeError:
            continue
    s.cycles.use_denoising = True
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Base Contrast"
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGB"
    s.render.image_settings.color_depth = "8"
    s.render.film_transparent = False
    return s


def material(name, colour, metallic=0.0, roughness=0.5, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(colour) if isinstance(colour, str) else colour
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = roughness
    if emit:
        kelvin, strength = emit
        bb = m.node_tree.nodes.new("ShaderNodeBlackbody")
        bb.inputs["Temperature"].default_value = kelvin
        m.node_tree.links.new(bb.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = strength
    return m


def limewash(colour):
    """a warm plaster wall: a soft noise in the colour and a little bump, so light reads on it"""
    m = material("wall", colour, roughness=0.92)
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.0
    noise.inputs["Detail"].default_value = 8.0
    ramp = nt.nodes.new("ShaderNodeMixRGB")
    ramp.blend_type = "MULTIPLY"
    ramp.inputs["Fac"].default_value = 0.08
    ramp.inputs["Color1"].default_value = lin(colour)
    nt.links.new(noise.outputs["Color"], ramp.inputs["Color2"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.04
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def slab(name, pts, depth, y_front, mat, z0=0.0, scale=1.0):
    """a flat piece from an outline (metres, x right, y up), its front face at y_front, `depth` thick towards the wall"""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new((x * scale, y_front, z0 + y * scale)) for x, y in pts]
    f = bm.faces.new(vs)
    bmesh.ops.recalc_face_normals(bm, faces=[f])
    if f.normal.y > 0:
        f.normal_flip()
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    moved = [v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=moved, vec=(0, depth, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = False
    bpy.context.collection.objects.link(ob)
    return ob


def box(name, size, at, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = size
    ob.data.materials.append(mat)
    return ob


def mirror(m, centre_z):
    """the mirror as the studio draws it: glass on a 3.5 cm stand-off, the frame behind, the LED between glass and wall"""
    glass_mat = material("glass", (0.92, 0.94, 0.93, 1), metallic=1.0, roughness=0.015)
    stand = 0.035
    if m["frame"] != "none":
        colour, metal, rough = FRAME.get(m["frame"], FRAME["black"])
        slab("frame", m["outer"], stand - 0.004, -stand - 0.006, material("frame", colour, metal, rough), centre_z)
    g = slab("glass", m["outline"], 0.005, -stand - 0.008, glass_mat, centre_z)
    # the cut edge of the glass: pale green, as float glass is
    edge = material("edge", (0.55, 0.68, 0.62, 1), roughness=0.08)
    g.data.materials.append(edge)
    for p in g.data.polygons:
        if abs(p.normal.y) < 0.5:
            p.material_index = 1
    if m["led"] == "back":
        # a strip just inside the edge, facing the wall: the halo the client sees around the glass
        slab("led", m["outline"], 0.004, -0.012, material("led", "#ffffff", emit=(KELVIN.get(m["tone"], 3000), 28.0)), centre_z, scale=0.94)
    return g


def camera(at, look, lens, sensor_fit="VERTICAL", fstop=None, focus=None):
    cam = bpy.data.cameras.new("cam")
    cam.lens = lens
    cam.sensor_fit = sensor_fit
    cam.sensor_height = 24 if sensor_fit == "VERTICAL" else 24
    cam.sensor_width = 36
    ob = bpy.data.objects.new("cam", cam)
    bpy.context.collection.objects.link(ob)
    ob.location = at
    d = Vector(look) - Vector(at)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    if fstop:
        cam.dof.use_dof = True
        cam.dof.aperture_fstop = fstop
        cam.dof.focus_distance = focus or d.length
    bpy.context.scene.camera = ob
    return ob


def area(name, at, look, size, watts, kelvin=3500):
    li = bpy.data.lights.new(name, "AREA")
    li.size = size
    li.energy = watts
    li.use_nodes = True
    bb = li.node_tree.nodes.new("ShaderNodeBlackbody")
    bb.inputs["Temperature"].default_value = kelvin
    li.node_tree.links.new(bb.outputs["Color"], li.node_tree.nodes["Emission"].inputs["Color"])
    ob = bpy.data.objects.new(name, li)
    bpy.context.collection.objects.link(ob)
    ob.location = at
    ob.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    # a softbox seen in a mirror reads as a hard white square: the light lights, the glass does not show it
    ob.visible_glossy = False
    return ob


def facing(name, y, width, height, bottom, top, z0=0.0):
    """what the mirror reflects: a wall behind the camera, lighter at the top, as a room is"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.9
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = lin(bottom)
    ramp.color_ramp.elements[1].color = lin(top)
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    return box(name, (width, 0.02, height), (0, y, z0 + height / 2), m)


def world(colour, strength):
    w = bpy.data.worlds.new("world")
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = lin(colour)
    bg.inputs["Strength"].default_value = strength
    bpy.context.scene.world = w


def studio_scene(it, shot):
    """packshot, angle, macro: the mirror on a wall in a cream studio"""
    m = it["model"]
    w, h = m["width"] / 100, m["height"] / 100
    wall_colour = "#efe9df" if shot == "packshot" else "#e6ddcf"
    box("wall", (8, 0.02, 6), (0, 0.01, 1.5), limewash(wall_colour) if shot != "packshot" else material("backdrop", wall_colour, roughness=0.95))
    box("floor", (8, 6, 0.02), (0, -3, -1.5), material("floor", "#e9e2d6", roughness=0.9))
    mirror(m, 1.5)
    centre = (0, 0, 1.5)
    facing("facing", -7.5, 16, 7, "#b9ab98", "#f4efe7", z0=-1.5)
    world("#f3eee6", 0.35)
    # one soft key from the left, warm; a gentle fill from the right (the shot plan's RECIPE)
    area("key", (-2.2, -2.4, 2.6), centre, 2.0, 650)
    area("fill", (2.6, -2.8, 1.8), centre, 2.5, 160, 4200)
    fov = 24 / (85 if shot != "macro" else 100)  # visible height per metre of distance
    if shot == "packshot":
        span = max(h, w / 0.8) / 0.72
        d = span / fov
        camera((0, -d, 1.5), centre, 85)
    elif shot == "angle":
        span = max(h, w / 0.8) / 0.66
        d = span / fov
        a = math.radians(30)
        camera((d * math.sin(a), -d * math.cos(a), 1.5), centre, 85)
    else:
        # the lower right edge, seen from a little to the side and below the halo
        pts = m["outline"]
        ex, ez = max(pts, key=lambda p: p[0] * 0.7 - p[1] * 0.7)
        # aim just past the edge, so the frame holds the glass, its cut edge and the halo on the wall
        target = (ex * 1.06, -0.03, 1.5 + ez * 1.06)
        d = 0.24 / fov
        a = math.radians(24)
        camera((ex + d * math.sin(a), -d * math.cos(a), 1.5 + ez + 0.04), target, 100, fstop=4.0)


def room_scene(it):
    """the room shot: the studio's bathroom set, the mirror at its real size above the vanity"""
    m = it["model"]
    h = m["height"] / 100
    glb = os.path.join(ROOT, "public", "rooms", "bath.glb")
    bpy.ops.import_scene.gltf(filepath=glb)
    W, H, D = 6.0, 3.0, 5.4  # scripts/rooms/layouts/bath.json "room"
    wall = limewash("#ece4d8")
    box("back", (W, 0.02, H), (0, 0.01, H / 2), wall)
    box("left", (0.02, D, H), (-W / 2, -D / 2, H / 2), wall)
    box("right", (0.02, D, H), (W / 2, -D / 2, H / 2), wall)
    box("ceiling", (W, D, 0.02), (0, -D / 2, H), material("ceiling", "#f4efe8", roughness=0.95))
    box("floor", (W, D, 0.02), (0, -D / 2, 0), material("floor", "#d9cdbb", roughness=0.7))
    # the wall behind the camera: the mirror shows it, as it would in the client's bathroom
    facing("front", -D, W, H, "#cbbca8", "#efe7dc")
    # drawn in code in the studio (rooms.tsx Bath()): the counter slab and the basin on the vanity
    stone = material("stone", "#f1ece4", roughness=0.35)
    box("slab", (1.3, 0.52, 0.04), (0, -0.27, 0.83), stone)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.2, location=(0, -0.3, 0.87))
    basin = bpy.context.active_object
    basin.scale = (1.0, 0.75, 0.32)
    basin.data.materials.append(stone)
    bpy.ops.object.shade_smooth()
    # the mirror's bottom 25 cm above the counter, as the studio's placement does over a vanity
    centre_z = 0.85 + 0.25 + h / 2
    mirror(m, centre_z)
    world("#d8d2c8", 0.25)
    # daylight from the window on the right wall, and a warm ceiling light
    area("window", (W / 2 - 0.1, -1.6, 2.05), (0, -0.5, 1.2), 1.2, 380, 5600)
    area("ceiling", (0, -1.4, H - 0.05), (0, -1.4, 0), 1.0, 90, 3200)
    # eye height of someone standing back from the basin: the whole vanity, the mirror, the wall around
    camera((0.55, -4.3, 1.4), (0, 0, 1.12), 35, sensor_fit="HORIZONTAL")


def render(it, shows, path, opts):
    s = reset()
    if it["shot"] == "room":
        room_scene(it)
    else:
        studio_scene(it, it["shot"])
    scale = 0.25 if opts["preview"] else 1.0
    s.render.resolution_x = round(it["w"] * scale)
    s.render.resolution_y = round(it["h"] * scale)
    s.render.resolution_percentage = 100
    s.cycles.samples = 16 if opts["preview"] else opts["samples"]
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    opts = args()
    with open(opts["worklist"]) as f:
        worklist = json.load(f)
    todo, skipped = jobs(worklist, opts)
    out = os.path.join(opts["out"], "preview") if opts["preview"] else opts["out"]
    os.makedirs(out, exist_ok=True)
    items = []
    for n, (it, shows) in enumerate(todo, 1):
        key = inputs_key(it, shows)
        name = f"{it['slug']}-{it['shot']}-{key[:10]}.png"
        path = os.path.join(out, name)
        if os.path.exists(path):
            print(f"[{n}/{len(todo)}] {name}: already rendered from these inputs")
        else:
            print(f"[{n}/{len(todo)}] {it['slug']} {it['shot']} {shows}")
            render(it, shows, path, opts)
        with open(path, "rb") as f:
            sha = hashlib.sha256(f.read()).hexdigest()
        w, h = bpy.data.images.load(path).size[:]
        items.append({"file": name, "slug": it["slug"], "shot": it["shot"], "shows": shows, "source": "render", "w": w, "h": h, "sha256": sha, "inputs": key})
    for it in skipped:
        print(f"skipped {it['slug']} {it['shot']}: this pipeline draws mirrors only")
    if opts["preview"]:
        print(f"{len(items)} preview(s) in {out}, no batch.json (too small for the catalogue)")
        return
    # what a person reads first in the folder: what made it, and that these are renders
    batch = {"pipeline": PIPELINE, "version": VERSION, "at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "items": items}
    with open(os.path.join(out, "batch.json"), "w") as f:
        json.dump(batch, f, indent=2)
        f.write("\n")
    print(f"{len(items)} picture(s) and batch.json in {out}")


main()
