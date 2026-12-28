"""Make the four files the app needs from a finished film.

web_copy.py <film folder> <film.mp4> <slug> <poster second> <out folder> <start ms of each clip...>
    [--ending <ms of Ready?>] [--stop <second a recap stops at>]

Writes <slug>.mp4 (720p), <slug>.jpg (poster), <slug>.vtt (captions) and <slug>.txt (transcript).
With --stop, <slug>.txt ends at the stop and <slug>-ending.txt holds the rest, which gives the answer
away; the poster must come from before the stop for the same reason.
The words come from lines.json and their times from the word timings that voice.sh left in n/.
"""

import argparse
import array
import difflib
import json
import re
import subprocess
import wave
from pathlib import Path

LINE = 42  # letters on one line of a caption
CUE = 80  # letters in one caption


def plain(word: str) -> str:
    return re.sub(r"[^a-z0-9']", "", word.lower())


def pieces(line: str) -> list[str]:
    """Sentences, with the long ones cut at a comma or a space."""
    out: list[str] = []
    for sentence in re.findall(r".+?[.?!](?=\s|$)|.+$", line):
        rest = sentence.strip()
        while len(rest) > CUE:
            commas = [m.end() for m in re.finditer(r",\s", rest) if 20 <= m.end() <= CUE and len(rest) - m.end() >= 12]
            cuts = commas or [m.end() for m in re.finditer(r"\s", rest) if m.end() <= CUE]
            cut = min(cuts, key=lambda c: abs(c - len(rest) / 2))
            out.append(rest[:cut].strip())
            rest = rest[cut:].strip()
        if out and out[-1][-1] in ".?!" and len(out[-1]) + len(rest) < 46:
            out[-1] += " " + rest
        else:
            out.append(rest)
    return out


def wrap(text: str) -> str:
    if len(text) <= LINE:
        return text
    cut = min((m.start() for m in re.finditer(" ", text)), key=lambda c: abs(c - len(text) / 2))
    return text[:cut] + "\n" + text[cut + 1 :]


def stamp(ms: int) -> str:
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02}.{ms % 1000:03}"


def first_sound(clip: Path) -> int:
    """When the voice starts, in ms: the word timings count the silence before it as speech."""
    with wave.open(str(clip)) as sound:
        rate, samples = sound.getframerate(), array.array("h", sound.readframes(sound.getnframes()))
    return next((i * 1000 // rate for i, x in enumerate(samples) if abs(x) > 600), 0)


def timed(folder: Path, clip: int, start: int, line: str) -> list[tuple[int, int, str]]:
    """Each caption of one clip, with when it starts and ends in the film."""
    heard = [
        (start + w["offsets"]["from"], start + w["offsets"]["to"], plain(w["text"]))
        for w in json.loads((folder / f"n/{clip}.json").read_text())["transcription"]
        if plain(w["text"])
    ]
    begin, end, word = heard[0]
    voice = start + first_sound(folder / f"n/{clip}.wav")
    heard[0] = (min(max(begin, voice), end), end, word)
    cues = pieces(line)
    said = [(plain(word), i) for i, cue in enumerate(cues) for word in cue.split() if plain(word)]
    match = difflib.SequenceMatcher(None, [w for w, _ in said], [w for *_, w in heard], autojunk=False)
    times: dict[int, list[int]] = {}
    for a, b, size in match.get_matching_blocks():
        for k in range(size):
            begin, end, _ = heard[b + k]
            span = times.setdefault(said[a + k][1], [begin, end])
            span[1] = end
    missing = [cue for i, cue in enumerate(cues) if i not in times]
    if missing and len(cues) == 1:  # spelled letters are heard as one word, as in "lamp.jpg"
        return [(heard[0][0], heard[-1][1], cues[0])]
    if missing:
        raise SystemExit(f"Clip {clip}: these words were not heard, so they have no time: {missing}")
    return [(times[i][0], times[i][1], cue) for i, cue in enumerate(cues)]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder", type=Path)
    parser.add_argument("film", type=Path)
    parser.add_argument("slug")
    parser.add_argument("poster", type=float)
    parser.add_argument("out", type=Path)
    parser.add_argument("starts", type=int, nargs="+")
    parser.add_argument("--ending", type=int)
    parser.add_argument("--stop", type=float)
    options = parser.parse_args()

    lines = [x["narration"] for x in json.loads((options.folder / "lines.json").read_text())]
    if len(lines) != len(options.starts):
        parser.error(f"{len(lines)} lines in lines.json, but {len(options.starts)} start times")
    if options.stop is not None and options.poster >= options.stop:
        parser.error("the poster comes after the stop, so it may show the answer")
    cues = [c for i, line in enumerate(lines) for c in timed(options.folder, i, options.starts[i], line)]
    if options.ending is not None:
        cues += [(options.ending, options.ending + 700, "Ready?")]
        cues += [(options.ending + 1000, options.ending + 2000, "Let's go!")]
        lines += ["Ready?", "Let's go!"]

    options.out.mkdir(parents=True, exist_ok=True)
    base = options.out / options.slug
    vtt = "WEBVTT\n"
    for i, (begin, end, text) in enumerate(cues):
        stop = max(end + 300, begin + 1000)
        if i + 1 < len(cues):
            stop = min(stop, cues[i + 1][0])
        vtt += f"\n{stamp(begin)} --> {stamp(stop)}\n{wrap(text)}\n"
    base.with_suffix(".vtt").write_text(vtt)
    after = len(lines)
    if options.stop is not None:
        after = next(i for i, start in enumerate(options.starts) if start >= options.stop * 1000)
        base.with_name(f"{base.name}-ending.txt").write_text("\n\n".join(lines[after:]) + "\n")
    base.with_suffix(".txt").write_text("\n\n".join(lines[:after]) + "\n")

    quiet = ("ffmpeg", "-v", "error", "-y")
    small = ("-vf", "scale=1280:720")
    subprocess.run([*quiet, "-ss", str(options.poster), "-i", options.film, *small, "-frames:v", "1", base.with_suffix(".jpg")], check=True)
    video = ("-c:v", "libx264", "-crf", "24", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k")
    subprocess.run([*quiet, "-i", options.film, *small, *video, "-movflags", "+faststart", base.with_suffix(".mp4")], check=True)
    print(f"{len(cues)} captions. {base}.mp4 .jpg .vtt .txt")


if __name__ == "__main__":
    main()
