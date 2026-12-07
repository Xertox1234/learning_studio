"""Build the tutor robot in Blender: a screen-faced head on an armoured body.

Run inside Blender (5.x), for example through the Blender MCP connector:

    exec(open("art/robot/build_robot.py").read())
    build()

The script clears the current scene, then builds every rigid part as a
named object whose origin sits at its joint, so the rig in phase 3 can
parent each part to one bone. All sizes are in metres and live in
``PARAMS``; change a number and re-run to adjust the design.

The look was set by the user's reference images: a monitor-style head
with antennas on angular white armour with dark and amber panels.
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
    # Head: a rounded box, wider than it is tall, like a small monitor.
    "head_width": 0.42,
    "head_depth": 0.30,
    "head_height": 0.32,
    "head_bottom": 0.428,  # z of the underside of the head
    "head_roundness": 3.4,  # 2 is an ellipsoid; higher is boxier
    # Face screen: a rounded rectangle on the front of the head.
    "screen_width": 0.335,
    "screen_height": 0.205,
    "screen_centre": 0.50,  # height of its centre, as a fraction of the head
    "screen_corner": 4.5,  # higher makes the corners sharper
    "screen_offset": 0.002,  # how far the screen sits proud of the shell
    "screen_lip": 0.005,  # thickness of the screen's raised edge
    # Eyes at rest, as fractions of the screen. The browser draws every
    # expression itself; these place its drawings and the still-render eyes.
    "eye_u": 0.20,  # each eye's distance from the centre line
    "eye_v": 0.50,  # height of the eye row above the bottom edge
    "eye_radius_v": 0.23,  # half-height of an eye
    "eye_glow": 2.2,  # emission strength in Blender
    # Body: chamfered armour blocks over a dark frame.
    "bevel": 0.0011,  # width of the chamfer on every armour edge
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


# A hull level: height, centre x, centre y, half-width, half-depth.
Level = tuple[float, float, float, float, float]


class Part:
    """One rigid part, made of flat-sided blocks in several materials.

    Blocks may overlap; each is a closed shell. ``finish`` turns the lot
    into one object with a chamfer on every sharp edge.
    """

    def __init__(self, name: str, pivot: tuple[float, float, float], mats: dict[str, Any]) -> None:
        self.name = name
        self.pivot = Vector(pivot)
        self.mats = mats
        self.bm = bmesh.new()
        self.slots: list[str] = []

    def _slot(self, key: str) -> int:
        if key not in self.slots:
            self.slots.append(key)
        return self.slots.index(key)

    def _skin(self, key: str, rings: list[list[Vector]]) -> None:
        """Join equal-sized rings into a closed shell with flat end caps."""
        index = self._slot(key)
        loops = [[self.bm.verts.new(co) for co in ring] for ring in rings]
        n = len(loops[0])
        faces = [self.bm.faces.new(list(reversed(loops[0]))), self.bm.faces.new(loops[-1])]
        for lower, upper in zip(loops, loops[1:]):
            for j in range(n):
                k = (j + 1) % n
                faces.append(self.bm.faces.new((lower[j], lower[k], upper[k], upper[j])))
        for face in faces:
            face.material_index = index

    def hull(
        self,
        key: str,
        levels: list[Level],
        chamfer: float = 0.006,
        frame: Matrix | None = None,
    ) -> None:
        """A block skinned through rectangular levels with cut corners.

        Levels run upward along z (or along the frame's z axis). Changing
        the centre or size between levels slopes and tapers the faces.
        """
        rings = []
        for z, cx, cy, hw, hd in levels:
            c = min(chamfer, hw * 0.8, hd * 0.8)
            if c <= 0:
                pts = [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]
            else:
                pts = [
                    (-hw + c, -hd),
                    (hw - c, -hd),
                    (hw, -hd + c),
                    (hw, hd - c),
                    (hw - c, hd),
                    (-hw + c, hd),
                    (-hw, hd - c),
                    (-hw, -hd + c),
                ]
            ring = [Vector((cx + x, cy + y, z)) for x, y in pts]
            rings.append([frame @ co for co in ring] if frame else ring)
        self._skin(key, rings)

    def box(
        self,
        key: str,
        centre: tuple[float, float, float],
        half: tuple[float, float, float],
        chamfer: float = 0.0,
    ) -> None:
        cx, cy, cz = centre
        hx, hy, hz = half
        self.hull(key, [(cz - hz, cx, cy, hx, hy), (cz + hz, cx, cy, hx, hy)], chamfer)

    def tube(
        self,
        key: str,
        levels: list[tuple[float, float]],
        frame: Matrix,
        sides: int = 12,
    ) -> None:
        """A many-sided column through (height, radius) levels along the frame's z."""
        rings = []
        for z, r in levels:
            ring = [
                Vector((r * math.cos(math.tau * i / sides), r * math.sin(math.tau * i / sides), z))
                for i in range(sides)
            ]
            rings.append([frame @ co for co in ring])
        self._skin(key, rings)

    def slats(
        self,
        centre: tuple[float, float, float],
        half: tuple[float, float, float],
        count: int,
        facing: str,
    ) -> None:
        """A glowing vent: an accent panel behind dark horizontal slats.

        ``facing`` is the axis the vent looks along: "y" (front or back) or
        "x" (a side). ``half`` is the vent's half-size; its thin axis is the
        facing one.
        """
        cx, cy, cz = centre
        hx, hy, hz = half
        self.box("accent", centre, half)
        step = 2 * hz / count
        for i in range(count):
            z = cz - hz + step * (i + 0.5)
            if facing == "y":
                self.box("frame", (cx, cy, z), (hx * 1.06, hy * 1.6, step * 0.22))
            else:
                self.box("frame", (cx, cy, z), (hx * 1.6, hy * 1.06, step * 0.22))

    def finish(
        self,
        parent: bpy.types.Object,
        coll: bpy.types.Collection,
        bevel: float,
    ) -> bpy.types.Object:
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        bmesh.ops.translate(self.bm, verts=self.bm.verts, vec=-self.pivot)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for key in self.slots:
            me.materials.append(self.mats[key])
        obj = bpy.data.objects.new(self.name, me)
        coll.objects.link(obj)
        obj.location = self.pivot - parent.location
        obj.parent = parent
        if bevel > 0:
            mod = obj.modifiers.new("Chamfer", "BEVEL")
            mod.width = bevel
            mod.segments = 1
            mod.limit_method = "ANGLE"
            mod.angle_limit = math.radians(35)
        return obj


def along_x(x: float, y: float, z: float, side: int) -> Matrix:
    """A frame whose z axis points outward along x from the given point."""
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(90 * side), 4, "Y")


def leaning(x: float, y: float, z: float, lean_x: float, lean_y: float = 0.0) -> Matrix:
    """A frame at a point whose z axis leans from upright, in degrees."""
    return (
        Matrix.Translation((x, y, z))
        @ Matrix.Rotation(math.radians(lean_x), 4, "Y")
        @ Matrix.Rotation(math.radians(lean_y), 4, "X")
    )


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
    # The head is glossy white plastic.
    shell = principled(
        "RobotShell",
        **{
            "Base Color": (0.80, 0.82, 0.85, 1.0),
            "Roughness": 0.28,
            "Coat Weight": 0.6,
            "Coat Roughness": 0.05,
        },
    )
    # Armour: satin off-white, with a slate-blue second colour.
    armour = principled("RobotArmour", **{"Base Color": (0.78, 0.80, 0.83, 1.0), "Roughness": 0.45})
    slate = principled("RobotSlate", **{"Base Color": (0.010, 0.032, 0.062, 1.0), "Roughness": 0.5})
    # The frame under the armour: dark, slightly metallic.
    frame = principled(
        "RobotFrame",
        **{"Base Color": (0.035, 0.038, 0.046, 1.0), "Metallic": 0.5, "Roughness": 0.5},
    )
    accent = principled(
        "RobotAccent",
        **{
            "Base Color": (0.80, 0.16, 0.005, 1.0),
            "Roughness": 0.4,
            "Emission Color": (1.0, 0.22, 0.01, 1.0),
            "Emission Strength": 0.12,
        },
    )
    light = principled(
        "RobotLight",
        **{
            "Base Color": (0.0, 0.25, 0.4, 1.0),
            "Roughness": 0.3,
            "Emission Color": (0.1, 0.7, 1.0, 1.0),
            "Emission Strength": 3.0,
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
    return {
        "shell": shell,
        "armour": armour,
        "slate": slate,
        "frame": frame,
        "accent": accent,
        "light": light,
        "screen": screen,
        "floor": floor,
    }


# --------------------------------------------------------------------------
# Head and face screen


def head_front(x: float, z: float, p: dict[str, float]) -> float:
    """The y of the head's front surface at (x, z), with z from its centre."""
    e = p["head_roundness"]
    a, b, c = p["head_width"] / 2, p["head_depth"] / 2, p["head_height"] / 2
    rest = max(1.0 - abs(x / a) ** e - abs(z / c) ** e, 0.0)
    return -b * rest ** (1 / e)


def screen_mesh(p: dict[str, float], rings: int = 5, spokes: int = 64) -> bmesh.types.BMesh:
    """The face screen: a rounded rectangle lying on the head's front."""
    bm = bmesh.new()
    hw, hh = p["screen_width"] / 2, p["screen_height"] / 2
    n = p["screen_corner"]
    cz = p["head_bottom"] + p["head_height"] * p["screen_centre"]
    mid = p["head_bottom"] + p["head_height"] / 2

    def point(r: float, i: int) -> Vector:
        a = math.tau * i / spokes
        ca, sa = math.cos(a), math.sin(a)
        x = r * hw * math.copysign(abs(ca) ** (2 / n), ca)
        z = cz + r * hh * math.copysign(abs(sa) ** (2 / n), sa)
        return Vector((x, head_front(x, z - mid, p) - p["screen_offset"], z))

    centre = bm.verts.new(point(0.0, 0))
    loops = [
        [bm.verts.new(point(ring / rings, i)) for i in range(spokes)]
        for ring in range(1, rings + 1)
    ]
    for i in range(spokes):
        k = (i + 1) % spokes
        bm.faces.new((centre, loops[0][k], loops[0][i]))
        for inner, outer in zip(loops, loops[1:]):
            bm.faces.new((inner[i], inner[k], outer[k], outer[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    if sum(f.normal.y for f in bm.faces) > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm


def build_head(
    p: dict[str, float],
    mats: dict[str, bpy.types.Material],
    parent: bpy.types.Object,
    coll: bpy.types.Collection,
) -> tuple[bpy.types.Object, bpy.types.Object, bpy.types.Object]:
    """The head shell, its face screen, and the ear caps and antennas."""
    e = p["head_roundness"]
    a, b, c = p["head_width"] / 2, p["head_depth"] / 2, p["head_height"] / 2
    mid = p["head_bottom"] + c
    pivot = Vector((0, 0, p["head_bottom"] - 0.008))

    # A cube pushed out onto a rounded box gives even quads on every side.
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=12, use_grid_fill=True)
    for v in bm.verts:
        d = v.co.normalized()
        scale = (abs(d.x / a) ** e + abs(d.y / b) ** e + abs(d.z / c) ** e) ** (-1 / e)
        v.co = d * scale + Vector((0, 0, mid))
    head = mesh_object("Head", bm, pivot, mats["shell"], parent, coll)

    sbm = screen_mesh(p)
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
    screen = mesh_object("FaceScreen", sbm, pivot.copy(), mats["screen"], head, coll)
    lip = screen.modifiers.new("Lip", "SOLIDIFY")
    lip.thickness = p["screen_lip"]
    lip.offset = 1.0
    screen["uv_aspect"] = (sx1 - sx0) / (sz1 - sz0)

    # Ear caps like headphone cups, and two antennas.
    gear = Part("HeadGear", tuple(pivot), mats)
    for side in (-1, 1):
        ear = along_x(side * (a - 0.006), 0.0, mid, side)
        gear.tube("slate", [(0.0, 0.066), (0.016, 0.066), (0.024, 0.056)], ear, sides=16)
        gear.tube("frame", [(0.022, 0.044), (0.030, 0.040)], ear, sides=16)
        gear.tube("accent", [(0.028, 0.020), (0.034, 0.017)], ear, sides=12)
        # Three ribs on each cup.
        for i in (-1, 0, 1):
            gear.box("armour", (side * (a + 0.012), i * 0.030, mid), (0.0085, 0.0045, 0.058), 0.002)
        stalk = leaning(side * 0.092, 0.012, mid + c - 0.012, side * 20.0, 6.0)
        gear.tube("slate", [(0.0, 0.020), (0.012, 0.018), (0.018, 0.011)], stalk, sides=10)
        gear.tube("frame", [(0.016, 0.0052), (0.082, 0.0040)], stalk, sides=8)
        gear.tube(
            "accent",
            [(0.078, 0.006), (0.084, 0.0125), (0.096, 0.0125), (0.102, 0.006)],
            stalk,
            sides=10,
        )
    # A collar plate under the chin hides the join with the neck.
    gear.hull(
        "slate",
        [
            (p["head_bottom"] - 0.008, 0, 0, 0.052, 0.046),
            (p["head_bottom"] + 0.016, 0, 0, 0.074, 0.062),
        ],
        0.014,
    )
    gear_obj = gear.finish(parent, coll, p["bevel"])
    return head, screen, gear_obj


def eye_texture(p: dict[str, float], aspect: float, size: int = 768) -> bpy.types.Image:
    """Resting eyes for still renders: two upright bars with scanlines."""
    height = max(int(round(size / aspect)), 2)
    img = bpy.data.images.new("FaceScreen_neutral", size, height, alpha=False)
    u = (np.arange(size) + 0.5) / size
    v = (np.arange(height) + 0.5) / height
    U, V = np.meshgrid(u, v)
    half_h = p["eye_radius_v"]
    half_w = half_h * 0.33 / aspect
    glow = np.zeros_like(U)
    for side in (-1, 1):
        du = np.abs(U - (0.5 + side * p["eye_u"])) / half_w
        dv = np.abs(V - p["eye_v"]) / half_h
        d = np.maximum(du, dv)
        glow = np.maximum(glow, np.clip((1.0 - d) / 0.08, 0.0, 1.0))
    rows = np.arange(height)[:, None]
    glow = glow * np.where((rows // 3) % 2 == 0, 1.0, 0.7)
    blue = np.array([0.05, 0.45, 1.0])
    rgb = np.clip(glow[..., None] * blue, 0.0, 1.0)
    rgba = np.concatenate([rgb, np.ones((height, size, 1))], axis=2)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.pack()
    return img


def screen_layout(p: dict[str, float], aspect: float) -> dict[str, float]:
    """Where the eyes sit on the screen, for the browser's own drawings."""
    return {
        "uvAspect": round(aspect, 5),
        "eyeU": p["eye_u"],
        "eyeV": p["eye_v"],
        "eyeRadiusV": p["eye_radius_v"],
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
    """Build the body as rigid armoured parts over a dark frame.

    Every part is a set of flat-sided blocks with cut corners: white and
    slate armour plates, a dark frame showing at the joints, amber vents
    and a few blue lights. Each part's origin sits at its joint.
    """
    parts: dict[str, bpy.types.Object] = {}

    def done(part: Part) -> None:
        parts[part.name] = part.finish(root, coll, p["bevel"])

    # ---- Chest: torso, waist, neck and backpack -------------------------
    chest = Part("Chest", (0, 0, 0.262), mats)
    # Waist: a narrow dark column with two rings.
    chest.hull("frame", [(0.256, 0, 0, 0.032, 0.026), (0.296, 0, 0, 0.036, 0.028)], 0.008)
    for z in (0.268, 0.281):
        chest.box("slate", (0, 0, z), (0.038, 0.030, 0.0035), 0.008)
    # Torso: narrow at the waist, widest at the shoulders, cut back on top.
    chest.hull(
        "armour",
        [
            (0.288, 0, 0.000, 0.044, 0.034),
            (0.322, 0, -0.002, 0.072, 0.048),
            (0.372, 0, -0.002, 0.084, 0.052),
            (0.396, 0, 0.002, 0.062, 0.042),
        ],
        0.014,
    )
    # Upper chest plate, jutting forward and sloping back toward the neck.
    chest.hull(
        "slate",
        [
            (0.332, 0, -0.050, 0.052, 0.010),
            (0.346, 0, -0.056, 0.060, 0.012),
            (0.378, 0, -0.052, 0.058, 0.012),
            (0.392, 0, -0.040, 0.044, 0.010),
        ],
        0.008,
    )
    # Hatch below it, with a light.
    chest.hull(
        "armour",
        [
            (0.292, 0, -0.038, 0.016, 0.008),
            (0.312, 0, -0.050, 0.024, 0.008),
            (0.334, 0, -0.052, 0.026, 0.008),
        ],
        0.005,
    )
    chest.box("light", (0, -0.0595, 0.318), (0.010, 0.0015, 0.0045), 0.0)
    chest.box("frame", (0, -0.0590, 0.302), (0.012, 0.0015, 0.0020), 0.0)
    for side in (-1, 1):
        # Chest vents either side of the centre line.
        chest.slats((side * 0.033, -0.0685, 0.362), (0.017, 0.0020, 0.011), 4, "y")
        # Rib plates on the flanks.
        chest.hull(
            "slate",
            [(0.300, side * 0.052, 0, 0.012, 0.030), (0.326, side * 0.070, 0, 0.008, 0.036)],
            0.006,
        )
        # Shoulder sockets.
        chest.tube(
            "frame", [(0.0, 0.020), (0.022, 0.018)], along_x(side * 0.070, 0, 0.372, side), 12
        )
        # Collar wings.
        chest.hull(
            "armour",
            [
                (0.392, side * 0.040, 0.004, 0.018, 0.030),
                (0.412, side * 0.044, 0.006, 0.012, 0.024),
            ],
            0.006,
        )
    # Neck: a dark column with a ring.
    chest.tube("frame", [(0.0, 0.024), (0.034, 0.021)], Matrix.Translation((0, 0.002, 0.392)), 10)
    chest.tube("slate", [(0.0, 0.027), (0.006, 0.027)], Matrix.Translation((0, 0.002, 0.404)), 10)
    # Backpack with two thrusters.
    chest.hull(
        "slate",
        [
            (0.306, 0, 0.056, 0.040, 0.016),
            (0.330, 0, 0.062, 0.050, 0.020),
            (0.378, 0, 0.060, 0.048, 0.018),
            (0.392, 0, 0.050, 0.036, 0.012),
        ],
        0.008,
    )
    chest.box("armour", (0, 0.0815, 0.356), (0.020, 0.0030, 0.016), 0.004)
    chest.slats((0, 0.0850, 0.356), (0.014, 0.0015, 0.010), 3, "y")
    for side in (-1, 1):
        nozzle = leaning(side * 0.028, 0.066, 0.312, 0.0, -160.0)
        chest.tube("frame", [(0.0, 0.012), (0.020, 0.016)], nozzle, 10)
        chest.tube("accent", [(0.016, 0.010), (0.019, 0.011)], nozzle, 10)
    done(chest)

    # ---- Pelvis: hip block and skirt armour ----------------------------
    pelvis = Part("Pelvis", (0, 0, 0.215), mats)
    pelvis.hull("frame", [(0.204, 0, 0, 0.040, 0.028), (0.262, 0, 0, 0.038, 0.028)], 0.010)
    # Centre block: a downward wedge.
    pelvis.hull(
        "armour",
        [
            (0.192, 0, -0.026, 0.008, 0.012),
            (0.222, 0, -0.034, 0.018, 0.012),
            (0.256, 0, -0.034, 0.021, 0.012),
        ],
        0.005,
    )
    pelvis.box("accent", (0, -0.0465, 0.246), (0.011, 0.0015, 0.0050), 0.0)
    pelvis.hull("slate", [(0.252, 0, 0, 0.046, 0.034), (0.264, 0, 0, 0.042, 0.032)], 0.010)
    for side in (-1, 1):
        # Front skirt plate, flaring forward at the bottom.
        pelvis.hull(
            "armour",
            [
                (0.204, side * 0.044, -0.040, 0.021, 0.006),
                (0.256, side * 0.042, -0.031, 0.019, 0.007),
            ],
            0.005,
        )
        pelvis.box("slate", (side * 0.044, -0.0430, 0.214), (0.014, 0.0030, 0.0040), 0.0)
        # Side skirt plate over the hip joint.
        pelvis.hull(
            "armour",
            [
                (0.200, side * 0.074, 0.002, 0.007, 0.032),
                (0.258, side * 0.064, 0.000, 0.008, 0.030),
            ],
            0.005,
        )
        pelvis.slats((side * 0.0815, 0.002, 0.226), (0.0015, 0.016, 0.009), 3, "x")
        # Rear skirt plate.
        pelvis.hull(
            "slate",
            [
                (0.204, side * 0.030, 0.038, 0.026, 0.006),
                (0.256, side * 0.028, 0.031, 0.024, 0.007),
            ],
            0.005,
        )
        pelvis.tube(
            "frame", [(0.0, 0.020), (0.018, 0.018)], along_x(side * 0.034, 0, 0.215, side), 12
        )
    done(pelvis)

    for side, tag in ((-1, "R"), (1, "L")):
        s = side

        # ---- Shoulder armour and upper arm ------------------------------
        upper = Part(f"UpperArm.{tag}", (s * 0.092, 0, 0.372), mats)
        upper.hull(
            "frame",
            [(0.300, s * 0.129, 0, 0.013, 0.014), (0.360, s * 0.103, 0, 0.015, 0.016)],
            0.004,
        )
        upper.box("slate", (s * 0.118, 0, 0.330), (0.017, 0.018, 0.012), 0.005)
        # Pauldron: a big cut block that overhangs the arm.
        upper.hull(
            "armour",
            [
                (0.338, s * 0.126, 0, 0.028, 0.040),
                (0.354, s * 0.124, 0, 0.038, 0.048),
                (0.394, s * 0.120, 0, 0.038, 0.048),
                (0.412, s * 0.110, 0, 0.026, 0.036),
            ],
            0.012,
        )
        upper.hull(
            "slate",
            [(0.408, s * 0.111, 0, 0.026, 0.034), (0.419, s * 0.108, 0, 0.018, 0.025)],
            0.008,
        )
        upper.slats((s * 0.1625, 0, 0.374), (0.0015, 0.028, 0.012), 4, "x")
        upper.box("slate", (s * 0.124, -0.0485, 0.374), (0.022, 0.0020, 0.013), 0.004)
        upper.box("accent", (s * 0.124, -0.0510, 0.374), (0.012, 0.0012, 0.0045), 0.0)
        upper.box("slate", (s * 0.124, 0.0485, 0.374), (0.022, 0.0020, 0.013), 0.004)
        done(upper)

        # ---- Forearm: elbow and gauntlet --------------------------------
        fore = Part(f"Forearm.{tag}", (s * 0.128, 0, 0.305), mats)
        fore.tube(
            "frame",
            [(-0.017, 0.016), (0.017, 0.016)],
            along_x(s * 0.128, 0, 0.305, 1) @ Matrix.Rotation(math.radians(90), 4, "X"),
            12,
        )
        fore.tube(
            "accent",
            [(-0.0185, 0.008), (0.0185, 0.008)],
            along_x(s * 0.128, 0, 0.305, 1) @ Matrix.Rotation(math.radians(90), 4, "X"),
            10,
        )
        fore.hull(
            "armour",
            [
                (0.228, s * 0.152, 0, 0.019, 0.020),
                (0.238, s * 0.150, 0, 0.026, 0.027),
                (0.272, s * 0.139, 0, 0.026, 0.027),
                (0.296, s * 0.131, 0, 0.018, 0.019),
            ],
            0.008,
        )
        # Outer guard plate and a stripe.
        fore.hull(
            "slate",
            [(0.236, s * 0.176, 0, 0.005, 0.021), (0.286, s * 0.160, 0, 0.005, 0.019)],
            0.003,
        )
        fore.box("accent", (s * 0.147, -0.0275, 0.250), (0.014, 0.0015, 0.0035), 0.0)
        fore.box("frame", (s * 0.143, -0.0275, 0.262), (0.014, 0.0015, 0.0015), 0.0)
        fore.box("slate", (s * 0.141, 0.0270, 0.262), (0.015, 0.0030, 0.016), 0.003)
        done(fore)

        # ---- Hand: a dark fist with a knuckle guard ---------------------
        hand = Part(f"Hand.{tag}", (s * 0.150, 0, 0.235), mats)
        hand.tube(
            "frame", [(0.0, 0.013), (0.012, 0.013)], Matrix.Translation((s * 0.151, 0, 0.222)), 10
        )
        hand.hull(
            "frame",
            [(0.190, s * 0.158, -0.004, 0.014, 0.017), (0.224, s * 0.153, -0.002, 0.015, 0.018)],
            0.005,
        )
        # Four finger plates across the front of the fist.
        for i in range(4):
            y = -0.0135 + i * 0.0085
            hand.box("slate", (s * 0.1745, y - 0.002, 0.203), (0.0030, 0.0036, 0.011), 0.001)
        hand.box("armour", (s * 0.166, -0.003, 0.2215), (0.008, 0.019, 0.0045), 0.003)
        # Thumb.
        hand.box("slate", (s * 0.150, -0.0225, 0.208), (0.0050, 0.0045, 0.010), 0.002)
        done(hand)

        # ---- Thigh ------------------------------------------------------
        thigh = Part(f"Thigh.{tag}", (s * 0.045, 0, 0.215), mats)
        thigh.hull(
            "frame",
            [(0.148, s * 0.056, 0, 0.018, 0.019), (0.218, s * 0.046, 0, 0.020, 0.021)],
            0.006,
        )
        thigh.hull(
            "armour",
            [
                (0.160, s * 0.056, -0.002, 0.024, 0.025),
                (0.196, s * 0.051, -0.002, 0.026, 0.027),
                (0.208, s * 0.049, -0.001, 0.022, 0.023),
            ],
            0.008,
        )
        thigh.box("slate", (s * 0.0795, -0.001, 0.182), (0.0030, 0.016, 0.013), 0.003)
        thigh.box("accent", (s * 0.053, -0.0290, 0.190), (0.012, 0.0012, 0.0030), 0.0)
        done(thigh)

        # ---- Shin: knee armour and a flared lower leg -------------------
        shin = Part(f"Shin.{tag}", (s * 0.056, 0, 0.150), mats)
        shin.tube("frame", [(-0.021, 0.019), (0.021, 0.019)], along_x(s * 0.056, 0, 0.150, 1), 12)
        shin.tube(
            "accent", [(-0.0225, 0.008), (0.0225, 0.008)], along_x(s * 0.056, 0, 0.150, 1), 10
        )
        shin.hull(
            "armour",
            [
                (0.040, s * 0.061, 0.000, 0.035, 0.038),
                (0.058, s * 0.061, 0.000, 0.036, 0.040),
                (0.100, s * 0.058, 0.000, 0.028, 0.030),
                (0.138, s * 0.056, 0.000, 0.022, 0.023),
            ],
            0.010,
        )
        # Knee plate: a wedge standing proud of the leg.
        shin.hull(
            "armour",
            [
                (0.122, s * 0.056, -0.028, 0.017, 0.008),
                (0.150, s * 0.056, -0.034, 0.021, 0.010),
                (0.176, s * 0.056, -0.028, 0.014, 0.007),
            ],
            0.005,
        )
        shin.box("slate", (s * 0.056, -0.0445, 0.150), (0.012, 0.0015, 0.0070), 0.002)
        # Shin plate down the front, and a thruster on the calf.
        shin.hull(
            "slate",
            [(0.050, s * 0.061, -0.040, 0.020, 0.005), (0.112, s * 0.058, -0.030, 0.012, 0.005)],
            0.004,
        )
        shin.box("accent", (s * 0.060, -0.0440, 0.074), (0.009, 0.0012, 0.0030), 0.0)
        shin.hull(
            "slate",
            [(0.052, s * 0.061, 0.040, 0.022, 0.008), (0.104, s * 0.058, 0.030, 0.016, 0.007)],
            0.004,
        )
        shin.slats((s * 0.060, 0.0475, 0.072), (0.013, 0.0015, 0.010), 3, "y")
        shin.box("slate", (s * (0.061 + 0.0365), 0, 0.066), (0.0030, 0.022, 0.016), 0.003)
        done(shin)

        # ---- Foot: an armoured boot with a toe cap and heel -------------
        foot = Part(f"Foot.{tag}", (s * 0.060, 0, 0.045), mats)
        foot.tube("frame", [(-0.024, 0.014), (0.024, 0.014)], along_x(s * 0.060, 0, 0.045, 1), 10)
        foot.hull(
            "frame",
            [(0.000, s * 0.062, -0.012, 0.035, 0.058), (0.010, s * 0.062, -0.012, 0.036, 0.060)],
            0.010,
        )
        foot.hull(
            "armour",
            [
                (0.008, s * 0.062, -0.012, 0.034, 0.054),
                (0.026, s * 0.062, -0.008, 0.033, 0.046),
                (0.042, s * 0.061, 0.002, 0.027, 0.030),
            ],
            0.010,
        )
        foot.hull(
            "slate",
            [(0.004, s * 0.062, -0.062, 0.028, 0.012), (0.030, s * 0.062, -0.052, 0.022, 0.010)],
            0.006,
        )
        foot.hull(
            "slate",
            [(0.004, s * 0.062, 0.040, 0.026, 0.012), (0.034, s * 0.062, 0.032, 0.020, 0.010)],
            0.006,
        )
        foot.box("accent", (s * 0.062, -0.0660, 0.020), (0.010, 0.0012, 0.0030), 0.0)
        done(foot)
    return parts


# --------------------------------------------------------------------------
# Skeleton

# Bone name, parent, head and tail, in the same coordinates as build_body.
# Side bones are listed once and mirrored to .L (+x) and .R.
CENTRE_BONES: list[
    tuple[str, str | None, tuple[float, float, float], tuple[float, float, float]]
] = [
    ("root", None, (0, 0, 0), (0, 0, 0.05)),
    ("hips", "root", (0, 0, 0.215), (0, 0, 0.262)),
    ("chest", "hips", (0, 0, 0.262), (0, 0, 0.395)),
    ("head", "chest", (0, 0, 0.420), (0, 0, 0.600)),
]
SIDE_BONES: list[tuple[str, str, tuple[float, float, float], tuple[float, float, float]]] = [
    ("upper_arm", "chest", (0.092, 0, 0.372), (0.128, 0, 0.305)),
    ("forearm", "upper_arm", (0.128, 0, 0.305), (0.150, 0, 0.235)),
    ("hand", "forearm", (0.150, 0, 0.235), (0.158, -0.006, 0.195)),
    ("thigh", "hips", (0.045, 0, 0.215), (0.056, 0, 0.150)),
    ("shin", "thigh", (0.056, 0, 0.150), (0.060, 0, 0.045)),
    ("foot", "shin", (0.060, 0, 0.045), (0.062, -0.060, 0.010)),
]
# Which bone carries each rigid part (the part name before its .L/.R tag).
PART_BONES: dict[str, str] = {
    "Head": "head",
    "HeadGear": "head",
    "Chest": "chest",
    "Pelvis": "hips",
    "UpperArm": "upper_arm",
    "Forearm": "forearm",
    "Hand": "hand",
    "Thigh": "thigh",
    "Shin": "shin",
    "Foot": "foot",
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
    data = bpy.data.armatures.new("RobotRig")
    rig = bpy.data.objects.new("RobotRig", data)
    coll.objects.link(rig)
    rig.parent = root
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, parent, head, tail in CENTRE_BONES:
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = Vector(head), Vector(tail)
        if parent:
            bone.parent = data.edit_bones[parent]
    for side, tag in ((-1, "R"), (1, "L")):
        flip = Vector((side, 1, 1))
        for name, parent, head, tail in SIDE_BONES:
            bone = data.edit_bones.new(f"{name}.{tag}")
            bone.head, bone.tail = Vector(head) * flip, Vector(tail) * flip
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

# The wide head leaves room for a raised hand only out to the side.
_WAVE_UP: Pose = {"upper_arm.R": [("Y", 80)], "head": [("Y", 7), ("Z", -6)]}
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
    "upper_arm.R": [("Y", 126)],
    "forearm.R": [("Y", 10)],
    # He looks up at the target and leans his head away from the raised arm.
    "head": [("X", -14), ("Y", 30)],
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
        (10, {**_WAVE_UP, "forearm.R": [("Y", 30)]}, 0.0),
        (16, {**_WAVE_UP, "forearm.R": [("Y", 48)]}, 0.0),
        (22, {**_WAVE_UP, "forearm.R": [("Y", 10)]}, 0.0),
        (28, {**_WAVE_UP, "forearm.R": [("Y", 48)]}, 0.0),
        (34, {**_WAVE_UP, "forearm.R": [("Y", 10)]}, 0.0),
        (40, {**_WAVE_UP, "forearm.R": [("Y", 30)]}, 0.0),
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
        (37, {**_POINT_UP, "forearm.R": [("Y", 20)]}, 0.0),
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
    clear_scene()
    mats = make_materials()
    coll = get_collection("Robot")
    root = bpy.data.objects.new("Robot", None)
    root.empty_display_type = "PLAIN_AXES"
    coll.objects.link(root)
    head, screen, gear = build_head(p, mats, root, coll)
    aspect = screen["uv_aspect"]
    wire_screen(mats["screen"], eye_texture(p, aspect))
    layout = screen_layout(p, aspect)
    bpy.context.scene["robot_screen_layout"] = json.dumps(layout)
    mats["screen"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = p[
        "eye_glow"
    ]
    parts = build_body(p, mats, root, coll)
    rig = build_rig(p, {"Head": head, "HeadGear": gear, **parts}, root, coll)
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
        "parts": sorted([head.name, screen.name, gear.name, *parts]),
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
