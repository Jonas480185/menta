"""Builds one scene of the README images in Blender and renders it with Cycles.

Called by `pnpm media` as: blender -b --factory-startup -P render.py -- job.json
The job names the scene and the folder with the app screenshots and labels to put on the models.
One unit is one centimetre. Screens glow with their exact pixels, so the app looks as it does.
"""

import json
import math
import sys

import bpy
import bmesh
from mathutils import Vector

job = json.load(open(sys.argv[sys.argv.index("--") + 1]))
DIR = job["dir"]

MINT, MINT_LIGHT, DEEP = "1FC98E", "8BE6C5", "0B4D38"
PAPER, INK, ORANGE, LEMON = "F6F8F7", "0B0F0E", "F0803C", "F7D45C"


def linear(code):
    channels = [int(code[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels] + [1]


def material(color, rough=0.35, metal=0.0, coat=0.0, glass=0.0, image=None, glow=False):
    mat = bpy.data.materials.new("m")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    p = nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = linear(color)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = 0.08
    p.inputs["Transmission Weight"].default_value = glass
    if image:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(f"{DIR}/{image}.png")
        tex.extension = "EXTEND"
        links.new(tex.outputs["Alpha"], p.inputs["Alpha"])
        if glow:
            links.new(tex.outputs["Color"], p.inputs["Emission Color"])
            p.inputs["Emission Strength"].default_value = 1
            p.inputs["Specular IOR Level"].default_value = 0.12
        else:
            links.new(tex.outputs["Color"], p.inputs["Base Color"])
    return mat


def add(mesh, mat, parent=None):
    obj = bpy.data.objects.new("o", mesh)
    obj.data.materials.append(mat)
    obj.parent = parent
    bpy.context.collection.objects.link(obj)
    return obj


def slab(w, h, d, radius, bevel, mat, parent=None, at=(0, 0, 0)):
    """A plate with rounded corners in the xy plane, `d` thick along z."""
    bm = bmesh.new()
    ring = []
    for cx, cy, start in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(17):
            a = math.radians(start + 90 * i / 16)
            ring.append(
                bm.verts.new(
                    (cx * (w / 2 - radius) + radius * math.cos(a), cy * (h / 2 - radius) + radius * math.sin(a), 0)
                )
            )
    face = bm.faces.new(ring)
    top = bmesh.ops.extrude_face_region(bm, geom=[face])["geom"]
    bmesh.ops.translate(bm, verts=[v for v in top if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, d))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("slab")
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = add(mesh, mat, parent)
    obj.location = at
    if bevel:
        mod = obj.modifiers.new("b", "BEVEL")
        mod.width, mod.segments, mod.limit_method = bevel, 6, "ANGLE"
        mod.angle_limit = math.radians(60)
        mod.harden_normals = True
    return obj


def picture(w, h, mat, parent=None, at=(0, 0, 0), rot=(0, 0, 0)):
    """A flat rectangle that shows an image."""
    mesh = bpy.data.meshes.new("picture")
    mesh.from_pydata(
        [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [], [(0, 1, 2, 3)]
    )
    uv = mesh.uv_layers.new()
    for i, co in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[i].uv = co
    obj = add(mesh, mat, parent)
    obj.location, obj.rotation_euler = at, [math.radians(r) for r in rot]
    return obj


def label(name, height, parent=None, at=(0, 0, 0), rot=(90, 0, 0), align="left"):
    image = bpy.data.images.load(f"{DIR}/{name}.png")
    width = height * image.size[0] / image.size[1]
    shift = {"left": width / 2, "center": 0, "right": -width / 2}[align]
    return picture(width, height, material(INK, 0.6, image=name), parent, (at[0] + shift, at[1], at[2]), rot)


def empty(at, rot):
    obj = bpy.data.objects.new("e", None)
    bpy.context.collection.objects.link(obj)
    obj.location, obj.rotation_euler = at, [math.radians(r) for r in rot]
    return obj


SCREEN = (6.6, 6.6 * 844 / 390)


def phone(screen, at, rot=(90, 0, 0), frame="2A302E"):
    """`at` is the centre of the phone; rot (90, 0, 0) stands it up facing the camera."""
    root = empty(at, rot)
    w, h = SCREEN[0] + 0.42, SCREEN[1] + 0.42
    slab(w, h, 0.8, 1.13, 0.13, material(frame, 0.28, metal=1), root, (0, 0, -0.8))
    slab(w - 0.12, h - 0.12, 0.05, 1.07, 0.03, material("050706", 0.08, coat=1), root, (0, 0, -0.02))
    picture(*SCREEN, material("000000", 0.12, image=screen, glow=True), root, (0, 0, 0.034))
    for y, length in ((2.6, 1.6), (4.6, 1.0)):
        side = slab(0.34, length, 0.09, 0.16, 0.03, material(frame, 0.3, metal=1), root, (w / 2 - 0.03, y, -0.4))
        side.rotation_euler = (0, math.radians(90), 0)
    return root


def block(x, width, height, depth, mat, y=0, z=0):
    """One piece of the day band, standing on the floor with its left edge at x."""
    root = empty((x + width / 2, y, z), (90, 0, 0))
    r = min(0.55, width / 2.2)
    slab(width, height, depth, r, 0.16, mat, root, (0, height / 2, -depth / 2))
    return root


def tone(i):
    return material(MINT if i % 2 == 0 else MINT_LIGHT, 0.3, coat=0.5)


def frosted(color="E9F5F0", glass=0.85):
    return material(color, 0.18, glass=glass)


def studio(color, rough=0.6):
    """Floor and back wall in one seamless sheet."""
    bend, depth, wall = 30, 60, 160
    profile = [(-200, 0), (depth, 0)]
    profile += [
        (depth + bend * math.sin(a), bend - bend * math.cos(a)) for a in (math.radians(3 * i) for i in range(1, 31))
    ]
    profile.append((depth + bend, wall))
    verts = [(x, y, z) for y, z in profile for x in (-300, 300)]
    faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(profile) - 1)]
    mesh = bpy.data.meshes.new("studio")
    mesh.from_pydata(verts, [], faces)
    for poly in mesh.polygons:
        poly.use_smooth = True
    sheet = add(mesh, material(color, rough))
    # Without this the coloured floor would tint every model.
    sheet.visible_diffuse = False


def light(at, target, size, power, color=(1, 1, 1)):
    data = bpy.data.lights.new("l", "AREA")
    data.shape, data.size, data.energy, data.color = "DISK", size, power, color
    obj = bpy.data.objects.new("l", data)
    bpy.context.collection.objects.link(obj)
    obj.location = at
    obj.rotation_euler = (Vector(target) - Vector(at)).to_track_quat("-Z", "Y").to_euler()


def lights(strength=1.0, ambient=0.6):
    light((-40, -34, 52), (0, 0, 4), 24, 21000 * strength)
    light((46, -20, 26), (0, 0, 6), 16, 5000 * strength)
    light((0, 30, 60), (0, 80, 20), 40, 22000 * strength)
    world = bpy.context.scene.world or bpy.data.worlds.new("w")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = ambient


def camera(at, target, lens, focus=None, fstop=8):
    data = bpy.data.cameras.new("c")
    data.lens, data.clip_end = lens, 1000
    obj = bpy.data.objects.new("c", data)
    bpy.context.collection.objects.link(obj)
    obj.location = at
    obj.rotation_euler = (Vector(target) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    if focus:
        data.dof.use_dof = True
        data.dof.focus_distance = (Vector(focus) - Vector(at)).length
        data.dof.aperture_fstop = fstop
    bpy.context.scene.camera = obj


def band(day, x, length, height, depth, y=0, gap=0.12, rest=None):
    """The day band as blocks, to scale: one meal each, frosted glass for what is left."""
    total = max(sum(day["meals"]), day["target"] + day.get("activity", 0))
    unit = length / total
    pos = 0
    for i, kcal in enumerate(day["meals"]):
        mat = tone(i)
        spans = [(pos, pos + kcal, mat)]
        if pos + kcal > day["target"] and not day.get("activity"):
            over = material(ORANGE, 0.3, coat=0.5)
            spans = [(max(pos, day["target"]), pos + kcal, over)]
            if pos < day["target"]:
                spans.insert(0, (pos, day["target"], mat))
        for a, b, m in spans:
            block(x + a * unit, (b - a) * unit - gap, height, depth, m, y)
        pos += kcal
    if pos < total:
        block(x + pos * unit, (total - pos) * unit, height, depth, rest or frosted(), y)
    return unit


def scene_hero():
    studio(LEMON)
    day = job["day"]
    x, length, height = -20.6, 45, 4.2
    unit = band(day, x, length, height, height, y=4.5)
    left = x
    for i, kcal in enumerate(day["meals"]):
        if kcal * unit > 5:
            label(f"meal-{i}", 2.1, at=(left + 0.9, 4.5 - height / 2 - 0.02, height / 2))
        left += kcal * unit
    phone("today", (10.2, -14, 7.5), (83, 0, -13))
    lights()
    camera((-3, -70, 11), (-0.4, 0, 7.1), 60)


def scene_tagesband():
    studio(DEEP)
    unit = 36 / 3089
    for i, day in enumerate(job["days"]):
        y = 10.5 - i * 9.6
        total = max(sum(day["meals"]), day["target"] + day.get("activity", 0))
        band(day, -18, total * unit, 2.6, 3.2, y, rest=frosted("4F9C82", 0.55))
        # The target is a pale blade standing in the band.
        block(-18 + day["target"] * unit - 0.12, 0.18, 3.5, 3.9, material(PAPER, 0.4), y)
        # Lying on the floor, stretched so that it reads upright from the camera.
        title = label(f"day-{i}", 1.75, at=(-17.9, y - 3.7, 0.02), rot=(0, 0, 0))
        title.scale.y = 1.45
        title.visible_glossy = False
    lights(1.25, 0.75)
    # Straight above the left edge, so the bands line up; the lens shift brings them to the middle.
    camera((-18, -62, 62), (-18, 4.4, 0), 66)
    bpy.context.scene.camera.data.shift_x = 0.437


def scene_scan():
    studio("8BE6C5")
    box = empty((2.4, 5, 0), (0, 0, 15))
    slab(12, 17, 5.6, 0.12, 0.08, material(LEMON, 0.55), empty_child(box, (0, 0, 8.5), (90, 0, 0)), (0, 0, -2.8))
    picture(12 * 0.98, 17 * 0.98, material(LEMON, 0.6, image="pack"), box, (0, -2.84, 8.5), (90, 0, 0))
    phone("scan", (11.6, -11, 7.5), (83, 0, -14))
    lights()
    camera((-3, -70, 11), (-0.8, 0, 8.2), 60)


def empty_child(parent, at, rot):
    obj = empty(at, rot)
    obj.parent = parent
    return obj


def scene_auswertung():
    studio(LEMON)
    phone("energy", (3.6, -8, 7.5), (83, 0, 12))
    phone("week", (12.2, -3, 7.5), (83, 0, -12))
    lights()
    camera((-3, -66, 10), (-0.2, 0, 7.6), 62)


def scene_desktop():
    studio("15302A", 0.5)
    shell = "B9C2BF"
    base = empty((4.5, 0, 0), (0, 0, -12))
    slab(31, 21, 1.1, 1.3, 0.16, material(shell, 0.32, metal=1), base, (0, 0, 0.1))
    slab(27.4, 10.2, 0.05, 0.5, 0, material("0A0D0C", 0.6), base, (0, 3.4, 1.18))
    slab(10.5, 6.2, 0.03, 0.4, 0, material("4A5250", 0.35, metal=1), base, (0, -6.2, 1.19))
    key = material("171B1A", 0.55)
    for r in range(6):
        cols = [1] * 14 if r != 5 else [1, 1, 1, 1.3, 5.4, 1.3, 1, 1, 1]
        scale = 26.8 / sum(cols)
        x = -13.4
        for c in cols:
            slab(c * scale - 0.24, 1.36, 0.12, 0.2, 0.03, key, base, (x + c * scale / 2, 7.55 - r * 1.64, 1.22))
            x += c * scale
    lid = empty_child(base, (0, 10.3, 1.0), (72 + 12, 0, 0))
    slab(31, 20.4, 0.5, 1.2, 0.12, material(shell, 0.32, metal=1), lid, (0, 10.3, -0.5))
    slab(30.7, 20.1, 0.03, 1.05, 0, material("050706", 0.1, coat=1), lid, (0, 10.3, 0.0))
    picture(29.6, 29.6 * 760 / 1180, material("000000", 0.15, image="desktop", glow=True), lid, (0, 10.35, 0.05))
    phone("today-dark", (-14.5, -11, 7.5), (83, 0, 13))
    lights(1.3, 0.6)
    camera((-3, -82, 24), (-0.6, 0, 9.6), 57)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
globals()[f"scene_{job['scene']}"]()

scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
for kind in ("METAL", "OPTIX", "CUDA", "HIP"):
    try:
        prefs.compute_device_type = kind
    except TypeError:
        continue
    prefs.get_devices()
    for device in prefs.devices:
        device.use = device.type != "CPU"
    if any(device.use for device in prefs.devices):
        scene.cycles.device = "GPU"
        break
scene.cycles.samples = job["samples"]
scene.cycles.use_denoising = True
scene.cycles.transparent_max_bounces = 16
scene.render.resolution_x, scene.render.resolution_y = job["size"]
scene.render.resolution_percentage = job["percent"]
scene.view_settings.view_transform = "Standard"
scene.render.filepath = job["out"]
bpy.ops.render.render(write_still=True)
