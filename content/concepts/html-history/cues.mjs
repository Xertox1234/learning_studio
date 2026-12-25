// What happens on screen as the voice says a word: say the common term, show the symbol.
// Keyed by camera view; every step has its own. `say` is looked for in order in the narration;
// align.mjs measures when it is spoken and writes the times to cues.json.
//   light: what is lit from that word on: a year ("1990") or a tag ("h1"), with its place on the page
//   act:   something that waits for its word before it happens (scene.mjs, goalsFor)
export const CUES = {
  today: [
    { say: "video", light: ["video"] },
    { say: "underneath", act: "open", light: [] },
  ],
  y1990: [
    { say: "1990", light: ["1990"] },
    { say: "headings", light: ["h1"] },
    { say: "links", light: ["a"] },
    { say: "no tag", light: [] },
  ],
  y1993: [
    { say: "1993", act: "1993", light: ["1993"] },
    { say: "pictures", light: ["img"] },
  ],
  y1997: [
    { say: "1997", act: "1997", light: ["1997"] },
    { say: "tables", light: ["table"] },
  ],
  turn: [
    { say: "replacement", act: "replace", light: ["xhtml"] },
    { say: "carried on", act: "carry", light: [] },
    { say: "gave its", act: "giveup", light: [] },
  ],
  y2014: [
    { say: "2014", act: "2014", light: ["2014"] },
    { say: "video", light: ["video"] },
    { say: "still changes", act: "next", light: [] },
  ],
  try: [
    { say: "bottom step", light: ["1990"] },
  ],
};

/** What stays lit when nothing is playing, for a learner who steps through in silence. */
export const REST = { y1990: ["h1", "a"], y1993: ["img"], y1997: ["table"], y2014: ["video"], try: ["1990"] };
