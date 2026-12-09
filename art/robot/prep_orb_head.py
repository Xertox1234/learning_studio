"""Prepare Orb's helmet head from the owner's sculpted model.

Run inside Blender:  exec(compile(open(path).read(), path, "exec")); prepare()

The source is one textured mesh of a helmet head on a neck and collar (about 1.9 million
triangles). This script sorts its faces into shell, visor glass and eyes by reading the
model's own colour texture, thins the mesh, cuts the neck and collar off, and saves the result
as "OrbHeadSource" in a small .blend that build_orb.py loads. The saved mesh is centred on the
head's middle and measured in head radii, facing -Y. Material slots: 0 shell, 1 glass. The
object's "eye_L" and "eye_R" properties say where the eyes are.

Neither the source model nor the result is in git; both live on the external drive.
"""

from __future__ import annotations

from typing import Any

import bmesh
import bpy
import numpy as np

FOLDER = "/Volumes/U34Bolt/learning_studio/robot2"
SOURCE = f"{FOLDER}/ref_head_model/tripo_convert_19831f27-0d10-4e06-8f36-78cf2cd90085.fbx"
RESULT = f"{FOLDER}/assets/orb_head.blend"

# Measured on the source model, in its own units (it faces -Y and stands on z = 0).
CENTRE = (-0.053, 0.0, 0.64)  # middle of the helmet; the model is not centred on x
HEAD_SIZE = 0.665  # the helmet's width without ears, height and depth, averaged
NECK_CUT = 0.295  # just under the chin; everything below is neck and collar
KEEP = 0.10  # share of the triangles kept
TIDY = 4  # passes that straighten the line between glass and shell
SMOOTH_GLASS = 14  # smoothing passes over the visor glass
SMOOTH_ALL = 2  # smoothing passes over the whole helmet

# The grid the visor is traced on: the model's front, seen along y.
_X0, _Z0, _CELL, _N = -0.36, 0.30, 0.004, 160

Grid = Any  # a square numpy array of booleans


def _grow(a: Grid) -> Grid:
    b = a.copy()
    b[1:] |= a[:-1]
    b[:-1] |= a[1:]
    b[:, 1:] |= a[:, :-1]
    b[:, :-1] |= a[:, 1:]
    return b


def _shrink(a: Grid) -> Grid:
    return ~_grow(~a)


def _flood(seed: Grid, allowed: Grid) -> Grid:
    cur = seed & allowed
    while True:
        nxt = _grow(cur) & allowed
        if (nxt == cur).all():
            return cur
        cur = nxt


def sort_faces(mesh: bpy.types.Mesh, image: bpy.types.Image) -> Any:
    """A material slot for every triangle: 0 shell, 1 visor glass, 2 eyes."""
    faces = len(mesh.polygons)
    uv = np.empty(len(mesh.loops) * 2, dtype=np.float32)
    mesh.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(faces, 3, 2).mean(axis=1)
    width, height = image.size
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(height, width, 4)
    px = np.clip((uv[:, 0] % 1.0 * width).astype(int), 0, width - 1)
    py = np.clip((uv[:, 1] % 1.0 * height).astype(int), 0, height - 1)
    colour = pixels[py, px, :3]
    light = colour.mean(axis=1)
    vivid = colour.max(axis=1) - colour.min(axis=1)
    centre = np.empty(faces * 3, dtype=np.float32)
    mesh.polygons.foreach_get("center", centre)
    centre = centre.reshape(faces, 3)

    gi = ((centre[:, 0] - _X0) / _CELL).astype(int)
    gj = ((centre[:, 2] - _Z0) / _CELL).astype(int)
    front = (centre[:, 1] < -0.1) & (gi >= 0) & (gi < _N) & (gj >= 0) & (gj < _N)
    dark = front & (light < 0.3)
    grid = np.zeros((_N, _N), bool)
    grid[gj[dark], gi[dark]] = True
    # The visor is the dark patch round a point between the eyes. Shrinking first cuts it free
    # of the thin dark gasket outside its rim.
    core = grid
    for _ in range(3):
        core = _shrink(core)
    seed = np.zeros_like(grid)
    sj, si = int((0.60 - _Z0) / _CELL), int((CENTRE[0] - _X0) / _CELL)
    seed[sj - 3 : sj + 4, si - 3 : si + 4] = True
    patch = _flood(seed, core)
    for _ in range(3):
        patch = _grow(patch)
    # The texture has highlights painted on the visor, which are not dark. Filling each row from
    # its first dark cell to its last takes them in; closing up and down mends rows that start
    # inside a highlight.
    visor = np.zeros_like(patch)
    for j in range(_N):
        xs = np.nonzero(patch[j])[0]
        if len(xs):
            visor[j, xs.min() : xs.max() + 1] = True
    for _ in range(8):
        visor[1:] |= visor[:-1].copy()
    for _ in range(8):
        visor[:-1] &= visor[1:].copy()
    visor |= patch
    glass = np.zeros(faces, bool)
    glass[front] = visor[gj[front], gi[front]]

    # The eyes are the two bright, strongly coloured patches on the visor.
    off = np.abs(centre[:, 0] - CENTRE[0])
    eyes = glass & (vivid > 0.3) & (light > 0.4)
    eyes &= (centre[:, 2] > 0.47) & (centre[:, 2] < 0.70) & (off > 0.04) & (off < 0.22)
    spots = np.zeros((_N, _N), bool)
    spots[gj[eyes], gi[eyes]] = True
    spots = _grow(_shrink(_shrink(_grow(spots))))
    eyes = np.zeros(faces, bool)
    eyes[glass] = spots[gj[glass], gi[glass]]

    slot = np.zeros(faces, dtype=np.int32)
    slot[glass] = 1
    slot[eyes] = 2
    return slot


def prepare() -> dict[str, Any]:
    scene = bpy.data.scenes.get("RefHead") or bpy.data.scenes.new("RefHead")
    window = bpy.context.window
    main = window.scene
    window.scene = scene
    try:
        source = next((o for o in scene.objects if o.name.startswith("tripo_node")), None)
        if source is None:
            bpy.ops.wm.fbx_import(filepath=SOURCE)
            source = next(o for o in scene.objects if o.name.startswith("tripo_node"))
        old = bpy.data.objects.get("OrbHeadSource")
        if old is not None:
            bpy.data.objects.remove(old, do_unlink=True)
        work = source.copy()
        work.data = source.data.copy()
        scene.collection.objects.link(work)
        work.data.transform(work.matrix_world)
        work.matrix_world.identity()
        image = next(i for i in bpy.data.images if i.name.endswith("basecolor.jpg"))
        work.data.materials.clear()
        for name in ("HeadShell", "HeadGlass", "HeadEye"):
            work.data.materials.append(bpy.data.materials.get(name) or bpy.data.materials.new(name))
        work.data.polygons.foreach_set("material_index", sort_faces(work.data, image))
        work.data.update()

        thin = work.modifiers.new("Thin", "DECIMATE")
        thin.ratio = KEEP
        mesh = bpy.data.meshes.new_from_object(
            work.evaluated_get(bpy.context.evaluated_depsgraph_get())
        )
        bpy.data.objects.remove(work, do_unlink=True)

        bm = bmesh.new()
        bm.from_mesh(mesh)
        # A clean flat cut just under the chin, closed with a cap: Orb's own neck goes into it.
        cut = bmesh.ops.bisect_plane(
            bm,
            geom=[*bm.verts, *bm.edges, *bm.faces],
            dist=1e-6,
            plane_co=(0, 0, NECK_CUT),
            plane_no=(0, 0, 1),
            clear_inner=True,
        )
        rim = [e for e in cut["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        bmesh.ops.triangle_fill(bm, edges=rim, use_beauty=True)
        # The sculpt has a few loose slivers (one by an ear, one left from the neck): keep only
        # the biggest connected piece.
        left = set(bm.verts)
        pieces: list[list[bmesh.types.BMVert]] = []
        while left:
            piece, stack = [], [left.pop()]
            while stack:
                vert = stack.pop()
                piece.append(vert)
                for edge in vert.link_edges:
                    other = edge.other_vert(vert)
                    if other in left:
                        left.remove(other)
                        stack.append(other)
            pieces.append(piece)
        pieces.sort(key=len)
        bmesh.ops.delete(bm, geom=[v for piece in pieces[:-1] for v in piece], context="VERTS")
        # Tidy the line between glass and shell: a face mostly surrounded by the other kind
        # joins it. Without this the line zigzags triangle by triangle and glints.
        for _ in range(TIDY):
            flips = []
            for f in bm.faces:
                if f.material_index == 2:
                    continue  # eyes count as glass here and are left as they are
                near = [
                    min(g.material_index, 1) for e in f.edges for g in e.link_faces if g is not f
                ]
                if near and sum(1 for m in near if m != f.material_index) * 2 > len(near):
                    flips.append(f)
            for f in flips:
                f.material_index = 1 - f.material_index
        # Smooth the sculpt's small lumps: the glass a good deal, the shell only lightly so its
        # panel lines stay.
        glass_verts = [v for v in bm.verts if all(f.material_index >= 1 for f in v.link_faces)]
        for verts, rounds in ((glass_verts, SMOOTH_GLASS), (list(bm.verts), SMOOTH_ALL)):
            for _ in range(rounds):
                bmesh.ops.smooth_vert(
                    bm, verts=verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True
                )
        scale = 2.0 / HEAD_SIZE  # to head radii
        for v in bm.verts:
            v.co = (
                (v.co.x - CENTRE[0]) * scale,
                (v.co.y - CENTRE[1]) * scale,
                (v.co.z - CENTRE[2]) * scale,
            )
        # Where each eye is, for build_orb.py to lay a clean patch there: the texture's own eye
        # outline is too ragged to light up. Then the eye faces go back to being glass.
        boxes: dict[str, list[float]] = {}
        for side, sign in (("L", 1), ("R", -1)):
            eye = [
                f for f in bm.faces if f.material_index == 2 and f.calc_center_median().x * sign > 0
            ]
            xs = np.percentile([v.co.x for f in eye for v in f.verts], [3, 97])
            zs = np.percentile([v.co.z for f in eye for v in f.verts], [3, 97])
            boxes[side] = [
                float(xs.mean()),
                float(zs.mean()),
                float(xs[1] - xs[0]) / 2,
                float(zs[1] - zs[0]) / 2,
            ]
        for f in bm.faces:
            if f.material_index == 2:
                f.material_index = 1
        bm.to_mesh(mesh)
        counts = [sum(1 for f in bm.faces if f.material_index == i) for i in range(2)]
        bm.free()
        # The normals that came with the model no longer fit the thinned mesh.
        stale = mesh.attributes.get("custom_normal")
        if stale is not None:
            mesh.attributes.remove(stale)
        for poly in mesh.polygons:
            poly.use_smooth = True
        mesh.name = "OrbHeadSource"
        mesh.materials.pop(index=2)
        head = bpy.data.objects.new("OrbHeadSource", mesh)
        for side, box in boxes.items():
            head[f"eye_{side}"] = box  # centre x, centre z, half width, half height, in head radii
        scene.collection.objects.link(head)
        bpy.data.libraries.write(RESULT, {head}, fake_user=True)
    finally:
        window.scene = main
    return {"faces": counts, "eyes": boxes, "saved": RESULT}
