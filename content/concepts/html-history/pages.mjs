// What is on the top of each step: the same page as it could have looked in that year, and where
// each tag's element is on it ([x, y, width, height], in page units from the top left corner).
export const W = 6.4, D = 7.4, INK = "#14213d";
export const SANS = '"Lesson Sans", sans-serif', MONO = '"Lesson Mono", monospace';
const SERIF = '"Times New Roman", Times, serif';

const text = (g, s, x, y, font, fill = INK) => { g.font = font; g.fillStyle = fill; g.textBaseline = "alphabetic"; g.fillText(s, x, y); return g.measureText(s).width; };
const link = (g, s, x, y, font) => { const w = text(g, s, x, y, font, "#1a2fd0"); g.fillRect(x, y + 0.07, w, 0.035); return w; };
function lanterns(g, x0, y0, w, h) {
  g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.translate(x0, y0);
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#2c4088"); sky.addColorStop(1, "#5b4b9a"); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = "#101c40"; g.beginPath(); g.moveTo(0, h * 0.76); g.quadraticCurveTo(w * 0.3, h * 0.6, w * 0.6, h * 0.8); g.quadraticCurveTo(w * 0.85, h * 0.9, w, h * 0.72); g.lineTo(w, h); g.lineTo(0, h); g.fill();
  const k = h / 4.2;
  g.strokeStyle = "#0b1433"; g.lineWidth = 0.05 * k; g.beginPath(); g.moveTo(0, 0.35 * k); g.quadraticCurveTo(w / 2, 1.25 * k, w, 0.35 * k); g.stroke();
  for (const [u, s0, c] of [[0.16, 0.9, "#ff8a5c"], [0.5, 1.25, "#ff6a4d"], [0.84, 0.9, "#ffc52e"]]) {
    const s = s0 * k * 1.25, x = u * w, y = (0.5 + 1.8 * u * (1 - u)) * k, cy = y + 0.5 * s;
    const glow = g.createRadialGradient(x, cy, 0.05, x, cy, 1.1 * s); glow.addColorStop(0, "rgba(255,205,110,.55)"); glow.addColorStop(1, "rgba(255,205,110,0)");
    g.fillStyle = glow; g.fillRect(0, 0, w, h); g.fillStyle = "#0b1433"; g.fillRect(x - 0.16 * s, y - 0.02, 0.32 * s, 0.1 * s);
    g.fillStyle = c; g.beginPath(); g.ellipse(x, cy, 0.4 * s, 0.42 * s, 0, 0, 7); g.fill();
  }
  g.restore();
}
function page1990(g) {
  text(g, "Lantern night", 0.4, 1.35, `700 0.86px ${SERIF}`);
  const f = `400 0.5px ${SERIF}`;
  ["Bring a lamp and a friend.", "We start at six,"].forEach((s, i) => text(g, s, 0.4, 2.5 + i * 0.72, f));
  const w = text(g, "by the ", 0.4, 3.94, f); link(g, "mill", 0.4 + w, 3.94, f); 
}
function page1993(g) {
  text(g, "Lantern night", 0.4, 1.35, `700 0.86px ${SERIF}`);
  lanterns(g, 0.4, 1.8, W - 0.8, 3.1);
  const f = `400 0.54px ${SERIF}`;
  text(g, "Bring a lamp and a friend.", 0.4, 5.65, f);
  const w = text(g, "We start at the ", 0.4, 6.4, f); link(g, "mill", 0.4 + w, 6.4, f);
}
function page1997(g) {
  text(g, "Lantern night", 0.4, 1.25, `700 0.86px ${SERIF}`, "#c22a12");
  lanterns(g, 0.4, 1.65, W - 0.8, 1.9);
  const x = 0.4, y = 3.85, w = W - 0.8, r = 0.98, f = `400 0.5px ${SERIF}`;
  [["6:00", "Meet at the mill"], ["6:30", "Light the lamps"], ["7:00", "Walk"]].forEach(([a, b], i) => {
    g.fillStyle = i % 2 ? "#fff" : "#ffe9a8"; g.fillRect(x, y + i * r, w, r); g.strokeStyle = "#8a7440"; g.lineWidth = 0.045; g.strokeRect(x, y + i * r, 1.45, r); g.strokeRect(x, y + i * r, w, r);
    text(g, a, x + 0.22, y + i * r + 0.66, `700 0.5px ${SERIF}`); text(g, b, x + 1.7, y + i * r + 0.66, f);
  });
}
function page2014(g) {
  text(g, "Lantern night", 0.4, 1.2, `700 0.8px ${SANS}`);
  lanterns(g, 0.07, 1.65, W - 0.14, 3.7);
  g.fillStyle = "#fff"; g.beginPath(); g.arc(W / 2, 3.5, 0.78, 0, 7); g.fill();
  g.fillStyle = INK; g.beginPath(); g.moveTo(W / 2 - 0.23, 3.1); g.lineTo(W / 2 + 0.43, 3.5); g.lineTo(W / 2 - 0.23, 3.9); g.fill();
  g.fillStyle = "rgba(255,255,255,.4)"; g.fillRect(0.07, 5.21, W - 0.14, 0.14); g.fillStyle = "#ff6a4d"; g.fillRect(0.07, 5.21, W * 0.3, 0.14);
  text(g, "Bring a lamp and a friend.", 0.4, 6.1, `500 0.46px ${SANS}`); text(g, "Six o’clock, by the mill.", 0.4, 6.75, `500 0.46px ${SANS}`);
}

export const PAGES = [
  { draw: page1990, spots: { h1: [0.28, 0.5, 5.72, 1.15], a: [1.79, 3.5, 0.8, 0.62] } },
  { draw: page1993, spots: { img: [0.4, 1.8, W - 0.8, 3.1] } },
  { draw: page1997, spots: { table: [0.4, 3.85, W - 0.8, 2.94] } },
  { draw: page2014, spots: { video: [0.1, 1.65, W - 0.2, 3.7] } },
];

/** The words of the real page: www.w3.org/History/19921103-hypertext/hypertext/WWW/Link.html, 13 November 1990. */
export function drawReal(g) {
  text(g, "Links and Anchors", 0.4, 1.35, `700 0.68px ${SERIF}`);
  const f = `400 0.5px ${SERIF}`;
  text(g, "A link is the connection", 0.4, 2.45, f);
  text(g, "between one piece of", 0.4, 3.1, f);
  const w = link(g, "hypertext", 0.4, 3.75, f);
  text(g, " and another.", 0.4 + w, 3.75, f);
}
