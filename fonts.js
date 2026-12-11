// Font options to try. "accent" replaces the handwriting font (titles, hover tags,
// captions, the I Spy card). "body" is for paragraphs and the journal sticker.
// Try one on the table with  index.html?font=b  (any id below).
const FONT_OPTIONS = [
  { id: "a", scale: 0.78, lightWeight: 400, name: "Bricolage Grotesque", note: "modern, a little quirky; no handwriting at all",
    accent: '"Bricolage Grotesque", sans-serif', accentWeight: 700, body: '"Bricolage Grotesque", sans-serif',
    google: "family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,700" },
  { id: "b", scale: 0.8, lightWeight: 400, name: "Young Serif + Work Sans", note: "chunky, friendly serif, like an old school textbook",
    accent: '"Young Serif", serif', accentWeight: 400, body: '"Work Sans", sans-serif',
    google: "family=Young+Serif&family=Work+Sans:wght@400;600" },
  { id: "c", scale: 0.72, lightWeight: 400, name: "IBM Plex Mono + Plex Sans", note: "labels and spec sheets; the engineer side",
    accent: '"IBM Plex Mono", monospace', accentWeight: 600, body: '"IBM Plex Sans", sans-serif',
    google: "family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans:wght@400;600" },
  { id: "d", scale: 0.76, lightWeight: 400, name: "Rubik", note: "rounded and bold, early-2000s school software",
    accent: '"Rubik", sans-serif', accentWeight: 800, body: '"Rubik", sans-serif',
    google: "family=Rubik:wght@400;600;800" },
  { id: "e", scale: 0.74, lightWeight: 400, name: "Courier Prime + Instrument Sans", note: "typewriter labels, archival and scrapbook-y",
    accent: '"Courier Prime", monospace', accentWeight: 700, body: '"Instrument Sans", sans-serif',
    google: "family=Courier+Prime:wght@400;700&family=Instrument+Sans:wght@400;600" },
  { id: "f", scale: 0.95, lightWeight: 400, name: "Instrument Serif + Instrument Sans", note: "soft and editorial (heads up: getting popular)",
    accent: '"Instrument Serif", serif', accentWeight: 400, body: '"Instrument Sans", sans-serif',
    google: "family=Instrument+Serif:ital@0;1&family=Instrument+Sans:wght@400;600" },
  { id: "g", scale: 0.92, lightWeight: 400, name: "Patrick Hand + Instrument Sans", note: "still handwritten, but neat marker instead of cutesy",
    accent: '"Patrick Hand", sans-serif', accentWeight: 400, body: '"Instrument Sans", sans-serif',
    google: "family=Patrick+Hand&family=Instrument+Sans:wght@400;600" },
];

function loadFont(opt) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "https://fonts.googleapis.com/css2?" + opt.google + "&display=swap";
  document.head.appendChild(link);
}

// On the table: apply ?font=<id> if present.
(function applyFontFromURL() {
  const id = new URLSearchParams(location.search).get("font");
  const opt = FONT_OPTIONS.find(o => o.id === id);
  if (!opt || !document.querySelector(".mat")) return;
  loadFont(opt);
  const root = document.documentElement.style;
  root.setProperty("--ff-hand", opt.accent);
  root.setProperty("--ff-body", opt.body);
  root.setProperty("--fw-hand", opt.accentWeight);
  root.setProperty("--fw-hand-light", opt.lightWeight);
  root.setProperty("--hand-scale", opt.scale);
})();
