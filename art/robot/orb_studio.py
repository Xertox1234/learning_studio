"""Studio for Orb: grey seamless backdrop, rim light, matched cameras, Cycles."""

from __future__ import annotations

import math
from typing import Any

import bpy
from mathutils import Vector

OUT = "/Volumes/U34Bolt/learning_studio/robot2/renders/"

S: dict[str, Any] = {
    "samples": 96,
    "res": 960,
    "wall": 0.36,  # backdrop grey
    "spot": 0.0,  # light on the backdrop behind the robot
    "rim": 260.0,  # softbox behind, upper left
    "key": 0.0,  # dim softbox in front
    "world": 0.0,
}


def _obj(name: str, data: Any) -> bpy.types.Object:
    old = bpy.data.objects.get(name)
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _look(obj: bpy.types.Object, target: tuple[float, float, float]) -> None:
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def studio(params: dict[str, Any] | None = None) -> None:
    if params:
        S.update(params)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = S["samples"]
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for device in prefs.devices:
            device.use = True
        scene.cycles.device = "GPU"
    except (KeyError, TypeError, AttributeError) as error:
        # No Metal GPU (another machine): Cycles falls back to the CPU.
        print(f"orb_studio: rendering on the CPU ({error})")
    scene.render.resolution_x = scene.render.resolution_y = S["res"]
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    bpy.context.view_layer.material_override = None

    # The world is seen only in reflections: dark above, lighter below (a bright studio floor),
    # blended smoothly so no horizon line shows on the glossy parts.
    world = scene.world or bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    tree = world.node_tree
    tree.nodes.clear()
    coord = tree.nodes.new("ShaderNodeTexCoord")
    sep = tree.nodes.new("ShaderNodeSeparateXYZ")
    tree.links.new(coord.outputs["Generated"], sep.inputs[0])
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "EASE"
    low, high = S.get("world_low", 0.42), S.get("world_high", 0.10)
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (low, low, low, 1)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (high, high, high, 1)
    remap = tree.nodes.new("ShaderNodeMath")
    remap.operation = "MULTIPLY_ADD"
    remap.inputs[1].default_value = 0.5
    remap.inputs[2].default_value = 0.5
    tree.links.new(sep.outputs["Z"], remap.inputs[0])
    tree.links.new(remap.outputs[0], ramp.inputs["Fac"])
    bg = tree.nodes.new("ShaderNodeBackground")
    tree.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    out = tree.nodes.new("ShaderNodeOutputWorld")
    tree.links.new(bg.outputs[0], out.inputs["Surface"])
    world.cycles_visibility.camera = False
    world.cycles_visibility.diffuse = False

    # Seamless backdrop: floor sweeping up into a wall.
    import bmesh

    bm = bmesh.new()
    width, depth, height, radius, steps = 30.0, 6.0, 14.0, 3.0, 16
    pts = [(-8.0, 0.0), (depth - radius, 0.0)]
    for i in range(1, steps + 1):
        a = math.pi / 2 * i / steps
        pts.append((depth - radius + radius * math.sin(a), radius - radius * math.cos(a)))
    pts.append((depth, height))
    rows = [(bm.verts.new((-width / 2, y, z)), bm.verts.new((width / 2, y, z))) for y, z in pts]
    for (a, b), (c, d) in zip(rows, rows[1:]):
        bm.faces.new((a, b, d, c))
    mesh = bpy.data.meshes.new("Backdrop")
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    backdrop = _obj("Backdrop", mesh)
    backdrop.visible_glossy = False
    mat = bpy.data.materials.get("BackdropGrey") or bpy.data.materials.new("BackdropGrey")
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    # A grey vignette fixed to the picture frame, like the reference's backdrop.
    coord = tree.nodes.new("ShaderNodeTexCoord")
    offset = tree.nodes.new("ShaderNodeVectorMath")
    offset.operation = "SUBTRACT"
    offset.inputs[1].default_value = (*S.get("vignette_at", (0.5, 0.52)), 0.0)
    tree.links.new(coord.outputs["Window"], offset.inputs[0])
    length = tree.nodes.new("ShaderNodeVectorMath")
    length.operation = "LENGTH"
    tree.links.new(offset.outputs[0], length.inputs[0])
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "EASE"
    inner, outer = S.get("vignette", (0.50, 0.075))
    ramp.color_ramp.elements[0].position = S.get("vignette_r0", 0.12)
    ramp.color_ramp.elements[0].color = (inner, inner, inner, 1)
    ramp.color_ramp.elements[1].position = S.get("vignette_r1", 0.72)
    ramp.color_ramp.elements[1].color = (outer, outer, outer, 1)
    tree.links.new(length.outputs["Value"], ramp.inputs["Fac"])
    emit = tree.nodes.new("ShaderNodeEmission")
    tree.links.new(ramp.outputs["Color"], emit.inputs["Color"])
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(emit.outputs[0], out.inputs["Surface"])
    mesh.materials.append(mat)

    # Soft contact shadow: a dark disc that fades out, just above the floor.
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    size = S.get("shadow_size", 0.26)
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    face = bm.faces.new(
        [bm.verts.new((x * size, y * size * 0.8 - 0.01, 0.003)) for x, y in corners]
    )
    for loop, (x, y) in zip(face.loops, corners):
        loop[uv_layer].uv = (0.5 + x / 2, 0.5 + y / 2)
    shadow_mesh = bpy.data.meshes.new("ContactShadow")
    bm.to_mesh(shadow_mesh)
    bm.free()
    shadow = _obj("ContactShadow", shadow_mesh)
    shadow.visible_glossy = False
    smat = bpy.data.materials.get("ContactShadow") or bpy.data.materials.new("ContactShadow")
    smat.use_nodes = True
    tree = smat.node_tree
    tree.nodes.clear()
    grad = tree.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = "SPHERICAL"
    uv = tree.nodes.new("ShaderNodeUVMap")
    mapping = tree.nodes.new("ShaderNodeMapping")
    mapping.inputs["Location"].default_value = (-1, -1, 0)
    mapping.inputs["Scale"].default_value = (2, 2, 1)
    tree.links.new(uv.outputs["UV"], mapping.inputs["Vector"])
    tree.links.new(mapping.outputs[0], grad.inputs["Vector"])
    power = tree.nodes.new("ShaderNodeMath")
    power.operation = "MULTIPLY"
    power.inputs[1].default_value = S.get("shadow", 0.85)
    tree.links.new(grad.outputs["Fac"], power.inputs[0])
    dark = tree.nodes.new("ShaderNodeEmission")
    dark.inputs["Color"].default_value = (0.01, 0.01, 0.01, 1)
    clear = tree.nodes.new("ShaderNodeBsdfTransparent")
    mix = tree.nodes.new("ShaderNodeMixShader")
    tree.links.new(power.outputs[0], mix.inputs["Fac"])
    tree.links.new(clear.outputs[0], mix.inputs[1])
    tree.links.new(dark.outputs[0], mix.inputs[2])
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(mix.outputs[0], out.inputs["Surface"])
    shadow_mesh.materials.append(smat)
    del backdrop

    spot = bpy.data.lights.new("BackSpot", "SPOT")
    spot.energy = S["spot"]
    spot.spot_size = math.radians(S.get("spot_size", 75))
    spot.spot_blend = 1.0
    spot.shadow_soft_size = 1.5
    obj = _obj("BackSpot", spot)
    obj.visible_glossy = False
    obj.location = S.get("spot_loc", (0.0, -1.5, 5.0))
    _look(obj, S.get("spot_at", (0.0, 3.0, 0.6)))

    rim = bpy.data.lights.new("RimBox", "AREA")
    rim.energy = S["rim"]
    rim.shape = "RECTANGLE"
    rim.size, rim.size_y = S.get("rim_size", (2.2, 2.2))
    obj = _obj("RimBox", rim)
    obj.visible_diffuse = False  # seen only as a reflection: it must not light the floor
    obj.location = S.get("rim_loc", (-2.2, 2.4, 2.6))
    _look(obj, (0, 0, 0.7))

    key = bpy.data.lights.new("KeyBox", "AREA")
    key.energy = S["key"]
    key.shape = "RECTANGLE"
    key.size, key.size_y = S.get("key_size", (5.0, 5.0))
    obj = _obj("KeyBox", key)
    obj.visible_diffuse = S.get("key_diffuse", True)
    obj.visible_glossy = S.get("key_glossy", False)

    # Reflection-only softboxes: (location, size, energy), each aimed at the head.
    for old in [o for o in bpy.data.objects if o.name.startswith("ReflBox")]:
        bpy.data.objects.remove(old, do_unlink=True)
    for i, (loc, size, energy) in enumerate(S.get("refl", [])):
        box = bpy.data.lights.new(f"ReflBox{i}", "AREA")
        box.energy = energy
        box.shape = "RECTANGLE"
        box.size, box.size_y = size
        obj = _obj(f"ReflBox{i}", box)
        obj.location = loc
        obj.visible_diffuse = False
        _look(obj, (0, 0, 0.7))
    obj.location = S.get("key_loc", (2.0, -3.5, 2.6))
    _look(obj, (0, 0, 0.6))

    # Fill for matte parts (the jacket). It lights cloth and never shows in the gloss.
    for old in [o for o in bpy.data.objects if o.name.startswith("ClothFill")]:
        bpy.data.objects.remove(old, do_unlink=True)
    if S.get("cloth_fill"):
        fill = bpy.data.lights.new("ClothFill", "AREA")
        fill.energy = S["cloth_fill"]
        fill.shape = "RECTANGLE"
        fill.size, fill.size_y = 3.0, 3.0
        obj = _obj("ClothFill", fill)
        obj.location = S.get("cloth_fill_loc", (1.5, -3.5, 1.3))
        obj.visible_glossy = False
        _look(obj, (0, 0, 0.4))

    cam = bpy.data.cameras.new("StudioCam")
    scene.camera = _obj("StudioCam", cam)


def shot(
    name: str,
    yaw: float = 0.0,
    cam_height: float = 0.6,
    distance: float = 5.0,
    lens: float = 85.0,
    target: tuple[float, float, float] = (0.0, 0.0, 0.5),
    shift: tuple[float, float] = (0.0, 0.0),
    roll: float = 0.0,
    samples: int | None = None,
    res: int | None = None,
) -> str:
    """Render the robot turned by yaw degrees (positive turns its face to the viewer's right)."""
    scene = bpy.context.scene
    cam = scene.camera
    cam.data.lens = lens
    cam.location = (target[0], -distance, cam_height)
    _look(cam, target)
    # Roll the camera about its own line of sight; positive turns the picture anticlockwise.
    cam.rotation_euler.rotate_axis("Z", -math.radians(roll))
    cam.data.shift_x, cam.data.shift_y = shift
    bpy.data.objects["Orb"].rotation_euler = (0, 0, math.radians(yaw))
    if samples:
        scene.cycles.samples = samples
    if res:
        scene.render.resolution_x = scene.render.resolution_y = res
    scene.render.filepath = f"{OUT}{name}.png"
    bpy.ops.render.render(write_still=True)
    return scene.render.filepath


def rim_glow(
    strength: float = 1.0,
    start: float = 0.80,
    bounce: float = 0.0,
    low: float = -0.55,
    side: float = 0.0,
    material: str = "OrbShell",
) -> None:
    """Fake the bright wraparound backdrop: glow where the shell turns edge-on and faces up.

    A render-only trick. Call it after build(); strength 0 switches it off.
    """
    mat = bpy.data.materials[material]
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    for node in [n for n in nodes if n.name.startswith("OrbRim")]:
        nodes.remove(node)
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Emission Strength"].default_value = 0.0
    if strength <= 0 and bounce <= 0:
        return
    facing = nodes.new("ShaderNodeLayerWeight")
    facing.name = "OrbRimFacing"
    facing.inputs["Blend"].default_value = 0.5
    edge = nodes.new("ShaderNodeMapRange")
    edge.name = "OrbRimEdge"
    edge.interpolation_type = "SMOOTHSTEP"
    edge.inputs["From Min"].default_value = start
    edge.inputs["From Max"].default_value = 1.0
    geometry = nodes.new("ShaderNodeNewGeometry")
    geometry.name = "OrbRimGeometry"
    split = nodes.new("ShaderNodeSeparateXYZ")
    split.name = "OrbRimSplit"
    up = nodes.new("ShaderNodeMapRange")
    up.name = "OrbRimUp"
    up.interpolation_type = "SMOOTHSTEP"
    up.inputs["From Min"].default_value = low  # how far below the equator the rim reaches
    up.inputs["From Max"].default_value = 0.05
    mix = nodes.new("ShaderNodeMath")
    mix.name = "OrbRimMix"
    mix.operation = "MULTIPLY"
    links.new(facing.outputs["Facing"], edge.inputs["Value"])
    links.new(geometry.outputs["Normal"], split.inputs["Vector"])
    links.new(split.outputs["Z"], up.inputs["Value"])
    links.new(edge.outputs["Result"], mix.inputs[0])
    # side: -1..1 fades the glow out on one side of the head (+ keeps the +X side, - the -X side).
    lean = nodes.new("ShaderNodeMapRange")
    lean.name = "OrbRimLean"
    lean.interpolation_type = "SMOOTHSTEP"
    lean.inputs["From Min"].default_value = -0.7 if side >= 0 else 0.7
    lean.inputs["From Max"].default_value = 0.5 if side >= 0 else -0.5
    lean.inputs["To Min"].default_value = 1.0 - abs(side)
    links.new(split.outputs["X"], lean.inputs["Value"])
    both = nodes.new("ShaderNodeMath")
    both.name = "OrbRimBoth"
    both.operation = "MULTIPLY"
    links.new(up.outputs["Result"], both.inputs[0])
    links.new(lean.outputs["Result"], both.inputs[1])
    links.new(both.outputs["Value"], mix.inputs[1])
    gain = nodes.new("ShaderNodeMath")
    gain.name = "OrbRimGain"
    gain.operation = "MULTIPLY"
    gain.inputs[1].default_value = strength
    links.new(mix.outputs["Value"], gain.inputs[0])
    # Floor bounce: a faint grey lift on the underside, as a white floor would give.
    down = nodes.new("ShaderNodeMapRange")
    down.name = "OrbRimDown"
    down.interpolation_type = "SMOOTHSTEP"
    down.inputs["From Min"].default_value = 0.05
    down.inputs["From Max"].default_value = -0.75
    down.inputs["To Max"].default_value = bounce
    links.new(split.outputs["Z"], down.inputs["Value"])
    total = nodes.new("ShaderNodeMath")
    total.name = "OrbRimTotal"
    total.operation = "ADD"
    links.new(gain.outputs["Value"], total.inputs[0])
    links.new(down.outputs["Result"], total.inputs[1])
    bsdf.inputs["Emission Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    links.new(total.outputs["Value"], bsdf.inputs["Emission Strength"])


# --- the reference shots -----------------------------------------------------
# Settings that reproduce the comparison renders against the owner's reference images
# (front three-quarter and back). Each shot has its own lights because the camera swaps sides.
# They were chosen by score: mean brightness difference inside the outline, after aligning on the head.

# Passed to build(): hips swayed to one side, and the face opening bevelled down to the glass.
# build() keeps options from one call to the next, so "fist" is named here to switch it back off.
REFERENCE_BUILD = {
    "hip_sway": -0.018,
    "open_r": 0.86,
    "bevel_in": 0.765,
    "glass_r": 0.93,
    "fist": False,
}

_SOFTBOXES = [
    ((3.6, 2.2, 0.9), (1.2, 4), 40),
    ((-1.6, -4.0, 1.7), (1.5, 3.2), 5),
    ((1.2, -4.0, 1.7), (1.5, 3.2), 5),
]
_BACKDROP = {
    "vignette": (0.62, 0.06),
    "vignette_r1": 0.74,
    "rim_loc": (-2.6, 4.0, 5.0),
    "rim_size": (6, 6),
    "world_low": 0.17,
    "world_high": 0.04,
    "shadow": 0.45,
}

FRONT = {
    # No rim lamp: the glow on the shell stands in for it.
    "studio": {**_BACKDROP, "rim": 0, "refl": [((-3.8, 2.2, 1.0), (1.2, 4), 110), *_SOFTBOXES]},
    "pose": {
        "head": (-7, 0.5, 0),
        "shoulder.L": (0, -46, 0),
        "shoulder.R": (0, 42, 0),
        "elbow.L": (-10, 12, 0),
        "elbow.R": (-10, -12, 0),
        "hand.L": (0, 0, 80),
        "hand.R": (0, 0, -80),
        "leg.L": (0, -9, 8),
        "leg.R": (0, 4, -26),
    },
    "shot": {"yaw": 11, "distance": 2.0, "lens": 57, "cam_height": 1.08, "target": (0, 0, 0.535)},
    "rim_glow": {"strength": 5.0, "start": 0.50, "low": 0.0, "side": 0.9},
}

BACK = {
    "studio": {**_BACKDROP, "rim": 1000, "refl": [((-3.8, 2.2, 1.0), (1.2, 4), 300), *_SOFTBOXES]},
    "pose": {
        "head": (0, -0.7, 0),
        "shoulder.R": (0, 40, 0),
        "elbow.R": (0, 8, 0),
        "hand.R": (0, -50, -60),
        "shoulder.L": (-60, -6, 0),
        "elbow.L": (-30, 0, 0),
        "leg.L": (-4, -10, 4),
        "leg.R": (10, 16, -40),
    },
    "shot": {
        "yaw": 154,
        "distance": 1.5,
        "lens": 43,
        "cam_height": 0.32,
        "target": (0, 0, 0.55),
        "shift": (0.02, 0.0),
    },
    "rim_glow": {"strength": 4.0, "start": 0.70, "low": -0.85},
}


# Reference 4: straight on, fists raised beside the chest. Found the same way, plus a check
# that the eyes land where the reference has them. The head leans on the neck and the torso
# leans back the other way, so the head stays over the body while the eyes tilt.
CHEST = {
    "build": {"fist": True},
    # studio() moves the last softbox to the key position, so the second entry is written there.
    "studio": {
        **_BACKDROP,
        "rim": 0,
        "world_high": 0.18,
        "refl": [((-3.8, 2.2, 1.0), (1.2, 4), 60), ((2.0, -3.5, 2.6), (1.2, 4), 10)],
    },
    "pose": {
        "torso": (0, 3, 0),
        "head": (-5.5, -8, -9),
        "shoulder.L": (-20, -30, 30),
        "shoulder.R": (-20, 30, -30),
        "elbow.L": (-120, 0, 0),
        "elbow.R": (-120, 0, 0),
        "leg.L": (0, 3, 8),
        "leg.R": (0, -4, -8),
    },
    "shot": {
        "yaw": 0,
        "distance": 1.6,
        "lens": 55.5,
        "cam_height": 1.22,
        "target": (0, 0, 0.535),
        "shift": (-0.015, 0.0146),
    },
    "rim_glow": {"strength": 2.5, "start": 0.50, "low": -0.85},
}

# Reference 3: seen from above and close, mid-stride, the picture rolled. Scored on outline
# and on where the eyes land. The reference's leg bends at a knee that Orb's rigid leg lacks.
TOP = {
    # FRONT's softboxes at two fifths of their strength, which the brightness score prefers here.
    "studio": {
        **_BACKDROP,
        "rim": 0,
        "refl": [(loc, size, energy * 0.4) for loc, size, energy in FRONT["studio"]["refl"]],
    },
    "pose": {
        "head": (-12, 8, -27),
        "shoulder.L": (0, -20, 0),
        "shoulder.R": (0, 75, 0),
        "elbow.L": (-20, 0, 0),
        "elbow.R": (-20, 0, 0),
        "leg.L": (-20, -6, 0),
        "leg.R": (20, 6, 30),
        "foot.R": (0, 0, 30),
    },
    "shot": {
        "yaw": -15,
        "distance": 0.75,
        "lens": 34,
        "cam_height": 1.25,
        "target": (0, 0, 0.62),
        "shift": (0.045, 0.0),
        "roll": 12,
    },
    "rim_glow": {"strength": 1.2, "start": 0.75, "low": 0.0, "side": 0.9},
}


def reference_shot(
    name: str, preset: dict[str, Any], build: Any, pose: Any, samples: int = 256, res: int = 1024
) -> str:
    """Build, light, pose and render one reference shot. `build` and `pose` come from build_orb.py."""
    build({**REFERENCE_BUILD, **preset.get("build", {})})
    studio({"samples": samples, "res": res, **preset["studio"]})
    pose(preset["pose"])
    rim_glow(**preset["rim_glow"])
    return shot(name, **preset["shot"])
