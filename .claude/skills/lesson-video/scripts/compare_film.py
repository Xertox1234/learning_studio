"""Compare a film with the ones the owner approved.

compare_film.py <film.mp4> --like <approved film.mp4> [--kind intro|chapter|recap] [--out <folder>]
    Prints length, movement, stillness and loudness beside the approved range, and writes sheet.jpg:
    16 moments of the new film above 16 of the approved one.
compare_film.py <film.mp4> --strip <seconds> [--out <folder>]
    Writes strip.jpg: 12 frames, a tenth of a second apart, to judge one movement.
compare_film.py --learn
    Measures every approved film again. Run it after an approval has added one.
"""

import argparse
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

KEEP = Path("/Volumes/U34Bolt/learning_studio/keep")
RANGES = Path(__file__).with_name("approved.json")
FOLDERS = {
    "intro": ("lesson-intros", "* intro.mp4"),
    "chapter": ("lesson-intros", "* end video.mp4"),
    "recap": ("lesson-recaps", "* recap.mp4"),
}
UNITS = {
    "seconds": "length in seconds",
    "movement": "average change from frame to frame",
    "busy": "change in the busiest tenth of the film",
    "still": "longest time with nothing moving, in seconds",
    "loudness": "loudness in LUFS",
    "spread": "loudness range in LU",
    "peak": "highest peak in dBFS",
}


def run(*command: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(command, capture_output=True, text=True, check=True)


def seconds(film: Path) -> float:
    shown = run("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(film))
    return float(shown.stdout)


def measure(film: Path) -> dict[str, float]:
    change = (
        "fps=10,scale=320:-1,tblend=all_mode=difference,signalstats,"
        "metadata=print:key=lavfi.signalstats.YAVG:file=-"
    )
    done = run(
        *("ffmpeg", "-hide_banner", "-nostats", "-threads", "2", "-i", str(film)),
        *("-vf", change, "-af", "ebur128=peak=true", "-f", "null", "-"),
    )
    moves = [float(x) for x in re.findall(r"YAVG=([\d.]+)", done.stdout)]
    sound = done.stderr[done.stderr.rindex("Summary") :]
    longest = now = 0
    for move in moves:
        now = now + 1 if move < 0.15 else 0
        longest = max(longest, now)

    def level(name: str) -> float:
        found = re.search(rf"\b{name}: +(-?[\d.]+)", sound)
        if not found:
            raise SystemExit(f"No {name} in the sound of {film}")
        return float(found[1])

    return {
        "seconds": round(seconds(film), 1),
        "movement": round(sum(moves) / len(moves), 2),
        "busy": round(sorted(moves)[int(len(moves) * 0.9)], 1),
        "still": longest / 10,
        "loudness": level("I"),
        "spread": level("LRA"),
        "peak": level("Peak"),
    }


def learn() -> None:
    ranges = {}
    for kind, (folder, pattern) in FOLDERS.items():
        films = sorted((KEEP / folder).glob(pattern))
        if not films:
            raise SystemExit(f"No approved films in {KEEP / folder}. Is U34Bolt mounted?")
        with ThreadPoolExecutor(3) as pool:
            measured = list(pool.map(measure, films))
        ranges[kind] = {
            "films": len(films),
            **{key: [min(m[key] for m in measured), max(m[key] for m in measured)] for key in UNITS},
        }
        print(kind, ranges[kind])
    RANGES.write_text(json.dumps(ranges, indent=2) + "\n")


def compare(film: Path, kind: str) -> None:
    approved = json.loads(RANGES.read_text())[kind]
    print(f"{film.name}, beside {approved['films']} approved films ({kind})")
    for key, value in measure(film).items():
        low, high = approved[key]
        word = "ok  " if low <= value <= high else "LOOK"
        print(f"{word} {UNITS[key]}: {value} (approved {low} to {high})")


def sheet(film: Path, like: Path, out: Path) -> None:
    parts = []
    for number, source in enumerate((film, like)):
        step = seconds(source) / 16
        parts.append(f"[{number}:v]fps=1/{step},scale=480:270,tile=4x4:padding=4[s{number}]")
    graph = ";".join(parts) + ";[s0]pad=iw:ih+24:0:0:white[a];[a][s1]vstack"
    run(
        *("ffmpeg", "-v", "error", "-y", "-i", str(film), "-i", str(like)),
        *("-filter_complex", graph, "-frames:v", "1", str(out / "sheet.jpg")),
    )
    print(f"Above the white line: {film.name}. Below it: {like.name}. {out / 'sheet.jpg'}")


def strip(film: Path, at: float, out: Path) -> None:
    run(
        *("ffmpeg", "-v", "error", "-y", "-ss", str(at), "-i", str(film)),
        *("-vf", "fps=10,scale=480:-1,tile=4x3:padding=4", "-frames:v", "1", str(out / "strip.jpg")),
    )
    print(out / "strip.jpg")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("film", type=Path, nargs="?")
    parser.add_argument("--like", type=Path)
    parser.add_argument("--kind", choices=FOLDERS, default="intro")
    parser.add_argument("--strip", type=float)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--learn", action="store_true")
    options = parser.parse_args()
    if options.learn:
        return learn()
    if not options.film:
        parser.error("name a film")
    out = options.out or options.film.parent
    if options.strip is not None:
        return strip(options.film, options.strip, out)
    if not options.like:
        parser.error("name an approved film with --like")
    compare(options.film, options.kind)
    sheet(options.film, options.like, out)


if __name__ == "__main__":
    main()
