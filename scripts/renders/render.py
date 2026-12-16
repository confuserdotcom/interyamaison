"""
Renders catalogue pictures from a worklist, in Blender, headless (CON-142, docs/catalogue/RENDERS.md):

    npm run catalogue:worklist -- --test miroir-rond-led --out worklist.json
    node scripts/renders/hdri.mjs                                   (once: the interiors and surfaces)
    blender -b --factory-startup -P scripts/renders/render.py -- worklist.json out/lune [--samples 256] [--shots packshot,room] [--preview]
    node scripts/catalogue/import-batch.mjs out/lune            (checks; add --upload to propose them)

1. Reads the worklist: each item names a product, a shot, what the picture must show, its smallest
   size, and for a mirror its `model` (outline in metres, frame, light), the one the 3D studio draws.
2. Merges what does not need a picture of its own: a studio shot (packshot, angle, macro) of a
   piece whose sizes all have the same proportions is rendered once, at the middle size, and its
   `shows` leaves the size out; ADR 0013's matching rule then shows it for every size. The room
   shot keeps the size, because there the size is what the picture is for.
3. Builds each scene and renders it with Cycles at the size the batch checks ask for. The pictures
   must pass for photographs (docs/catalogue/RENDERS.md says what makes them so): each scene is lit
   by, and the mirror shows, a photographed interior fetched by scripts/renders/hdri.mjs.
   - packshot: straight on, warm cream backdrop, one soft key light from the left and a fill;
   - angle: three-quarter view from 30 degrees on a limewash wall;
   - macro: close on the edge, shallow depth of field, the light on the wall;
   - room: the studio's own bathroom set (public/rooms/bath.glb, built by scripts/rooms/build.py) on
     photographed plaster, tile and marble, sun through a window, the mirror hung above the vanity
     at its real size, framed so the largest size is whole.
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
VERSION = "0.2.0"
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STUDIO_SHOTS = ("packshot", "angle", "macro")
# the scenes themselves: a change to this file renders again, even at the same VERSION
with open(__file__, "rb") as _f:
    SCENE = hashlib.sha256(_f.read()).hexdigest()[:16]
# the LED's colour temperature per tone (lib/mirror.ts toneIds)
KELVIN = {"warm": 3000, "neutral": 4000, "cool": 6000}
# frame colours, close to the studio's (components/studio/materials.ts)
# what the mirror reflects and what lights the scene: real interiors, photographed (Poly Haven, CC0).
# Kept out of the repo (25 to 100 MB each); fetched once into HDRI_CACHE by scripts/renders/hdri.mjs.
HDRI_CACHE = os.environ.get("INTERYA_HDRI", os.path.expanduser("~/Library/Caches/interya-renders/hdri"))
HDRI = {"studio": ("brown_photostudio_02", 1.0, 0), "room": ("lebombo", 1.0, 270)}
# surfaces photographed flat (Poly Haven textures, CC0), same cache: walls and floors that a camera believes
TEX_CACHE = os.environ.get("INTERYA_TEX", os.path.join(os.path.dirname(HDRI_CACHE), "tex"))
FRAME = {"brass": ("#a8865a", 1.0, 0.32), "black": ("#2b2420", 0.0, 0.5), "oak": ("#c9a77c", 0.0, 0.6), "walnut": ("#7a5238", 0.0, 0.55), "white": ("#efeae2", 0.0, 0.5)}


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    pos = [x for i, x in enumerate(a) if not x.startswith("--") and (i == 0 or a[i - 1] not in ("--samples", "--shots", "--slug"))]
    if len(pos) < 2:
        sys.exit("usage: blender -b --factory-startup -P scripts/renders/render.py -- <worklist.json> <out-dir> [--samples N] [--shots a,b] [--slug s] [--preview]")
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    return {
        "worklist": pos[0], "out": pos[1], "samples": int(opt("--samples", "256")),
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
    s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.004
    # a mirror is glass on silver: the light goes through the glass twice, so the transmission and
    # glossy bounces must be deep enough, or the glass goes black
    s.cycles.max_bounces = 24
    s.cycles.glossy_bounces = 12
    s.cycles.transmission_bounces = 24
    s.cycles.transparent_max_bounces = 16
    s.cycles.diffuse_bounces = 6
    s.cycles.caustics_reflective = False
    s.cycles.caustics_refractive = False
    s.cycles.blur_glossy = 0.2
    s.cycles.sample_clamp_indirect = 12.0
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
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


def textured(name, slug, tile, tint="#ffffff", rough_add=0.0, bump=1.0, variation=1.0):
    """a surface from a photographed texture set (colour, roughness, normal), laid by world position so it
    never stretches: `tile` metres per repeat. `variation` below 1 keeps the texture's relief and only that
    share of its colour, for a painted wall: paint over plaster, not raw plaster. Plain colour when the set is missing (the render then warns)."""
    path = lambda kind: os.path.join(TEX_CACHE, f"{slug}_{kind}_2k.jpg")
    if not os.path.exists(path("diff")):
        print(f"WARNING: texture {slug} missing in {TEX_CACHE}: run node scripts/renders/hdri.mjs")
        return material(name, tint, roughness=0.8)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / tile, 1 / tile, 1 / tile)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    def img(kind, colour):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(path(kind))
        t.image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
        t.projection = "BOX"
        t.projection_blend = 0.2
        nt.links.new(mp.outputs["Vector"], t.inputs["Vector"])
        return t
    diff = img("diff", True)
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    nt.links.new(diff.outputs["Color"], mix.inputs["A"])
    mix.inputs["B"].default_value = lin(tint)
    flat = nt.nodes.new("ShaderNodeMix")
    flat.data_type = "RGBA"
    flat.inputs["Factor"].default_value = variation
    flat.inputs["A"].default_value = lin(tint)
    nt.links.new(mix.outputs["Result"], flat.inputs["B"])
    nt.links.new(flat.outputs["Result"], b.inputs["Base Color"])
    rough = img("rough", False)
    ra = nt.nodes.new("ShaderNodeMath")
    ra.operation = "ADD"
    ra.use_clamp = True
    ra.inputs[1].default_value = rough_add
    nt.links.new(rough.outputs["Color"], ra.inputs[0])
    nt.links.new(ra.outputs["Value"], b.inputs["Roughness"])
    nor = img("nor", False)
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = bump
    nt.links.new(nor.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m


def box(name, size, at, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = size
    ob.data.materials.append(mat)
    return ob


def bevelled(ob, width):
    """a polished arris on every cut edge, as an atelier finishes its glass: the edge then catches light"""
    mod = ob.modifiers.new("arris", "BEVEL")
    mod.width = width
    mod.segments = 4
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30)
    mod.harden_normals = True
    return ob


def float_glass():
    """5 mm float glass: clear faces, and the green of its iron in the thickness, which shows on the edge"""
    m = bpy.data.materials.new("glass")
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (1, 1, 1, 1)
    b.inputs["Roughness"].default_value = 0.0
    b.inputs["IOR"].default_value = 1.52
    b.inputs["Transmission Weight"].default_value = 1.0
    absorb = nt.nodes.new("ShaderNodeVolumeAbsorption")
    absorb.inputs["Color"].default_value = (0.70, 0.90, 0.82, 1)
    absorb.inputs["Density"].default_value = 18.0
    nt.links.new(absorb.outputs["Volume"], nt.nodes["Material Output"].inputs["Volume"])
    return m


def silvering():
    """the silver layer on the back of the glass, protected by its grey paint"""
    m = material("silver", (0.972, 0.960, 0.915, 1), metallic=1.0, roughness=0.0)
    return m


def mirror(m, centre_z):
    """the mirror as the atelier makes it: 5 mm glass silvered on the back, on a 3.5 cm stand-off,
    the frame behind, the LED between the mirror and the wall"""
    stand = 0.035
    front = -stand - 0.008
    if m["frame"] != "none":
        colour, metal, rough = FRAME.get(m["frame"], FRAME["black"])
        bevelled(slab("frame", m["outer"], stand - 0.006, front + 0.0056, material("frame", colour, metal, rough), centre_z), 0.0015)
    g = bevelled(slab("glass", m["outline"], 0.005, front, float_glass(), centre_z), 0.0018)
    for p in g.data.polygons:
        p.use_smooth = True
    # the silver sits on the glass's back face, a hair inside its outline so the arris stays clear glass
    slab("silver", m["outline"], 0.0004, front + 0.0051, silvering(), centre_z, scale=0.996)
    # the backing board that holds the glass off the wall, unseen but it shades the wall behind
    slab("backing", m["outline"], stand - 0.006, front + 0.0056, material("backing", "#3a3632", roughness=0.8), centre_z, scale=0.9)
    if m["led"] == "back":
        # a strip just inside the edge, facing the wall: the halo the client sees around the glass
        slab("led", m["outline"], 0.004, -0.012, material("led", "#ffffff", emit=(KELVIN.get(m["tone"], 3000), 160.0)), centre_z, scale=0.93)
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
    # a softbox seen in a mirror reads as a hard white square: the light lights, the glass does not show it.
    # The mirror is silver behind glass, so the ray that meets the light leaves the glass as transmission.
    ob.visible_glossy = False
    ob.visible_transmission = False
    return ob


def world(kind, colour, strength, turn_by=0.0):
    """a photographed interior all around: it lights the scene and it is what the mirror shows.
    Falls back to a flat colour only when the file is missing, and says so (that render is not for the catalogue)."""
    name, power, turn = HDRI[kind]
    turn += turn_by
    w = bpy.data.worlds.new("world")
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes["Background"]
    path = os.path.join(HDRI_CACHE, f"{name}_4k.hdr")
    if os.path.exists(path):
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(path)
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Rotation"].default_value = (0, 0, math.radians(turn))
        nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], env.inputs["Vector"])
        nt.links.new(env.outputs["Color"], bg.inputs["Color"])
        # full strength where it is seen (camera, mirror); `strength` of it where it only lights
        lp = nt.nodes.new("ShaderNodeLightPath")
        seen = nt.nodes.new("ShaderNodeMath")
        seen.operation = "MAXIMUM"
        nt.links.new(lp.outputs["Is Camera Ray"], seen.inputs[0])
        nt.links.new(lp.outputs["Is Glossy Ray"], seen.inputs[1])
        k = nt.nodes.new("ShaderNodeMapRange")
        k.inputs["To Min"].default_value = power * strength
        k.inputs["To Max"].default_value = power
        nt.links.new(seen.outputs["Value"], k.inputs["Value"])
        nt.links.new(k.outputs["Result"], bg.inputs["Strength"])
    else:
        print(f"WARNING: {path} missing: run node scripts/renders/hdri.mjs. A flat world makes a flat mirror.")
        bg.inputs["Color"].default_value = lin(colour)
        bg.inputs["Strength"].default_value = 0.35
    bpy.context.scene.world = w


def develop(scene):
    """what a camera and its lens add: a little bloom around the LED and the highlights, a trace of
    lateral colour at the corners. Nothing that changes the piece."""
    ng = bpy.data.node_groups.new("develop", "CompositorNodeTree")
    ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    rl = ng.nodes.new("CompositorNodeRLayers")
    glare = ng.nodes.new("CompositorNodeGlare")
    glare.inputs["Type"].default_value = "Bloom"
    glare.inputs["Quality"].default_value = "High"
    glare.inputs["Threshold"].default_value = 6.0
    glare.inputs["Strength"].default_value = 0.25
    glare.inputs["Size"].default_value = 0.6
    lens = ng.nodes.new("CompositorNodeLensdist")
    lens.inputs["Dispersion"].default_value = 0.006
    out = ng.nodes.new("NodeGroupOutput")
    ng.links.new(rl.outputs["Image"], glare.inputs["Image"])
    ng.links.new(glare.outputs["Image"], lens.inputs["Image"])
    ng.links.new(lens.outputs["Image"], out.inputs[0])
    scene.compositing_node_group = ng


def grain(path, amount=0.012):
    """the fine luminance grain of a real sensor at base ISO: a denoised render is too clean to be a photograph"""
    import numpy as np
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    rng = np.random.default_rng(int(hashlib.sha256(path.encode()).hexdigest()[:8], 16))
    n = rng.normal(0, amount, (w * h, 1)).astype(np.float32)
    px[:, :3] = np.clip(px[:, :3] + n * (0.35 + 0.65 * px[:, :3].mean(axis=1, keepdims=True)), 0, 1)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()


def studio_scene(it, shot):
    """packshot, angle, macro: the mirror on a wall in a cream studio"""
    m = it["model"]
    w, h = m["width"] / 100, m["height"] / 100
    wall_colour = "#efe9df" if shot == "packshot" else "#e6ddcf"
    box("wall", (8, 0.02, 6), (0, 0.01, 1.5), limewash(wall_colour) if shot != "packshot" else material("backdrop", wall_colour, roughness=0.95))
    box("floor", (8, 6, 0.02), (0, -3, -1.5), material("floor", "#e9e2d6", roughness=0.9))
    mirror(m, 1.5)
    centre = (0, 0, 1.5)
    # the camera turns for angle and macro, so the mirror would show another part of the room: turn the
    # room with it, twice the camera's turn, so every studio shot reflects the same window and plants
    yaw = {"angle": 30, "macro": 24}.get(shot, 0)
    world("studio", "#f3eee6", 0.55, turn_by=2 * yaw)
    # one soft key from the left, warm; a gentle fill from the right (the shot plan's RECIPE)
    area("key", (-2.2, -2.4, 2.6), centre, 2.0, 650)
    area("fill", (2.6, -2.8, 1.8), centre, 2.5, 160, 4200)
    fov = 24 / (85 if shot != "macro" else 100)  # visible height per metre of distance
    if shot == "packshot":
        span = max(h, w / 0.8) / 0.72
        d = span / fov
        camera((0, -d, 1.5), centre, 85, fstop=4.0)
    elif shot == "angle":
        span = max(h, w / 0.8) / 0.66
        d = span / fov
        a = math.radians(30)
        camera((d * math.sin(a), -d * math.cos(a), 1.5), centre, 85, fstop=4.0)
    else:
        # the lower right edge, seen from a little to the side and below the halo
        pts = m["outline"]
        ex, ez = max(pts, key=lambda p: p[0] * 0.7 - p[1] * 0.7)
        # aim just past the edge, so the frame holds the glass, its cut edge and the halo on the wall
        target = (ex * 1.06, -0.03, 1.5 + ez * 1.06)
        d = 0.24 / fov
        a = math.radians(24)
        camera((ex + d * math.sin(a), -d * math.cos(a), 1.5 + ez + 0.04), target, 100, fstop=4.0)


def vessel(at):
    """a glazed ceramic vessel basin on the counter, and the chrome tap that fills it from the wall"""
    r, depth = 0.2, 0.13
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=64, ring_count=32, location=(0, 0, 0))
    ob = bpy.context.active_object
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > 0.001], context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()
    ob.scale = (1.0, 1.0, depth / r)
    ob.location = (at[0], at[1], at[2] + depth)
    sol = ob.modifiers.new("wall", "SOLIDIFY")
    sol.thickness = 0.008
    ob.modifiers.new("smooth", "SUBSURF").levels = 2
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(material("ceramic", "#f4f2ee", roughness=0.08))
    chrome = material("chrome", "#e8e8e8", metallic=1.0, roughness=0.06)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.012, depth=at[1] * -1 - 0.05, location=(at[0], at[1] / 2 - 0.0, at[2] + 0.33), rotation=(math.radians(90), 0, 0))
    spout = bpy.context.active_object
    spout.data.materials.append(chrome)
    bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_cylinder_add(radius=0.03, depth=0.012, location=(at[0], -0.006, at[2] + 0.33), rotation=(math.radians(90), 0, 0))
    bpy.context.active_object.data.materials.append(chrome)
    bpy.ops.object.shade_smooth()
    return ob


def sun(at_dir, strength, kelvin=5400, angle=1.5):
    li = bpy.data.lights.new("sun", "SUN")
    li.energy = strength
    li.angle = math.radians(angle)
    li.use_nodes = True
    bb = li.node_tree.nodes.new("ShaderNodeBlackbody")
    bb.inputs["Temperature"].default_value = kelvin
    li.node_tree.links.new(bb.outputs["Color"], li.node_tree.nodes["Emission"].inputs["Color"])
    ob = bpy.data.objects.new("sun", li)
    bpy.context.collection.objects.link(ob)
    ob.rotation_euler = Vector(at_dir).to_track_quat("-Z", "Y").to_euler()
    return ob


def room_scene(it):
    """the room shot: the studio's bathroom set, the mirror at its real size above the vanity, late
    morning sun through a window on the right"""
    m = it["model"]
    h = m["height"] / 100
    glb = os.path.join(ROOT, "public", "rooms", "bath.glb")
    if not os.path.exists(glb):
        # the room sets live in storage, not in git (CON-53)
        raise SystemExit("public/rooms/bath.glb is missing: run node scripts/rooms/download.mjs bath.glb")
    bpy.ops.import_scene.gltf(filepath=glb)
    W, H, D = 6.0, 3.0, 5.4  # scripts/rooms/layouts/bath.json "room"
    wall = textured("plaster", "white_plaster_02", 2.4, tint="#e6dccf", bump=0.25, variation=0.3)
    box("back", (W, 0.04, H), (0, 0.02, H / 2), wall)
    box("left", (0.04, D, H), (-W / 2, -D / 2, H / 2), wall)
    # the right wall, with a window 1.1 m wide from 0.95 m to 2.35 m, a little in front of the vanity
    wy0, wy1, wz0, wz1 = -2.3, -1.2, 0.95, 2.35
    box("right-back", (0.04, -wy1, H), (W / 2, wy1 / 2, H / 2), wall)
    box("right-front", (0.04, D + wy0, H), (W / 2, (wy0 - D) / 2, H / 2), wall)
    box("right-sill", (0.04, wy1 - wy0, wz0), (W / 2, (wy0 + wy1) / 2, wz0 / 2), wall)
    box("right-head", (0.04, wy1 - wy0, H - wz1), (W / 2, (wy0 + wy1) / 2, (H + wz1) / 2), wall)
    box("ceiling", (W, D, 0.02), (0, -D / 2, H), material("ceiling", "#efe9e1", roughness=0.95))
    box("floor", (W, D, 0.02), (0, -D / 2, 0), textured("floor", "floor_tiles_06", 1.2, tint="#efe6da", rough_add=0.05))
    # drawn in code in the studio (rooms.tsx Bath()): the counter slab and the basin on the vanity
    stone = textured("stone", "marble_01", 0.9, tint="#f6f1ea", bump=0.2)
    box("slab", (1.3, 0.52, 0.04), (0, -0.27, 0.83), stone)
    vessel((0, -0.3, 0.85))
    # the mirror's bottom 25 cm above the counter, as the studio's placement does over a vanity
    centre_z = 0.85 + 0.25 + h / 2
    mirror(m, centre_z)
    # the photographed room around the set: seen in the mirror and through the window, a soft fill
    world("room", "#d8d2c8", 0.25)
    # the sun through the window: a patch of light across the floor and the foot of the back wall
    sun((-0.78, 0.42, -0.46), 3.2, 5200)
    # the sky in the window opening, the soft side light a window gives
    area("window", (W / 2 + 0.3, (wy0 + wy1) / 2, (wz0 + wz1) / 2), (0, (wy0 + wy1) / 2, 1.1), 1.2, 260, 6500)
    # eye height of someone standing back from the basin: the vanity, the mirror and some wall around it
    # framed from the floor line to a hand above the mirror, so a 100 cm mirror is as whole as a 60 cm one
    top = centre_z + h / 2 + 0.2
    span = top - 0.45
    d = max(3.4, span * 40 / 20.25)
    camera((0.45 * d / 3.4, -d, 1.38), (0, 0, (0.45 + top) / 2), 40, sensor_fit="HORIZONTAL", fstop=5.6, focus=d)


def render(it, shows, path, opts):
    s = reset()
    if it["shot"] == "room":
        room_scene(it)
    else:
        studio_scene(it, it["shot"])
    scale = 0.5 if opts["preview"] else 1.0
    s.render.resolution_x = round(it["w"] * scale)
    s.render.resolution_y = round(it["h"] * scale)
    s.render.resolution_percentage = 100
    s.cycles.samples = 64 if opts["preview"] else opts["samples"]
    develop(s)
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    grain(path)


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
