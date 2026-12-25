// What happens on screen as the voice says a word. Keyed by camera view; every step has its own.
// `say` is looked for in order in the narration; align.mjs measures when it is spoken and writes cues.json.
// `act` waits for its word before it happens (scene.mjs, goalsFor).
export const CUES = {
  hook: [{ say: "pictures", act: "on" }, { say: "didn't want", act: "off" }],
  words: [{ say: "links", act: "links" }, { say: "no tag", act: "gap" }],
  email: [{ say: "emails", act: "send" }, { say: "new tag", act: "ask" }, { say: "already works", act: "works" }],
  replies: [{ say: "tony", act: "tony" }, { say: "icon", act: "icon" }, { say: "tim", act: "tim" }, { say: "links", act: "a" }, { say: "special tag", act: "no" }],
  warning: [{ say: "weber", act: "jay" }, { say: "next week", act: "week" }, { say: "sound", act: "aud" }],
  lights: [{ say: "page after page", act: "town" }, { say: "official rules", act: "rules" }, { say: "tim", act: "author" }, { say: "sound", act: "audio" }],
  try: [{ say: "gap", act: "gap" }, { say: "press", act: "press" }],
};
export const VIEWS = Object.keys(CUES); // by step, as in build.mjs
