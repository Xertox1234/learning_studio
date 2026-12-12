"""Build Floater, the monitor-head robot with a thruster, from his Tripo export.

Floater was generated on Tripo from one pixel-art picture of a robot inside a
"Coding Tutorial" window. The export is a single mesh holding the robot, the
window, its buttons and a large stray canopy. This script keeps the robot only,
squares him to the axes, splits him into rigid parts on a small skeleton, keys
his clips, and writes a .blend and a GLB for the web.

Run it headless; it starts from an empty scene, so no open file is touched:

    Blender -b --factory-startup --python art/robot/build_floater.py -- SOURCE.fbx OUT_DIR

OUT_DIR receives floater_v8.blend, the baked pictures as PNG, export/floater.glb,
export/floater_basecolor.webp, export/floater_roughness.webp,
export/floater_normal.webp, export/floater.layout.json and
export/floater.report.json. The GLB carries no image: the web app's content
security policy blocks the blob: URLs an embedded image needs, so the page loads
the texture file itself and puts it on the materials (see viewer/floater.html).

His face is not in the texture. The glass has a panel of its own, material
FaceScreen, whose UVs cover the whole 0-1 square, and the page draws the face on
a 2D canvas and shows it there. floater.layout.json says where the eyes go, in
the same form as the first robot's robot.layout.json.

Tripo gave him two different arms: a full one, raised, on his left and a thin,
half-flat one hanging on his right. The right arm is thrown away and replaced by
a mirror copy of the left, turned at its joints to hang where the old one hung.

Tripo also painted him as a bright, flat sprite. He is refinished here as old
painted metal, rusted and grimy, and the finish is baked into pictures for the
web page (see "The finish").

Each hand is a claw of two prongs. Tripo made the claw one solid lump; the
prongs are cut loose here and each gets a hinge bone, so the claw can open.
"""

from __future__ import annotations

import json
import math
import os
import sys
from typing import Any

import bmesh
import bpy
import numpy
from mathutils import Euler, Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

# Longest side of the texture written for the web, in pixels.
TEXTURE_SIZE = 2048
# How strongly the screen and the flame glow, as glTF emissive strength.
SCREEN_GLOW = 1.0
FLAME_GLOW = 1.6
# Name of the shared texture inside the .blend.
ATLAS = "floater_basecolor"


class Sampler:
    """Reads the mean texture colour under a mesh's faces."""

    def __init__(self, image: bpy.types.Image) -> None:
        self.w, self.h = image.size
        self.px = list(image.pixels)

    def at(self, u: float, v: float) -> tuple[float, float, float]:
        x = min(self.w - 1, max(0, int(u % 1.0 * self.w)))
        y = min(self.h - 1, max(0, int(v % 1.0 * self.h)))
        k = (y * self.w + x) * 4
        return self.px[k], self.px[k + 1], self.px[k + 2]

    def mesh(self, me: bpy.types.Mesh) -> tuple[float, float, float] | None:
        uv = me.uv_layers[0].data
        if not len(uv):
            return None
        step = max(1, len(uv) // 400)
        total = Vector((0.0, 0.0, 0.0))
        count = 0
        for i in range(0, len(uv), step):
            total += Vector(self.at(*uv[i].uv))
            count += 1
        return tuple(total / count)

    def face(self, me: bpy.types.Mesh, poly: bpy.types.MeshPolygon) -> tuple[float, float, float]:
        uv = me.uv_layers[0].data
        total = Vector((0.0, 0.0, 0.0))
        for li in poly.loop_indices:
            total += Vector(self.at(*uv[li].uv))
        centre = (
            sum((Vector(uv[li].uv) for li in poly.loop_indices), Vector((0.0, 0.0)))
            / poly.loop_total
        )
        total += Vector(self.at(*centre)) * 2
        return tuple(total / (poly.loop_total + 2))


def bounds(objs: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in objs:
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            lo = Vector(map(min, lo, p))
            hi = Vector(map(max, hi, p))
    return lo, hi


def classify(o: bpy.types.Object, sampler: Sampler) -> str | None:
    """Name the group a loose piece of the Tripo mesh belongs to, or None to delete it.

    The thresholds are in the export's own coordinates. Tripo built the picture
    as a shallow relief: the window and its buttons are a flat layer at the back
    (y above 0.44) and the robot stands in front of it.
    """
    lo, hi = bounds([o])
    rgb = sampler.mesh(o.data)
    if len(o.data.vertices) <= 5 or rgb is None:
        return None  # stray vertices and slivers
    if lo.y < 0.1:
        return None  # the canopy and the code-text debris in front of it
    if lo.y > 0.44:
        return None  # the flat window layer: buttons, panels, back slab
    if lo.z > 0.7:
        return None  # a canopy fragment above the head
    if min(rgb) > 0.9:
        return None  # the white mouse-cursor hand
    r, _, b = rgb
    if r > 0.9 and b < 0.2:
        return "Flame"
    xc, zc = (lo.x + hi.x) / 2, (lo.z + hi.z) / 2
    if abs(xc) > 0.1:
        # He faces -Y, so his left is +X. The shoulder blocks are blue, the arms grey.
        if r < 0.3:
            return "Shoulder.L" if xc > 0 else "Shoulder.R"
        if xc > 0:  # the raised arm: it runs outwards, dips to the elbow, then climbs
            if xc < 0.22:
                return "UpperArm.L"
            if zc < 0.38:
                return "Elbow.L"
            return "Hand.L" if zc > 0.45 else "Forearm.L"
        # the hanging arm: it runs straight down
        if len(o.data.vertices) < 20:
            return "Elbow.R"  # a small cap between the upper arm and the forearm
        if zc > 0.3:
            return "UpperArm.R"
        return "Forearm.R" if zc > 0.24 else "Hand.R"
    if hi.z < 0.28:
        return "Thruster"
    return "Body"


def clean(fbx_path: str) -> tuple[dict[str, bpy.types.Object], Sampler, int]:
    """Import the export, drop everything that is not the robot, join the rest by group."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=fbx_path)
    src = next(o for o in bpy.data.objects if o.type == "MESH")
    bpy.context.view_layer.objects.active = src
    src.select_set(True)
    bpy.ops.mesh.separate(type="LOOSE")
    # Named here because later images (the default face) would change the order of the list.
    bpy.data.images[0].name = ATLAS
    sampler = Sampler(bpy.data.images[ATLAS])

    groups: dict[str, list[bpy.types.Object]] = {}
    removed = 0
    for o in [o for o in bpy.data.objects if o.type == "MESH"]:
        group = classify(o, sampler)
        if group is None:
            bpy.data.objects.remove(o, do_unlink=True)
            removed += 1
        else:
            groups.setdefault(group, []).append(o)

    parts: dict[str, bpy.types.Object] = {}
    for name, objs in sorted(groups.items()):
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        o.name = o.data.name = f"Floater{name}"
        parts[name] = o
    for me in [m for m in bpy.data.meshes if m.users == 0]:
        bpy.data.meshes.remove(me)
    return parts, sampler, removed


def facing(body: bpy.types.Object) -> float:
    """Degrees the monitor is turned about Z, read off its largest flat front face."""
    bins: dict[tuple[int, int, int], list[Any]] = {}
    for p in body.data.polygons:
        n = p.normal
        if abs(n.z) > 0.2:
            continue
        slot = bins.setdefault(
            (round(n.x * 10), round(n.y * 10), 0), [Vector((0.0, 0.0, 0.0)), 0.0]
        )
        slot[0] += n * p.area
        slot[1] += p.area
    # Of the four walls, the front is the one whose normal points most towards -Y.
    walls = sorted(bins.values(), key=lambda s: -s[1])[:4]
    front = min(walls, key=lambda s: s[0].normalized().y)[0].normalized()
    return math.degrees(math.atan2(front.x, -front.y))


def straighten(parts: dict[str, bpy.types.Object]) -> float:
    """Turn the robot to face -Y squarely and put the middle of his body at the origin."""
    yaw = facing(parts["Body"])
    lo, hi = bounds([parts["Body"]])
    turn = Matrix.Rotation(math.radians(-yaw), 4, "Z")
    for o in parts.values():
        o.data.transform(turn @ Matrix.Translation(-(lo + hi) / 2))
    # The turn leaves the body's box slightly off-centre, so centre it again.
    lo, hi = bounds([parts["Body"]])
    for o in parts.values():
        o.data.transform(Matrix.Translation(-(lo + hi) / 2))
        o.data.update()
    return yaw


def cross_flame(flame: bpy.types.Object) -> None:
    """Add a second copy of the flame at a right angle to the first.

    Tripo saw the flame from the front only and built it nearly flat, so from the
    side it was a thin line. Two crossed copies read as a flame from every side.
    """
    lo, hi = bounds([flame])
    centre = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, 0.0))
    bm = bmesh.new()
    bm.from_mesh(flame.data)
    copy = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])
    verts = [g for g in copy["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.rotate(bm, verts=verts, cent=centre, matrix=Matrix.Rotation(math.radians(90), 3, "Z"))
    bm.to_mesh(flame.data)
    bm.free()
    flame.data.update()


# Flat colour patches painted into the texture for the new back and top, in pixels.
# The spot is an empty part of the atlas: no kept part has UVs there.
SWATCH_SIZE = 64
SWATCH_STEP = 96
SWATCH_ORIGIN = (64, 560)
# The one colour that is not read off the model: the inside of a vent slot.
SLOT_DARK = (0.03, 0.035, 0.05)
# Whether the top carries a handle. It shows above the monitor from the front.
CARRY_HANDLE = False

Rgb = tuple[float, float, float]
Uv = tuple[float, float]
Xyz = tuple[float, float, float]


def median_colour(samples: list[Rgb], fallback: Rgb) -> Rgb:
    """The middle value of each channel, which ignores stray highlights and shadows."""
    if not samples:
        return fallback
    mid = len(samples) // 2
    r, g, b = (sorted(c[i] for c in samples)[mid] for i in range(3))
    return r, g, b


def palette(parts: dict[str, bpy.types.Object], sampler: Sampler) -> dict[str, Rgb]:
    """Read the casing blue, the trim grey and the nozzle orange off the model itself."""
    body = parts["Body"].data
    blue, grey = [], []
    for p in body.polygons:
        rgb = sampler.face(body, p)
        if abs(p.normal.x) > 0.9 and rgb[2] > rgb[0] + 0.1 and rgb[2] > 0.3:
            blue.append(rgb)
        if p.normal.y < -0.9 and min(rgb) > 0.4 and max(rgb) - min(rgb) < 0.2:
            grey.append(rgb)
    nozzle = parts["Thruster"].data
    orange = [
        c for c in (sampler.face(nozzle, p) for p in nozzle.polygons) if c[0] > 0.6 and c[2] < 0.3
    ]
    casing = median_colour(blue, (0.1, 0.2, 0.55))
    r, g, b = (min(1.0, c * 1.25 + 0.03) for c in casing)
    return {
        "blue": casing,
        "blue_light": (r, g, b),
        "grey": median_colour(grey, (0.5, 0.58, 0.6)),
        "orange": median_colour(orange, (0.9, 0.45, 0.1)),
        "dark": SLOT_DARK,
    }


def paint_swatches(colours: dict[str, Rgb], path: str) -> dict[str, Uv]:
    """Paint one flat square per colour into the texture and return each square's centre UV.

    The painted texture is saved to its own file, so later copies and the packed
    image carry the squares.
    """
    image = bpy.data.images[ATLAS]
    w, h = image.size
    px = numpy.empty(w * h * 4, dtype=numpy.float32)
    image.pixels.foreach_get(px)
    grid = px.reshape(h, w, 4)
    x0, y0 = SWATCH_ORIGIN
    centres: dict[str, Uv] = {}
    for i, (name, rgb) in enumerate(colours.items()):
        x = x0 + i * SWATCH_STEP
        grid[y0 : y0 + SWATCH_SIZE, x : x + SWATCH_SIZE, :3] = rgb
        grid[y0 : y0 + SWATCH_SIZE, x : x + SWATCH_SIZE, 3] = 1.0
        centres[name] = ((x + SWATCH_SIZE / 2) / w, (y0 + SWATCH_SIZE / 2) / h)
    image.pixels.foreach_set(px)
    image.update()
    image.filepath_raw = path
    image.file_format = "PNG"
    image.save()
    return centres


def block(
    bm: bmesh.types.BMesh, lo: Xyz, hi: Xyz, uv: Uv, taper: tuple[int, float] | None = None
) -> None:
    """Add a box in one flat colour. taper = (axis, inset) narrows its +axis end."""
    layer = bm.loops.layers.uv.verify()
    made = bmesh.ops.create_cube(bm, size=1.0)["verts"]
    mid = [(a + b) / 2 for a, b in zip(lo, hi)]
    for v in made:
        co = [lo[i] if v.co[i] < 0 else hi[i] for i in range(3)]
        if taper and co[taper[0]] == hi[taper[0]]:
            for i in range(3):
                if i != taper[0]:
                    co[i] += taper[1] if co[i] < mid[i] else -taper[1]
        v.co = co
    for face in {linked for v in made for linked in v.link_faces}:
        face.normal_update()
        face.smooth = False
        for loop in face.loops:
            loop[layer].uv = uv


def outer_panel(body: bpy.types.Object, axis: int) -> tuple[Vector, Vector]:
    """Box of the flat panel that is the body's outermost surface on the +axis side."""
    _, hi = bounds([body])
    pts = [
        body.data.vertices[i].co
        for p in body.data.polygons
        if p.normal[axis] > 0.9 and p.center[axis] > hi[axis] - 0.004
        for i in p.vertices
    ]
    return (
        Vector([min(c[i] for c in pts) for i in range(3)]),
        Vector([max(c[i] for c in pts) for i in range(3)]),
    )


def dress_back_and_top(body: bpy.types.Object, uv: dict[str, Uv]) -> dict[str, Any]:
    """Model the back and the top of the monitor, which Tripo left as blank black panels.

    The picture showed him from the front only, so the generator closed the box
    with two plain slabs. The back gets a tube housing with vent slots, a label
    plate, a button and four bolts; the top gets a cap with vent slots (and a carry
    handle when CARRY_HANDLE is on). The black slabs stay and read as a dark gasket around the new parts.
    """
    before = len(body.data.polygons)
    bm = bmesh.new()
    bm.from_mesh(body.data)

    # Back: +Y is behind him.
    lo, hi = outer_panel(body, 1)
    y = hi.y
    rim, deep, slope = 0.022, 0.034, 0.016
    block(
        bm, (lo.x + rim, y, lo.z + rim), (hi.x - rim, y + deep, hi.z - rim), uv["blue"], (1, slope)
    )
    left, right = lo.x + rim + slope, hi.x - rim - slope
    low, high = lo.z + rim + slope, hi.z - rim - slope
    face = y + deep
    for i in range(4):  # vent slots across the upper part of the housing
        top = high - 0.014 - i * 0.02
        block(
            bm,
            (left + 0.012, face - 0.002, top - 0.009),
            (right - 0.012, face + 0.0015, top),
            uv["dark"],
        )
    block(
        bm,
        (left + 0.012, face - 0.002, low + 0.012),
        (left + 0.062, face + 0.003, low + 0.034),
        uv["grey"],
    )
    block(
        bm,
        (right - 0.03, face - 0.002, low + 0.016),
        (right - 0.016, face + 0.005, low + 0.03),
        uv["orange"],
    )
    for x in (lo.x + 0.014, hi.x - 0.014):  # a bolt in each corner of the gasket
        for z in (lo.z + 0.014, hi.z - 0.014):
            block(
                bm, (x - 0.005, y - 0.002, z - 0.005), (x + 0.005, y + 0.004, z + 0.005), uv["grey"]
            )

    # Top.
    lo, hi = outer_panel(body, 2)
    z = hi.z
    rim, tall, slope = 0.02, 0.01, 0.007
    block(
        bm, (lo.x + rim, lo.y + rim, z), (hi.x - rim, hi.y - rim, z + tall), uv["blue"], (2, slope)
    )
    mid_x, mid_y = (lo.x + hi.x) / 2, (lo.y + hi.y) / 2
    deck = z + tall
    if CARRY_HANDLE:
        for side in (-0.045, 0.045):  # carry handle: two posts and a bar
            block(
                bm,
                (mid_x + side - 0.007, mid_y - 0.007, deck - 0.002),
                (mid_x + side + 0.007, mid_y + 0.007, deck + 0.022),
                uv["grey"],
            )
        block(
            bm,
            (mid_x - 0.052, mid_y - 0.007, deck + 0.016),
            (mid_x + 0.052, mid_y + 0.007, deck + 0.026),
            uv["blue_light"],
        )
    for i in range(3):  # vent slots across the back half of the cap
        back = hi.y - rim - slope - 0.01 - i * 0.016
        block(
            bm,
            (mid_x - 0.04, back - 0.008, deck - 0.002),
            (mid_x + 0.04, back, deck + 0.0015),
            uv["dark"],
        )

    bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    return {"added_faces": len(body.data.polygons) - before}


# Which bone carries each part. The elbow pieces ride on the upper arm.
PART_BONE = {
    "Body": "body",
    "Thruster": "thruster",
    "Flame": "flame",
    **{
        f"{part}.{side}": f"{bone}.{side}"
        for side in "LR"
        for part, bone in (
            ("Shoulder", "shoulder"),
            ("UpperArm", "upper_arm"),
            ("Elbow", "upper_arm"),
            ("Forearm", "forearm"),
            ("Hand", "hand"),
            ("ClawIn", "claw_in"),
            ("ClawOut", "claw_out"),
        )
    },
}
BONE_PARENT = {
    "body": "root",
    "thruster": "body",
    "flame": "thruster",
    **{
        f"{bone}.{side}": f"{parent}.{side}" if "." not in parent else parent
        for side in "LR"
        for bone, parent in (
            ("upper_arm", "shoulder"),
            ("forearm", "upper_arm"),
            ("hand", "forearm"),
            ("claw_in", "hand"),
            ("claw_out", "hand"),
        )
    },
    "shoulder.L": "body",
    "shoulder.R": "body",
}


CLAW_PARTS = ("ClawIn", "ClawOut")  # the prong nearer his body, and the outer one
ARM_PARTS = ("Shoulder", "UpperArm", "Elbow", "Forearm", "Hand", *CLAW_PARTS)
# What each arm joint carries, itself and everything below it.
ARM_CHAIN = (
    ("upper_arm", ("UpperArm", "Elbow", "Forearm", "Hand", *CLAW_PARTS)),
    ("forearm", ("Forearm", "Hand", *CLAW_PARTS)),
    ("hand", ("Hand", *CLAW_PARTS)),
)
# A claw prong's hinge: the point it turns about and the axis that opens it.
Hinges = dict[str, tuple[Vector, Vector]]
# Where the hand is cut and hinged, in metres from the wrist: `along` runs up the
# hand, `across` runs from the inner prong to the outer one. The outer prong is
# fused to the palm and is everything above CLAW_CUT. Each hinge sits on the edge
# of its prong's foot that faces the other prong, so an opening prong sinks its
# foot into the palm and never lifts off it.
CLAW_CUT = 0.044
CLAW_HINGE = {"ClawIn": (0.022, -0.030, -0.004), "ClawOut": (0.046, 0.012, -0.008)}


def centre(obj: bpy.types.Object) -> Vector:
    lo, hi = bounds([obj])
    return (lo + hi) / 2


def arm_joints(parts: dict[str, bpy.types.Object], side: str) -> dict[str, Vector]:
    """Where one arm's bones turn, measured off its parts as Tripo posed them."""
    (alo, ahi), (blo, bhi) = bounds([parts[f"Forearm.{side}"]]), bounds([parts[f"Hand.{side}"]])
    return {
        # An arm swings about the middle of the shoulder block it comes out of.
        "shoulder": centre(parts[f"Shoulder.{side}"]),
        "upper_arm": centre(parts[f"Shoulder.{side}"]),
        "forearm": centre(parts[f"Elbow.{side}"]),
        # The wrist is the middle of where the forearm's box and the hand's box meet.
        "hand": (Vector(map(max, alo, blo)) + Vector(map(min, ahi, bhi))) / 2,
    }


def islands(mesh: bpy.types.Mesh) -> list[set[int]]:
    """The mesh's faces, grouped into pieces that share no vertex; largest first."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    left = set(bm.faces)
    found: list[set[int]] = []
    while left:
        stack, piece = [left.pop()], set()
        while stack:
            face = stack.pop()
            piece.add(face.index)
            for vert in face.verts:
                for other in vert.link_faces:
                    if other in left:
                        left.discard(other)
                        stack.append(other)
        found.append(piece)
    bm.free()
    return sorted(found, key=len, reverse=True)


def split_off(obj: bpy.types.Object, faces: set[int], name: str) -> bpy.types.Object:
    """Move some of an object's faces into a new object."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    for collection in (obj.data.vertices, obj.data.edges, obj.data.polygons):
        collection.foreach_set("select", [False] * len(collection))
    for index in faces:
        obj.data.polygons[index].select = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="FACE")
    bpy.ops.mesh.separate(type="SELECTED")
    bpy.ops.object.mode_set(mode="OBJECT")
    new = next(o for o in bpy.context.selected_objects if o is not obj)
    new.name = new.data.name = name
    return new


def split_claws(parts: dict[str, bpy.types.Object], arm: dict[str, Vector]) -> Hinges:
    """Cut the two prongs off his left hand and say where each one hinges.

    The inner prong is already a loose piece that pokes into the palm. The outer
    one is the top of the palm's own piece. `arm` is arm_joints() for the left.
    """
    hand = parts["Hand.L"]
    mesh = hand.data
    wrist = arm["hand"]
    along = (wrist - arm["forearm"]).normalized()

    def middle(faces: list[bpy.types.MeshPolygon]) -> Vector:
        return sum((f.center for f in faces), Vector()) / len(faces)

    palm, inner = islands(mesh)  # exactly two pieces, or the hand is not the one measured
    inner_at = middle([mesh.polygons[i] for i in inner])
    upper = [f for i in palm if (f := mesh.polygons[i]).center.dot(along) > inner_at.dot(along)]
    across = middle(upper) - inner_at
    across = (across - along * across.dot(along)).normalized()
    axis = along.cross(across)  # a turn about this swings the hand's tip outwards
    outer = {i for i in palm if (mesh.polygons[i].center - wrist).dot(along) > CLAW_CUT}

    hinges: Hinges = {}
    for part, opens in (("ClawOut", axis), ("ClawIn", -axis)):
        # Cutting renumbers the faces, so the inner prong is found again after the first cut.
        faces = outer if part == "ClawOut" else islands(mesh)[-1]
        parts[f"{part}.L"] = split_off(hand, faces, f"Floater{part}.L")
        a, b, c = CLAW_HINGE[part]
        bone = "claw_in.L" if part == "ClawIn" else "claw_out.L"
        hinges[bone] = (wrist + along * a + across * b + axis * c, opens)
    return hinges


def mirror_arm(
    parts: dict[str, bpy.types.Object], left: dict[str, Vector], left_tip: Vector, hinges: Hinges
) -> dict[str, Vector]:
    """Replace his right arm with a mirror copy of his left; return the copy's joints.

    `left` and `left_tip` are the left arm's joints and the middle of its hand,
    measured before the claw was cut up. The right claw's hinges are added to `hinges`.

    The copy is then turned at the shoulder, elbow and wrist until each length
    of it points the way the old right arm's did, so he still has one arm up and
    one arm down and the clips keyed on that pose still fit.
    """
    old = arm_joints(parts, "R")
    old_points = [old["upper_arm"], old["forearm"], old["hand"], centre(parts["Hand.R"])]
    aim = [b - a for a, b in zip(old_points, old_points[1:])]

    flip = Matrix.Scale(-1.0, 4, (1.0, 0.0, 0.0))
    points = [flip @ p for p in (left["upper_arm"], left["forearm"], left["hand"], left_tip)]
    for part in ARM_PARTS:
        gone, donor = parts.get(f"{part}.R"), parts[f"{part}.L"]
        copy = donor.copy()
        copy.data = donor.data.copy()
        for collection in donor.users_collection:
            collection.objects.link(copy)
        copy.data.transform(flip)
        copy.data.flip_normals()  # a mirror turns every face inside out
        if gone:
            mesh = gone.data
            bpy.data.objects.remove(gone, do_unlink=True)
            bpy.data.meshes.remove(mesh)
        copy.name = copy.data.name = f"Floater{part}.R"
        parts[f"{part}.R"] = copy

    moved = flip  # everything done to the copied hand, for its hinges
    for i, (_, carried) in enumerate(ARM_CHAIN):
        pivot = points[i]
        was, to = points[i + 1] - pivot, aim[i].copy()
        if i == 0:
            # The shoulder is an axle through the block: swing about X only, so the
            # round cap on the end of the upper arm stays flat in its bracket.
            was.x = to.x = 0.0
        turn = was.rotation_difference(to).to_matrix().to_4x4()
        about = Matrix.Translation(pivot) @ turn @ Matrix.Translation(-pivot)
        for part in carried:
            parts[f"{part}.R"].data.transform(about)
            parts[f"{part}.R"].data.update()
        points[i + 1 :] = [about @ p for p in points[i + 1 :]]
        moved = about @ moved
    for bone, (at, axis) in list(hinges.items()):
        # A mirror image turns the other way about the same axis.
        hinges[bone.replace(".L", ".R")] = (moved @ at, -(moved.to_3x3() @ axis))
    return {
        "shoulder.R": flip @ left["shoulder"],
        **{f"{bone}.R": points[i] for i, (bone, _) in enumerate(ARM_CHAIN)},
    }


def joints(
    parts: dict[str, bpy.types.Object], arms: dict[str, Vector], hinges: Hinges
) -> dict[str, Vector]:
    """Where each bone turns. `arms` holds both arms' joints by bone name."""

    def top(name: str) -> Vector:
        lo, hi = bounds([parts[name]])
        return Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, hi.z))

    place = {"root": Vector((0.0, 0.0, 0.0)), "body": Vector((0.0, 0.0, 0.0))}
    place["thruster"] = top("Thruster")
    place["flame"] = top("Flame")
    place.update(arms)
    place.update({bone: at for bone, (at, _) in hinges.items()})
    return place


def build_rig(
    parts: dict[str, bpy.types.Object], arms: dict[str, Vector], hinges: Hinges
) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Make the skeleton and hang every part on its bone.

    No skin weights: each rigid part is parented to one bone, so it moves as one
    piece and leaves for glTF as a child node of that joint. Every bone points
    along +Y with no roll, which makes its own axes the world's axes.
    """
    place = joints(parts, arms, hinges)
    root = bpy.data.objects.new("Floater", None)
    root.empty_display_size = 0.1
    bpy.context.scene.collection.objects.link(root)
    data = bpy.data.armatures.new("FloaterRig")
    rig = bpy.data.objects.new("FloaterRig", data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, head in place.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = head, head + Vector((0.0, 0.04, 0.0))
        bone.roll = 0.0
    for name, parent in BONE_PARENT.items():
        data.edit_bones[name].parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")

    for name, obj in parts.items():
        bone = data.bones[PART_BONE[name]]
        # Put the mesh's own origin on its joint, then express it in the bone's
        # space. A bone-parented object lives in the space of the bone's tail.
        point = place[PART_BONE[name]]
        obj.data.transform(Matrix.Translation(-point))
        bone_space = bone.matrix_local @ Matrix.Translation((0, bone.length, 0))
        obj.parent = rig
        obj.parent_type = "BONE"
        obj.parent_bone = bone.name
        obj.matrix_parent_inverse = Matrix.Identity(4)
        obj.matrix_basis = bone_space.inverted() @ Matrix.Translation(point)
    rig.parent = root
    rig.show_in_front = True
    return root, rig


FPS = 24
Turn = tuple[float, float, float]
# One key: (frame, turns in degrees about the world's X, Y, Z per bone, extras).
# Extras: "lift" raises the whole robot (metres); "flame" scales the flame's
# length; "squash" scales the nozzle's length; "claw.L" and "claw.R" open that
# hand's two prongs, in degrees each. A bone a key leaves out is at rest.
# Axes: +X turn nods forward, +Y turn leans to his left, +Z turn faces his left.
Key = tuple[int, dict[str, Turn], dict[str, float]]
# His right upper arm rests 32 degrees further out than the one Tripo gave him did
# (see mirror_arm). In its two big poses it turns that much less about Y than it
# used to, and the forearm, which hangs as before, that much more.
ARMS_UP: dict[str, Turn] = {
    "upper_arm.R": (0, 93, 0),
    "forearm.R": (0, 47, 0),
    "upper_arm.L": (0, -30, 0),
}
WAVE_OUT: dict[str, Turn] = {"body": (0, -4, 0), "forearm.L": (0, -22, 0), "hand.L": (0, -10, 0)}
WAVE_IN: dict[str, Turn] = {"body": (0, -4, 0), "forearm.L": (0, 10, 0), "hand.L": (0, 8, 0)}
THINK: dict[str, Turn] = {
    "body": (-4, -8, 10),
    "thruster": (0, 6, 0),
    "upper_arm.R": (-30, -7, 0),
    "forearm.R": (-70, 32, 0),
}
CLAWS_OPEN: dict[str, float] = {"claw.L": 28, "claw.R": 28}
CLAWS_EASED: dict[str, float] = {"claw.L": 10, "claw.R": 10}
CLIPS: dict[str, list[Key]] = {
    # Hovering in place. Loops: the last key equals the first.
    "idle": [
        (0, {}, {}),
        (
            18,
            {
                "body": (1, 1.5, 0),
                "thruster": (0, -2.5, 0),
                "upper_arm.R": (0, -4, 0),
                "forearm.L": (0, 4, 0),
            },
            {"lift": 0.012, "flame": 1.1},
        ),
        (36, {}, {}),
        (
            54,
            {
                "body": (-1, -1.5, 0),
                "thruster": (0, 2.5, 0),
                "upper_arm.R": (0, 4, 0),
                "forearm.L": (0, -4, 0),
            },
            {"lift": -0.012, "flame": 0.9},
        ),
        (72, {}, {}),
    ],
    # The raised hand waves with its claw open, a little wider on each swing out.
    "wave": [
        (0, {}, {}),
        (6, WAVE_OUT, {"claw.L": 28}),
        (14, WAVE_IN, {"claw.L": 18}),
        (22, WAVE_OUT, {"claw.L": 28}),
        (30, WAVE_IN, {"claw.L": 18}),
        (38, WAVE_OUT, {"claw.L": 28}),
        (48, {}, {}),
    ],
    "nod": [
        (0, {}, {}),
        (8, {"body": (14, 0, 0), "thruster": (-8, 0, 0)}, {}),
        (16, {"body": (-3, 0, 0)}, {}),
        (24, {"body": (10, 0, 0), "thruster": (-5, 0, 0)}, {}),
        (36, {}, {}),
    ],
    "no": [
        (0, {}, {}),
        (8, {"body": (0, 0, 16), "thruster": (0, 0, -6)}, {}),
        (18, {"body": (0, 0, -16), "thruster": (0, 0, 6)}, {}),
        (28, {"body": (0, 0, 10), "thruster": (0, 0, -4)}, {}),
        (42, {}, {}),
    ],
    # Hand to chin; its claw eases open and shut once while he thinks.
    "think": [
        (0, {}, {}),
        (12, THINK, {}),
        (30, {**THINK, "body": (-5, -8, 12)}, {"lift": 0.008, "claw.R": 18}),
        (46, THINK, {}),
        (60, {}, {}),
    ],
    # Two hops with both arms up; the rocket fires for each hop, and both claws
    # spring open at the top of each.
    "cheer": [
        (0, {}, {}),
        (
            8,
            {"body": (6, 0, 0), "upper_arm.R": (0, 20, 0)},
            {"lift": -0.025, "flame": 0.6, "squash": 0.85},
        ),
        (
            18,
            {**ARMS_UP, "body": (-6, 0, 0)},
            {"lift": 0.09, "flame": 1.9, "squash": 1.1, **CLAWS_OPEN},
        ),
        (28, ARMS_UP, {"flame": 0.8, **CLAWS_EASED}),
        (38, {**ARMS_UP, "body": (-4, 0, 0)}, {"lift": 0.06, "flame": 1.6, **CLAWS_OPEN}),
        (48, ARMS_UP, CLAWS_EASED),
        (60, {}, {}),
    ],
    # One full turn on the spot, riding the rocket.
    "spin": [
        (0, {}, {}),
        (6, {"body": (0, 0, -20)}, {"lift": -0.02, "flame": 0.7}),
        (14, {"body": (0, 0, 90), "thruster": (0, 0, -10)}, {"lift": 0.04, "flame": 1.7}),
        (22, {"body": (0, 0, 180), "thruster": (0, 0, -10)}, {"lift": 0.06, "flame": 1.7}),
        (30, {"body": (0, 0, 270), "thruster": (0, 0, -10)}, {"lift": 0.04, "flame": 1.5}),
        (38, {"body": (0, 0, 372)}, {"flame": 1.1}),
        (48, {"body": (0, 0, 360)}, {}),
    ],
    # A rocket burst: he sinks, fires, shoots up and settles. Both claws fly open
    # with the burst.
    "boost": [
        (0, {}, {}),
        (8, {"body": (4, 0, 0)}, {"lift": -0.035, "flame": 0.5, "squash": 0.8}),
        (
            16,
            {"body": (-5, 0, 0), "upper_arm.R": (0, -12, 0), "upper_arm.L": (0, 14, 0)},
            {"lift": 0.14, "flame": 2.4, "squash": 1.15, **CLAWS_OPEN},
        ),
        (30, {"body": (2, 0, 0)}, {"lift": 0.05, "flame": 1.5, **CLAWS_EASED}),
        (48, {}, {}),
    ],
}
# The flame's flicker: its (width, length) every third frame, repeated. Stepped,
# not eased, to match his pixel-art look. Six steps make an 18-frame cycle, and
# every clip's length is a multiple of six, so loops stay seamless.
FLICKER = [(1.0, 1.0), (0.92, 1.14), (1.06, 0.9), (0.96, 1.22), (1.03, 0.95), (0.9, 1.08)]
FLICKER_EVERY = 3


def bone_turn(bone: bpy.types.Bone, turn: Matrix) -> Quaternion:
    """A turn given in the world's axes, carried into the bone's own rest frame."""
    rest = bone.matrix_local.to_3x3()
    return (rest.inverted() @ turn @ rest).to_quaternion()


def flame_gain(keys: list[Key], frame: int) -> float:
    """The flame's length at a frame, eased between the keys that set it."""
    before = max((k for k in keys if k[0] <= frame), key=lambda k: k[0])
    after = min((k for k in keys if k[0] >= frame), key=lambda k: k[0])
    a, b = before[2].get("flame", 1.0), after[2].get("flame", 1.0)
    span = after[0] - before[0]
    return a + (b - a) * ((frame - before[0]) / span if span else 0.0)


def build_clips(rig: bpy.types.Object, hinges: Hinges) -> dict[str, int]:
    """Key every clip as its own Action ("floater_<name>"), stashed on a muted NLA track.

    The glTF exporter writes one animation per stashed Action, by name.
    """
    anim = rig.animation_data_create()
    bones = rig.pose.bones
    edit = bpy.context.preferences.edit
    lengths: dict[str, int] = {}
    for name, keys in CLIPS.items():
        anim.action = bpy.data.actions.new(f"floater_{name}")
        previous: dict[str, Quaternion] = {}
        for frame, turns, extras in keys:
            # Key every bone, so a clip never inherits a pose from another one.
            for bone in bones:
                if bone.name in hinges:
                    opened = math.radians(extras.get(f"claw.{bone.name[-1]}", 0.0))
                    turn = Matrix.Rotation(opened, 3, hinges[bone.name][1])
                else:
                    degrees = turns.get(bone.name, (0, 0, 0))
                    turn = Euler([math.radians(d) for d in degrees], "XYZ").to_matrix()
                rotation = bone_turn(bone.bone, turn)
                if bone.name in previous and rotation.dot(previous[bone.name]) < 0:
                    rotation.negate()  # keep to the short way round
                previous[bone.name] = rotation
                bone.rotation_mode = "QUATERNION"
                bone.rotation_quaternion = rotation
                bone.keyframe_insert("rotation_quaternion", frame=frame + 1)
            bones["root"].location = (0.0, 0.0, extras.get("lift", 0.0))
            bones["root"].keyframe_insert("location", frame=frame + 1)
            bones["thruster"].scale = (1.0, 1.0, extras.get("squash", 1.0))
            bones["thruster"].keyframe_insert("scale", frame=frame + 1)

        length = keys[-1][0]
        edit.keyframe_new_interpolation_type = "CONSTANT"
        for frame in range(0, length + 1, FLICKER_EVERY):
            width, stretch = FLICKER[(frame // FLICKER_EVERY) % len(FLICKER)]
            bones["flame"].scale = (width, width, stretch * flame_gain(keys, frame))
            bones["flame"].keyframe_insert("scale", frame=frame + 1)
        edit.keyframe_new_interpolation_type = "BEZIER"

        action = anim.action
        anim.action = None
        track = anim.nla_tracks.new()
        track.name = name
        track.strips.new(name, 1, action)
        track.mute = True
        lengths[name] = length
    for bone in bones:
        bone.rotation_quaternion = Quaternion()
        bone.location = (0.0, 0.0, 0.0)
        bone.scale = (1.0, 1.0, 1.0)
    return lengths


def is_screen(rgb: tuple[float, float, float]) -> bool:
    """True for the dark blue of the monitor's picture and the pale cyan of the heart."""
    r, g, b = rgb
    navy = b > r + 0.08 and b > g and r < 0.2 and g < 0.3
    heart = g > 0.6 and b > 0.7 and r < 0.75 and b > r + 0.15
    return navy or heart


def materials(parts: dict[str, bpy.types.Object], sampler: Sampler) -> dict[str, Any]:
    """Split the one Tripo material into body, glowing trim and glowing flame."""
    base = bpy.data.materials[0]
    base.name = "FloaterBody"
    tree = base.node_tree
    for node in [n for n in tree.nodes if n.type == "NORMAL_MAP"]:
        tree.nodes.remove(node)  # Tripo wires in a normal map but ships no image for it
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.75
    bsdf.inputs["Metallic"].default_value = 0.0
    image_node = next(n for n in tree.nodes if n.type == "TEX_IMAGE")
    # Pixel art: no blending between texels.
    image_node.interpolation = "Closest"

    def glowing(name: str, strength: float) -> bpy.types.Material:
        mat = base.copy()
        mat.name = name
        nodes = mat.node_tree
        shader = next(n for n in nodes.nodes if n.type == "BSDF_PRINCIPLED")
        picture = next(n for n in nodes.nodes if n.type == "TEX_IMAGE")
        nodes.links.new(picture.outputs["Color"], shader.inputs["Emission Color"])
        shader.inputs["Emission Strength"].default_value = strength
        return mat

    # Not the face screen (see face_screen): the baked picture behind it and the trim that glows.
    screen = glowing("FloaterGlow", SCREEN_GLOW)
    flame = glowing("FloaterFlame", FLAME_GLOW)
    parts["Flame"].data.materials[0] = flame

    # The screen is the front-facing part of the monitor whose picture is dark blue or the heart.
    body = parts["Body"].data
    body.materials.append(screen)
    lo, hi = bounds([parts["Body"]])
    front = lo.y
    screen_faces = 0
    area = 0.0
    box_lo, box_hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for p in body.polygons:
        world = parts["Body"].matrix_world @ p.center
        if p.normal.y > -0.9 or world.y > front + 0.03:
            continue
        if is_screen(sampler.face(body, p)):
            p.material_index = 1
            screen_faces += 1
            area += p.area
            box_lo = Vector(map(min, box_lo, world))
            box_hi = Vector(map(max, box_hi, world))
    return {
        "screen_faces": screen_faces,
        "screen_area": round(area, 5),
        "screen_box": [[round(v, 3) for v in box_lo], [round(v, 3) for v in box_hi]],
    }


# The finish. Tripo painted him as a flat, bright sprite in the blues of the page
# he stands on. He is refinished here as old painted metal: faded teal paint on
# the hull, bare rusted iron on the arms, rust along edges and in patches, and
# grime in the corners. The finish is a procedural material, laid out on a fresh
# texture layout and baked into three pictures the web page loads: colour,
# roughness and surface normals.
# The arm parts that are bare iron. The shoulder blocks and forearm cuffs are hull.
METAL_PARTS = ("UpperArm", "Elbow", "Hand", "ClawIn", "ClawOut")
METAL_MATERIAL = "FloaterMetal"
# Tripo's texture layout, kept while baking to tell paint from trim, and the new one.
SOURCE_UV = "source"
BAKE_UV = "bake"
# The baked pictures, by the name each has inside the .blend.
BAKED = {"colour": ATLAS, "roughness": "floater_roughness", "normal": "floater_normal"}
BAKE_SAMPLES = 24
BAKE_MARGIN = 8
# How much of each finish has rusted through: a lower number is more rust.
RUST_LEVEL = {"hull": 0.60, "iron": 0.50}
PAINT_FADED: Rgb = (0.10, 0.27, 0.25)
PAINT_DARK: Rgb = (0.045, 0.16, 0.16)
RUST_DARK: Rgb = (0.025, 0.011, 0.006)
RUST_BRIGHT: Rgb = (0.21, 0.07, 0.018)
IRON_DARK: Rgb = (0.035, 0.03, 0.028)
IRON_LIGHT: Rgb = (0.10, 0.085, 0.075)
GRIME: Rgb = (0.35, 0.3, 0.26)

Socket = bpy.types.NodeSocket


class Nodes:
    """Short ways to add the shader nodes the finish is made of."""

    def __init__(self, material: bpy.types.Material) -> None:
        self.tree = material.node_tree
        self.at = self.tree.nodes.new("ShaderNodeTexCoord").outputs["Object"]

    def put(self, value: Socket | float | Rgb, socket: Socket) -> None:
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        elif isinstance(value, tuple):
            socket.default_value = (*value, 1.0)
        else:
            socket.default_value = value

    def math(self, op: str, a: Socket | float, b: Socket | float = 0.0) -> Socket:
        node = self.tree.nodes.new("ShaderNodeMath")
        node.operation = op
        self.put(a, node.inputs[0])
        self.put(b, node.inputs[1])
        return node.outputs[0]

    def span(
        self, value: Socket, lo: float, hi: float, to: tuple[float, float] = (0.0, 1.0)
    ) -> Socket:
        """Where `value` lies between lo and hi, stretched onto `to` and held inside it."""
        node = self.tree.nodes.new("ShaderNodeMapRange")
        node.clamp = True
        self.put(value, node.inputs["Value"])
        node.inputs["From Min"].default_value = lo
        node.inputs["From Max"].default_value = hi
        node.inputs["To Min"].default_value, node.inputs["To Max"].default_value = to
        return node.outputs["Result"]

    def mix(
        self, by: Socket | float, a: Socket | Rgb, b: Socket | Rgb, blend: str = "MIX"
    ) -> Socket:
        node = self.tree.nodes.new("ShaderNodeMix")
        node.data_type = "RGBA"
        node.blend_type = blend
        self.put(by, node.inputs["Factor"])
        self.put(a, node.inputs["A"])
        self.put(b, node.inputs["B"])
        return node.outputs["Result"]

    def noise(self, scale: float, detail: float, roughness: float = 0.6) -> Socket:
        """Noise fixed to the part, so it does not swim when the part moves."""
        node = self.tree.nodes.new("ShaderNodeTexNoise")
        self.tree.links.new(self.at, node.inputs["Vector"])
        node.inputs["Scale"].default_value = scale
        node.inputs["Detail"].default_value = detail
        node.inputs["Roughness"].default_value = roughness
        return node.outputs["Fac"]

    def rounded(self, radius: float) -> Socket:
        """The surface normal as if every edge were rounded off by `radius` metres."""
        node = self.tree.nodes.new("ShaderNodeBevel")
        node.samples = 8
        node.inputs["Radius"].default_value = radius
        return node.outputs["Normal"]


def weathered(material: bpy.types.Material, finish: str) -> None:
    """Rebuild a material as old painted metal ("hull") or bare rusted iron ("iron")."""
    n = Nodes(material)
    tree = material.node_tree
    shader = next(x for x in tree.nodes if x.type == "BSDF_PRINCIPLED")
    picture = next(x for x in tree.nodes if x.type == "TEX_IMAGE")
    layout = tree.nodes.new("ShaderNodeUVMap")
    layout.uv_map = SOURCE_UV
    tree.links.new(layout.outputs["UV"], picture.inputs["Vector"])
    for name in ("Base Color", "Emission Color"):
        for link in list(shader.inputs[name].links):
            tree.links.remove(link)
    shader.inputs["Emission Strength"].default_value = 0.0
    shader.inputs["Coat Weight"].default_value = 0.0

    patches, blotches, speckle = n.noise(7, 8), n.noise(28, 10, 0.7), n.noise(160, 4)
    # Edges: where the rounded-off normal leaves the true one. Corners: where little light reaches.
    facing = tree.nodes.new("ShaderNodeVectorMath")
    facing.operation = "DOT_PRODUCT"
    tree.links.new(n.rounded(0.012), facing.inputs[0])
    tree.links.new(tree.nodes.new("ShaderNodeNewGeometry").outputs["Normal"], facing.inputs[1])
    edge = n.span(n.math("SUBTRACT", 1.0, facing.outputs["Value"]), 0.0, 0.2)
    shade = tree.nodes.new("ShaderNodeAmbientOcclusion")
    shade.samples = 8
    shade.inputs["Distance"].default_value = 0.05
    corner = n.math("SUBTRACT", 1.0, shade.outputs["AO"])

    # Rust comes through in patches, sooner on edges and in corners, and as small chips.
    spread = n.math(
        "ADD",
        n.math("ADD", n.math("MULTIPLY", patches, 0.6), n.math("MULTIPLY", blotches, 0.4)),
        n.math("ADD", n.math("MULTIPLY", edge, 0.30), n.math("MULTIPLY", corner, 0.25)),
    )
    level = RUST_LEVEL[finish]
    chips = n.span(n.math("ADD", speckle, n.math("MULTIPLY", edge, 0.35)), 0.70, 0.74)
    rust = n.math(
        "MAXIMUM", n.span(spread, level - 0.04, level + 0.04), n.math("MULTIPLY", chips, 0.9)
    )
    tone = n.span(
        n.math("ADD", n.math("MULTIPLY", blotches, 0.6), n.math("MULTIPLY", speckle, 0.4)),
        0.35,
        0.7,
    )
    rust_colour = n.mix(tone, RUST_DARK, RUST_BRIGHT)

    if finish == "hull":
        # Tripo's blues become the paint; its greys, oranges and blacks stay, dulled.
        parts_of = tree.nodes.new("ShaderNodeSeparateColor")
        parts_of.mode = "HSV"
        tree.links.new(picture.outputs["Color"], parts_of.inputs[0])
        hue, strength = parts_of.outputs[0], parts_of.outputs[1]
        blue = n.math(
            "MULTIPLY", n.span(hue, 0.25, 0.30), n.math("SUBTRACT", 1.0, n.span(hue, 0.72, 0.76))
        )
        painted = n.math("MULTIPLY", n.span(strength, 0.15, 0.25), blue)
        dull = tree.nodes.new("ShaderNodeHueSaturation")
        dull.inputs["Saturation"].default_value = 0.5
        dull.inputs["Value"].default_value = 0.35
        tree.links.new(picture.outputs["Color"], dull.inputs["Color"])
        clean = n.mix(painted, dull.outputs["Color"], n.mix(patches, PAINT_DARK, PAINT_FADED))
    else:
        clean = n.mix(blotches, IRON_DARK, IRON_LIGHT)
    worn = n.mix(rust, clean, rust_colour)
    grime = n.mix(n.span(corner, 0.0, 1.0 / 0.85), (1.0, 1.0, 1.0), GRIME)
    tree.links.new(n.mix(1.0, worn, grime, "MULTIPLY"), shader.inputs["Base Color"])
    tree.links.new(n.span(rust, 0.0, 1.0, (0.5, 0.92)), shader.inputs["Roughness"])
    shader.inputs["Metallic"].default_value = 0.0

    # Rust stands a little proud and is rough; every edge is rounded off.
    height = n.math(
        "ADD",
        n.math("MULTIPLY", rust, n.math("ADD", blotches, 0.3)),
        n.math("MULTIPLY", speckle, 0.12),
    )
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.6
    bump.inputs["Distance"].default_value = 0.004
    tree.links.new(height, bump.inputs["Height"])
    tree.links.new(n.rounded(0.006), bump.inputs["Normal"])
    tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])


def lay_out(objs: list[bpy.types.Object]) -> None:
    """Give every face but the face screen's a place of its own in a new texture layout.

    Tripo's layout is kept as SOURCE_UV until the bake is done. The face screen
    keeps the 0-1 square it has: the page draws on it.
    """
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        mesh = obj.data
        mesh.uv_layers[0].name = SOURCE_UV
        new = mesh.uv_layers.new(name=BAKE_UV, do_init=True)
        mesh.uv_layers.active = new
        new.active_render = True
        screen = [i for i, m in enumerate(mesh.materials) if m and m.name == FACE_MATERIAL]
        for poly in mesh.polygons:
            poly.select = poly.material_index not in screen
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")


def bake(objs: list[bpy.types.Object], out_dir: str) -> dict[str, str]:
    """Render the finish into the colour, roughness and normal pictures, and save them."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = BAKE_SAMPLES
    scene.render.bake.margin = BAKE_MARGIN
    scene.render.bake.use_clear = False
    scene.render.bake.use_selected_to_active = False
    size = bpy.data.images[ATLAS].size[0]
    baked = [m for m in bpy.data.materials if m.name != FACE_MATERIAL and m.users]
    targets = {}
    for mat in baked:
        targets[mat.name] = mat.node_tree.nodes.new("ShaderNodeTexImage")
        mat.node_tree.nodes.active = targets[mat.name]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    passes = {"colour": "DIFFUSE", "roughness": "ROUGHNESS", "normal": "NORMAL"}
    images, paths = {}, {}
    for what, kind in passes.items():
        image = bpy.data.images.new(f"baked_{what}", size, size, alpha=False)
        image.colorspace_settings.name = "sRGB" if what == "colour" else "Non-Color"
        image.generated_color = (0.5, 0.5, 1.0, 1.0) if what == "normal" else (0.1, 0.08, 0.07, 1.0)
        for node in targets.values():
            node.image = image
        if kind == "DIFFUSE":
            bpy.ops.object.bake(type=kind, pass_filter={"COLOR"})
        else:
            bpy.ops.object.bake(type=kind)
        images[what] = image
        paths[what] = os.path.join(out_dir, f"{BAKED[what]}.png")
        image.filepath_raw = paths[what]
        image.file_format = "PNG"
        image.save()

    # The materials now show the baked pictures, as the web page will.
    bpy.data.images.remove(bpy.data.images[ATLAS])
    for what, image in images.items():
        image.name = BAKED[what]
        image.pack()
    for mat in baked:
        tree = mat.node_tree
        glow = None
        shader = next(x for x in tree.nodes if x.type == "BSDF_PRINCIPLED")
        if shader.inputs["Emission Color"].links:
            glow = shader.inputs["Emission Strength"].default_value
        for node in [x for x in tree.nodes if x.type not in ("BSDF_PRINCIPLED", "OUTPUT_MATERIAL")]:
            tree.nodes.remove(node)
        shown = {}
        for what, image in images.items():
            shown[what] = tree.nodes.new("ShaderNodeTexImage")
            shown[what].image = image
        tree.links.new(shown["colour"].outputs["Color"], shader.inputs["Base Color"])
        tree.links.new(shown["roughness"].outputs["Color"], shader.inputs["Roughness"])
        bend = tree.nodes.new("ShaderNodeNormalMap")
        tree.links.new(shown["normal"].outputs["Color"], bend.inputs["Color"])
        tree.links.new(bend.outputs["Normal"], shader.inputs["Normal"])
        if glow:
            tree.links.new(shown["colour"].outputs["Color"], shader.inputs["Emission Color"])
            shader.inputs["Emission Strength"].default_value = glow
    for obj in objs:
        obj.data.uv_layers.remove(obj.data.uv_layers[SOURCE_UV])
    return paths


def refinish(parts: dict[str, bpy.types.Object], out_dir: str) -> dict[str, Any]:
    """Turn the sprite paint into old painted metal and bake it (see "The finish" above).

    Run this after everything that reads Tripo's colours (classify, palette,
    materials, face_screen): they tell the parts apart by the old blues.
    """
    body = bpy.data.materials["FloaterBody"]
    iron = body.copy()
    iron.name = METAL_MATERIAL
    metal_parts = [o for name, o in parts.items() if name.split(".")[0] in METAL_PARTS]
    for obj in metal_parts:
        for index, material in enumerate(obj.data.materials):
            if material == body:
                obj.data.materials[index] = iron
    weathered(body, "hull")
    weathered(iron, "iron")
    # The old glass behind the face screen, and trim Tripo lit by mistake: hull, and dark.
    weathered(bpy.data.materials["FloaterGlow"], "hull")
    flame = bpy.data.materials["FloaterFlame"]
    layout = flame.node_tree.nodes.new("ShaderNodeUVMap")
    layout.uv_map = SOURCE_UV
    picture = next(x for x in flame.node_tree.nodes if x.type == "TEX_IMAGE")
    flame.node_tree.links.new(layout.outputs["UV"], picture.inputs["Vector"])

    objs = list(parts.values())
    lay_out(objs)
    paths = bake(objs, out_dir)
    return {"metal_parts": sorted(o.name for o in metal_parts), "pictures": paths}


# The face screen: a panel just in front of the glass, for the page to draw on.
FACE_MATERIAL = "FaceScreen"  # the name the web app looks for
FACE_LIFT = 0.0015  # metres between the old glass and the panel
GLASS_STEP = 0.001  # spacing of the rays that find the glass, in metres
# Where the eyes sit, as fractions of the screen (see screen_layout in build_robot.py).
FACE_EYES = {"eyeU": 0.2, "eyeV": 0.5, "eyeRadiusV": 0.2}
# The heart he was drawn with, one character per picture pixel. The glass is 19
# of those pixels wide.
FACE_PIXELS_WIDE = 19
HEART = (
    "..XX...XX..",
    ".XXXX.XXXX.",
    "XXXXXXXXXXX",
    "XXXXXXXXXXX",
    ".XXXXXXXXX.",
    "..XXXXXXX..",
    "...XXXXX...",
    "....XXX....",
    ".....X.....",
)


def glass(body: bpy.types.Object) -> tuple[Vector, Vector]:
    """Box of the glass as seen from the front: the flat area set back behind the bezel.

    The body is stacked sheets, and the glass sheet runs on under the bezel's
    sloping inner walls, so its own outline is bigger than the opening. Rays cast
    at the front find what actually shows.
    """
    me = body.data
    tree = BVHTree.FromPolygons(
        [v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons]
    )
    lo, hi = bounds([body])
    hits = []
    for ix in range(round((hi.x - lo.x) / GLASS_STEP)):
        for iz in range(round((hi.z - lo.z) / GLASS_STEP)):
            start = Vector((lo.x + ix * GLASS_STEP, lo.y - 1.0, lo.z + iz * GLASS_STEP))
            at, normal, _, _ = tree.ray_cast(start, Vector((0.0, 1.0, 0.0)))
            # Flat, facing front, and well behind the bezel's face.
            if at is not None and normal.y < -0.99 and at.y > lo.y + 0.015:
                hits.append(at)
    # The glass is the depth most of those rays stop at; the chin's recess is smaller.
    depths: dict[int, int] = {}
    for at in hits:
        depths[round(at.y * 2000)] = depths.get(round(at.y * 2000), 0) + 1
    depth = max(depths, key=lambda d: depths[d]) / 2000
    pts = [at for at in hits if abs(at.y - depth) < 0.001]

    def span(axis: int) -> tuple[float, float]:
        """Extent along one axis, counting only the lines of rays that are mostly glass.

        Ledges elsewhere on the front lie at the same depth. A line that crosses
        only a thin one holds few hits, and a wide one is cut off from the glass.
        """
        lines: dict[int, int] = {}
        for at in pts:
            key = round(at[axis] / GLASS_STEP)
            lines[key] = lines.get(key, 0) + 1
        full = sorted(k for k, n in lines.items() if n > max(lines.values()) / 2)
        # The glass is the longest unbroken run of such lines.
        runs = [[full[0]]]
        for k in full[1:]:
            if k == runs[-1][-1] + 1:
                runs[-1].append(k)
            else:
                runs.append([k])
        run = max(runs, key=len)
        return (run[0] - 0.5) * GLASS_STEP, (run[-1] + 0.5) * GLASS_STEP

    (x0, x1), (z0, z1) = span(0), span(2)
    return Vector((x0, depth, z0)), Vector((x1, depth, z1))


def hex_colour(rgb: Rgb) -> str:
    return "#" + "".join(f"{round(min(1.0, max(0.0, c)) * 255):02x}" for c in rgb)


def default_face(navy: Rgb, cyan: Rgb, aspect: float) -> bpy.types.Image:
    """The heart on the glass colour, so the .blend shows a face without the web page."""
    w = FACE_PIXELS_WIDE
    h = round(w / aspect)
    grid = numpy.empty((h, w, 4), dtype=numpy.float32)
    grid[:, :, :3] = navy
    grid[:, :, 3] = 1.0
    left, top = (w - len(HEART[0])) // 2, (h - len(HEART)) // 2
    for row, line in enumerate(HEART):
        for col, mark in enumerate(line):
            if mark == "X":
                grid[h - 1 - top - row, left + col, :3] = cyan  # image rows run upwards
    image = bpy.data.images.new("floater_face", w, h)
    image.pixels.foreach_set(grid.ravel())
    image.pack()
    return image


def face_screen(body: bpy.types.Object, sampler: Sampler) -> dict[str, Any]:
    """Give the monitor a screen the page can draw on.

    Tripo baked the heart into the shared texture, on glass faces cut on a
    diagonal. This adds one flat panel just in front of that glass, with its own
    material and UVs that cover the whole 0-1 square: u runs to his left (+X,
    the right of the picture seen from the front) and v runs up. The old glass
    stays behind it, so the unwelded body gets no new hole.
    """
    me = body.data
    navy, cyan = [], []
    for p in me.polygons:
        if p.material_index == 1 and p.normal.y < -0.99:
            rgb = sampler.face(me, p)
            (cyan if rgb[1] > 0.6 else navy).append(rgb)
    colours = {
        "screen": median_colour(navy, (0.08, 0.14, 0.4)),
        "face": median_colour(cyan, (0.7, 0.95, 1.0)),
    }

    lo, hi = glass(body)
    aspect = (hi.x - lo.x) / (hi.z - lo.z)
    mat = bpy.data.materials.new(FACE_MATERIAL)
    mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    shader.inputs["Roughness"].default_value = 0.3
    picture = mat.node_tree.nodes.new("ShaderNodeTexImage")
    picture.image = default_face(colours["screen"], colours["face"], aspect)
    picture.interpolation = "Closest"
    mat.node_tree.links.new(picture.outputs["Color"], shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = SCREEN_GLOW
    me.materials.append(mat)
    slot = len(me.materials) - 1

    bm = bmesh.new()
    bm.from_mesh(me)
    layer = bm.loops.layers.uv.verify()
    y = lo.y - FACE_LIFT
    corners = [(lo.x, 0.0, 0.0), (hi.x, 1.0, 0.0), (hi.x, 1.0, 1.0), (lo.x, 0.0, 1.0)]
    verts = [bm.verts.new((x, y, lo.z if v == 0.0 else hi.z)) for x, _, v in corners]
    panel = bm.faces.new(verts)
    panel.normal_update()
    if panel.normal.y > 0:
        panel.normal_flip()
    panel.material_index = slot
    panel.smooth = False
    for loop in panel.loops:
        u = (loop.vert.co.x - lo.x) / (hi.x - lo.x)
        v = (loop.vert.co.z - lo.z) / (hi.z - lo.z)
        loop[layer].uv = (u, v)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return {
        "box": [[round(c, 4) for c in (lo.x, y, lo.z)], [round(c, 4) for c in (hi.x, y, hi.z)]],
        "layout": {
            "uvAspect": round(aspect, 5),
            **FACE_EYES,
            "screenColor": hex_colour(colours["screen"]),
            "faceColor": hex_colour(colours["face"]),
        },
    }


def write_texture(name: str, path: str) -> dict[str, Any]:
    """Save one of the baked pictures as a WebP beside the GLB."""
    image = bpy.data.images[name]
    copy = image.copy()
    if max(copy.size) > TEXTURE_SIZE:
        scale = TEXTURE_SIZE / max(copy.size)
        copy.scale(int(copy.size[0] * scale), int(copy.size[1] * scale))
    # Saved as stored, not through the scene's view transform: normals are not colours.
    copy.file_format = "WEBP"
    copy.save(filepath=path, quality=90)
    size = list(copy.size)
    bpy.data.images.remove(copy)
    return {"path": path, "bytes": os.path.getsize(path), "size": size}


def export_glb(root: bpy.types.Object, rig: bpy.types.Object, path: str) -> dict[str, Any]:
    """Export Floater and his clips as a GLB without its image; the page supplies the texture."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in (root, *root.children_recursive):
        o.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        use_active_scene=True,
        export_apply=True,
        export_image_format="NONE",
        export_animations=True,
        export_cameras=False,
        export_lights=False,
    )
    return {"path": path, "bytes": os.path.getsize(path)}


def main() -> None:
    fbx_path, out_dir = sys.argv[sys.argv.index("--") + 1 :][:2]
    export_dir = os.path.join(out_dir, "export")
    os.makedirs(export_dir, exist_ok=True)

    parts, sampler, removed = clean(fbx_path)
    yaw = straighten(parts)
    left_arm = arm_joints(parts, "L")
    left_tip = centre(parts["Hand.L"])
    hinges = split_claws(parts, left_arm)
    arms = {f"{bone}.L": at for bone, at in left_arm.items()}
    arms.update(mirror_arm(parts, left_arm, left_tip, hinges))
    cross_flame(parts["Flame"])
    colours = palette(parts, sampler)
    swatches = paint_swatches(colours, os.path.join(out_dir, "floater_basecolor.png"))
    dressed = dress_back_and_top(parts["Body"], swatches)
    screen = materials(parts, sampler)
    face = face_screen(parts["Body"], sampler)
    finish = refinish(parts, out_dir)
    lo, hi = bounds(list(parts.values()))
    root, rig = build_rig(parts, arms, hinges)
    bpy.context.scene.render.fps = FPS
    clips = build_clips(rig, hinges)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, "floater_v8.blend"))

    report = {
        "removed_pieces": removed,
        "yaw_removed_deg": round(yaw, 2),
        "yaw_after_deg": round(facing(parts["Body"]), 2),
        "size_m": [round(v, 3) for v in hi - lo],
        "box": [[round(v, 3) for v in lo], [round(v, 3) for v in hi]],
        "parts": {
            o.name: {
                "triangles": sum(len(p.vertices) - 2 for p in o.data.polygons),
                "origin": [round(v, 3) for v in o.matrix_world.translation],
                "bone": o.parent_bone,
            }
            for o in parts.values()
        },
        "bones": len(rig.data.bones),
        "arm_joints": {k: [round(v, 3) for v in at] for k, at in arms.items()},
        "claw_hinges": {
            k: {"at": [round(v, 3) for v in at], "axis": [round(v, 3) for v in axis]}
            for k, (at, axis) in hinges.items()
        },
        "clips": {name: round(length / FPS, 2) for name, length in clips.items()},
        "glow": screen,
        "face_screen": face,
        "finish": finish,
        "back_and_top": {
            **dressed,
            "colours": {k: [round(c, 3) for c in v] for k, v in colours.items()},
        },
        "textures": {
            what: write_texture(name, os.path.join(export_dir, f"{name}.webp"))
            for what, name in BAKED.items()
        },
        "glb": export_glb(root, rig, os.path.join(export_dir, "floater.glb")),
    }
    with open(os.path.join(export_dir, "floater.layout.json"), "w", encoding="utf-8") as fh:
        fh.write(json.dumps(face["layout"]) + "\n")
    report["triangles"] = sum(p["triangles"] for p in report["parts"].values())
    with open(os.path.join(export_dir, "floater.report.json"), "w") as fh:
        json.dump(report, fh, indent=1)
    print("REPORT", json.dumps(report))


if __name__ == "__main__":
    main()
