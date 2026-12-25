// Everything that is drawn flat: the pages of the town, the emails, the glowing tags and the pictures.
export const W = 6.4, D = 8.4, INK = "#14213d";
const SANS = '"Lesson Sans", sans-serif', MONO = '"Lesson Mono", monospace', SERIF = '"Times New Roman", Times, serif';
const LINK = "#1a2fd0";

/** Writes words into a column. A word between * is a link. Returns where the links are and the last line. */
function flow(g, text, x, y, wide, size, line, ink = INK) {
  const spots = []; let cx = x;
  g.textBaseline = "alphabetic";
  for (const raw of text.split(" ")) {
    const link = raw.startsWith("*"), word = raw.replaceAll("*", "");
    g.font = `400 ${size}px ${SERIF}`;
    const w = g.measureText(word).width;
    if (cx + w > x + wide) { cx = x; y += line; }
    g.fillStyle = link ? LINK : ink; g.fillText(word, cx, y);
    if (link) { g.fillRect(cx, y + size * 0.12, w, 0.035); spots.push([cx, y, w, word]); }
    cx += w + size * 0.27;
  }
  return { spots, y };
}

// The town. Made-up pages of the kind the early web had: notes that people wrote for each other.
export const TOWN = [
  ["Phone book", "Look up a name to find a desk, a building and a number. New here? Ask the *front *desk to add you. Numbers changed in May."],
  ["Help", "Stuck? Start with the *first *steps and read slowly. If a page will not open, try again later. The machine may be asleep."],
  ["Physics news", "The big ring runs again on Monday. Read the *plan for the week, then sign up for a night shift. Bring something warm."],
  ["Meetings", "Tuesday at ten, in the small room. The *notes from last week are ready. Please read them before you come."],
  ["Library", "Books can stay with you for three weeks. The *list of new books is here. Two are about stars and one is about bread."],
  ["Servers", "Here are the machines that hold pages, one *list for each country. Is yours missing? Send us a message."],
  ["Who is who", "The people behind these pages, and the *work each of them does. Say hello when you pass by."],
  ["Weather", "Fog in the morning, sun after lunch. See the *hills before you walk. Take a coat in any case."],
  ["Papers", "New papers, sorted by *subject and then by name. The oldest are on the shelf by the door."],
  ["Recipes", "Onion soup for twelve people. Cut the onions first, then read the *second *page while you cry."],
  ["Software", "Programs that you may copy and share. Read the *manual before you start. Tell us what breaks."],
  ["Music club", "We play on Thursdays after work. Here is the *song *list for the spring. Beginners are welcome."],
];
export function townPage(n) {
  const [head, text] = TOWN[n];
  let spots = [];
  return {
    draw(g) {
      g.fillStyle = "#b9c6ee"; g.fillRect(0, 0, W, D);
      g.fillStyle = INK; g.font = `700 0.84px ${SERIF}`; g.textBaseline = "alphabetic"; g.fillText(head, 0.45, 1.25);
      spots = flow(g, text, 0.45, 2.3, W - 0.9, 0.52, 0.72).spots;
    },
    drawLinks(g) {
      g.shadowColor = "#9fd0ff"; g.shadowBlur = 26; g.font = `400 0.52px ${SERIF}`; g.textBaseline = "alphabetic";
      for (const [x, y, w, word] of spots) {
        g.fillStyle = "#cfe8ff"; g.beginPath(); g.roundRect(x - 0.1, y - 0.44, w + 0.2, 0.64, 0.12); g.fill();
        g.save(); g.shadowBlur = 0; g.fillStyle = LINK; g.fillText(word, x, y); g.fillRect(x, y + 0.062, w, 0.035); g.restore();
      }
    },
  };
}

/** The page of the story, with its gap, and where the picture goes. */
export const PIC = { x: 0.45, y: 1.75, w: W - 0.9, h: 3.95 };
export function heroPage(g) {
  g.fillStyle = "#fffaf0"; g.fillRect(0, 0, W, D);
  g.fillStyle = INK; g.textBaseline = "alphabetic"; g.font = `700 0.9px ${SERIF}`; g.fillText("Lantern night", 0.45, 1.25);
  flow(g, "Bring a lamp and a friend. We start at the *mill", 0.45, 6.6, W - 0.7, 0.52, 0.7);
}
export function gapMark(g) {
  g.strokeStyle = "#b35c00"; g.lineWidth = 0.1; g.setLineDash([0.32, 0.22]);
  g.strokeRect(0.15, 0.15, PIC.w - 0.3, PIC.h - 0.3);
}
const sky = (g, w, h, colors) => { const s = g.createLinearGradient(0, 0, 0, h); colors.forEach((c, i) => s.addColorStop(i / (colors.length - 1), c)); g.fillStyle = s; g.fillRect(0, 0, w, h); };
const hills = (g, w, h, y, c, up = 0.12) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h * y); g.quadraticCurveTo(w * 0.3, h * (y - up * 2), w * 0.6, h * y); g.quadraticCurveTo(w * 0.84, h * (y + up), w, h * (y - up)); g.lineTo(w, h); g.lineTo(0, h); g.fill(); };
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
export function heroPicture(g, w, h) { sky(g, w, h, ["#1b2a72", "#5b3f98", "#c4628c"]); hills(g, w, h, 0.84, "#141c46"); }

/** What the other pages of the town show once they use the tag. */
export const PICTURES = [
  (g, w, h) => { sky(g, w, h, ["#ff9d5c", "#ffd98a"]); disc(g, w * 0.5, h * 0.55, h * 0.24, "#fff3c4"); g.fillStyle = "#1f7a9c"; g.fillRect(0, h * 0.62, w, h); g.fillStyle = "#ffe9b0"; for (let i = 0; i < 4; i++) g.fillRect(w * (0.38 + i * 0.03), h * (0.68 + i * 0.08), w * (0.24 - i * 0.06), h * 0.025); },
  (g, w, h) => { sky(g, w, h, ["#7ed0ff", "#d8f3ff"]); hills(g, w, h, 0.72, "#57b96b"); g.fillStyle = "#7a4a2a"; g.fillRect(w * 0.47, h * 0.42, w * 0.06, h * 0.36); for (const [x, y, r] of [[0.5, 0.3, 0.2], [0.4, 0.4, 0.15], [0.6, 0.4, 0.15]]) disc(g, w * x, h * y, h * r, "#2f8f52"); },
  (g, w, h) => { sky(g, w, h, ["#ffe2a8", "#ffb98a"]); g.fillStyle = "#c2452d"; g.beginPath(); g.moveTo(w * 0.24, h * 0.48); g.lineTo(w * 0.5, h * 0.16); g.lineTo(w * 0.76, h * 0.48); g.fill(); g.fillStyle = "#fff4dc"; g.fillRect(w * 0.3, h * 0.48, w * 0.4, h * 0.4); g.fillStyle = "#3f6fd0"; g.fillRect(w * 0.36, h * 0.56, w * 0.1, h * 0.14); g.fillRect(w * 0.54, h * 0.56, w * 0.1, h * 0.32); g.fillStyle = "#5a9a4e"; g.fillRect(0, h * 0.88, w, h); },
  (g, w, h) => { sky(g, w, h, ["#8fc8ff", "#eaf6ff"]); g.fillStyle = "#6b7fb8"; g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.34, h * 0.2); g.lineTo(w * 0.7, h); g.fill(); g.fillStyle = "#4d5f98"; g.beginPath(); g.moveTo(w * 0.4, h); g.lineTo(w * 0.72, h * 0.36); g.lineTo(w, h); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(w * 0.34, h * 0.2); g.lineTo(w * 0.42, h * 0.38); g.lineTo(w * 0.34, h * 0.34); g.lineTo(w * 0.265, h * 0.38); g.fill(); },
  (g, w, h) => { sky(g, w, h, ["#ffd0dc", "#fff0e6"]); for (const [x, c] of [[0.25, "#ff6a7d"], [0.5, "#ffb02e"], [0.75, "#a45fe0"]]) { g.fillStyle = "#3f9a5c"; g.fillRect(w * x - 0.05, h * 0.45, 0.1, h * 0.5); for (let i = 0; i < 6; i++) disc(g, w * x + Math.cos(i * 1.047) * h * 0.13, h * 0.38 + Math.sin(i * 1.047) * h * 0.13, h * 0.085, c); disc(g, w * x, h * 0.38, h * 0.08, "#fff3c4"); } },
];

// The emails. The words are the writers' own; "…" marks what is left out.
export const CARD = { w: 7.4, h: 4.7 };
export const EMAILS = {
  marc: { from: "Marc Andreessen", when: "25 Feb 1993", lines: ["I’d like to propose a new,", "optional HTML tag: IMG", "… we have this working …"], marks: { ask: [1], works: [2] }, big: 0.57 },
  tony: { from: "Tony Johnson", when: "25 Feb 1993", lines: ["I somewhat prefer ICON …"], marks: { icon: [0] }, big: 0.57 },
  tim: { from: "Tim Berners-Lee", when: "26 Feb 1993", lines: ["… I hadn’t wanted a", "special tag."], marks: { no: [0, 1] } },
  jay: { from: "Jay C. Weber", when: "26 Feb 1993", lines: ["… next week someone is going", "to suggest ‘lets put in a new tag", "<AUD SRC=\"…\">’ for audio."], marks: { week: [0], aud: [1, 2] }, big: 0.52 },
  rules: { from: "Rules of HTML 2.0", when: "Nov 1995", lines: ["T. Berners-Lee … D. Connolly", "… 5.10. Image: IMG"], marks: { rules: [1], author: [0] }, big: 0.52 },
};
/** The sheet and the words are drawn apart, so that a highlighter can go between them. */
export function drawSheet(g) { g.fillStyle = "#fffaf0"; g.beginPath(); g.roundRect(0, 0, CARD.w, CARD.h, 0.22); g.fill(); }
export function drawEmail(g, m) {
  const { w, h } = CARD, size = m.big ?? 0.62, gap = 0.98;
  g.textBaseline = "alphabetic"; g.fillStyle = INK; g.font = `700 0.44px ${SANS}`; g.fillText(m.from, 0.5, 0.86);
  g.font = `500 0.38px ${SANS}`; g.fillStyle = "#4a5678"; g.textAlign = "right"; g.fillText(m.when, w - 0.5, 0.86); g.textAlign = "left";
  g.fillStyle = "rgba(20,33,61,.22)"; g.fillRect(0.5, 1.16, w - 1, 0.035);
  const top = 1.2 + (h - 1.2) / 2 - ((m.lines.length - 1) * gap) / 2 + size * 0.34;
  g.fillStyle = INK; g.font = `400 ${size}px ${SERIF}`;
  m.lines.forEach((s, i) => g.fillText(s, 0.5, top + i * gap));
  return m.lines.map((s, i) => [0.5, top + i * gap - size * 0.86, g.measureText(s).width, size * 1.24]);
}

/** A tag as a neon sign. The size of the canvas follows the words. */
export const neonWidth = (s) => s.length * 1.26 + 1.6;
export function neon(g, w, h, s, color, glow) {
  g.font = `700 2.1px ${MONO}`; g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.shadowColor = glow; g.shadowBlur = 40; g.fillStyle = color; g.fillText(s, w / 2, 1.88);
}
