"""Build "Orb", the second tutor character: a glossy black toy robot.

Run inside Blender:
    ns = {"__name__": "orb_build"}
    exec(compile(open(PATH).read(), PATH, "exec"), ns)
    ns["build"]()

The first robot lives in build_robot.py and is not touched by this script.
Everything here is named "Orb..." and sits under one root empty, "Orb".
The parts hang on a skeleton, "OrbRig", one bone per joint; pose() turns the bones.
The model is 1 unit tall, stands on z = 0 and faces -Y.
"""

from __future__ import annotations

import math
import os
import re
from typing import Any, Callable, Sequence

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

Profile = Sequence[tuple[float, float]]

# The helmet head, made from the owner's sculpted model by prep_orb_head.py. Not in git.
HEAD_ASSET = "/Volumes/U34Bolt/learning_studio/robot2/assets/orb_head.blend"

# Proportions, measured from the reference renders (total height = 1).
P: dict[str, Any] = {
    "head_r": 0.266,  # the references measure 0.296; the owner asked for a head a tenth smaller
    "head_z": 0.740,
    "head_square": 2.3,  # 2 is a ball; higher squares the head off
    "jaw": 0.05,  # how much narrower the head is at the jaw
    "open_w": 0.78,  # visor opening: half width, as a fraction of the head radius
    "open_h": 0.64,  # half height
    "open_square": 3.4,  # 2 is an oval; higher squares the corners
    "chin": 0.14,  # how much narrower the opening is at the chin
    "rim": 0.022,  # height of the raised rim round the opening
    "glass_r": 0.93,  # inner glass sphere
    "panels": True,  # panel seams on the body, legs and forearms, and on the plain head shell
    "head": "helmet",  # the sculpted helmet in HEAD_ASSET; "plain" (or no file) builds the shell above
    "helmet_scale": 0.95,  # size of the helmet against head_r; the owner asked for 5% off
    "seam_w": 0.018,  # half width of a seam
    "seam_d": 0.016,  # depth of a seam
    "eye_az": 27.6,  # degrees left and right of centre
    "eye_el": 4.2,  # degrees above centre
    "eye_w": 5.2,  # half width, degrees
    "eye_h": 9.1,  # half height, degrees
    "neck_z": 0.480,
    "torso_top": 0.452,
    "torso_bot": 0.258,
    "torso_r": 0.092,
    "hip_z": 0.258,
    "leg_x": 0.073,
    "leg_top_r": 0.044,
    "leg_bot_r": 0.057,
    "shoulder_x": 0.065,
    "shoulder_z": 0.416,
    "pad_turn": 84.0,  # degrees the shoulder slabs face forward of sideways (90 = flat to the front)
    "body_rough": 0.55,  # matte; 0.13 is the glossy toy finish of the references
    "shell_rough": 0.55,  # the head shell, matte like the body; 0.12 for gloss
    "glass_rough": 0.08,
    "hip_sway": 0.0,  # sideways weight shift of the hips, metres
    "detail": 1.0,  # 1 for renders; lower for the web export
    "jacket": None,  # a name from JACKETS to dress him in a hoodie; None leaves him bare
    "hood": "down",  # "up" puts the parka's hood over his head
    "scarf": False,  # True wraps a red scarf round his neck
    "fist": False,  # True folds the fingers over the palm
    "torso_depth": 0.97,  # front-to-back thickness of the torso, as a fraction of its width
    "boot_scale": 1.0,  # width and length of the boots
    "forearm_scale": 0.80,  # thickness of the forearms
    "pad_scale": 0.80,  # size of the shoulder slabs
    "rig": True,  # True swaps the posing empties for one skeleton, "OrbRig"
}

# Hoodie colourways: (cloth, trim) in linear RGB.
JACKETS: dict[str, tuple[tuple[float, float, float], tuple[float, float, float]]] = {
    "teal": ((0.025, 0.230, 0.250), (0.900, 0.260, 0.030)),
    "orange": ((0.760, 0.200, 0.025), (0.030, 0.045, 0.090)),
    "pink": ((0.640, 0.150, 0.260), (0.780, 0.780, 0.800)),
    "parka": (
        (0.620, 0.020, 0.030),
        (0.012, 0.012, 0.014),
    ),  # a longer coat with a fur-trimmed hood
}


def _new_object(
    name: str, mesh: bpy.types.Mesh, parent: bpy.types.Object | None
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    for poly in mesh.polygons:
        poly.use_smooth = True
    return obj


def smooth_profile(points: Profile, per: int) -> list[tuple[float, float]]:
    """A Catmull-Rom curve through the points. Repeat a point to make a crease."""
    if per <= 1 or len(points) < 3:
        return list(points)
    pts = [points[0], *points, points[-1]]
    out: list[tuple[float, float]] = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        if p1 == p2:
            continue
        for step in range(per):
            t = step / per
            t2, t3 = t * t, t * t * t
            xy = []
            for k in range(2):
                xy.append(
                    0.5
                    * (
                        2 * p1[k]
                        + (-p0[k] + p2[k]) * t
                        + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
                        + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3
                    )
                )
            out.append((max(xy[0], 0.0), xy[1]))
    out.append(points[-1])
    if points[0][0] <= 1e-9:
        out[0] = points[0]
    return out


def lathe(
    name: str,
    profile: Profile,
    parent: bpy.types.Object | None = None,
    segments: int = 48,
    scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
    matrix: Matrix | None = None,
    smooth: int = 5,
    square: float = 2.0,
) -> bpy.types.Object:
    """Spin a (radius, height) profile around Z. Radius 0 ends close the shape.

    square = 2 gives a round section; higher values give a rounded square.
    """
    detail = P["detail"]
    segments = max(8, int(round(segments * detail / 4)) * 4)
    profile = smooth_profile(profile, max(1, round(smooth * detail)))
    bm = bmesh.new()
    rings: list[list[bmesh.types.BMVert]] = []
    for radius, height in profile:
        if radius <= 1e-9:
            rings.append([bm.verts.new((0.0, 0.0, height))])
            continue
        ring = []
        for i in range(segments):
            a = 2 * math.pi * i / segments
            c, sn = math.cos(a), math.sin(a)
            m = (abs(c) ** square + abs(sn) ** square) ** (-1.0 / square)
            ring.append(bm.verts.new((radius * m * c, radius * m * sn, height)))
        rings.append(ring)
    for lower, upper in zip(rings, rings[1:]):
        for i in range(segments):
            j = (i + 1) % segments
            if len(lower) == 1 and len(upper) == 1:
                continue
            if len(lower) == 1:
                bm.faces.new((lower[0], upper[j], upper[i]))
            elif len(upper) == 1:
                bm.faces.new((lower[i], lower[j], upper[0]))
            else:
                bm.faces.new((lower[i], lower[j], upper[j], upper[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    transform = Matrix.Diagonal((*scale, 1.0))
    if matrix is not None:
        transform = matrix @ transform
    mesh.transform(transform)
    return _new_object(name, mesh, parent)


def arc(
    centre: tuple[float, float], radius: float, start: float, end: float, steps: int
) -> list[tuple[float, float]]:
    """Points on a circle in the (radius, height) plane, angles in degrees from +height."""
    points = []
    for i in range(steps + 1):
        a = math.radians(start + (end - start) * i / steps)
        points.append((centre[0] + radius * math.sin(a), centre[1] + radius * math.cos(a)))
    return points


def ball(
    name: str,
    radius: float,
    parent: bpy.types.Object | None,
    location: Sequence[float] = (0, 0, 0),
    scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
    segments: int = 32,
) -> bpy.types.Object:
    profile = arc((0.0, 0.0), radius, 180, 0, segments // 2)
    profile[0] = (0.0, -radius)
    profile[-1] = (0.0, radius)
    obj = lathe(name, profile, parent, segments, scale, smooth=1)
    obj.location = location
    return obj


def align_z(start: Vector, end: Vector) -> Matrix:
    """A matrix that moves the Z axis onto the line from start to end."""
    direction = (end - start).normalized()
    rotation = Vector((0, 0, 1)).rotation_difference(direction).to_matrix().to_4x4()
    return Matrix.Translation(start) @ rotation


def limb(
    name: str,
    start: Sequence[float],
    end: Sequence[float],
    radii: Sequence[float],
    parent: bpy.types.Object | None,
    segments: int = 24,
    scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
) -> bpy.types.Object:
    """A tube from start to end with rounded ends; radii are spread along its length."""
    a, b = Vector(start), Vector(end)
    length = (b - a).length
    r0, r1 = radii[0], radii[-1]
    profile: list[tuple[float, float]] = [
        (0.0, -r0 * 0.85),
        (r0 * 0.60, -r0 * 0.62),
        (r0 * 0.93, -r0 * 0.22),
    ]
    for i, radius in enumerate(radii):
        profile.append((radius, length * i / (len(radii) - 1)))
    profile += [
        (r1 * 0.93, length + r1 * 0.22),
        (r1 * 0.60, length + r1 * 0.62),
        (0.0, length + r1 * 0.85),
    ]
    return lathe(name, profile, parent, segments, scale=scale, matrix=align_z(a, b), smooth=4)


def empty(
    name: str, location: Sequence[float], parent: bpy.types.Object | None
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_size = 0.03
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    if parent is not None:
        under(obj, parent)
    return obj


def under(obj: bpy.types.Object, parent: bpy.types.Object) -> bpy.types.Object:
    """Parent obj to an empty, keeping the mesh where it was built (world space)."""
    bpy.context.view_layer.update()
    obj.parent = parent
    obj.matrix_parent_inverse = parent.matrix_world.inverted()
    return obj


# --- materials -------------------------------------------------------------


def gloss_black(name: str, base: float = 0.004, rough: float = 0.07) -> bpy.types.Material:
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (base, base, base * 1.15, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 1.0 if rough < 0.1 else 0.0
        bsdf.inputs["Coat Roughness"].default_value = 0.03
    return mat


def matte_base(rough: float) -> float:
    """The black's brightness for a finish: near zero when glossy, a dark grey when matte."""
    return 0.006 if rough < 0.3 else 0.018


def eye_material(stripes: int = 14, strength: float = 8.0) -> bpy.types.Material:
    """Glowing blue oval with dark horizontal scanlines, driven by the UV map."""
    mat = bpy.data.materials.get("OrbEye") or bpy.data.materials.new("OrbEye")
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    emit = tree.nodes.new("ShaderNodeEmission")
    uv = tree.nodes.new("ShaderNodeUVMap")
    sep = tree.nodes.new("ShaderNodeSeparateXYZ")
    tree.links.new(uv.outputs["UV"], sep.inputs[0])

    def math_node(op: str, a: Any, b: Any) -> bpy.types.Node:
        node = tree.nodes.new("ShaderNodeMath")
        node.operation = op
        for socket, value in zip(node.inputs, (a, b)):
            if isinstance(value, (int, float)):
                socket.default_value = value
            else:
                tree.links.new(value, socket)
        return node

    # Scanlines: sin(v * stripes * 2pi) pushed to a soft square wave.
    wave = math_node(
        "SINE", math_node("MULTIPLY", sep.outputs["Y"], stripes * 2 * math.pi).outputs[0], 0
    )
    line = math_node("ADD", math_node("MULTIPLY", wave.outputs[0], 1.1).outputs[0], 0.80)
    line.use_clamp = True
    # Oval falloff: 1 at the centre, 0 at the edge of the UV square's circle.
    du = math_node("SUBTRACT", sep.outputs["X"], 0.5)
    dv = math_node("SUBTRACT", sep.outputs["Y"], 0.5)
    dist = math_node(
        "SQRT",
        math_node(
            "ADD",
            math_node("MULTIPLY", du.outputs[0], du.outputs[0]).outputs[0],
            math_node("MULTIPLY", dv.outputs[0], dv.outputs[0]).outputs[0],
        ).outputs[0],
        0,
    )
    core = math_node("SUBTRACT", 1.0, math_node("MULTIPLY", dist.outputs[0], 2.0).outputs[0])
    core.use_clamp = True
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.03, 0.22, 0.95, 1)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (0.62, 0.84, 1.0, 1)
    tree.links.new(core.outputs[0], ramp.inputs["Fac"])
    glow = math_node("ADD", math_node("MULTIPLY", core.outputs[0], 0.8).outputs[0], 0.2)
    power = math_node(
        "MULTIPLY", math_node("MULTIPLY", line.outputs[0], glow.outputs[0]).outputs[0], strength
    )
    tree.links.new(ramp.outputs["Color"], emit.inputs["Color"])
    tree.links.new(power.outputs[0], emit.inputs["Strength"])
    tree.links.new(emit.outputs[0], out.inputs["Surface"])
    return mat


# --- parts -----------------------------------------------------------------


def _opening(phi: float) -> tuple[float, float]:
    """The visor opening's edge at an angle round the face: (x, z) in head radii.

    A rounded square, a little narrower at the chin than at the brow.
    """
    a, b, n = P["open_w"], P["open_h"], P["open_square"]
    c, s = math.cos(phi), math.sin(phi)
    rho = (abs(c / a) ** n + abs(s / b) ** n) ** (-1.0 / n)
    x, z = rho * c, rho * s
    if z < 0:
        k = min(-z / b, 1.0)
        x *= 1.0 - P["chin"] * k * k * (3 - 2 * k)
    return x, z


def _head_shape(d: Vector) -> Vector:
    """Where the shell's surface lies along a direction from the head's centre, in head radii.

    A ball squared off a little, and narrower towards the jaw.
    """
    n = P["head_square"]
    p = d * (abs(d.x) ** n + abs(d.y) ** n + abs(d.z) ** n) ** (-1.0 / n)
    if p.z < 0:
        k = min(-p.z, 1.0)
        p.x *= 1.0 - P["jaw"] * k * k
    return p


# Panel seams on the shell: (plane normal, plane offset, where it runs), in head radii from the
# head's centre; x is his left, y his back, z up. A strip runs over the top from brow to nape,
# crossed twice; one seam runs along each side of the crown and one round the jaw.
_STRIP = 0.27
_JAW = (Vector((0.0, -0.20, 0.98)), -0.40)
Seam = tuple[tuple[float, float, float], float, Callable[[Vector], bool]]


def _on_strip(p: Vector) -> bool:
    """Where the strip's two seams run: over the top, and down the back as far as the jaw seam."""
    return p.z > 0.15 or (p.y > 0.3 and p.dot(_JAW[0]) > _JAW[1])


_SEAMS: list[Seam] = [
    ((1, 0, 0), _STRIP, _on_strip),
    ((-1, 0, 0), _STRIP, _on_strip),
    ((0, -1, 0), 0.50, lambda p: abs(p.x) < _STRIP and p.z > 0),
    ((0, 1, 0), 0.50, lambda p: abs(p.x) < _STRIP and p.z > 0),
    ((0, 0.24, 0.97), 0.36, lambda p: abs(p.x) > _STRIP),
    (_JAW[0].to_tuple(), _JAW[1], lambda p: True),
]


def cut_seams(bm: bmesh.types.BMesh, R: float, zone: Any) -> None:
    """Sink a narrow groove into the shell along each seam. Faces with zone 1 are left alone."""
    w, depth = P["seam_w"], P["seam_d"]
    seams = [(Vector(normal).normalized(), offset, where) for normal, offset, where in _SEAMS]
    for n, offset, where in seams:
        # Four cuts: the groove's two rims and the two edges of its floor.
        for k in (-1.0, -0.4, 0.4, 1.0):
            faces = [f for f in bm.faces if f[zone] == 0 and where(f.calc_center_median() / R)]
            edges = {e for f in faces for e in f.edges}
            verts = {v for f in faces for v in f.verts}
            bmesh.ops.bisect_plane(
                bm,
                geom=[*faces, *edges, *verts],
                dist=1e-6,
                plane_co=n * (offset + k * w) * R,
                plane_no=n,
            )
    creases: set[bmesh.types.BMVert] = set()  # verts on a groove's rim or on the edge of its floor
    for v in bm.verts:
        if any(f[zone] for f in v.link_faces):
            continue
        p = v.co / R
        dip = 0.0
        for n, offset, where in seams:
            if where(p):
                d = abs(p.dot(n) - offset)
                dip = max(dip, min(1.0, (w - d) / (0.6 * w)))
                if min(abs(d - w), abs(d - 0.4 * w)) < 1e-4:
                    creases.add(v)
        if dip > 0:
            v.co -= v.co.normalized() * depth * R * dip
    # Smooth shading would blur a groove this narrow into a dent, so its edges are marked sharp.
    for edge in bm.edges:
        if edge.verts[0] in creases and edge.verts[1] in creases:
            edge.smooth = False


Groove = tuple[Sequence[float], Sequence[float], Callable[[Vector], bool] | None]


def cut_grooves(obj: bpy.types.Object, grooves: Sequence[Groove], w: float, depth: float) -> None:
    """Sink narrow panel seams into a body part, like the ones on the helmet.

    Each groove is a point on its plane, the plane's normal, and where it runs (None: all the way
    round), in the mesh's own coordinates. w is a seam's half width and depth how far it sinks.
    """
    if not P["panels"]:
        return
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    seams = [(Vector(co), Vector(no).normalized(), where) for co, no, where in grooves]
    for co, no, where in seams:
        for k in (-1.0, -0.4, 0.4, 1.0):
            faces = [f for f in bm.faces if where is None or where(f.calc_center_median())]
            edges = {e for f in faces for e in f.edges}
            verts = {v for f in faces for v in f.verts}
            bmesh.ops.bisect_plane(
                bm, geom=[*faces, *edges, *verts], dist=1e-7, plane_co=co + no * k * w, plane_no=no
            )
    bm.normal_update()
    creases: set[bmesh.types.BMVert] = set()
    sink: list[tuple[bmesh.types.BMVert, float]] = []
    for v in bm.verts:
        dip = 0.0
        for co, no, where in seams:
            if where is None or where(v.co):
                d = abs((v.co - co).dot(no))
                dip = max(dip, min(1.0, (w - d) / (0.6 * w)))
                if min(abs(d - w), abs(d - 0.4 * w)) < w * 1e-3:
                    creases.add(v)
        if dip > 0:
            sink.append((v, dip))
    for v, dip in sink:
        v.co -= v.normal * depth * dip
    for edge in bm.edges:
        if edge.verts[0] in creases and edge.verts[1] in creases:
            edge.smooth = False
    bm.to_mesh(obj.data)
    bm.free()


def build_shell(name: str) -> bpy.types.Object:
    """The head shell, centred on the origin: a squared-off ball with a visor opening at the front.

    Round the opening the shell steps up into a raised rim, then bevels down to the glass.
    """
    R, g = P["head_r"], P["glass_r"]
    detail = P["detail"]
    cols = max(8, int(round(128 * detail / 4)) * 4)
    n_main = max(6, round(38 * detail))
    rim0, rim1 = 0.885, 0.905  # where the rim steps up, as a fraction of the way to the opening
    ts = [rim0 * i / n_main for i in range(1, n_main + 1)]
    ts += [rim0 + (rim1 - rim0) * i / 3 for i in (1, 2, 3)]
    ts += [rim1 + (1 - rim1) * i / 4 for i in (1, 2, 3, 4)]
    first_rim_row = n_main  # rows from here on are rim and bevel: no seams

    bm = bmesh.new()
    zone = bm.faces.layers.int.new("zone")
    rings: list[list[bmesh.types.BMVert]] = [[bm.verts.new((0.0, R, 0.0))]]
    rings += [[] for _ in range(len(ts) + 6)]
    for j in range(cols):
        phi = 2 * math.pi * j / cols
        ex, ez = _opening(phi)
        theta1 = math.asin(min(math.hypot(ex, ez), 0.98))
        turn = (math.atan2(ez, ex) - phi + math.pi) % (2 * math.pi) - math.pi
        edge = Vector()
        for i, t in enumerate(ts):
            theta, a = math.pi + (theta1 - math.pi) * t, phi + turn * t
            d = Vector(
                (math.sin(theta) * math.cos(a), -math.cos(theta), math.sin(theta) * math.sin(a))
            )
            k = min(max((t - rim0) / (rim1 - rim0), 0.0), 1.0)
            edge = _head_shape(d) * (1.0 + P["rim"] * k * k * (3 - 2 * k))
            rings[1 + i].append(bm.verts.new(edge * R))
        # The rim's rounded edge, then the bevel down to the glass and on behind it.
        # (fraction of the edge's distance from the axis, depth); depth None: measured from the glass.
        lip: list[tuple[float, float | None, float]] = [
            (0.992, edge.y - 0.008, 0.0),
            (0.972, edge.y - 0.007, 0.0),
            (0.958, edge.y + 0.006, 0.0),
            (0.900, None, -0.012),
            (0.885, None, 0.020),
            (0.870, None, 0.090),
        ]
        for i, (f, y, behind) in enumerate(lip):
            x, z = edge.x * f, edge.z * f
            if y is None:
                y = -math.sqrt(max(g * g - x * x - z * z, 0.0)) + behind
            rings[1 + len(ts) + i].append(bm.verts.new(Vector((x, y, z)) * R))
    for row, (lower, upper) in enumerate(zip(rings, rings[1:])):
        for i in range(cols):
            j = (i + 1) % cols
            if len(lower) == 1:
                face = bm.faces.new((lower[0], upper[j], upper[i]))
            else:
                face = bm.faces.new((lower[i], lower[j], upper[j], upper[i]))
            face[zone] = 1 if row >= first_rim_row else 0
    if P["panels"]:
        cut_seams(bm, R, zone)
    bm.faces.layers.int.remove(zone)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return _new_object(name, mesh, None)


def build_head(
    root: bpy.types.Object, mat: bpy.types.Material, glass: bpy.types.Material
) -> bpy.types.Object:
    R = P["head_r"]
    head = empty("OrbHeadJoint", (0, 0, P["neck_z"]), root)
    centre = Vector((0, 0, P["head_z"]))
    if P["head"] == "helmet" and os.path.exists(HEAD_ASSET):
        # The owner's sculpted helmet: one mesh, already sorted into shell, glass and eyes.
        with bpy.data.libraries.load(HEAD_ASSET) as (_, picked):
            picked.objects = ["OrbHeadSource"]
        helmet = picked.objects[0]
        helmet.name = helmet.data.name = "OrbHeadShell"
        bpy.context.scene.collection.objects.link(helmet)
        helmet.data.transform(Matrix.Translation(centre) @ Matrix.Scale(R * P["helmet_scale"], 4))
        # Slots are filled in place: clearing them would reset every face to slot 0.
        helmet.data.materials[0], helmet.data.materials[1] = mat, glass
        under(helmet, head)
        surface = BVHTree.FromPolygons(
            [v.co.copy() for v in helmet.data.vertices],
            [tuple(p.vertices) for p in helmet.data.polygons],
        )
        eye_mat = eye_material()
        for side in ("L", "R"):
            eye = helmet_eye(f"OrbEye.{side}", surface, helmet[f"eye_{side}"], centre.y - 2 * R)
            under(eye, head).data.materials.append(eye_mat)
        return head
    shell = build_shell("OrbHeadShell")
    shell.data.transform(Matrix.Translation(centre))
    under(shell, head).data.materials.append(mat)

    # The glass: part of a ball inside the shell, its axis pointing forward (-Y).
    forward = Matrix.Translation(centre) @ Matrix.Rotation(math.radians(90), 4, "X")
    g = P["glass_r"] * R
    cap = arc((0.0, 0.0), g, 84, 0, 22)
    cap[-1] = (0.0, g)
    under(
        lathe("OrbFaceGlass", cap, None, 96, matrix=forward, smooth=2), head
    ).data.materials.append(glass)

    eye_mat = eye_material()
    for side, sign in (("L", 1), ("R", -1)):
        under(build_eye(f"OrbEye.{side}", centre, g * 1.004, sign), head).data.materials.append(
            eye_mat
        )
    return head


def build_eye(name: str, centre: Vector, radius: float, sign: int) -> bpy.types.Object:
    """An oval patch lying on the glass sphere, with a 0..1 UV square."""
    az0, el0 = math.radians(P["eye_az"] * sign), math.radians(P["eye_el"])
    half_w, half_h = math.radians(P["eye_w"]), math.radians(P["eye_h"])

    def point(u: float, v: float) -> tuple[Vector, tuple[float, float]]:
        az, el = az0 + u * half_w, el0 + v * half_h
        position = (
            Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
            * radius
        )
        return centre + position, (0.5 + u / 2, 0.5 + v / 2)

    return eye_patch(name, point)


def helmet_eye(name: str, surface: BVHTree, box: Sequence[float], front: float) -> bpy.types.Object:
    """A rounded-square patch laid on the helmet's visor, with a 0..1 UV square.

    box is the eye's centre x, centre z, half width and half height in head radii, measured from
    the head's centre; front is a y in front of the helmet to look from.
    """
    R = P["head_r"] * P["helmet_scale"]
    x0, z0, half_w, half_h = (value * R for value in box)
    z0 += P["head_z"]
    lift = 0.006 * R  # clear of the visor, so the two surfaces do not flicker

    def point(u: float, v: float) -> tuple[Vector, tuple[float, float]]:
        r = math.hypot(u, v)
        if r > 1e-9:
            # Push the round grid out to a rounded square.
            k = (abs(u / r) ** 4 + abs(v / r) ** 4) ** -0.25
            u, v = u * k, v * k
        x, z = x0 + u * half_w * 0.94, z0 + v * half_h * 0.94
        hit = surface.ray_cast(Vector((x, front, z)), Vector((0, 1, 0)))[0]
        y = hit.y if hit is not None else front
        return Vector((x, y - lift, z)), (0.5 + u / 2, 0.5 + v / 2)

    return eye_patch(name, point)


def eye_patch(
    name: str, point: Callable[[float, float], tuple[Vector, tuple[float, float]]]
) -> bpy.types.Object:
    """A disc of faces; point(u, v) places each vertex of the unit disc and gives its UV."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    rings, spokes = 6, 28
    grid = [[point(0, 0)]]
    for ring in range(1, rings + 1):
        t = ring / rings
        grid.append(
            [
                point(
                    t * math.cos(2 * math.pi * s / spokes), t * math.sin(2 * math.pi * s / spokes)
                )
                for s in range(spokes)
            ]
        )
    verts = [[bm.verts.new(p) for p, _ in ring] for ring in grid]
    uvs = [[uv for _, uv in ring] for ring in grid]

    def face(indices: list[tuple[int, int]]) -> None:
        f = bm.faces.new([verts[r][s] for r, s in indices])
        for loop, (r, s) in zip(f.loops, indices):
            loop[uv_layer].uv = uvs[r][s]

    for s in range(spokes):
        n = (s + 1) % spokes
        face([(0, 0), (1, s), (1, n)])
        for ring in range(1, rings):
            face([(ring, s), (ring + 1, s), (ring + 1, n), (ring, n)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return _new_object(name, mesh, None)


def build_torso(root: bpy.types.Object, mat: bpy.types.Material) -> bpy.types.Object:
    top, bot, r = P["torso_top"], P["torso_bot"], P["torso_r"]
    h = top - bot
    torso = empty("OrbTorsoJoint", (0, 0, P["hip_z"] + 0.004), root)
    # A full, rounded bottom, widest just below the seam, and a dome that slopes in to the neck.
    shape = [
        (0.0, 0.0),
        (0.46, 0.008),
        (0.70, 0.045),
        (0.84, 0.12),
        (0.93, 0.23),
        (0.98, 0.36),
        (1.0, 0.48),
        (0.992, 0.572),
        (0.992, 0.572),
        (0.983, 0.578),
        (0.983, 0.584),
        (0.99, 0.590),
        (0.99, 0.590),
        (0.92, 0.68),
        (0.82, 0.79),
        (0.68, 0.90),
        (0.42, 0.975),
        (0.0, 1.0),
    ]
    profile = [(r * a, bot + h * t) for a, t in shape]
    body = lathe("OrbTorso", profile, None, 48, scale=(1.0, P["torso_depth"], 1.0))
    # Panel seams: a strip up the chest and the back with a chest plate across it, and below
    # the belt a line round the belly with a seam up each side.
    belt, belly, strip = bot + h * 0.578, bot + h * 0.30, r * 0.38
    cut_grooves(
        body,
        [
            ((strip, 0, 0), (1, 0, 0), lambda p: p.z > belt + 0.012),
            ((-strip, 0, 0), (1, 0, 0), lambda p: p.z > belt + 0.012),
            ((0, 0, bot + h * 0.80), (0, 0, 1), lambda p: abs(p.x) < strip and p.y < 0),
            ((0, 0, belly), (0, 0, 1), None),
            ((0, 0, 0), (0, 1, 0), lambda p: belly < p.z < belt - 0.008),
        ],
        0.0026,
        0.0026,
    )
    under(body, torso).data.materials.append(mat)
    neck = [
        (0.0, top - 0.012),
        (0.030, top - 0.010),
        (0.030, top),
        (0.022, top + 0.006),
        (0.021, P["neck_z"] + 0.03),
        (0.0, P["neck_z"] + 0.03),
    ]
    under(lathe("OrbNeck", neck, None, 24, smooth=2), torso).data.materials.append(mat)
    return torso


# --- jacket ----------------------------------------------------------------


def cloth(
    name: str, colour: tuple[float, float, float], weave: float = 1400.0
) -> bpy.types.Material:
    """Matte fabric with a fine woven bump."""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*colour, 1)
    bsdf.inputs["Roughness"].default_value = 0.85
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.6
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.0
    if nodes.get("OrbWeave") is None:
        noise = nodes.new("ShaderNodeTexNoise")
        noise.name = "OrbWeave"
        noise.inputs["Scale"].default_value = weave
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.25
        links.new(noise.outputs[0], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def wool(name: str, colour: tuple[float, float, float], axis: str) -> bpy.types.Material:
    """Knitted wool: soft ribs across `axis` broken into stitches, lumpy yarn, a fuzzy sheen."""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    links.new(bsdf.outputs[0], out.inputs["Surface"])
    bsdf.inputs["Roughness"].default_value = 0.95
    for socket, value in (("Sheen Weight", 0.30), ("Sheen Roughness", 0.7), ("Coat Weight", 0.0)):
        if socket in bsdf.inputs:
            bsdf.inputs[socket].default_value = value
    if "Sheen Tint" in bsdf.inputs:
        # A fuzz the colour of the yarn; white sheen washes the red out to pink.
        bsdf.inputs["Sheen Tint"].default_value = (*(min(1.0, c * 1.6 + 0.08) for c in colour), 1)
    # Object coordinates are metres in the rest pose, so the knit keeps its size on every piece.
    coords = nodes.new("ShaderNodeTexCoord")
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(coords.outputs["Object"], split.inputs[0])

    def math_node(op: str, a: Any, b: Any = None) -> bpy.types.NodeSocket:
        node = nodes.new("ShaderNodeMath")
        node.operation = op
        for socket, value in zip(node.inputs, (a, b)):
            if isinstance(value, (int, float)):
                socket.default_value = value
            elif value is not None:
                links.new(value, socket)
        return node.outputs[0]

    def noise(scale: float, detail: float) -> bpy.types.NodeSocket:
        node = nodes.new("ShaderNodeTexNoise")
        node.inputs["Scale"].default_value = scale
        node.inputs["Detail"].default_value = detail
        links.new(coords.outputs["Object"], node.inputs["Vector"])
        return node.outputs[0]

    wobble = noise(60.0, 2.0)
    across = split.outputs[axis]
    along = split.outputs["Y" if axis == "Z" else "Z"]
    rib, stitch = 0.0075, 0.0055  # metres: the width of one rib, the length of one stitch
    ribs = math_node(
        "SINE",
        math_node(
            "ADD", math_node("MULTIPLY", across, math.tau / rib), math_node("MULTIPLY", wobble, 1.6)
        ),
    )
    # Stitches: bumps along each rib, shifted by half a stitch on the next rib, like knit rows.
    column = math_node("FLOOR", math_node("DIVIDE", across, rib))
    stitches = math_node(
        "SINE",
        math_node(
            "ADD",
            math_node("MULTIPLY", along, math.tau / stitch),
            math_node("MULTIPLY", column, math.pi),
        ),
    )
    knit = math_node("ADD", ribs, math_node("MULTIPLY", stitches, 0.45))
    lumps = noise(220.0, 3.0)
    fuzz = noise(2600.0, 4.0)
    height = math_node(
        "ADD",
        math_node("ADD", knit, math_node("MULTIPLY", lumps, 0.9)),
        math_node("MULTIPLY", fuzz, 0.5),
    )
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.9
    bump.inputs["Distance"].default_value = 0.0015
    links.new(height, bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    # Colour: darker in the grooves between ribs, and mottled, as dyed yarn is.
    shade = nodes.new("ShaderNodeMapRange")
    links.new(math_node("ADD", knit, math_node("MULTIPLY", lumps, 1.2)), shade.inputs["Value"])
    for socket, value in (
        ("From Min", -1.2),
        ("From Max", 2.2),
        ("To Min", 0.72),
        ("To Max", 1.06),
    ):
        shade.inputs[socket].default_value = value
    tint = nodes.new("ShaderNodeVectorMath")
    tint.operation = "SCALE"
    tint.inputs[0].default_value = colour
    links.new(shade.outputs["Result"], tint.inputs["Scale"])
    links.new(tint.outputs["Vector"], bsdf.inputs["Base Color"])
    return mat


def jacket_materials() -> tuple[bpy.types.Material, bpy.types.Material]:
    main, trim = JACKETS[P["jacket"]]
    return cloth("OrbCloth", main), cloth("OrbClothTrim", trim, weave=2600.0)


def radius_at(profile: Profile, z: float) -> float:
    """The radius of a lathe profile at height z (straight lines between its points)."""
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        if min(z0, z1) <= z <= max(z0, z1) and z0 != z1:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return profile[-1][0]


def keep_front(obj: bpy.types.Object, x0: float, x1: float) -> None:
    """Cut a lathed shell down to a patch on the front (-Y) between x0 and x1."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    drop = [v for v in bm.verts if v.co.y > 0 or not x0 <= v.co.x <= x1]
    bmesh.ops.delete(bm, geom=drop, context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()


def cut_at_z(obj: bpy.types.Object, z: float, keep_above: bool) -> None:
    """Slice a mesh with a level plane and keep the part above or below it."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.bisect_plane(
        bm,
        geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
        plane_co=(0, 0, z),
        plane_no=(0, 0, 1),
        clear_inner=keep_above,
        clear_outer=not keep_above,
    )
    bm.to_mesh(obj.data)
    bm.free()


def _fur_shader(name: str, stops: list[tuple[float, tuple[float, float, float]]]) -> Any:
    """A hair material coloured from root to tip by `stops`; returns (material, nodes, links, colour socket)."""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.8
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.6
    for node in [n for n in nodes if n.type not in {"BSDF_PRINCIPLED", "OUTPUT_MATERIAL"}]:
        nodes.remove(node)  # rebuilt each time, so a changed recipe replaces the old one
    info = nodes.new("ShaderNodeHairInfo")
    along = nodes.new("ShaderNodeValToRGB")  # root to tip
    ramp = along.color_ramp
    while len(ramp.elements) < len(stops):
        ramp.elements.new(0.5)
    for element, (position, colour) in zip(ramp.elements, stops):
        element.position = position
        element.color = (*colour, 1)
    links.new(info.outputs["Intercept"], along.inputs["Fac"])
    return mat, nodes, links, along.outputs["Color"]


def fur_material() -> bpy.types.Material:
    """The undercoat: cream-white, with tan patches and the odd brown tip so it is not one flat colour."""
    mat, nodes, links, cream = _fur_shader(
        "OrbFur", [(0.0, (0.600, 0.500, 0.385)), (0.38, (0.975, 0.955, 0.915))]
    )
    bsdf = nodes["Principled BSDF"]
    info = next(n for n in nodes if n.type == "HAIR_INFO")
    tan = nodes.new("ShaderNodeValToRGB")
    for element, (position, colour) in zip(
        tan.color_ramp.elements,
        [(0.0, (0.260, 0.190, 0.130)), (0.80, (0.700, 0.540, 0.360))],
    ):
        element.position = position
        element.color = (*colour, 1)
    links.new(info.outputs["Intercept"], tan.inputs["Fac"])
    # Patches a few centimetres across, where the tan shows through.
    coords = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 4.5
    noise.inputs["Detail"].default_value = 3.0
    patch = nodes.new("ShaderNodeMapRange")
    patch.inputs["From Min"].default_value = 0.42
    patch.inputs["From Max"].default_value = 0.58
    patch.inputs["To Max"].default_value = 1.0
    patches = nodes.new("ShaderNodeMixRGB")
    links.new(coords.outputs["Object"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], patch.inputs["Value"])
    links.new(patch.outputs["Result"], patches.inputs["Fac"])
    links.new(cream, patches.inputs["Color1"])
    links.new(tan.outputs["Color"], patches.inputs["Color2"])
    # About one strand in seven ends in a brown tip.
    some = nodes.new("ShaderNodeMath")
    some.operation = "GREATER_THAN"
    some.inputs[1].default_value = 0.72
    tip = nodes.new("ShaderNodeMapRange")
    tip.inputs["From Min"].default_value = 0.62
    tip.inputs["From Max"].default_value = 0.95
    both = nodes.new("ShaderNodeMath")
    both.operation = "MULTIPLY"
    mix = nodes.new("ShaderNodeMixRGB")
    mix.inputs["Color2"].default_value = (0.200, 0.130, 0.080, 1)
    links.new(info.outputs["Random"], some.inputs[0])
    links.new(info.outputs["Intercept"], tip.inputs["Value"])
    links.new(some.outputs[0], both.inputs[0])
    links.new(tip.outputs["Result"], both.inputs[1])
    links.new(both.outputs[0], mix.inputs["Fac"])
    links.new(patches.outputs["Color"], mix.inputs["Color1"])
    links.new(mix.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def guard_material() -> bpy.types.Material:
    """Guard hairs: the long, sparse ones. Cream at the root, tan, then a dark tip."""
    return _fur_shader(
        "OrbFurGuard",
        [
            (0.0, (0.700, 0.600, 0.460)),
            (0.45, (0.560, 0.410, 0.260)),
            (0.80, (0.120, 0.075, 0.045)),
        ],
    )[0]


def grow_fur(
    obj: bpy.types.Object,
    to_local: Matrix,
    where: Any,
    mat: bpy.types.Material,
    count: int,
    length: float,
    guard: bpy.types.Material | None = None,
) -> None:
    """Fur on the vertices of obj that `where` accepts (it is given each vertex in local space).

    Two coats, as on real fur: a dense undercoat in uneven tufts, and sparse guard hairs half
    as long again that give the ragged outline.
    """
    group = obj.vertex_groups.new(name="Fur")
    for vert in obj.data.vertices:
        if where(to_local @ vert.co):
            group.add([vert.index], 1.0, "REPLACE")
    coats = [
        # name, material, strands, length, tuft pull, thickness
        ("Fur", mat, count * 0.8, length, 0.55, 0.0015),
        ("FurGuard", guard or guard_material(), count * 0.30, length * 1.9, 0.75, 0.0022),
    ]
    for seed, (name, coat_mat, strands, coat_length, clump, radius) in enumerate(coats):
        obj.data.materials.append(coat_mat)
        system = obj.modifiers.new(name, "PARTICLE_SYSTEM").particle_system
        system.vertex_group_density = "Fur"
        system.seed = seed * 11
        fur = system.settings
        fur.material = len(obj.data.materials)
        fur.type = "HAIR"
        fur.count = int(strands * P["detail"])
        fur.hair_length = coat_length
        fur.length_random = 0.85  # strands of very different lengths
        fur.child_type = "INTERPOLATED"
        fur.child_percent = 2
        fur.rendered_child_count = 22 if seed == 0 else 7
        fur.child_length = 1.0
        fur.clump_factor = clump  # tips gather into tufts
        fur.clump_shape = 0.35
        fur.roughness_1 = 0.085 * min(1.0, length / 0.08)  # strands wander
        fur.roughness_1_size = 0.6
        fur.roughness_2 = 0.16 * min(1.0, length / 0.08)  # some strands stick out from their tuft
        fur.roughness_2_threshold = 0.45
        fur.roughness_endpoint = 0.10 * min(1.0, length / 0.08)  # tips splay
        fur.root_radius = 0.6
        fur.tip_radius = 0.05
        fur.radius_scale = radius


def build_scarf(torso: bpy.types.Object) -> dict[str, bpy.types.Object]:
    """A chunky red scarf: wound round the neck under the head, one wide tail down the front, fringed.

    Each tail hangs from a joint where it leaves the wrap and has a second joint half-way down,
    so it can swing and bend; its fringe goes with the lower half.
    """
    # The ribs run the length of the scarf: round the neck on the wrap, down the tails.
    red = wool("OrbScarf", JACKETS["parka"][0], "Z")
    red_tail = wool("OrbScarfTail", JACKETS["parka"][0], "X")
    z = P["torso_top"] - 0.008
    # Two overlapping turns, tilted against each other, so it reads as wound cloth and not a ring.
    for i, (major, minor, lift, tilt_x, tilt_y) in enumerate(
        [(0.078, 0.036, 0.0, 6.0, -5.0), (0.074, 0.031, 0.012, -4.0, 7.0)]
    ):
        turn = lathe(
            f"OrbScarfWrap{i}",
            arc((major, 0.0), minor, 0, 360, 12),
            None,
            48,
            scale=(1.0, 1.0, 0.85),
            matrix=Matrix.Translation((0, 0, z + lift))
            @ Matrix.Rotation(math.radians(tilt_x), 4, "X")
            @ Matrix.Rotation(math.radians(tilt_y), 4, "Y"),
            smooth=2,
        )
        under(turn, torso).data.materials.append(red)
    # The tails come out from under the wrap, off-centre: a short one behind a long one.
    top = Vector((0.040, -0.098, z - 0.004))
    tails = [
        (Vector((0.020, -0.004, 0.0)), Vector((0.070, -0.112, z - 0.105)), 0.030),
        (Vector((0.0, 0.0, 0.0)), Vector((0.036, -0.122, z - 0.165)), 0.034),
    ]
    joints: dict[str, bpy.types.Object] = {}
    for i, (shift, end, radius) in enumerate(tails):
        swing = empty(f"OrbScarfTail{i}Joint", top + shift, torso)
        joints[f"scarf{i}"] = swing
        # Flatten the tube front to back, whichever of its own axes that turns out to be.
        axes = align_z(top + shift, end).to_3x3()
        thin = 0 if abs((axes @ Vector((1, 0, 0))).y) > abs((axes @ Vector((0, 1, 0))).y) else 1
        flat = (0.26, 1.0, 1.0) if thin == 0 else (1.0, 0.26, 1.0)
        middle = (top + shift + end) / 2
        mid_r = (0.030 + radius) / 2
        bend = empty(f"OrbScarfTail{i}BendJoint", middle, swing)
        joints[f"scarf{i}b"] = bend
        upper = limb(f"OrbScarfTail{i}", top + shift, middle, (0.030, mid_r), None, scale=flat)
        under(upper, swing).data.materials.append(red_tail)
        lower = limb(f"OrbScarfTail{i}Lower", middle, end, (mid_r, radius), None, scale=flat)
        under(lower, bend).data.materials.append(red_tail)
        # Fringe: a row of short threads along the tail's end.
        down = (end - (top + shift)).normalized()
        for k in range(7):
            x = (k - 3) * radius * 0.27
            a = end + Vector((x, 0, 0)) + down * 0.004
            thread = limb(f"OrbScarfFringe{i}.{k}", a, a + down * 0.024, (0.0030, 0.0026), None, 8)
            under(thread, bend).data.materials.append(red_tail)
    return joints


def build_jacket(torso: bpy.types.Object, head: bpy.types.Object) -> None:
    """A zipped hoodie over the torso, hood down. The sleeves are made in build_arm."""
    main, trim = jacket_materials()
    parka = P["jacket"] == "parka"
    top, bot = P["torso_top"], P["torso_bot"]
    h = top - bot
    r = P["torso_r"] + 0.015
    hem = bot - (0.050 if parka else 0.014)
    flat = 0.97  # front-to-back squash, the same as the torso
    body = [
        (r * 0.78, hem + 0.008),
        (r * 0.90, hem),
        (r * 0.95, hem + 0.006),
        (r * 0.95, hem + 0.024),
        (r * 0.95, hem + 0.024),
        (r * 1.03, hem + 0.034),  # the cloth blouses out over the ribbed hem
        (r * 1.07, bot + h * 0.26),
        (r * 1.05, bot + h * 0.50),
        (r * 0.98, bot + h * 0.72),
        (r * 0.84, bot + h * 0.88),
        (r * 0.56, top + 0.004),
        (0.036, top + 0.011),
        (0.031, top + 0.016),
    ]
    if parka:  # a straight, padded coat that hangs past the hips
        body[:6] = [
            (r * 0.84, hem + 0.008),
            (r * 0.99, hem),
            (r * 1.05, hem + 0.012),
            (r * 1.09, hem + 0.050),
        ]
    under(lathe("OrbJacket", body, None, 48, scale=(1.0, flat, 1.0)), torso).data.materials.append(
        main
    )
    curve = smooth_profile(body, 5)

    def front(x: float, z: float, lift: float = 0.0) -> Vector:
        rad = radius_at(curve, z) + lift
        return Vector((x, -math.sqrt(max(rad * rad - x * x, 0.0)) * flat, z))

    def patch(
        name: str, z0: float, z1: float, x0: float, x1: float, lift: float, mat: bpy.types.Material
    ) -> None:
        """A second skin on the front of the cloth: pockets, flaps, tabs."""
        zs = [z0 + (z1 - z0) * t for t in (0.0, 0.12, 0.5, 0.88, 1.0)]
        skin = [(radius_at(curve, z) + lift, z) for z in zs]
        skin[0] = (skin[0][0] - lift, z0)
        skin[-1] = (skin[-1][0] - lift, z1)
        obj = lathe(name, skin, None, 96, scale=(1.0, flat, 1.0), smooth=3)
        keep_front(obj, x0, x1)
        under(obj, torso).data.materials.append(mat)

    if parka:
        # Storm flap down the front with four dark tabs.
        patch("OrbPlacket", hem + 0.004, top + 0.004, -0.013, 0.013, 0.005, main)
        for i in range(4):
            z = hem + 0.030 + (top - hem - 0.060) * i / 3
            patch(f"OrbPlacketTab{i}", z, z + 0.012, -0.004, 0.012, 0.0075, trim)
        # Four flap pockets: two on the chest, two bigger ones below.
        for side, sign in (("L", 1), ("R", -1)):
            for tag, z0, z1, xa, xb in (
                ("Chest", bot + h * 0.56, bot + h * 0.78, 0.022, 0.074),
                ("Hip", hem + 0.016, bot + h * 0.34, 0.024, 0.092),
            ):
                x0, x1 = sorted((xa * sign, xb * sign))
                patch(f"OrbPocket{tag}.{side}", z0, z1, x0, x1, 0.004, main)
                flap = z1 - (z1 - z0) * 0.36
                patch(f"OrbFlap{tag}.{side}", flap, z1 + 0.003, x0 - 0.002, x1 + 0.002, 0.007, main)
        badge_at = front(0.050, bot + h * 0.47, 0.003)
    else:
        band = [(r * 0.955, hem + 0.004), (r * 0.965, hem + 0.012), (r * 0.955, hem + 0.022)]
        under(
            lathe("OrbJacketHem", band, None, 48, scale=(1.0, flat, 1.0), smooth=2), torso
        ).data.materials.append(trim)
        # Zip: short straight pieces that follow the front of the cloth.
        steps = 14
        z0, z1 = hem + 0.004, top + 0.006
        for i in range(steps):
            a = front(0.0, z0 + (z1 - z0) * i / steps, 0.001)
            b = front(0.0, z0 + (z1 - z0) * (i + 1) / steps, 0.001)
            under(
                limb(f"OrbZip{i}", a, b, (0.0034, 0.0034), None, segments=8), torso
            ).data.materials.append(trim)
        under(
            ball("OrbZipPull", 0.006, None, front(0.0, top - 0.010, 0.004), scale=(0.7, 0.5, 1.6)),
            torso,
        ).data.materials.append(trim)
        patch("OrbJacketPocket", bot + h * 0.10, bot + h * 0.44, -0.062, 0.062, 0.004, main)
        # Drawstrings with a knot at each end.
        for side, sign in (("L", 1), ("R", -1)):
            a = front(0.020 * sign, top - 0.004, 0.003)
            b = front(0.027 * sign, top - 0.058, 0.003)
            under(
                limb(f"OrbCord.{side}", a, b, (0.0030, 0.0030), None, segments=8), torso
            ).data.materials.append(trim)
            under(ball(f"OrbCordEnd.{side}", 0.0055, None, b), torso).data.materials.append(trim)
        badge_at = front(0.052, bot + h * 0.70, 0.002)
    # A round badge on his left: a plain disc, with a pale ring on the parka.
    turn = Vector((0, -1, 0)).rotation_difference(Vector((badge_at.x, badge_at.y, 0)).normalized())
    place = Matrix.Translation(badge_at) @ turn.to_matrix().to_4x4()
    if parka:
        ring = ball("OrbBadgeRing", 0.019, None, scale=(1.0, 0.16, 1.0))
        ring.matrix_world = place
        under(ring, torso).data.materials.append(cloth("OrbClothPale", (0.80, 0.80, 0.78), 2600.0))
    badge = ball(
        "OrbBadge", 0.014 if parka else 0.017, None, scale=(1.0, 0.30 if parka else 0.16, 1.0)
    )
    badge.matrix_world = place
    under(badge, torso).data.materials.append(
        cloth("OrbClothBadge", (0.020, 0.060, 0.300), 2600.0) if parka else trim
    )
    # A roll of cloth round the neck: the collar, and the base of the hood.
    roll = arc((0.066, 0.0), 0.028, 0, 360, 12)
    place = Matrix.Translation((0, 0.020, top + 0.004)) @ Matrix.Rotation(math.radians(-13), 4, "X")
    under(
        lathe("OrbHoodRoll", roll, None, 40, scale=(1.0, 1.22, 1.0), matrix=place, smooth=2), torso
    ).data.materials.append(main)
    fur_mat = fur_material()
    if parka and P.get("hood") == "up":
        # Worn: a shell over the back of the head, open round the face, with a deep fur rim.
        centre = Vector((0, 0, P["head_z"]))
        to_front = align_z(centre, centre + Vector((0, -1, 0)))  # spin axis: back to front
        r = P["head_r"] + 0.022
        shell = arc((0.0, 0.0), r, 180, 66, 18)
        shell[0] = (0.0, -r)
        edge_r, edge_a = shell[-1][0] + 0.014, shell[-1][1] + 0.034
        shell.append((edge_r, edge_a))
        under(
            lathe("OrbHoodUp", shell, None, 64, matrix=to_front, smooth=2), head
        ).data.materials.append(main)
        place = to_front @ Matrix.Translation((0, 0, edge_a))
        ruff = lathe("OrbHoodFur", arc((edge_r, 0.0), 0.036, 0, 360, 10), None, 64, matrix=place)

        def on_rim(v: Vector) -> bool:
            """World space: the rim's outer side, with a gap under the chin for the zip."""
            under_chin = v.z < centre.z and abs(v.x) < 0.070
            return math.hypot(v.x, v.z - centre.z) > edge_r - 0.020 and not under_chin

        under(ruff, head).data.materials.append(main)
        grow_fur(ruff, Matrix.Identity(4), on_rim, fur_mat, 34000, 0.085)
        # The zip runs up under his chin, between the two ends of the fur.
        zip_y = -(edge_a + 0.037)
        low = centre.z - edge_r
        under(
            limb(
                "OrbHoodZip", (0, zip_y, low - 0.045), (0, zip_y, low + 0.030), (0.006, 0.006), None
            ),
            head,
        ).data.materials.append(trim)
        return
    # The hood, down. The parka's has to look as if it fits over his head, so it is a sack
    # nearly as wide as the head that hangs down his back almost to the floor.
    bag = (
        ball(
            "OrbHoodBag", 0.285, None, (0, 0.155, top - 0.215), scale=(1.0, 0.40, 0.66), segments=48
        )
        if parka
        else ball("OrbHoodBag", 0.058, None, (0, 0.090, top - 0.026), scale=(1.35, 0.62, 1.0))
    )
    under(bag, torso).data.materials.append(main)
    if parka:
        # The rim is the hood's opening, head-sized: it lies across his shoulders and upper
        # back, and the sack hangs below it. Only its outward-facing side grows fur.
        # It is the same size as the rim of the worn hood, squashed front to back.
        major, scale = 0.290, (1.0, 0.56, 1.0)
        place = Matrix.Translation((0, 0.140, top - 0.035)) @ Matrix.Rotation(
            math.radians(-18), 4, "X"
        )
        ruff = lathe(
            "OrbHoodFur", arc((major, 0.0), 0.034, 0, 360, 10), None, 64, scale, place, smooth=2
        )
        back = (place @ Matrix.Diagonal((*scale, 1.0))).inverted()
        under(ruff, torso).data.materials.append(main)
        grow_fur(ruff, back, lambda v: math.hypot(v.x, v.y) > major + 0.012, fur_mat, 28000, 0.078)


def build_hips(root: bpy.types.Object, mat: bpy.types.Material) -> None:
    z = P["hip_z"]
    pelvis = [(0.0, z - 0.018), (0.026, z - 0.014), (0.036, z), (0.030, z + 0.014), (0.0, z + 0.02)]
    under(
        lathe(
            "OrbPelvis",
            pelvis,
            None,
            32,
            scale=(1.9, 0.9, 1.0),  # a belt that reaches both hip balls
            matrix=Matrix.Translation((P.get("hip_sway", 0.0), 0, 0)),
        ),
        root,
    ).data.materials.append(mat)


def build_leg(
    root: bpy.types.Object, mat: bpy.types.Material, side: str, sign: int
) -> bpy.types.Object:
    x, z = P["leg_x"] * sign + P.get("hip_sway", 0.0), P["hip_z"] - 0.010
    leg = empty(f"OrbLegJoint.{side}", (x, 0, z), root)
    under(ball(f"OrbHipBall.{side}", 0.019, None, (x, 0, z - 0.001)), leg).data.materials.append(
        mat
    )
    r0, r1 = P["leg_top_r"], P["leg_bot_r"]
    top, bot = z - 0.016, 0.012
    h = top - bot
    # A bell: a flat cuff at the top that swallows the hip ball, flaring to the floor.
    profile = [
        (0.0, top),
        (r0 * 0.62, top - 0.001),
        (r0 * 0.87, top - 0.004),
        (r0 * 0.975, top - 0.012),
        (r0, top - 0.026),
        (r0 + (r1 - r0) * 0.22, bot + h * 0.66),
        (r0 + (r1 - r0) * 0.55, bot + h * 0.36),
        (r1, bot + 0.020),
        (r1 * 0.98, bot + 0.006),
        (r1 * 0.88, bot - 0.004),
        (r1 * 0.60, bot - 0.010),
        (0.0, bot - 0.011),
    ]
    shin = lathe(f"OrbLeg.{side}", profile, None, 40, scale=(1.0, 1.06, 1.0), square=2.3)
    # Panel seams: a line round the leg above and below, a shin plate between them at the
    # front and one seam down the back.
    high, low = bot + h * 0.72, bot + h * 0.26
    cut_grooves(
        shin,
        [
            ((0, 0, high), (0, 0, 1), None),
            ((0, 0, low), (0, 0, 1), None),
            ((r0 * 0.5, 0, 0), (1, 0, 0), lambda p: p.y < 0 and low < p.z < high),
            ((-r0 * 0.5, 0, 0), (1, 0, 0), lambda p: p.y < 0 and low < p.z < high),
            ((0, 0, 0), (1, 0, 0), lambda p: p.y > 0 and low < p.z < high),
        ],
        0.0022,
        0.0022,
    )
    lean = P.get("leg_lean", 0.06)
    shear = Matrix.Identity(4)
    shear[0][2] = -lean * sign
    shin.data.transform(Matrix.Translation((0, 0, top)) @ shear @ Matrix.Translation((0, 0, -top)))
    # Lift the front of the cuff so the toe cap shows under it; the back stays on the floor.
    for vert in shin.data.vertices:
        height = vert.co.z - bot
        if height < 0.08 and vert.co.y < 0:
            vert.co.z += (-vert.co.y / (r1 * 1.1)) * 0.046 * (1.0 - max(height, 0.0) / 0.08)
    shin.location = (x, 0.006, 0)
    # A knee: the leg is cut in two there, and the lower half, with the boot, hangs from a joint
    # ("knee.L", "knee.R"). A ball inside fills the gap when it bends. Straight, nothing shows.
    knee_z = bot + h * 0.52
    knee_x = x + lean * sign * (top - knee_z)
    knee = empty(f"OrbKneeJoint.{side}", (knee_x, 0.006, knee_z), leg)
    lower = shin.copy()
    lower.data = shin.data.copy()
    lower.name = f"OrbShin.{side}"
    bpy.context.scene.collection.objects.link(lower)
    cut_at_z(shin, knee_z, keep_above=True)
    cut_at_z(lower, knee_z, keep_above=False)
    under(shin, leg).data.materials.append(mat)
    under(lower, knee).data.materials.append(mat)
    knee_r = (r0 + (r1 - r0) * 0.40) * 0.97
    under(
        ball(f"OrbKneeBall.{side}", knee_r, None, (knee_x, 0.006, knee_z), scale=(1.0, 1.04, 1.0)),
        leg,
    ).data.materials.append(mat)
    # A raised band round the top of the leg, as on the reference.
    band = [
        (r0 * 0.99, top - 0.014),
        (r0 * 1.035, top - 0.018),
        (r0 * 1.035, top - 0.026),
        (r0 * 1.00, top - 0.030),
    ]
    ridge = lathe(
        f"OrbLegBand.{side}", band, None, 40, scale=(1.0, 1.06, 1.0), square=2.3, smooth=3
    )
    ridge.data.transform(Matrix.Translation((0, 0, top)) @ shear @ Matrix.Translation((0, 0, -top)))
    ridge.location = (x, 0.006, 0)
    under(ridge, leg).data.materials.append(mat)
    foot_x = x + lean * sign * h
    # Boot: a wedge-shaped toe cap, tall at the cuff and sloping down to the front.
    toe = [
        (0.0, 0.0),
        (0.044, 0.0),
        (0.050, 0.005),
        (0.050, 0.005),
        (0.052, 0.060),
        (0.048, 0.080),
        (0.035, 0.092),
        (0.0, 0.096),
    ]
    k = P["boot_scale"]
    boot = lathe(
        f"OrbBoot.{side}", toe, None, 64, scale=(1.04 * k, 1.22 * k, 1.0), square=3.0, smooth=3
    )
    for vert in boot.data.vertices:
        forward = min(max((-vert.co.y + 0.01) / 0.075, 0.0), 1.0)
        vert.co.z *= 1.0 - 0.44 * forward
        # A crease down the middle of the toe splits it into two soft lobes.
        groove = math.exp(-((vert.co.x / 0.007) ** 2)) * forward
        vert.co.z *= 1.0 - 0.10 * groove
        vert.co.y += 0.005 * groove
    boot.location = (foot_x, -0.032, 0)
    # An ankle, so a pose can tip or turn the boot ("foot.L", "foot.R").
    foot = empty(f"OrbFootJoint.{side}", (foot_x, 0, 0.060), knee)
    under(boot, foot).data.materials.append(mat)
    return leg


def build_arm(
    root: bpy.types.Object, mat: bpy.types.Material, side: str, sign: int
) -> dict[str, bpy.types.Object]:
    sx, sz = P["shoulder_x"] * sign, P["shoulder_z"]
    shoulder = empty(f"OrbShoulderJoint.{side}", (sx, 0, sz), root)
    under(
        ball(f"OrbShoulderBall.{side}", 0.015, None, (sx, 0, sz)), shoulder
    ).data.materials.append(mat)
    # Shoulder block: a flat rounded slab in the plane of the chest; it is the upper arm.
    pad = [
        (0.0, -0.013),
        (0.035, -0.013),
        (0.040, -0.008),
        (0.040, 0.008),
        (0.035, 0.013),
        (0.0, 0.013),
    ]
    pad_obj = lathe(
        f"OrbShoulderPad.{side}",
        pad,
        None,
        32,
        scale=(0.82 * P["pad_scale"], 1.32 * P["pad_scale"], 1.0),
        square=10.0,
        smooth=2,
    )
    # Built for a hanging arm: the slab hangs from the shoulder, broad face to the front.
    out_dir = Vector(
        (math.cos(math.radians(P["pad_turn"])) * sign, -math.sin(math.radians(P["pad_turn"])), 0.0)
    )  # plate normal
    along = Vector((0.0, 0.0, 1.0))  # the plate's long side runs down the arm
    basis = Matrix((along.cross(out_dir), along, out_dir)).transposed().to_4x4()
    pad_obj.matrix_world = Matrix.Translation(Vector((sx, 0, sz - 0.032))) @ basis
    under(pad_obj, shoulder).data.materials.append(mat)
    if P.get("jacket"):
        pad_obj.hide_render = pad_obj.hide_viewport = True  # the sleeve replaces the slab
    elbow_z = sz - 0.068
    under(
        limb(f"OrbUpperArm.{side}", (sx, 0, sz - 0.006), (sx, 0, elbow_z), (0.013, 0.012), None),
        shoulder,
    ).data.materials.append(mat)
    elbow = empty(f"OrbElbowJoint.{side}", (sx, 0, elbow_z), shoulder)
    under(ball(f"OrbElbowBall.{side}", 0.012, None, (sx, 0, elbow_z)), elbow).data.materials.append(
        mat
    )
    wrist_z = elbow_z - 0.100
    # Forearm: a fat rounded sleeve, with a seam round it near each end and one down the outside.
    forearm = limb(
        f"OrbForearm.{side}",
        (sx, 0, elbow_z - 0.004),
        (sx, 0, wrist_z + 0.008),
        tuple(r * P["forearm_scale"] for r in (0.022, 0.030, 0.033, 0.032, 0.027)),
        None,
    )
    cuff, sleeve = wrist_z + 0.030, elbow_z - 0.026
    cut_grooves(
        forearm,
        [
            ((0, 0, cuff), (0, 0, 1), None),
            ((0, 0, sleeve), (0, 0, 1), None),
            ((0, 0, 0), (0, 1, 0), lambda p: (p.x - sx) * sign > 0 and cuff < p.z < sleeve),
        ],
        0.0018,
        0.0018,
    )
    under(forearm, elbow).data.materials.append(mat)
    hand = empty(f"OrbHandJoint.{side}", (sx, 0, wrist_z), elbow)
    under(
        ball(f"OrbPalm.{side}", 0.030, None, (sx, 0, wrist_z - 0.016), scale=(0.60, 1.0, 1.0)), hand
    ).data.materials.append(mat)
    base = Vector((sx, 0, wrist_z - 0.033))
    # One joint per finger, at the knuckle: a turn about Y curls it towards the palm.
    joints: dict[str, bpy.types.Object] = {"shoulder": shoulder, "elbow": elbow, "hand": hand}
    for i, (offset, splay) in enumerate([(-0.020, 18), (-0.0067, 6), (0.0067, -6), (0.020, -18)]):
        a = base + Vector((0, offset, 0))
        tip = a + Vector((-0.016 * sign, math.sin(math.radians(-splay)) * 0.028, -0.027))
        if P["fist"]:
            # Folded: each finger lies across the palm, so the hand reads as a knuckled ball.
            a = a + Vector((0.004 * sign, -offset * 0.25, 0.006))
            tip = a + Vector((-0.024 * sign, 0, 0.002))
        knuckle = empty(f"OrbFinger{i}Joint.{side}", a, hand)
        knuckle.empty_display_size = 0.008
        joints[f"finger{i}"] = knuckle
        under(
            limb(f"OrbFinger{i}.{side}", a, tip, (0.0106, 0.0090), None, segments=12), knuckle
        ).data.materials.append(mat)
    thumb_a = base + Vector((-0.004 * sign, -0.019, 0.012))
    thumb_b = thumb_a + Vector((-0.014 * sign, -0.015, -0.012))
    if P["fist"]:
        thumb_b = thumb_a + Vector((-0.020 * sign, 0.012, -0.010))
    thumb = empty(f"OrbThumbJoint.{side}", thumb_a, hand)
    thumb.empty_display_size = 0.008
    joints["thumb"] = thumb
    under(
        limb(f"OrbThumb.{side}", thumb_a, thumb_b, (0.0106, 0.0090), None, segments=12), thumb
    ).data.materials.append(mat)
    if P.get("jacket"):
        main, trim = jacket_materials()
        under(
            limb(
                f"OrbSleeveUpper.{side}",
                (sx, 0, sz + 0.004),
                (sx, 0, elbow_z - 0.002),
                (0.035, 0.037, 0.036),
                None,
            ),
            shoulder,
        ).data.materials.append(main)
        under(
            limb(
                f"OrbSleeveLower.{side}",
                (sx, 0, elbow_z + 0.008),
                (sx, 0, elbow_z - 0.064),
                (0.036, 0.040, 0.041, 0.038),
                None,
            ),
            elbow,
        ).data.materials.append(main)
        under(
            limb(
                f"OrbSleeveCuff.{side}",
                (sx, 0, elbow_z - 0.070),
                (sx, 0, elbow_z - 0.084),
                (0.0365, 0.0365),
                None,
            ),
            elbow,
        ).data.materials.append(trim)
    return joints


# --- animation clips -------------------------------------------------------

# A clip is a list of (frame, pose, lift). The pose uses the same keys and
# world-axis XYZ degrees as pose(); a bone it leaves out is at rest, except
# the arms, which take the standing pose (see _STAND). Lift
# raises the whole body off the floor, in metres. 24 frames is one second.
#   X  positive nods the head forward; negative swings an arm or scarf tail forward
#   Y  positive raises the right arm out to the side, negative the left
#   Z  positive turns toward his left
# The big head hides an arm raised much above the shoulder, so gestures go out to the side.
Turn = tuple[float, float, float]
Clip = list[tuple[int, dict[str, Turn], float]]
FPS = 24

_WAVE: dict[str, Turn] = {
    "shoulder.R": (0, 115, 0),
    "head": (0, 8, 8),
    "torso": (0, 3, 0),
    "finger0.R": (0, 20, 0),
    "finger3.R": (0, -20, 0),
    "scarf0": (0, 8, 0),
}
# Leaning in to look at something: head cocked, hands coming up.
_PEER: dict[str, Turn] = {
    "torso": (10, 0, 0),
    "head": (6, 16, -10),
    "shoulder.L": (-30, -32, 0),
    "elbow.L": (-55, 0, 0),
    "shoulder.R": (-30, 32, 0),
    "elbow.R": (-55, 0, 0),
    "scarf0": (-10, 0, 0),
    "scarf1": (-10, 0, 0),
}
_PEER_OTHER: dict[str, Turn] = {**_PEER, "head": (6, -16, 10), "torso": (10, 0, 6)}
_CROUCH: dict[str, Turn] = {
    "torso": (8, 0, 0),
    "head": (6, 0, 0),
    "shoulder.L": (25, -38, 0),
    "shoulder.R": (25, 38, 0),
}
# In the air: arms flung out, legs tucked, scarf tails flying.
_JUMP: dict[str, Turn] = {
    "head": (-10, 0, 0),
    "shoulder.L": (0, -95, 0),
    "shoulder.R": (0, 95, 0),
    "leg.L": (-22, -8, 0),
    "leg.R": (-22, 8, 0),
    "knee.L": (40, 0, 0),
    "knee.R": (40, 0, 0),
    "scarf0": (-40, 0, 0),
    "scarf0b": (-30, 0, 0),
    "scarf1": (-34, 0, 0),
    "scarf1b": (-24, 0, 0),
}
# How Orb stands: arms held out from the body with the palms forward, as in the
# reference pictures. With the bones at rest the arms hang straight down against
# the black body and cannot be seen. An arm takes this pose in any key that does
# not set its shoulder.
_STAND: dict[str, Turn] = {
    "shoulder.L": (0, -44, 0),
    "shoulder.R": (0, 44, 0),
    "elbow.L": (-10, 12, 0),
    "elbow.R": (-10, -12, 0),
    "hand.L": (0, 0, 80),
    "hand.R": (0, 0, -80),
}


def standing(turns: dict[str, Turn]) -> dict[str, Turn]:
    """The key's pose, with the standing pose for each arm whose shoulder it leaves out."""
    out = dict(turns)
    for side in ("L", "R"):
        if f"shoulder.{side}" not in turns:
            for joint in ("shoulder", "elbow", "hand"):
                name = f"{joint}.{side}"
                out.setdefault(name, _STAND[name])
    return out


# Celebrations. Both arms up and out in a V, as high as the head lets them show.
_ARMS_V: dict[str, Turn] = {
    "shoulder.L": (0, -118, 0),
    "shoulder.R": (0, 118, 0),
    "elbow.L": (0, -12, 0),
    "elbow.R": (0, 12, 0),
    "head": (-12, 0, 0),
}
_ARMS_HALF: dict[str, Turn] = {
    "shoulder.L": (0, -70, 0),
    "shoulder.R": (0, 70, 0),
    "elbow.L": (0, 35, 0),
    "elbow.R": (0, -35, 0),
}
_TUCK: dict[str, Turn] = {
    "leg.L": (-22, -8, 0),
    "leg.R": (-22, 8, 0),
    "knee.L": (40, 0, 0),
    "knee.R": (40, 0, 0),
}
_TAILS_UP: dict[str, Turn] = {
    "scarf0": (-45, 0, 0),
    "scarf0b": (-30, 0, 0),
    "scarf1": (-38, 0, 0),
    "scarf1b": (-24, 0, 0),
}
# Hands in front of the chest: apart, then together.
_CLAP_OPEN: dict[str, Turn] = {
    "shoulder.L": (-50, 0, -4),
    "shoulder.R": (-50, 0, 4),
    "elbow.L": (-45, 0, -6),
    "elbow.R": (-45, 0, 6),
    "head": (4, 0, 0),
}
_CLAP_SHUT: dict[str, Turn] = {
    "shoulder.L": (-50, 0, -22),
    "shoulder.R": (-50, 0, 22),
    "elbow.L": (-45, 0, -24),
    "elbow.R": (-45, 0, 24),
    "head": (7, 0, 0),
}
# A side-to-side dance step: lean one way, the arm on that side up, head the other way.
_STEP_L: dict[str, Turn] = {
    "root": (0, 0, 10),
    "torso": (0, -9, 0),
    "head": (0, 12, 0),
    "shoulder.L": (0, -110, 0),
    "elbow.L": (0, 30, 0),
    "shoulder.R": (0, 35, 0),
    "elbow.R": (-40, 0, 0),
    "scarf0": (0, 16, 0),
    "scarf0b": (0, 12, 0),
    "scarf1": (0, 12, 0),
}
_STEP_R: dict[str, Turn] = {
    "root": (0, 0, -10),
    "torso": (0, 9, 0),
    "head": (0, -12, 0),
    "shoulder.R": (0, 110, 0),
    "elbow.R": (0, -30, 0),
    "shoulder.L": (0, -35, 0),
    "elbow.L": (-40, 0, 0),
    "scarf0": (0, -16, 0),
    "scarf0b": (0, -12, 0),
    "scarf1": (0, -12, 0),
}

# Tutor gestures. Thinking: one hand up to the chin, head tipped, looking up and away.
_THINK: dict[str, Turn] = {
    "head": (-8, -9, 14),
    "torso": (0, 0, 5),
    "shoulder.R": (-45, 12, 0),
    "elbow.R": (-105, 0, 0),
    "scarf0": (0, -4, 0),
}
# Pointing out to his right with one finger, looking where he points.
_POINT: dict[str, Turn] = {
    "root": (0, 0, -8),
    "head": (0, -6, -22),
    "torso": (0, 4, 0),
    "shoulder.R": (0, 92, 0),
    "finger0.R": (0, -75, 0),
    "finger1.R": (0, -75, 0),
    "finger2.R": (0, -75, 0),
    "thumb.R": (0, -40, 0),
}
# "I don't know": upper arms in, forearms out to the sides, hands open, head tipped.
_SHRUG: dict[str, Turn] = {
    "head": (-4, 11, 0),
    "shoulder.L": (0, -20, 0),
    "shoulder.R": (0, 20, 0),
    "elbow.L": (-20, -60, 0),
    "elbow.R": (-20, 60, 0),
    "hand.L": (0, -40, 80),
    "hand.R": (0, 40, -80),
}
# "Oops": head and body droop, arms slack but still clear of the body.
_OOPS: dict[str, Turn] = {
    "head": (17, 0, 0),
    "torso": (9, 0, 0),
    "shoulder.L": (-8, -26, 0),
    "shoulder.R": (-8, 26, 0),
    "scarf0": (-9, 0, 0),
    "scarf1": (-9, 0, 0),
}


def _spin(degrees: float, **more: Turn) -> dict[str, Turn]:
    """A pose part-way through the spin: turned on the spot, arms out, legs tucked, tails flying."""
    arms: dict[str, Turn] = {"shoulder.L": (0, -92, 0), "shoulder.R": (0, 92, 0)}
    return {"root": (0, 0, degrees), **arms, **_TUCK, **_TAILS_UP, **more}


CLIPS: dict[str, Clip] = {
    # Breathing and a slow sway that loops: the last key equals the first.
    "idle": [
        (1, {}, 0.0),
        (
            37,
            {
                "torso": (1.5, 0, 0),
                "head": (-2, 3, 0),
                **_STAND,
                "shoulder.L": (0, -49, 0),
                "shoulder.R": (0, 49, 0),
                "scarf0": (0, 3, 0),
                "scarf0b": (0, 3, 0),
                "scarf1": (0, -2, 0),
            },
            0.004,
        ),
        (73, {}, 0.0),
    ],
    "wave": [
        (1, {}, 0.0),
        (10, {**_WAVE, "elbow.R": (0, 0, 0)}, 0.0),
        (16, {**_WAVE, "elbow.R": (0, -22, 0), "hand.R": (0, -20, 0)}, 0.0),
        (22, {**_WAVE, "elbow.R": (0, 22, 0), "hand.R": (0, 20, 0)}, 0.0),
        (28, {**_WAVE, "elbow.R": (0, -22, 0), "hand.R": (0, -20, 0)}, 0.0),
        (34, {**_WAVE, "elbow.R": (0, 22, 0), "hand.R": (0, 20, 0)}, 0.0),
        (40, {**_WAVE, "elbow.R": (0, 0, 0)}, 0.0),
        (49, {}, 0.0),
    ],
    "curious": [
        (1, {}, 0.0),
        (12, _PEER, 0.0),
        (30, {**_PEER, "head": (9, 19, -12)}, 0.0),
        (40, _PEER_OTHER, 0.0),
        (54, {**_PEER_OTHER, "head": (9, -19, 12)}, 0.0),
        (67, {}, 0.0),
    ],
    "hop": [
        (1, {}, 0.0),
        (7, _CROUCH, 0.0),
        (13, _JUMP, 0.07),
        (17, {**_JUMP, "scarf0": (-55, 0, 0), "scarf1": (-48, 0, 0)}, 0.085),
        (23, {**_CROUCH, "scarf0": (14, 0, 0), "scarf1": (10, 0, 0)}, 0.0),
        (29, {"scarf0": (-6, 0, 0)}, 0.012),
        (35, {}, 0.0),
    ],
    # Two quick jumps, throwing both arms up each time.
    "cheer": [
        (1, {}, 0.0),
        (6, {**_CROUCH, **_ARMS_HALF}, 0.0),
        (11, {**_ARMS_V, **_TUCK, **_TAILS_UP}, 0.06),
        (16, {**_CROUCH, **_ARMS_HALF, "scarf0": (12, 0, 0)}, 0.0),
        (21, {**_ARMS_V, **_TUCK, **_TAILS_UP}, 0.075),
        (27, {**_ARMS_V, "torso": (5, 0, 0), "scarf0": (12, 0, 0)}, 0.0),
        (39, {**_ARMS_V, "head": (-15, 6, 0)}, 0.0),
        (49, {}, 0.0),
    ],
    # A jump with a full turn in the air, landing with both arms up.
    "spin": [
        (1, {}, 0.0),
        (7, {**_CROUCH, "root": (0, 0, -25)}, 0.0),
        (11, _spin(60), 0.05),
        (15, _spin(180), 0.08),
        (19, _spin(300), 0.05),
        (23, {**_CROUCH, "root": (0, 0, 360), "scarf0": (10, 0, 20), "scarf1": (8, 0, 14)}, 0.0),
        (30, {**_ARMS_V, "root": (0, 0, 360)}, 0.0),
        (44, {**_ARMS_V, "root": (0, 0, 360), "head": (-14, 0, 6)}, 0.0),
        (55, {"root": (0, 0, 360)}, 0.0),
    ],
    # Happy clapping with a little bounce on each clap.
    "clap": [
        (1, {}, 0.0),
        (8, _CLAP_OPEN, 0.0),
        (11, _CLAP_SHUT, 0.012),
        (15, _CLAP_OPEN, 0.0),
        (18, _CLAP_SHUT, 0.012),
        (22, _CLAP_OPEN, 0.0),
        (25, _CLAP_SHUT, 0.012),
        (29, _CLAP_OPEN, 0.0),
        (32, _CLAP_SHUT, 0.012),
        (37, _CLAP_OPEN, 0.0),
        (47, {}, 0.0),
    ],
    # A side-to-side dance that loops.
    "dance": [
        (1, {}, 0.0),
        (9, _STEP_L, 0.015),
        (15, {**_STEP_L, "torso": (0, -5, 0)}, 0.0),
        (23, _STEP_R, 0.015),
        (29, {**_STEP_R, "torso": (0, 5, 0)}, 0.0),
        (37, _STEP_L, 0.015),
        (43, {**_STEP_L, "torso": (0, -5, 0)}, 0.0),
        (51, _STEP_R, 0.015),
        (57, {**_STEP_R, "torso": (0, 5, 0)}, 0.0),
        (67, {}, 0.0),
    ],
    # Working something out: hand to the chin, a look the other way, back again.
    "think": [
        (1, {}, 0.0),
        (12, _THINK, 0.0),
        (34, {**_THINK, "head": (-10, -11, 17)}, 0.0),
        (46, {**_THINK, "head": (-5, 8, -12), "torso": (0, 0, -4)}, 0.0),
        (62, {**_THINK, "head": (-5, 9, -13), "torso": (0, 0, -4)}, 0.0),
        (73, {}, 0.0),
    ],
    # "Yes": two nods.
    "nod": [
        (1, {}, 0.0),
        (6, {"head": (-5, 0, 0)}, 0.0),
        (12, {"head": (15, 0, 0), "torso": (3, 0, 0), "scarf0": (-5, 0, 0)}, 0.0),
        (18, {"head": (-3, 0, 0)}, 0.0),
        (24, {"head": (13, 0, 0), "torso": (3, 0, 0), "scarf0": (-5, 0, 0)}, 0.0),
        (31, {"head": (-2, 0, 0)}, 0.0),
        (37, {}, 0.0),
    ],
    # "Not quite": a gentle shake of the head, tipped a little down.
    "no": [
        (1, {}, 0.0),
        (7, {"head": (5, 0, 20)}, 0.0),
        (14, {"head": (5, 0, -20), "scarf0": (0, 0, 5)}, 0.0),
        (21, {"head": (5, 0, 18), "scarf0": (0, 0, -5)}, 0.0),
        (28, {"head": (5, 0, -16), "scarf0": (0, 0, 4)}, 0.0),
        (35, {"head": (3, 0, 8)}, 0.0),
        (43, {}, 0.0),
    ],
    # "Look at this": points to his right, two small jabs, looks back at the learner.
    "point": [
        (1, {}, 0.0),
        (11, _POINT, 0.0),
        (17, {**_POINT, "shoulder.R": (0, 84, 0)}, 0.0),
        (22, _POINT, 0.0),
        (27, {**_POINT, "shoulder.R": (0, 84, 0)}, 0.0),
        (32, _POINT, 0.0),
        (44, {**_POINT, "head": (4, 5, 0)}, 0.0),
        (56, {**_POINT, "head": (4, 5, 0)}, 0.0),
        (67, {}, 0.0),
    ],
    # "I don't know": shoulders and forearms up, held, then down.
    "shrug": [
        (1, {}, 0.0),
        (9, _SHRUG, 0.01),
        (27, {**_SHRUG, "head": (-4, 13, 0)}, 0.01),
        (39, {}, 0.0),
    ],
    # A wrong answer: he droops, then looks back up, ready to try again.
    "oops": [
        (1, {}, 0.0),
        (5, {"head": (-6, 0, 0)}, 0.008),
        (14, _OOPS, 0.0),
        (34, {**_OOPS, "head": (19, 0, 5)}, 0.0),
        (46, {"head": (-7, 6, 0), "torso": (-2, 0, 0)}, 0.0),
        (58, {}, 0.0),
    ],
}


def bone_turn(bone: bpy.types.Bone, degrees: Sequence[float]) -> Quaternion:
    """A world-axis XYZ turn, carried into the bone's own rest frame."""
    rest = bone.matrix_local.to_3x3()
    turn = Euler([math.radians(d) for d in degrees], "XYZ").to_matrix()
    return (rest.inverted() @ turn @ rest).to_quaternion()


def build_clips(rig: bpy.types.Object) -> list[str]:
    """Key every clip as its own Action ("orb_<name>"), stashed on a muted NLA track.

    The glTF exporter writes one animation per stashed Action, by name.
    """
    anim = rig.animation_data_create()
    root = rig.pose.bones["root"]
    up = root.bone.matrix_local.to_3x3().inverted()
    for name, keys in CLIPS.items():
        anim.action = bpy.data.actions.new(f"orb_{name}")
        previous: dict[str, Quaternion] = {}
        for frame, key, lift in keys:
            turns = standing(key)
            # Key every bone, so a clip never inherits a pose from another one.
            for bone in rig.pose.bones:
                rotation = bone_turn(bone.bone, turns.get(bone.name, (0, 0, 0)))
                if bone.name in previous and rotation.dot(previous[bone.name]) < 0:
                    rotation.negate()  # keep to the short way round
                previous[bone.name] = rotation
                bone.rotation_mode = "QUATERNION"
                bone.rotation_quaternion = rotation
                bone.keyframe_insert("rotation_quaternion", frame=frame)
            root.location = up @ Vector((0, 0, lift))
            root.keyframe_insert("location", frame=frame)
        action = anim.action
        anim.action = None
        track = anim.nla_tracks.new()
        track.name = name
        track.strips.new(name, 1, action)
        track.mute = True
    show_clip(None)
    return list(CLIPS)


def show_clip(name: str | None, frame: int = 1) -> int:
    """Pose Orb at a frame of one clip (None for the rest pose). Returns the clip's last frame."""
    rig = bpy.data.objects["OrbRig"]
    anim = rig.animation_data
    anim.action = bpy.data.actions[f"orb_{name}"] if name else None
    if name and anim.action.slots:
        anim.action_slot = anim.action.slots[0]
    if name is None:
        for bone in rig.pose.bones:
            bone.rotation_quaternion = Quaternion()
            bone.location = (0.0, 0.0, 0.0)
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()
    return CLIPS[name][-1][0] if name else 1


# The raw build, not the web model. This export is heavy (about 4 MB and 120,000 triangles, with
# modelled eyes and orb_* clip names), so it must not land on robot2/export/orb.glb, the light tutor
# model. Make the web model from it with tripo-models' post-build step:
#   ~/projects/tripo-models/characters/orb/work/rebuild_from_build.sh <this file> <out dir>
# which reduces it, adds the FaceScreen and the standard clips, runs optimize.sh --plain and checks it.
EXPORT = "/Volumes/U34Bolt/learning_studio/robot2/export/orb_raw.glb"


def export_glb(path: str = EXPORT) -> dict[str, Any]:
    """Export Orb (his parts and skeleton, not the studio) as one GLB with his clips: the raw build.

    This is the input to the post-build step described above EXPORT, not a file the app loads.

    The eyes' stripes are a node tree, which the exporter cannot write, so the
    eyes leave as a plain material named "OrbEye". The viewer page finds that
    material and draws the stripes itself on the eyes' UV map.
    """
    show_clip(None)
    root = bpy.data.objects["Orb"]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in (root, *root.children_recursive):
        obj.select_set(True)
    bpy.context.view_layer.objects.active = bpy.data.objects["OrbRig"]
    # The studio's rim glow drives a material's emission from a node tree. The
    # exporter would write that as a plain white glow, so unplug it for the export.
    glows = []
    for mat in bpy.data.materials:
        bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
        if mat.name.startswith("Orb") and bsdf:
            for link in list(bsdf.inputs["Emission Strength"].links):
                glows.append((mat.node_tree, link.from_socket, link.to_socket))
                mat.node_tree.links.remove(link)
    try:
        bpy.ops.export_scene.gltf(
            filepath=path,
            export_format="GLB",
            use_selection=True,
            # Without this the exporter also writes the other scenes in the file,
            # such as the one holding the two-million-triangle helmet sculpt.
            use_active_scene=True,
            export_apply=True,
            export_animations=True,
            export_cameras=False,
            export_lights=False,
        )
    finally:
        for tree, source, target in glows:
            tree.links.new(source, target)
    return {"path": path, "bytes": os.path.getsize(path)}


def clear() -> None:
    for obj in [o for o in bpy.data.objects if o.name.startswith("Orb")]:
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in [m for m in bpy.data.meshes if m.users == 0]:
        bpy.data.meshes.remove(mesh)
    for armature in [a for a in bpy.data.armatures if a.users == 0]:
        bpy.data.armatures.remove(armature)
    for action in [a for a in bpy.data.actions if a.name.startswith("orb_")]:
        bpy.data.actions.remove(action)


# --- skeleton --------------------------------------------------------------

# Where a bone points: at the joint that follows it in the chain.
BONE_TARGETS: dict[str, str] = {
    "root": "torso",
    "torso": "head",
    "leg": "knee",
    "knee": "foot",
    "shoulder": "elbow",
    "elbow": "hand",
    "scarf0": "scarf0b",
    "scarf1": "scarf1b",
}
# Bones with nothing after them get a tail of their own (metres from the joint).
BONE_ENDS: dict[str, tuple[float, float, float]] = {
    "head": (0, 0, 0.12),
    "foot": (0, -0.07, 0),
    "hand": (0, 0, -0.03),
    "scarf0b": (0, 0, -0.06),
    "scarf1b": (0, 0, -0.06),
}


def bone_name(joint: str) -> str:
    """The bone for a posing empty: "OrbElbowJoint.L" gives "elbow.L", the pose key."""
    if joint == "Orb":
        return "root"
    base, _, side = joint.partition(".")
    tail = re.fullmatch(r"OrbScarfTail(\d)(Bend)?Joint", base)
    name = f"scarf{tail[1]}{'b' if tail[2] else ''}" if tail else base[3:-5].lower()
    return f"{name}.{side}" if side else name


def build_rig(root: bpy.types.Object) -> bpy.types.Object:
    """Swap the posing empties for one skeleton and hang every part on its bone.

    One bone per empty, in the same place and with the same parent. No skin
    weights: each rigid part is parented to a bone, so it moves as one piece
    and exports to glTF as a child node of that joint. Mesh data is not
    touched, so the look in the rest pose does not change.
    """
    bpy.context.view_layer.update()
    joints = [o for o in bpy.data.objects if o.type == "EMPTY" and o.name.startswith("Orb")]
    place = {bone_name(o.name): o.matrix_world.translation.copy() for o in joints}
    parent = {bone_name(o.name): bone_name(o.parent.name) for o in joints if o.parent}
    parts = [
        (o, bone_name(o.parent.name), o.matrix_world.copy())
        for o in bpy.data.objects
        if o.type != "EMPTY" and o.parent in joints
    ]

    data = bpy.data.armatures.new("OrbRig")
    rig = bpy.data.objects.new("OrbRig", data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, head in place.items():
        bone = data.edit_bones.new(name)
        part, _, side = name.partition(".")
        target = BONE_TARGETS.get(part)
        if target:
            tail = place[f"{target}.{side}" if side else target]
        elif part in BONE_ENDS:
            tail = head + Vector(BONE_ENDS[part])
        else:  # a finger or thumb: carry on away from the wrist
            tail = head + (head - place[parent[name]]).normalized() * 0.02
        bone.head, bone.tail = head, tail
    for name, parent_name in parent.items():
        data.edit_bones[name].parent = data.edit_bones[parent_name]
    bpy.ops.object.mode_set(mode="OBJECT")

    for obj, name, world in parts:
        bone = data.bones[name]
        # A bone-parented object lives in the space of the bone's tail. Give it a
        # plain local transform there (no parent-inverse matrix), the form the
        # glTF exporter handles most reliably.
        bone_space = bone.matrix_local @ Matrix.Translation((0, bone.length, 0))
        obj.parent = rig
        obj.parent_type = "BONE"
        obj.parent_bone = name
        obj.matrix_parent_inverse = Matrix.Identity(4)
        obj.matrix_basis = bone_space.inverted() @ world
    for joint in joints:
        if joint != root:
            bpy.data.objects.remove(joint, do_unlink=True)
    rig.parent = root  # the root empty stays: the studio turns it to face the camera
    rig.show_in_front = True
    return rig


def build(params: dict[str, Any] | None = None) -> dict[str, Any]:
    if params:
        P.update(params)
    clear()
    root = bpy.data.objects.new("Orb", None)
    bpy.context.scene.collection.objects.link(root)
    # A matte black needs a little more albedo than a glossy one, or its shape disappears.
    body = gloss_black("OrbBody", base=matte_base(P["body_rough"]), rough=P["body_rough"])
    shell = gloss_black("OrbShell", base=matte_base(P["shell_rough"]), rough=P["shell_rough"])
    glass = gloss_black("OrbGlass", base=0.002, rough=P["glass_rough"])
    build_hips(root, body)
    torso = build_torso(root, body)
    head = build_head(root, shell, glass)
    under(head, torso)
    joints: dict[str, bpy.types.Object] = {"torso": torso, "head": head}
    for side, sign in (("L", 1), ("R", -1)):
        joints[f"leg.{side}"] = build_leg(root, body, side, sign)
        arm = build_arm(root, body, side, sign)
        under(arm["shoulder"], torso)
        for key, obj in arm.items():
            joints[f"{key}.{side}"] = obj
    if P.get("jacket"):
        build_jacket(torso, head)
    if P["scarf"]:
        joints.update(build_scarf(torso))
    names = sorted(joints)
    bones, clips = 0, []
    if P["rig"]:
        rig = build_rig(root)
        bones, clips = len(rig.data.bones), build_clips(rig)
    bpy.context.view_layer.update()
    return {
        "objects": len([o for o in bpy.data.objects if o.name.startswith("Orb")]),
        "joints": names,
        "bones": bones,
        "clips": clips,
    }


def pose(angles: dict[str, tuple[float, float, float]]) -> None:
    """Turn joints. Keys are joint names such as "shoulder.L"; values are XYZ degrees ("move:" keys: metres)."""
    names = {
        "torso": "OrbTorsoJoint",
        "head": "OrbHeadJoint",
        "root": "Orb",
        "scarf0": "OrbScarfTail0Joint",
        "scarf1": "OrbScarfTail1Joint",
        "scarf0b": "OrbScarfTail0BendJoint",
        "scarf1b": "OrbScarfTail1BendJoint",
    }
    rig = bpy.data.objects.get("OrbRig")
    for key, degrees in angles.items():
        if rig and key != "root":
            # Angles are about the world axes of the rest pose; a bone has axes of
            # its own, so carry the turn (or slide) into the bone's rest frame.
            bone = rig.pose.bones[key.removeprefix("move:")]
            if key.startswith("move:"):
                bone.location = bone.bone.matrix_local.to_3x3().inverted() @ Vector(degrees)
                continue
            bone.rotation_mode = "QUATERNION"
            bone.rotation_quaternion = bone_turn(bone.bone, degrees)
            continue
        if key.startswith("move:"):
            # A slide, not a turn: "move:leg.L" shifts that joint from its rest place (a hip sway).
            part, side = key[5:].split(".")
            obj = bpy.data.objects[f"Orb{part.capitalize()}Joint.{side}"]
            rest = obj.get("rest") or list(obj.location)
            obj["rest"] = rest
            obj.location = [r + d for r, d in zip(rest, degrees)]
            continue
        if key in names:
            name = names[key]
        else:
            part, side = key.split(".")
            name = f"Orb{part.capitalize()}Joint.{side}"
        obj = bpy.data.objects[name]
        obj.rotation_mode = "XYZ"
        obj.rotation_euler = [math.radians(d) for d in degrees]
    bpy.context.view_layer.update()
