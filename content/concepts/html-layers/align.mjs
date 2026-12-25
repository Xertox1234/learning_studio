// Measures when each cue in cues.mjs is spoken, and writes cues.json. Run on the Mac after voice.json
// is made (needs ffmpeg, whisper-cli and a whisper model):
//   node align.mjs <ggml-model.bin>
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CUES } from "./cues.mjs";

const here = new URL(".", import.meta.url);
const voice = JSON.parse(readFileSync(new URL("voice.json", here), "utf8")).variants.whole;
const VIEWS = ["front", "apart", "heading", "picture", "inside", "try", "front"]; // by step, as in build.mjs
const tmp = mkdtempSync(join(tmpdir(), "align-"));
const plain = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
const out = {};
VIEWS.forEach((view, i) => {
  if (!CUES[view]) return;
  const clip = voice[i];
  const src = join(tmp, `${i}.src`), wav = join(tmp, `${i}.wav`);
  writeFileSync(src, Buffer.from(clip.audio, "base64"));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-ar", "16000", "-ac", "1", wav]);
  const duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src]).toString());
  execFileSync("whisper-cli", ["-m", process.argv[2], "-f", wav, "-l", "en", "-ml", "1", "-sow", "-dtw", "large.v3.turbo", "-nfa", "-ojf", "-of", join(tmp, String(i))], { stdio: "ignore" });
  const words = [];
  for (const seg of JSON.parse(readFileSync(join(tmp, `${i}.json`), "utf8")).transcription) {
    const text = plain(seg.text);
    if (!text) continue;
    const dtw = seg.tokens?.find((t) => t.t_dtw > 0)?.t_dtw;
    words.push({ text, mid: dtw ? dtw / 100 : null });
  }
  // Whisper's own word starts can be a second early around a pause. Its alignment time falls inside the
  // word, so a word starts where the one before it was, or at the end of a pause between the two.
  const log = spawnSync("ffmpeg", ["-hide_banner", "-i", wav, "-af", "silencedetect=noise=-38dB:d=0.12", "-f", "null", "-"]).stderr.toString();
  const pauseEnds = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  words.forEach((w, k) => {
    if (w.mid == null) throw new Error(`no time for "${w.text}"`);
    const before = words[k - 1]?.mid ?? 0;
    w.start = pauseEnds.filter((p) => p > before && p < w.mid).at(-1) ?? before;
  });
  let next = 0;
  const at = CUES[view].map(({ say }) => {
    const want = say.split(" ");
    for (let w = next; w <= words.length - want.length; w++) {
      if (want.every((x, k) => words[w + k].text === x)) { next = w + want.length; return words[w]; }
    }
    throw new Error(`"${say}" was not heard in "${words.map((w) => w.text).join(" ")}"`);
  });
  console.log(view, duration.toFixed(2), words.map((w) => `${w.text}@${w.start.toFixed(2)}`).join(" "));
  out[view] = { duration: Math.round(duration * 1000) / 1000, at: at.map((w) => Math.round(w.start * 100) / 100) };
});
writeFileSync(new URL("cues.json", here), JSON.stringify(out, null, 2) + "\n");
