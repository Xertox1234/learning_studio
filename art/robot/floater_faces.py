"""Turn a generated sheet of Floater's faces into the small sprite sheet his screen shows.

The source is one picture from an image model: navy panels on black, one face
per panel, drawn as chunky pixel art. A generated picture is never truly on a
pixel grid, so each panel is cut out, shrunk onto the screen's own grid and
snapped to a fixed set of colours. The result is sharp at any size.

    python art/robot/floater_faces.py SHEET.png EXPORT_DIR

EXPORT_DIR must already hold floater.layout.json (written by build_floater.py);
it receives floater_faces.png and floater_faces.json. Needs Pillow.
"""

from __future__ import annotations

import json
import os
import sys

from PIL import Image

Rgb = tuple[int, int, int]

# The faces in the sheet, row by row.
NAMES = (
    "neutral",
    "happy",
    "laughing",
    "wink",
    "surprised",
    "thinking",
    "sad",
    "sleepy",
    "love",
    "starstruck",
    "dizzy",
    "proud",
)
COLUMNS = 4
# Cells across the screen: four to each pixel of the picture Floater came from.
CELLS_WIDE = 76
# Accent colours the faces may use besides the screen's own two.
ACCENTS: dict[str, Rgb] = {
    "pink": (255, 111, 156),
    "amber": (255, 194, 74),
    "white": (255, 255, 255),
}
# A sheet pixel with more blue than this is panel, not the black between panels.
PANEL_LEVEL = 40


def runs(flags: list[bool]) -> list[tuple[int, int]]:
    """Start and end (exclusive) of each unbroken stretch of True."""
    found: list[tuple[int, int]] = []
    start: int | None = None
    for i, flag in enumerate([*flags, False]):
        if flag and start is None:
            start = i
        elif not flag and start is not None:
            found.append((start, i))
            start = None
    return found


def panels(sheet: Image.Image) -> list[tuple[int, int, int, int]]:
    """Boxes of the navy panels, row by row, found from the black gaps between them."""
    # Blue is the channel the navy panels are brightest in.
    lit = sheet.getchannel("B").point(lambda v: 255 if v > PANEL_LEVEL else 0)
    w, h = lit.size
    px = lit.load()
    rows = runs([sum(px[x, y] > 0 for x in range(0, w, 4)) > w // 16 for y in range(h)])
    boxes = []
    for top, bottom in rows:
        mid = (top + bottom) // 2
        for left, right in runs([px[x, mid] > 0 for x in range(w)]):
            boxes.append((left, top, right, bottom))
    return boxes


def hex_rgb(text: str) -> Rgb:
    return int(text[1:3], 16), int(text[3:5], 16), int(text[5:7], 16)


def nearest(rgb: Rgb, palette: list[Rgb]) -> Rgb:
    return min(palette, key=lambda c: sum((a - b) ** 2 for a, b in zip(rgb, c)))


def despeckle(image: Image.Image, accents: list[Rgb]) -> None:
    """Replace lone accent-coloured cells with their commonest neighbour.

    Where two colours blend at an edge, the mix can land nearest a third: a
    white sparkle on navy leaves stray pink cells.
    """
    px = image.load()
    w, h = image.size
    fixes = []
    for y in range(h):
        for x in range(w):
            if px[x, y] not in accents:
                continue
            around = [
                px[x + dx, y + dy]
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                if 0 <= x + dx < w and 0 <= y + dy < h
            ]
            if px[x, y] not in around:
                fixes.append((x, y, max(set(around), key=around.count)))
    for x, y, colour in fixes:
        px[x, y] = colour


def main() -> None:
    sheet_path, export_dir = sys.argv[1:3]
    with open(os.path.join(export_dir, "floater.layout.json"), encoding="utf-8") as fh:
        layout = json.load(fh)
    screen, face = hex_rgb(layout["screenColor"]), hex_rgb(layout["faceColor"])
    cells_high = round(CELLS_WIDE / layout["uvAspect"])

    sheet = Image.open(sheet_path).convert("RGB")
    boxes = panels(sheet)
    if len(boxes) != len(NAMES):
        raise SystemExit(f"found {len(boxes)} panels, expected {len(NAMES)}")

    # What the model drew stands in for these colours; each is replaced by the real one.
    drawn_screen = sheet.getpixel((boxes[0][0] + 6, boxes[0][1] + 6))
    drawn = [drawn_screen, face, *ACCENTS.values()]
    real = [screen, face, *ACCENTS.values()]

    out = Image.new("RGB", (CELLS_WIDE * COLUMNS, cells_high * (len(NAMES) // COLUMNS)))
    for i, (left, top, right, bottom) in enumerate(boxes):
        # The panels are wider than the screen: keep the middle, at the screen's shape.
        keep = round((bottom - top) * layout["uvAspect"])
        trim = (right - left - keep) // 2
        small = sheet.crop((left + trim, top, left + trim + keep, bottom)).resize(
            (CELLS_WIDE, cells_high), Image.Resampling.BOX
        )
        px = small.load()
        for y in range(cells_high):
            for x in range(CELLS_WIDE):
                px[x, y] = real[drawn.index(nearest(px[x, y], drawn))]
        despeckle(small, real[2:])
        out.paste(small, (i % COLUMNS * CELLS_WIDE, i // COLUMNS * cells_high))

    out.save(os.path.join(export_dir, "floater_faces.png"), optimize=True)
    info = {"cell": [CELLS_WIDE, cells_high], "columns": COLUMNS, "names": list(NAMES)}
    with open(os.path.join(export_dir, "floater_faces.json"), "w", encoding="utf-8") as fh:
        fh.write(json.dumps(info) + "\n")
    print(json.dumps({"panels": boxes, **info}))


if __name__ == "__main__":
    main()
