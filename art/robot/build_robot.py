"""Build the tutor robot in Blender from lofted, subdivided surfaces.

Run inside Blender (5.x), for example through the Blender MCP connector:

    exec(open("art/robot/build_robot.py").read())
    build()

The script clears the current scene, then builds every rigid part as a
named object whose origin sits at its joint, so the rig in phase 3 can
parent each part to one bone. All sizes are in metres and live in
``PARAMS``; change a number and re-run to adjust the design.

The design target is ``concept/approved-design.png`` in the research
bundle (docs/cowork/animated-ai-tutor-character in the OCRecipes repo).
"""

from __future__ import annotations

import json
import math
from typing import Any

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

PARAMS: dict[str, float] = {
    # Head: an egg tapering to a rounded chin.
    "head_width": 0.47,
    "head_depth": 0.44,
    "head_height": 0.45,
    "head_taper": 0.22,  # how much the lower half narrows toward the chin
    "head_taper_power": 1.5,  # higher keeps the cheeks full longer
    "head_top_flatten": 0.94,  # < 1 flattens the crown slightly
    "neck_top": 0.325,  # z of the bottom of the head, at body_scale 1
    # Face screen outline, drawn on the front of the unit sphere before the
    # head is shaped: a band bounded by a straight brow ridge, a chin line
    # and an angle either side of straight ahead.
    "screen_half_angle": 68.0,  # degrees either side of straight ahead
    "screen_top": 0.48,  # brow ridge height on the unit sphere
    "screen_bottom": -0.80,  # chin end of the screen on the unit sphere
    "screen_corner": 10.0,  # higher makes the corners sharper
    "screen_offset": 0.0025,  # how far the screen sits proud of the shell
    "screen_lip": 0.006,  # thickness of the screen's raised edge
    # Eyes (resting expression, used only for still renders and the
    # placeholder texture; the browser draws the real expressions).
    "eye_spacing": 0.085,  # centre to centre / 2
    "eye_height": 0.58,  # fraction of head height above the chin
    "eye_rx": 0.030,
    "eye_rz": 0.045,
    "eye_glow": 1.4,  # emission strength in Blender
    # Body. The proportions follow the user's reference screenshots: a tiny,
    # chunky body about 0.7 of the head's height, with short thick legs,
    # big boots and small arms held out from the sides. body_scale shrinks
    # or grows the whole body under the same head.
    "body_scale": 1.0,
    "groove_width": 0.002,  # panel seams
    "groove_depth": 0.0015,
}


# --------------------------------------------------------------------------
# Scene helpers


def clear_scene() -> None:
    """Remove every object, mesh, material and image from the file."""
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for coll in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.lights,
        bpy.data.cameras,
        bpy.data.armatures,
        bpy.data.actions,
    ):
        for block in list(coll):
            coll.remove(block)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def get_collection(name: str) -> bpy.types.Collection:
    coll = bpy.data.collections.get(name)
    if coll is None:
        coll = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(coll)
    return coll


def mesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    pivot: Vector,
    material: bpy.types.Material,
    parent: bpy.types.Object | None,
    collection: bpy.types.Collection,
    smooth: bool = True,
) -> bpy.types.Object:
    """Turn a bmesh built in world space into an object pivoted at ``pivot``."""
    bmesh.ops.translate(bm, verts=bm.verts, vec=-pivot)
    for f in bm.faces:
        f.smooth = smooth
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material)
    obj = bpy.data.objects.new(name, me)
    collection.objects.link(obj)
    # Parts never rotate at build time, so a child's location is simply its
    # pivot minus the parent's pivot (the root sits at the origin).
    obj.location = pivot - parent.location if parent is not None else pivot
    obj.parent = parent
    return obj


# A loft cross-section: centre, half-width, half-depth, squareness (2 is an
# ellipse, higher values push it toward a rounded rectangle) and sag (how
# far the front of the ring dips along the path, which curves a seam).
Section = tuple[Vector, float, float, float, float]

X_AXIS = Vector((1.0, 0.0, 0.0))
DOWN = Vector((0.0, 0.0, -1.0))


def sec(
    x: float,
    y: float,
    z: float,
    rx: float,
    ry: float | None = None,
    e: float = 2.0,
    sag: float = 0.0,
) -> Section:
    return (Vector((x, y, z)), rx, rx if ry is None else ry, e, sag)


def path_lengths(keys: list[Section]) -> list[float]:
    out = [0.0]
    for a, b in zip(keys, keys[1:]):
        out.append(out[-1] + (b[0] - a[0]).length)
    return out


def sample(keys: list[Section], dists: list[float], s: float) -> Section:
    """The cross-section at distance ``s`` along the path, by linear blend."""
    i = 0
    while i < len(keys) - 2 and s > dists[i + 1]:
        i += 1
    span = dists[i + 1] - dists[i]
    f = min(max((s - dists[i]) / span, 0.0), 1.0) if span > 1e-9 else 0.0
    a, b = keys[i], keys[i + 1]
    return (
        a[0].lerp(b[0], f),
        a[1] + (b[1] - a[1]) * f,
        a[2] + (b[2] - a[2]) * f,
        a[3] + (b[3] - a[3]) * f,
        a[4] + (b[4] - a[4]) * f,
    )


def with_grooves(
    keys: list[Section], grooves: list[float], width: float, depth: float
) -> list[Section]:
    """Cut a panel seam into the path at each distance in ``grooves``."""
    dists = path_lengths(keys)
    placed = [(d, k) for d, k in zip(dists, keys) if all(abs(d - g) > 2.5 * width for g in grooves)]
    for g in grooves:
        for offset, inset in ((-1.5, 0), (-0.6, 0), (-0.4, 1), (0.4, 1), (0.6, 0), (1.5, 0)):
            c, rx, ry, e, sag = sample(keys, dists, g + offset * width)
            placed.append((g + offset * width, (c, rx - inset * depth, ry - inset * depth, e, sag)))
    placed.sort(key=lambda item: item[0])
    return [k for _, k in placed]


def loft(sections: list[Section], n: int = 16, axis: Vector | None = None) -> bmesh.types.BMesh:
    """Skin a tube through the cross-sections; a Subdivision Surface smooths it.

    Each ring is square to the path, or to ``axis`` when one is given (for
    shapes built from horizontal slices, such as the torso and the boots).
    Both ends are closed with an inset ring so the cap does not pinch.
    """
    bm = bmesh.new()
    grow = 1.025  # the subdivided surface sits just inside its control cage
    rings = []
    last = len(sections) - 1
    for i, (c, rx, ry, e, sag) in enumerate(sections):
        if axis is not None:
            t = axis
        else:
            t = (sections[min(i + 1, last)][0] - sections[max(i - 1, 0)][0]).normalized()
        u = (X_AXIS - t * X_AXIS.dot(t)).normalized()
        v = t.cross(u)  # points to the robot's front for a downward path
        ring = []
        for j in range(n):
            ca, sa = math.cos(2 * math.pi * j / n), math.sin(2 * math.pi * j / n)
            px = math.copysign(abs(ca) ** (2 / e), ca) * rx * grow
            py = math.copysign(abs(sa) ** (2 / e), sa) * ry * grow
            dip = sag * max(0.0, sa) ** 2
            ring.append(bm.verts.new(c + u * px + v * py + t * dip))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(n):
            k = (j + 1) % n
            bm.faces.new((r0[j], r0[k], r1[k], r1[j]))
    for ring, section in ((rings[0], sections[0]), (rings[-1], sections[-1])):
        c = section[0]
        inner = [bm.verts.new(c + (v.co - c) * 0.5) for v in ring]
        for j in range(n):
            k = (j + 1) % n
            bm.faces.new((ring[j], ring[k], inner[k], inner[j]))
        bm.faces.new(inner)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def ball(radius: float, center: Vector) -> bmesh.types.BMesh:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=10, radius=radius)
    bmesh.ops.translate(bm, verts=bm.verts, vec=center)
    return bm


# --------------------------------------------------------------------------
# Materials


def principled(name: str, **inputs: Any) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes["Principled BSDF"]
    for key, value in inputs.items():
        node.inputs[key].default_value = value
    return mat


def make_materials() -> dict[str, bpy.types.Material]:
    shell = principled(
        "RobotShell",
        **{
            "Base Color": (0.004, 0.004, 0.005, 1.0),
            "Roughness": 0.35,
            "Specular IOR Level": 0.15,
            "Coat Weight": 1.0,
            "Coat Roughness": 0.02,
        },
    )
    # The body is satin, not gloss: soft wide highlights show its shape.
    body = principled(
        "RobotBody",
        **{
            "Base Color": (0.005, 0.005, 0.006, 1.0),
            "Roughness": 0.36,
            "Specular IOR Level": 0.3,
        },
    )
    joint = principled(
        "RobotJoint",
        **{
            "Base Color": (0.01, 0.01, 0.012, 1.0),
            "Metallic": 0.3,
            "Roughness": 0.4,
            "Specular IOR Level": 0.3,
        },
    )
    # The screen is dark glass with only a faint clear-coat reflection, so
    # the studio lights never wash out the eyes.
    screen = principled(
        "FaceScreen",
        **{
            "Base Color": (0.0, 0.0, 0.0, 1.0),
            "Roughness": 0.25,
            "Specular IOR Level": 0.0,
            "Coat Weight": 0.25,
            "Coat Roughness": 0.03,
            "Emission Strength": 3.0,
        },
    )
    floor = principled(
        "Floor",
        **{"Base Color": (0.42, 0.42, 0.44, 1.0), "Roughness": 0.7},
    )
    return {"shell": shell, "body": body, "joint": joint, "screen": screen, "floor": floor}


# --------------------------------------------------------------------------
# Head and face screen


def egg_point(co: Vector, p: dict[str, float]) -> Vector:
    """Deform a point on the unit sphere into the head's egg shape (metres)."""
    x, y, z = co.x, co.y, co.z
    if z < 0:
        f = 1.0 - p["head_taper"] * (-z) ** p["head_taper_power"]
        x, y = x * f, y * f
    else:
        z *= p["head_top_flatten"]
    return Vector((x * p["head_width"] / 2, y * p["head_depth"] / 2, z))


def screen_field(c: Vector, p: dict[str, float]) -> float:
    """Negative inside the face screen, positive outside, zero on its edge.

    ``c`` is a point on the unit sphere; the robot faces -y.
    """
    if c.y > -0.05:
        return 1.0
    n = p["screen_corner"]
    azimuth = math.degrees(math.atan2(c.x, -c.y))
    mid = (p["screen_top"] + p["screen_bottom"]) / 2
    half = (p["screen_top"] - p["screen_bottom"]) / 2
    return (abs(azimuth) / p["screen_half_angle"]) ** n + (abs(c.z - mid) / half) ** n - 1.0


def screen_disc(p: dict[str, float], rings: int = 14, spokes: int = 160) -> bmesh.types.BMesh:
    """The face screen as a disc on the unit sphere's front.

    Its rim follows the screen outline exactly, whatever the head's own
    grid looks like, so the edge is one smooth curve.
    """
    centre_z = (p["screen_top"] + p["screen_bottom"]) / 2

    def on_sphere(x: float, z: float) -> Vector:
        return Vector((x, -math.sqrt(max(1e-6, 1.0 - x * x - z * z)), z))

    def reach(angle: float) -> float:
        """Distance from the centre to the outline in this direction."""
        lo, hi = 0.0, 0.99
        for _ in range(30):
            mid = (lo + hi) / 2
            x, z = mid * math.cos(angle), centre_z + mid * math.sin(angle)
            inside = x * x + z * z < 0.98 and screen_field(on_sphere(x, z), p) < 0
            lo, hi = (mid, hi) if inside else (lo, mid)
        return lo

    bm = bmesh.new()
    centre = bm.verts.new(on_sphere(0.0, centre_z))
    loops = []
    for i in range(1, rings + 1):
        loop = []
        for j in range(spokes):
            angle = 2 * math.pi * j / spokes
            r = reach(angle) * i / rings
            loop.append(
                bm.verts.new(on_sphere(r * math.cos(angle), centre_z + r * math.sin(angle)))
            )
        loops.append(loop)
    for j in range(spokes):
        k = (j + 1) % spokes
        bm.faces.new((centre, loops[0][j], loops[0][k]))
        for inner, outer in zip(loops, loops[1:]):
            bm.faces.new((inner[j], outer[j], outer[k], inner[k]))
    return bm


def build_head(
    p: dict[str, float],
    mats: dict[str, bpy.types.Material],
    parent: bpy.types.Object,
    coll: bpy.types.Collection,
) -> tuple[bpy.types.Object, bpy.types.Object, dict[str, float]]:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=1.0)
    sbm = screen_disc(p)
    for mesh in (bm, sbm):
        for v in mesh.verts:
            v.co = egg_point(v.co, p)
    # Scale z so the whole head is head_height tall and sits on the neck.
    zs = [v.co.z for v in bm.verts]
    zmin, zmax = min(zs), max(zs)
    scale_z = p["head_height"] / (zmax - zmin)
    for mesh in (bm, sbm):
        for v in mesh.verts:
            v.co.z = (v.co.z - zmin) * scale_z + p["neck_top"]

    # The screen sits just proud of the shell.
    bmesh.ops.recalc_face_normals(sbm, faces=sbm.faces)
    sbm.normal_update()
    if sum(v.normal.y for v in sbm.verts) > 0:
        bmesh.ops.reverse_faces(sbm, faces=sbm.faces)
        sbm.normal_update()
    for v in sbm.verts:
        v.co += v.normal * p["screen_offset"]
    # Planar front UVs filling 0-1, upright, left eye on the left.
    xs = [v.co.x for v in sbm.verts]
    zs = [v.co.z for v in sbm.verts]
    sx0, sx1, sz0, sz1 = min(xs), max(xs), min(zs), max(zs)
    uv = sbm.loops.layers.uv.new("UVMap")
    for f in sbm.faces:
        for loop in f.loops:
            loop[uv].uv = (
                (loop.vert.co.x - sx0) / (sx1 - sx0),
                (loop.vert.co.z - sz0) / (sz1 - sz0),
            )
    pivot = Vector((0, 0, p["neck_top"]))
    head = mesh_object("Head", bm, pivot, mats["shell"], parent, coll)
    screen = mesh_object("FaceScreen", sbm, pivot.copy(), mats["screen"], head, coll)
    lip = screen.modifiers.new("Lip", "SOLIDIFY")
    lip.thickness = p["screen_lip"]
    lip.offset = 1.0
    bounds = {"x0": sx0, "x1": sx1, "z0": sz0, "z1": sz1}
    screen["uv_aspect"] = (sx1 - sx0) / (sz1 - sz0)
    return head, screen, bounds


def eye_texture(p: dict[str, float], b: dict[str, float], size: int = 1024) -> bpy.types.Image:
    """Placeholder resting-eyes texture for the screen (stills and GLB viewers)."""
    img = bpy.data.images.new("FaceScreen_neutral", size, size, alpha=False)
    u = (np.arange(size) + 0.5) / size
    xx = b["x0"] + u * (b["x1"] - b["x0"])  # metres across the screen
    zz = b["z0"] + u * (b["z1"] - b["z0"])
    X, Z = np.meshgrid(xx, zz)
    eye_z = p["neck_top"] + p["eye_height"] * p["head_height"]
    glow = np.zeros_like(X)
    for side in (-1, 1):
        dx = (X - side * p["eye_spacing"]) / p["eye_rx"]
        dz = (Z - eye_z) / p["eye_rz"]
        d = (np.abs(dx) ** 2.4 + np.abs(dz) ** 2.4) ** (1 / 2.4)
        core = np.clip((1.0 - d) / 0.06, 0.0, 1.0)
        halo = 0.28 * np.exp(-np.clip(d - 1.0, 0.0, None) * 6.0) * (d > 1.0)
        glow = np.maximum(glow, core + halo)
    rows = np.arange(size)[:, None]
    scan = np.where((rows // 6) % 2 == 0, 1.0, 0.55)
    glow = glow * np.broadcast_to(scan, glow.shape)
    cyan = np.array([0.0, 0.75, 0.85])
    rgb = np.clip(glow[..., None] * cyan, 0.0, 1.0)
    rgba = np.concatenate([rgb, np.ones((size, size, 1))], axis=2)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.pack()
    return img


def screen_layout(p: dict[str, float], b: dict[str, float]) -> dict[str, float]:
    """Where the resting eyes sit in the screen's 0-1 UV square.

    The browser draws the eyes itself, so it needs the same numbers the
    placeholder texture uses: the eye centres and radii as UV fractions.
    """
    width, height = b["x1"] - b["x0"], b["z1"] - b["z0"]
    eye_z = p["neck_top"] + p["eye_height"] * p["head_height"]
    return {
        "uvAspect": round(width / height, 5),
        "eyeU": round(p["eye_spacing"] / width, 5),  # offset from the centre line, u = 0.5
        "eyeV": round((eye_z - b["z0"]) / height, 5),
        "eyeRadiusU": round(p["eye_rx"] / width, 5),
        "eyeRadiusV": round(p["eye_rz"] / height, 5),
    }


def wire_screen(mat: bpy.types.Material, img: bpy.types.Image) -> None:
    nt = mat.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.location = (-400, 0)
    nt.links.new(tex.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Emission Color"])


# --------------------------------------------------------------------------
# Body


def build_body(
    p: dict[str, float],
    mats: dict[str, bpy.types.Material],
    root: bpy.types.Object,
    coll: bpy.types.Collection,
) -> dict[str, bpy.types.Object]:
    """Build the body as rigid parts, each one smooth surface.

    Each part is lofted through a few cross-sections, and its end is buried
    in its neighbour so the outline runs unbroken across a joint.
    """
    shell, joint = mats["body"], mats["joint"]
    parts: dict[str, bpy.types.Object] = {}
    bs = p["body_scale"]
    gw, gd = p["groove_width"], p["groove_depth"]

    def part(
        name: str,
        bm: bmesh.types.BMesh,
        pivot: tuple[float, float, float],
        mat: bpy.types.Material,
        subdivide: bool = True,
    ) -> None:
        bmesh.ops.scale(bm, vec=(bs, bs, bs), verts=bm.verts)
        obj = mesh_object(name, bm, Vector(pivot) * bs, mat, root, coll)
        if subdivide:
            mod = obj.modifiers.new("Subdivision", "SUBSURF")
            mod.levels = mod.render_levels = 2
        parts[name] = obj

    def seamed(keys: list[Section], grooves: list[float]) -> list[Section]:
        return with_grooves(keys, grooves, gw, gd)

    # Neck: a short post between the chest and the head.
    neck = [sec(0, 0, z, 0.022) for z in (0.345, 0.33, 0.315, 0.30)]
    part("Neck", loft(neck, axis=DOWN), (0, 0, 0.315), joint)

    # Chest: a compact egg, widest just below the shoulders.
    chest = [
        sec(0, 0, 0.322, 0.030, 0.028),
        sec(0, 0, 0.314, 0.048, 0.040, 2.2),
        sec(0, -0.001, 0.295, 0.064, 0.052, 2.3),
        sec(0, -0.002, 0.265, 0.069, 0.057, 2.3, 0.006),
        sec(0, -0.001, 0.235, 0.062, 0.053, 2.3, 0.006),
        sec(0, 0, 0.212, 0.053, 0.047, 2.2),
        sec(0, 0, 0.203, 0.048, 0.043, 2.2),
    ]
    part("Chest", loft(seamed(chest, [0.078]), axis=DOWN), (0, 0, 0.207), shell)

    # Pelvis: a small pod under the belt, narrowing between the legs.
    pelvis = [
        sec(0, 0, 0.211, 0.046, 0.041, 2.2),
        sec(0, 0, 0.204, 0.052, 0.046, 2.2),
        sec(0, 0, 0.186, 0.054, 0.047, 2.2),
        sec(0, 0, 0.168, 0.044, 0.042),
        sec(0, 0, 0.152, 0.026, 0.030),
    ]
    part("Pelvis", loft(pelvis, axis=DOWN), (0, 0, 0.205), shell)

    for side, tag in ((-1, "R"), (1, "L")):

        def at(
            x: float, y: float, z: float, rx: float, ry: float | None = None, side: int = side
        ) -> Section:
            return sec(side * x, y, z, rx, ry)

        # Arm, held out from the side: a shoulder pad over a thin upper
        # arm, then a forearm that flares toward the wrist.
        shoulder = (side * 0.074, 0, 0.282)
        pad = [
            at(0.064, 0, 0.301, 0.008),
            at(0.068, 0, 0.297, 0.019),
            at(0.079, 0, 0.285, 0.023),
            at(0.088, 0, 0.275, 0.021),
            at(0.091, 0, 0.271, 0.015),
        ]
        part(f"ShoulderPad.{tag}", loft(pad), shoulder, shell)
        upper = [at(0.076, 0, 0.283, 0.013), at(0.105, 0, 0.238, 0.013)]
        part(f"UpperArm.{tag}", loft(upper, n=12), shoulder, joint)
        elbow = (side * 0.105, 0, 0.238)
        part(f"Elbow.{tag}", ball(0.0145, Vector(elbow)), elbow, joint, False)
        fore = [
            at(0.103, 0, 0.242, 0.012),
            at(0.108, 0, 0.234, 0.017),
            at(0.125, 0, 0.212, 0.022),
            at(0.140, 0, 0.192, 0.021),
            at(0.146, 0, 0.185, 0.014),
        ]
        part(f"Forearm.{tag}", loft(fore), elbow, shell)
        # Hand: a small mitten with a thumb pointing forward.
        wrist = (side * 0.145, 0, 0.187)
        hand = [
            at(0.144, 0, 0.189, 0.011, 0.013),
            at(0.154, -0.003, 0.174, 0.011, 0.019),
            at(0.162, -0.006, 0.161, 0.010, 0.019),
            at(0.167, -0.008, 0.152, 0.006, 0.012),
        ]
        part(f"Hand.{tag}", loft(hand), wrist, shell)
        thumb = [
            at(0.150, -0.010, 0.179, 0.0065),
            at(0.151, -0.025, 0.167, 0.006),
            at(0.152, -0.031, 0.160, 0.0035),
        ]
        part(f"Thumb.{tag}", loft(thumb, n=8), wrist, shell)

        # Leg: a hip joint, a short thigh, then a shin that flares like a
        # bell into a big boot.
        hip = (side * 0.046, 0, 0.172)
        part(f"Hip.{tag}", ball(0.021, Vector(hip)), hip, joint, False)
        thigh = [
            at(0.046, 0, 0.186, 0.012),
            at(0.047, 0, 0.179, 0.024),
            at(0.050, 0, 0.150, 0.026),
            at(0.053, 0, 0.126, 0.023),
            at(0.054, 0, 0.118, 0.018),
        ]
        part(f"Thigh.{tag}", loft(thigh), hip, shell)
        knee = (side * 0.054, 0, 0.122)
        part(f"Knee.{tag}", ball(0.020, Vector(knee)), knee, joint, False)
        cap = [
            at(0.054, -0.021, 0.137, 0.006, 0.003),
            at(0.054, -0.021, 0.132, 0.016, 0.007),
            at(0.054, -0.021, 0.122, 0.018, 0.009),
            at(0.054, -0.021, 0.112, 0.016, 0.007),
            at(0.054, -0.021, 0.107, 0.006, 0.003),
        ]
        part(f"KneeCap.{tag}", loft(cap, n=12, axis=DOWN), knee, shell)
        shin = [
            at(0.054, 0, 0.128, 0.020),
            at(0.055, 0, 0.118, 0.027),
            at(0.060, 0, 0.085, 0.034),
            at(0.064, 0, 0.055, 0.038),
            at(0.065, 0, 0.046, 0.034),
        ]
        part(f"Shin.{tag}", loft(shin), knee, shell)
        # Boot: horizontal slices that grow forward into a toe, with a flat
        # sole.
        boot = [
            at(0.064, 0, 0.060, 0.033, 0.034),
            at(0.065, -0.006, 0.048, 0.040, 0.047),
            at(0.066, -0.018, 0.030, 0.043, 0.061),
            at(0.067, -0.022, 0.010, 0.044, 0.067),
            at(0.067, -0.022, 0.001, 0.042, 0.065),
        ]
        part(f"Boot.{tag}", loft(boot, axis=DOWN), (side * 0.064, 0, 0.052), shell)
    return parts


# --------------------------------------------------------------------------
# Skeleton

# Bone name, parent, head and tail, in the same unscaled body coordinates as
# build_body. Side bones are listed once and mirrored to .L (+x) and .R.
CENTRE_BONES: list[
    tuple[str, str | None, tuple[float, float, float], tuple[float, float, float]]
] = [
    ("root", None, (0, 0, 0), (0, 0, 0.05)),
    ("hips", "root", (0, 0, 0.170), (0, 0, 0.205)),
    ("chest", "hips", (0, 0, 0.207), (0, 0, 0.300)),
    ("head", "chest", (0, 0, 0.315), (0, 0, 0.500)),
]
SIDE_BONES: list[tuple[str, str, tuple[float, float, float], tuple[float, float, float]]] = [
    ("upper_arm", "chest", (0.074, 0, 0.282), (0.105, 0, 0.238)),
    ("forearm", "upper_arm", (0.105, 0, 0.238), (0.145, 0, 0.187)),
    ("hand", "forearm", (0.145, 0, 0.187), (0.167, -0.008, 0.152)),
    ("thigh", "hips", (0.046, 0, 0.172), (0.054, 0, 0.122)),
    ("shin", "thigh", (0.054, 0, 0.122), (0.064, 0, 0.052)),
    ("foot", "shin", (0.064, 0, 0.052), (0.067, -0.060, 0.012)),
]
# Which bone carries each rigid part (the part name before its .L/.R tag).
PART_BONES: dict[str, str] = {
    "Head": "head",
    "Neck": "chest",
    "Chest": "chest",
    "Pelvis": "hips",
    "ShoulderPad": "upper_arm",
    "UpperArm": "upper_arm",
    "Elbow": "forearm",
    "Forearm": "forearm",
    "Hand": "hand",
    "Thumb": "hand",
    "Hip": "thigh",
    "Thigh": "thigh",
    "Knee": "shin",
    "KneeCap": "shin",
    "Shin": "shin",
    "Boot": "foot",
}


def build_rig(
    p: dict[str, float],
    parts: dict[str, bpy.types.Object],
    root: bpy.types.Object,
    coll: bpy.types.Collection,
) -> bpy.types.Object:
    """Add a 16-bone skeleton and hang every rigid part on one bone.

    No skin weights: each part is parented to a bone, so it moves as one
    piece and exports to glTF as a child node of that joint.
    """
    bs = p["body_scale"]
    data = bpy.data.armatures.new("RobotRig")
    rig = bpy.data.objects.new("RobotRig", data)
    coll.objects.link(rig)
    rig.parent = root
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, parent, head, tail in CENTRE_BONES:
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = Vector(head) * bs, Vector(tail) * bs
        if parent:
            bone.parent = data.edit_bones[parent]
    for side, tag in ((-1, "R"), (1, "L")):
        flip = Vector((side, 1, 1))
        for name, parent, head, tail in SIDE_BONES:
            bone = data.edit_bones.new(f"{name}.{tag}")
            bone.head, bone.tail = Vector(head) * flip * bs, Vector(tail) * flip * bs
            parent_name = parent if parent in ("chest", "hips") else f"{parent}.{tag}"
            bone.parent = data.edit_bones[parent_name]
    bpy.ops.object.mode_set(mode="OBJECT")

    for part_name, obj in parts.items():
        base, _, tag = part_name.partition(".")
        bone_name = PART_BONES[base] + (f".{tag}" if tag else "")
        bone = data.bones[bone_name]
        # A bone-parented object lives in the space of the bone's tail. Give
        # it a plain local transform there (no parent-inverse matrix), which
        # is the form the glTF exporter handles most reliably.
        world = Matrix.Translation(obj.location)
        bone_space = bone.matrix_local @ Matrix.Translation((0, bone.length, 0))
        obj.parent = rig
        obj.parent_type = "BONE"
        obj.parent_bone = bone_name
        obj.matrix_parent_inverse = Matrix.Identity(4)
        obj.matrix_basis = bone_space.inverted() @ world
    return rig


# --------------------------------------------------------------------------
# Animation clips

# A pose turns bones about world axes, in degrees, from the rest pose:
#   X  positive nods the head forward; negative swings an arm forward
#   Y  negative raises the left arm (+x side), positive raises the right
#   Z  positive turns toward the robot's left
# Each clip is a list of (frame, pose, lift): bones a pose leaves out are at
# rest, and lift raises the whole robot off the floor (metres). 24 frames
# is one second. The big head blocks arms raised straight up, so gestures
# go out to the side or forward.
Pose = dict[str, list[tuple[str, float]]]
FPS = 24

_WAVE_UP: Pose = {"upper_arm.R": [("Y", 78)], "head": [("Y", -6), ("Z", -6)]}
_THINK: Pose = {
    "head": [("Z", 14), ("Y", 9), ("X", -7)],
    "upper_arm.R": [("X", -35), ("Y", 10)],
    "forearm.R": [("X", -75)],
    "chest": [("Z", 4)],
}
_POINT: Pose = {
    "upper_arm.L": [("X", -62), ("Y", -18)],
    "forearm.L": [("X", -18)],
    "head": [("Z", 10), ("X", 4)],
    "chest": [("Z", 6)],
}
# Facing away, one arm up and out at an angle, looking up at what it shows.
_POINT_UP: Pose = {
    "root": [("Z", 180)],
    "upper_arm.R": [("Y", 114)],
    "forearm.R": [("Y", 12)],
    # He looks up at the target and leans his head away from the raised arm.
    "head": [("X", -16), ("Y", 26)],
}
_ARMS_OUT: Pose = {"upper_arm.L": [("Y", -55)], "upper_arm.R": [("Y", 55)], "head": [("X", -6)]}

CLIPS: dict[str, list[tuple[int, Pose, float]]] = {
    # A slow sway that loops: the last key equals the first.
    "idle": [
        (1, {}, 0.0),
        (
            37,
            {
                "chest": [("X", 1.5)],
                "head": [("Y", 2.5), ("X", -1.5)],
                "upper_arm.L": [("Y", -4)],
                "upper_arm.R": [("Y", 4)],
            },
            0.0,
        ),
        (73, {}, 0.0),
    ],
    "wave": [
        (1, {}, 0.0),
        (10, {**_WAVE_UP, "forearm.R": [("Y", 45)]}, 0.0),
        (16, {**_WAVE_UP, "forearm.R": [("Y", 70)]}, 0.0),
        (22, {**_WAVE_UP, "forearm.R": [("Y", 25)]}, 0.0),
        (28, {**_WAVE_UP, "forearm.R": [("Y", 70)]}, 0.0),
        (34, {**_WAVE_UP, "forearm.R": [("Y", 25)]}, 0.0),
        (40, {**_WAVE_UP, "forearm.R": [("Y", 45)]}, 0.0),
        (49, {}, 0.0),
    ],
    "think": [
        (1, {}, 0.0),
        (14, _THINK, 0.0),
        (46, {**_THINK, "head": [("Z", 16), ("Y", 11), ("X", -9)]}, 0.0),
        (61, {}, 0.0),
    ],
    "point": [
        (1, {}, 0.0),
        (10, _POINT, 0.0),
        (36, {**_POINT, "forearm.L": [("X", -12)]}, 0.0),
        (49, {}, 0.0),
    ],
    "nod": [
        (1, {}, 0.0),
        (8, {"head": [("X", 14)]}, 0.0),
        (15, {"head": [("X", -3)]}, 0.0),
        (22, {"head": [("X", 12)]}, 0.0),
        (31, {}, 0.0),
    ],
    "turn_point_up": [
        (1, {}, 0.0),
        (13, {"root": [("Z", 90)], "upper_arm.R": [("Y", 30)], "head": [("Y", 8)]}, 0.0),
        (25, _POINT_UP, 0.0),
        (37, {**_POINT_UP, "forearm.R": [("Y", 22)]}, 0.0),
        (49, _POINT_UP, 0.0),
        (61, {"root": [("Z", 90)], "upper_arm.R": [("Y", 30)]}, 0.0),
        (73, {}, 0.0),
    ],
    "happy_hop": [
        (1, {}, 0.0),
        (6, {"chest": [("X", 5)], "head": [("X", 5)]}, 0.0),
        (13, _ARMS_OUT, 0.045),
        (20, {"chest": [("X", 3)]}, 0.0),
        (25, _ARMS_OUT, 0.02),
        (30, {}, 0.0),
        (37, {}, 0.0),
    ],
}
WORLD_AXES = {"X": Vector((1, 0, 0)), "Y": Vector((0, 1, 0)), "Z": Vector((0, 0, 1))}


def pose_rotation(bone: bpy.types.Bone, turns: list[tuple[str, float]]) -> Quaternion:
    """The pose-bone rotation that applies the world-axis turns in order."""
    to_local = bone.matrix_local.to_3x3().inverted()
    rotation = Quaternion()
    for axis, degrees in turns:
        rotation = Quaternion(to_local @ WORLD_AXES[axis], math.radians(degrees)) @ rotation
    return rotation


def build_clips(rig: bpy.types.Object) -> list[str]:
    """Key every clip as its own Action, stashed on a muted NLA track.

    The glTF exporter writes one animation per stashed Action, by name.
    """
    anim = rig.animation_data_create()
    for name, keys in CLIPS.items():
        anim.action = bpy.data.actions.new(name)
        # Key every bone, so a clip never inherits a pose from another one.
        bones = [bone.name for bone in rig.data.bones]
        previous: dict[str, Quaternion] = {}
        for frame, pose, lift in keys:
            for bone_name in bones:
                pb = rig.pose.bones[bone_name]
                pb.rotation_mode = "QUATERNION"
                rotation = pose_rotation(pb.bone, pose.get(bone_name, []))
                if bone_name in previous and rotation.dot(previous[bone_name]) < 0:
                    rotation.negate()  # keep to the short way round
                previous[bone_name] = rotation
                pb.rotation_quaternion = rotation
                pb.keyframe_insert("rotation_quaternion", frame=frame)
            # The root bone points up, so its local y is the world's up.
            root = rig.pose.bones["root"]
            root.location = (0.0, lift, 0.0)
            root.keyframe_insert("location", frame=frame)
        action = anim.action
        anim.action = None
        track = anim.nla_tracks.new()
        track.name = name
        track.strips.new(name, 1, action)
        track.mute = True
    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion()
        pb.location = (0.0, 0.0, 0.0)
    return list(CLIPS)


def show_clip(name: str | None, frame: int = 1) -> None:
    """Pose the robot at a frame of one clip (``None`` for the rest pose)."""
    rig = bpy.data.objects["RobotRig"]
    rig.animation_data.action = bpy.data.actions[name] if name else None
    if name is None:
        for pb in rig.pose.bones:
            pb.rotation_quaternion = Quaternion()
            pb.location = (0.0, 0.0, 0.0)
    bpy.context.scene.frame_set(frame)


def export_glb(path: str, subdivision: int = 1, runtime: bool = False) -> str:
    """Export the robot (not the stage) as one GLB, with its animations.

    With ``runtime`` the placeholder eye texture is left out, because the web
    app draws the eyes with a shader, and the eye layout is written beside the
    file as ``<name>.layout.json``. A GLB with no embedded image also loads
    under the site's Content Security Policy, which blocks ``blob:`` fetches.
    """
    robot = bpy.data.collections["Robot"]
    nt = bpy.data.materials["FaceScreen"].node_tree
    emission = nt.nodes["Principled BSDF"].inputs["Emission Color"]
    eye_image = emission.links[0].from_socket if emission.links else None
    if runtime and eye_image is not None:
        nt.links.remove(emission.links[0])
        emission.default_value = (0.0, 0.0, 0.0, 1.0)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in robot.objects:
        obj.select_set(True)
        for mod in obj.modifiers:
            if mod.type == "SUBSURF":
                mod.levels = subdivision
    try:
        bpy.ops.export_scene.gltf(
            filepath=path,
            export_format="GLB",
            use_selection=True,
            export_apply=True,
            export_animations=True,
            export_cameras=False,
            export_lights=False,
        )
    finally:
        # Put the scene back even when the export fails, so later renders
        # keep their eyes and their smooth surfaces.
        for obj in robot.objects:
            for mod in obj.modifiers:
                if mod.type == "SUBSURF":
                    mod.levels = mod.render_levels
        if runtime and eye_image is not None:
            nt.links.new(eye_image, emission)
    if runtime:
        layout_path = path.rsplit(".", 1)[0] + ".layout.json"
        with open(layout_path, "w", encoding="utf-8") as fh:
            fh.write(bpy.context.scene["robot_screen_layout"] + "\n")
    return path


# --------------------------------------------------------------------------
# Lights, camera, floor


def build_stage(
    mats: dict[str, bpy.types.Material], world_rgb: tuple[float, float, float]
) -> bpy.types.Object:
    scene = bpy.context.scene
    stage = get_collection("Stage")

    def light(
        name: str,
        energy: float,
        loc: tuple[float, float, float],
        color: tuple[float, float, float],
        width: float,
        height: float,
    ) -> None:
        # Tall soft strips: on gloss black they read as long edge highlights.
        data = bpy.data.lights.new(name, "AREA")
        data.energy = energy
        data.color = color
        data.shape = "RECTANGLE"
        data.size, data.size_y = width, height
        obj = bpy.data.objects.new(name, data)
        obj.location = loc
        stage.objects.link(obj)
        direction = Vector((0, 0, 0.42)) - Vector(loc)
        obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    light("Key", 210, (-1.5, -1.9, 1.5), (1.0, 0.97, 0.94), 0.7, 2.6)
    light("Fill", 70, (1.9, -1.4, 0.9), (0.95, 0.97, 1.0), 0.9, 2.4)
    light("RimL", 230, (-1.4, 1.4, 1.2), (0.72, 0.87, 1.0), 0.5, 2.4)
    light("RimR", 230, (1.4, 1.4, 1.2), (0.72, 0.87, 1.0), 0.5, 2.4)
    light("Top", 140, (0, 0.1, 2.5), (1.0, 1.0, 1.0), 1.6, 1.6)

    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=6)
    mesh_object("Floor", bm, Vector((0, 0, 0)), mats["floor"], None, stage, smooth=False)

    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens = 150
    cam = bpy.data.objects.new("Camera", cam_data)
    cam.location = (0, -4.1, 0.40)
    cam.rotation_euler = (math.radians(90), 0, 0)
    stage.objects.link(cam)
    scene.camera = cam

    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    # The camera sees the backdrop colour; reflections see a dark studio,
    # so the glossy black reads as black with crisp highlights.
    seen = nt.nodes.new("ShaderNodeBackground")
    seen.name = "Backdrop"
    seen.inputs["Color"].default_value = (*world_rgb, 1.0)
    lit = nt.nodes.new("ShaderNodeBackground")
    lit.name = "Studio"
    # Dark floor rising to a pale ceiling, so curved black armour picks up
    # a soft sheen instead of only small light-shaped highlights.
    coord = nt.nodes.new("ShaderNodeTexCoord")
    split = nt.nodes.new("ShaderNodeSeparateXYZ")
    height = nt.nodes.new("ShaderNodeMath")
    height.operation = "MULTIPLY_ADD"
    height.inputs[1].default_value = 0.5
    height.inputs[2].default_value = 0.5
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    stops = ramp.color_ramp.elements
    stops[0].position, stops[0].color = 0.0, (0.004, 0.004, 0.005, 1.0)
    stops[1].position, stops[1].color = 1.0, (0.16, 0.18, 0.21, 1.0)
    mid = stops.new(0.55)
    mid.color = (0.02, 0.022, 0.026, 1.0)
    nt.links.new(coord.outputs["Generated"], split.inputs["Vector"])
    nt.links.new(split.outputs["Z"], height.inputs[0])
    nt.links.new(height.outputs["Value"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], lit.inputs["Color"])
    path = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMixShader")
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(path.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(lit.outputs["Background"], mix.inputs[1])
    nt.links.new(seen.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return cam


def set_background(rgb: tuple[float, float, float]) -> None:
    """Change the world and floor colour, for the dark-theme check."""
    bpy.context.scene.world.node_tree.nodes["Backdrop"].inputs["Color"].default_value = (*rgb, 1.0)
    floor = bpy.data.materials["Floor"].node_tree.nodes["Principled BSDF"]
    floor.inputs["Base Color"].default_value = (*rgb, 1.0)


# --------------------------------------------------------------------------
# Entry points


def build(params: dict[str, float] | None = None) -> dict[str, Any]:
    p = {**PARAMS, **(params or {})}
    p["neck_top"] *= p["body_scale"]
    clear_scene()
    mats = make_materials()
    coll = get_collection("Robot")
    root = bpy.data.objects.new("Robot", None)
    root.empty_display_type = "PLAIN_AXES"
    coll.objects.link(root)
    head, screen, bounds = build_head(p, mats, root, coll)
    wire_screen(mats["screen"], eye_texture(p, bounds))
    layout = screen_layout(p, bounds)
    bpy.context.scene["robot_screen_layout"] = json.dumps(layout)
    mats["screen"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = p[
        "eye_glow"
    ]
    parts = build_body(p, mats, root, coll)
    rig = build_rig(p, {"Head": head, **parts}, root, coll)
    clips = build_clips(rig)
    build_stage(mats, (0.42, 0.42, 0.44))
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.fps = FPS
    # World-only reflections: ray tracing mirrors the lit floor and the body
    # in the gloss, which turns the black armour into chrome.
    scene.eevee.use_raytracing = False
    scene.view_settings.view_transform = "AgX"
    bpy.context.view_layer.update()
    tris = 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in coll.objects:
        if obj.type == "MESH":
            ev = obj.evaluated_get(depsgraph).to_mesh()
            ev.calc_loop_triangles()
            tris += len(ev.loop_triangles)
            obj.evaluated_get(depsgraph).to_mesh_clear()
    return {
        "parts": sorted([head.name, screen.name, *parts]),
        "triangles": tris,
        "clips": clips,
        "screen_uv_aspect": screen["uv_aspect"],
        "screen_layout": layout,
    }


def render_views(out_dir: str, name: str, width: int = 640, height: int = 960) -> str:
    """Render front, three-quarter, side and back, and join them in one PNG."""
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.image_settings.file_format = "PNG"
    root = bpy.data.objects["Robot"]
    frames = []
    for i, angle in enumerate((0, -35, -90, 180)):
        root.rotation_euler = (0, 0, math.radians(angle))
        scene.render.filepath = f"{out_dir}/{name}_view{i}.png"
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(scene.render.filepath, check_existing=False)
        frames.append(np.array(img.pixels[:], dtype=np.float32).reshape(height, width, 4))
        bpy.data.images.remove(img)
    root.rotation_euler = (0, 0, 0)
    sheet = np.concatenate(frames, axis=1)
    out = bpy.data.images.new(f"{name}_sheet", width * 4, height, alpha=True)
    out.pixels.foreach_set(sheet.ravel())
    out.filepath_raw = f"{out_dir}/{name}_sheet.png"
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(out)
    return f"{out_dir}/{name}_sheet.png"
