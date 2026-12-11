// ---------- analytics ----------
// Sends a named event to Google Analytics (if it loaded; ad blockers often stop it).
// item = which thing on the table, e.g. "photos" or "work".
function track(event, params = {}) {
  if (typeof window.gtag === "function") window.gtag("event", event, params);
}

// ============================================================
// I SPY TABLE — prototype behavior
// ============================================================

// Change this when you travel. (Later: could be set by hand per trip.)
const WHERE_I_AM = "san francisco";

const mat = document.querySelector(".mat");
const objects = [...document.querySelectorAll(".obj")];
const inspect = document.querySelector(".inspect");      // full-screen layer
const sheet = inspect.querySelector(".sheet");            // the thing that zooms out of the object
const sheetBody = sheet.querySelector(".sheet-body");
const backdrop = document.querySelector(".sheet-backdrop");
const closeBtn = inspect.querySelector(".sheet-close");
const tidyNote = document.querySelector(".tidy-note");
const tidyDim = document.querySelector(".tidy-dim");
let thanked = false;   // only say thanks once a visit
let lastOpener = null;


// ---------- sounds ----------
// Every sound is made right here with the Web Audio API (shaped bursts of
// noise and short tones), so there are no audio files to load or license.
// "up" plays when you pick something up, "down" when you put it back.
// Everything uses the same soft pick-up / put-down sound (Christine's pick).
// The wax stamp keeps its own press.
const SOUND_OF = new Proxy({}, { get: () => "soft" });
let soundOn = localStorage.getItem("sound") !== "off";
let audio = null;

function noise(ctx, seconds) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  return src;
}
// one shaped burst of filtered noise: (when, how long, filter type/freq, loudness)
function burst(ctx, out, t, len, type, freq, vol, q = 0.8) {
  const n = noise(ctx, len), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.01, len / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  n.connect(f).connect(g).connect(out);
  n.start(t); n.stop(t + len);
}
// a short pitched knock: (when, start pitch, end pitch, how long, loudness)
function knock(ctx, out, t, f0, f1, len, vol) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + len);
}

function playSound(kind, dir = "up") {
  if (!soundOn || !kind) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
  } catch { return; }
  const ctx = audio, out = ctx.destination, t = ctx.currentTime + 0.01;
  const soft = dir === "down" ? 0.6 : 1;           // putting down is a bit quieter
  const r = (a, b) => a + Math.random() * (b - a);  // never exactly the same twice
  switch (kind) {
    case "paper":                                    // a few quick rustles
      for (let i = 0; i < 3; i++) burst(ctx, out, t + i * r(0.03, 0.06), r(0.05, 0.09), "bandpass", r(2500, 5000), 0.22 * soft, 0.7);
      break;
    case "book":                                     // pages flutter, then the cover lands
      if (dir === "up") for (let i = 0; i < 4; i++) burst(ctx, out, t + i * 0.035, 0.06, "bandpass", r(3000, 5500), 0.14, 0.9);
      knock(ctx, out, t + (dir === "up" ? 0.12 : 0), 140, 60, 0.12, 0.35 * soft);
      burst(ctx, out, t + (dir === "up" ? 0.12 : 0), 0.08, "lowpass", 900, 0.25 * soft);
      break;
    case "camera":                                   // shutter: click, then the mirror
      if (dir === "up") {
        burst(ctx, out, t, 0.025, "highpass", 2500, 0.5);
        knock(ctx, out, t, 1800, 900, 0.03, 0.12);
        burst(ctx, out, t + 0.07, 0.04, "bandpass", 1600, 0.35, 1.2);
        burst(ctx, out, t + 0.09, 0.12, "bandpass", 4000, 0.08);   // a little film-advance whirr
      } else {
        burst(ctx, out, t, 0.03, "bandpass", 1200, 0.3 * soft, 1.5); knock(ctx, out, t, 400, 200, 0.05, 0.15 * soft);
      }
      break;
    case "laptop":                                   // plastic tap; the lid clicks when it closes
      burst(ctx, out, t, 0.03, "bandpass", 1800, 0.35 * soft, 2);
      knock(ctx, out, t, dir === "up" ? 700 : 300, 150, 0.06, 0.2 * soft);
      if (dir === "down") burst(ctx, out, t + 0.05, 0.02, "highpass", 3000, 0.3);
      break;
    case "plastic":
      burst(ctx, out, t, 0.02, "highpass", 3000, 0.35 * soft);
      knock(ctx, out, t, r(1300, 1700), 800, 0.04, 0.12 * soft);
      break;
    case "wood":
      knock(ctx, out, t, r(500, 600), 300, 0.07, 0.3 * soft);
      burst(ctx, out, t, 0.03, "bandpass", 1200, 0.2 * soft, 2);
      break;
    case "stamp":                                    // a heavy press into soft wax
      knock(ctx, out, t, 120, 45, 0.18, 0.55);
      burst(ctx, out, t, 0.14, "lowpass", 600, 0.35);
      burst(ctx, out, t + 0.05, 0.12, "bandpass", 900, 0.08, 1.5);
      break;
    default:                                         // "soft": a muffled pick-up / put-down
      knock(ctx, out, t, 180, 80, 0.1, 0.25 * soft);
      burst(ctx, out, t, 0.08, "lowpass", 700, 0.2 * soft);
  }
}
const soundFor = obj => obj && SOUND_OF[obj.dataset.open];

// the little switch on the mat
const soundBtn = document.querySelector(".sound-btn");
const showSound = () => { soundBtn.textContent = soundOn ? "sound: on" : "sound: off"; soundBtn.setAttribute("aria-pressed", soundOn); };
soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  localStorage.setItem("sound", soundOn ? "on" : "off");
  showSound();
  playSound("soft");
});
showSound();

// high contrast: darker ink, solid labels, strong focus rings. Follows the
// computer's "increase contrast" setting until the visitor picks.
const contrastBtn = document.querySelector(".contrast-btn");
const savedContrast = localStorage.getItem("contrast");
let highContrast = savedContrast ? savedContrast === "high" : matchMedia("(prefers-contrast: more)").matches;
const showContrast = () => {
  document.documentElement.classList.toggle("hc", highContrast);
  contrastBtn.textContent = highContrast ? "contrast: high" : "contrast: normal";
  contrastBtn.setAttribute("aria-pressed", highContrast);
};
contrastBtn.addEventListener("click", () => {
  highContrast = !highContrast;
  localStorage.setItem("contrast", highContrast ? "high" : "normal");
  showContrast();
});
showContrast();

// ---------- the cutting mat's printing ----------
// Drawn to fit the mat at any size: border, 1" grid, 1/4" dots,
// ruler numbers on every edge, and 30/45/60° angle guides like the real mat.
function drawMat() {
  const W = mat.clientWidth, H = mat.clientHeight;
  const inches = W > H ? 18 : 12;                  // landscape: 18" wide, portrait: 12"
  const cell = W / (inches + 1.2);                 // leave room for the ruler numbers
  const m = cell * 0.6;                            // margin from the edge to the grid
  const cols = Math.floor((W - 2 * m) / cell);
  const rows = Math.floor((H - 2 * m) / cell);
  const gw = cols * cell, gh = rows * cell;
  const x0 = (W - gw) / 2, y0 = (H - gh) / 2;
  const fs = Math.max(8, cell * 0.24);
  const ink = "var(--mat-ink)";

  let nums = "";
  for (let i = 1; i <= cols; i++) {
    const x = x0 + i * cell;
    nums += `<text x="${x}" y="${y0 - fs * 0.5}">${i}</text><text x="${x}" y="${y0 + gh + fs * 1.1}">${i}</text>`;
  }
  for (let j = 1; j <= rows; j++) {
    const y = y0 + gh - j * cell + fs * 0.35;
    nums += `<text x="${x0 - fs * 0.8}" y="${y}">${j}</text><text x="${x0 + gw + fs * 0.8}" y="${y}">${j}</text>`;
  }

  // angle guides from the two bottom corners
  let angles = "";
  const L = Math.hypot(gw, gh) * 2;
  for (const deg of [30, 45, 60]) {
    const r = (deg * Math.PI) / 180;
    angles += `<line x1="${x0}" y1="${y0 + gh}" x2="${x0 + L * Math.cos(r)}" y2="${y0 + gh - L * Math.sin(r)}"/>`;
    angles += `<line x1="${x0 + gw}" y1="${y0 + gh}" x2="${x0 + gw - L * Math.cos(r)}" y2="${y0 + gh - L * Math.sin(r)}"/>`;
  }

  const q = cell / 4;
  const svg = `
  <svg class="mat-lines" width="${W}" height="${H}" aria-hidden="true">
    <defs>
      <pattern id="dots" x="${x0}" y="${y0}" width="${q}" height="${q}" patternUnits="userSpaceOnUse">
        <circle cx="0" cy="0" r="${Math.max(0.6, cell * 0.012)}" fill="${ink}" opacity=".45"/>
      </pattern>
      <pattern id="grid" x="${x0}" y="${y0}" width="${cell}" height="${cell}" patternUnits="userSpaceOnUse">
        <path d="M ${cell} 0 L 0 0 0 ${cell}" fill="none" stroke="${ink}" stroke-width="1" opacity=".75"/>
      </pattern>
      <clipPath id="grid-clip"><rect x="${x0}" y="${y0}" width="${gw}" height="${gh}"/></clipPath>
    </defs>
    <rect x="${x0}" y="${y0}" width="${gw}" height="${gh}" fill="url(#dots)"/>
    <rect x="${x0}" y="${y0}" width="${gw}" height="${gh}" fill="url(#grid)"/>
    <g clip-path="url(#grid-clip)" stroke="${ink}" stroke-width="1" opacity=".55">${angles}</g>
    <rect x="${x0}" y="${y0}" width="${gw}" height="${gh}" fill="none" stroke="${ink}" stroke-width="1.5"/>
    <g fill="${ink}" font-family="Instrument Sans, sans-serif" font-weight="600" font-size="${fs}" text-anchor="middle">${nums}</g>
  </svg>`;
  mat.querySelector(".mat-lines")?.remove();
  mat.insertAdjacentHTML("afterbegin", svg);
}
drawMat();
new ResizeObserver(drawMat).observe(mat);

// fill in the postcard: city name in big letters, filled with a photo of that city.
// Add a line here for each place you have a film photo of.
const POSTCARD_PHOTOS = {
  "san francisco": "assets/sf.webp",
  "chicago": "assets/chicago.webp",
  "santa cruz": "assets/sunset.webp",
};
// Real vintage postcards, by city. Cities without one get the drawn postcard.
const POSTCARDS = {
  "san francisco": "assets/objects/postcard-sf-vintage.jpg",
};
const postcardImg = document.querySelector(".postcard-img");
const postcardSvg = postcardImg?.parentElement.querySelector("svg");
if (POSTCARDS[WHERE_I_AM]) { postcardImg.src = POSTCARDS[WHERE_I_AM]; postcardSvg?.remove(); }
else postcardImg?.remove();
document.querySelectorAll(".postcard-place").forEach(el => (el.textContent = WHERE_I_AM));
document.querySelectorAll(".postcard-photo").forEach(el =>
  el.setAttribute("href", POSTCARD_PHOTOS[WHERE_I_AM] || "assets/sf.webp"));

// ---------- a different desk every visit ----------
// Every object is dropped somewhere random on the mat with a random tilt.
// Big things go down first; each spot is only kept if it doesn't land on
// anything already placed (or on the I Spy card, which stays put).
// If an object can't find a clear spot, it takes the least-crowded one it tried.
const isPhone = () => matchMedia("(max-width: 700px)").matches;
const rand = (a, b) => a + Math.random() * (b - a);

function overlapArea(A, B, pad = 0) {
  const w = Math.min(A.right, B.right) - Math.max(A.left, B.left) + pad;
  const h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) + pad;
  return w > 0 && h > 0 ? w * h : 0;
}

function shuffleDesk() {
  const phone = isPhone();
  const xKey = phone ? "--mx" : "--x", yKey = phone ? "--my" : "--y", wKey = phone ? "--mw" : "--w";
  const m = mat.getBoundingClientRect();
  const placed = [document.querySelector(".riddle").getBoundingClientRect()];
  const size = o => { const r = o.getBoundingClientRect(); return r.width * r.height; };

  [...objects].sort((a, b) => size(b) - size(a)).forEach(obj => {
    const st = obj.style;
    const w = parseFloat(st.getPropertyValue(wKey)) || 10;
    let best = null;
    for (let tries = 0; tries < 250; tries++) {
      const pos = { x: rand(0.5, 99 - w).toFixed(1), y: rand(0.5, 92).toFixed(1), r: rand(-14, 14).toFixed(1) };
      st.setProperty(xKey, pos.x); st.setProperty(yKey, pos.y); st.setProperty("--r", pos.r);
      const r = obj.getBoundingClientRect();
      if (r.left < m.left + 2 || r.right > m.right - 2 || r.top < m.top + 2 || r.bottom > m.bottom - 2) continue;
      const crowd = placed.reduce((sum, p) => sum + overlapArea(r, p, 8), 0);
      if (!best || crowd < best.crowd) best = { ...pos, crowd, rect: r };
      if (crowd === 0) break;
    }
    if (!best) return;   // never fit on the mat: leave it where index.html put it
    st.setProperty(xKey, best.x); st.setProperty(yKey, best.y); st.setProperty("--r", best.r);
    placed.push(best.rect);
  });
}
// Wait for photos to load (so sizes are real), shuffle, then fade the desk in.
window.addEventListener("load", () => {
  shuffleDesk();
  objects.forEach(obj => (obj.dataset.origStyle = obj.getAttribute("style")));
  mat.classList.add("ready");
});

// remember each object's starting spot so "mess it back up" can restore it
objects.forEach(obj => {
  obj.dataset.origStyle = obj.getAttribute("style");
  obj.setAttribute("aria-label", obj.dataset.label); // so screen readers hear the tag too
  obj.setAttribute("aria-haspopup", "dialog");
  // Place the hover tag so it never runs off the mat: below the object when
  // it's near the top edge, and nudged inward near the left/right edges.
  const placeTag = () => {
    const m = mat.getBoundingClientRect(), r = obj.getBoundingClientRect();
    const room = 56; // px a tag needs
    obj.classList.toggle("tag-below", r.top - m.top < room);
    const cx = r.left + r.width / 2;
    obj.classList.toggle("tag-start", cx - m.left < 90);
    obj.classList.toggle("tag-end", m.right - cx < 90);
  };
  obj.addEventListener("pointerenter", placeTag);
  obj.addEventListener("focus", placeTag);
});

// ---------- open / close the sheet ----------
// Clicking an object "picks it up": the object fades off the table and its
// inside view grows out of the spot where it was lying. Each template has a
// data-kind (notebook, book, film, finder, case, polaroid, postcard, or plain
// paper) that styles.css uses to make the view look like the object.
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let closing = false;

function zoom(obj, backwards) {
  if (!obj || reduceMotion.matches) return Promise.resolve();
  const o = obj.getBoundingClientRect(), r = sheet.getBoundingClientRect();
  const scale = Math.max(0.04, Math.min(o.width / r.width, o.height / r.height));
  const dx = o.left + o.width / 2 - (r.left + r.width / 2);
  const dy = o.top + o.height / 2 - (r.top + r.height / 2);
  const tilt = parseFloat(obj.style.getPropertyValue("--r")) || 0;
  const onTable = { transform: `translate(${dx}px, ${dy}px) rotate(${tilt}deg) scale(${scale})`, opacity: 0 };
  const inHand = { transform: "none", opacity: 1 };
  const frames = backwards ? [inHand, { opacity: 1, offset: 0.6 }, onTable] : [onTable, { opacity: 1, offset: 0.35 }, inHand];
  backdrop.animate([{ opacity: backwards ? 1 : 0 }, { opacity: backwards ? 0 : 1 }], { duration: 300, fill: "both" });
  return sheet.animate(frames, {
    duration: backwards ? 320 : 480,
    easing: backwards ? "cubic-bezier(.5,0,.75,0)" : "cubic-bezier(.2,.9,.25,1)",
  }).finished;
}

function openSheet(name, opener) {
  track("open_item", { item: name });
  const tpl = document.getElementById("t-" + name);
  if (!tpl) return;
  sheetBody.replaceChildren(tpl.content.cloneNode(true));
  sheet.dataset.kind = tpl.dataset.kind || "paper";
  sheetBody.querySelectorAll(".where-place").forEach(el => (el.textContent = WHERE_I_AM));
  if (tpl.dataset.page) {   // notebook / textbook page numbers, left and right
    const n = +tpl.dataset.page;
    [["pg pg-l", n], ["pg pg-r", n + 1]].forEach(([c, t]) =>
      sheetBody.append(Object.assign(document.createElement("span"), { className: c, textContent: t })));
  }
  if (name === "watch") renderHevy(sheetBody.querySelector(".hevy"));
  if (name === "where") fillPostcard(sheetBody);

  lastOpener = opener;
  backdrop.hidden = false;
  inspect.hidden = false;
  sheet.scrollTop = 0;
  opener?.classList.add("inspecting");
  playSound(soundFor(opener), "up");
  zoom(opener, false);
  // the laptop closes with its own red button instead of "put it back"
  (sheetBody.querySelector(".light-close") || closeBtn).focus();
  markFound(name);
}

async function closeSheet() {
  if (inspect.hidden || closing) return;
  closing = true;
  playSound(soundFor(lastOpener), "down");
  await zoom(lastOpener, true).catch(() => {});
  inspect.hidden = true;
  backdrop.hidden = true;
  closing = false;
  if (lastOpener) {
    lastOpener.classList.remove("inspecting");
    lastOpener.focus({ preventScroll: true });
  }
  if (celebrateWhenClosed) { celebrateWhenClosed = false; confetti(); }
}

// The postcard's inside view is just the card, bigger: the real one if there
// is one for this city, otherwise a copy of the drawn one from the table.
function fillPostcard(box) {
  const img = box.querySelector(".pc-big");
  if (POSTCARDS[WHERE_I_AM]) img.src = POSTCARDS[WHERE_I_AM];
  else {
    const drawn = document.querySelector('[data-open="where"] svg');
    if (drawn) img.replaceWith(Object.assign(drawn.cloneNode(true), { classList: "pc-big" }));
  }
}

// ---------- gym log (watch) ----------
// Reads the public summary that tools/fetch_hevy.py writes. The Hevy API key
// itself never reaches the browser.
async function renderHevy(box) {
  try {
    const res = await fetch("assets/data/hevy.json", { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    const fmt = d => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();
    const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || "", textContent: text || "" });
    const since = data.first_workout
      ? " since " + new Date(data.first_workout + "T12:00").toLocaleDateString("en-US", { month: "long", year: "numeric" }).toLowerCase()
      : "";
    box.replaceChildren(el("p", "hevy-total", `${data.total_workouts} workouts logged${since}`));
    const slot = box.closest(".sheet-body")?.querySelector(".gym-chart");
    if (data.muscles_all_time && slot) slot.replaceChildren(muscleChart(data.muscles_all_time));
    data.recent.forEach(w => {
      const card = el("div", "hevy-workout");
      card.append(el("p", "hevy-head", `${fmt(w.date)} · ${w.title} · ${w.minutes} min`));
      const ul = el("ul", "hevy-ex");
      w.exercises.forEach(e => ul.append(el("li", "", `${e.sets} × ${e.name}`)));
      card.append(ul);
      box.append(card);
    });
  } catch {
    box.replaceChildren(Object.assign(document.createElement("p"), { className: "aside", textContent: "(workouts didn't load)" }));
  }
}

// All-time working sets per muscle group as a spider (radar) chart, like the
// one in the Hevy app. Each spoke runs from 0 to the busiest group.
function muscleChart(muscles) {
  const size = 220, c = size / 2, R = 72;
  const max = Math.max(...muscles.map(m => m.sets)) || 1;
  const pt = (i, r) => {
    const a = -Math.PI / 2 + (i / muscles.length) * Math.PI * 2;
    return [c + Math.cos(a) * r, c + Math.sin(a) * r];
  };
  const ring = f => muscles.map((_, i) => pt(i, R * f).map(n => n.toFixed(1)).join(",")).join(" ");
  const shape = muscles.map((m, i) => pt(i, R * (m.sets / max)).map(n => n.toFixed(1)).join(",")).join(" ");
  const spokes = muscles.map((_, i) => { const [x, y] = pt(i, R); return `<line x1="${c}" y1="${c}" x2="${x}" y2="${y}"/>`; }).join("");
  const labels = muscles.map((m, i) => {
    const [x, y] = pt(i, R + 20);
    return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle">${m.group}</text>`;
  }).join("");
  const fig = document.createElement("figure");
  fig.className = "hevy-chart";
  fig.innerHTML = `
    <svg viewBox="0 0 ${size} ${size}" role="img" aria-label="All-time sets by muscle group: ${muscles.map(m => `${m.group} ${m.sets}`).join(", ")}">
      <g class="grid">${[0.25, 0.5, 0.75, 1].map(f => `<polygon points="${ring(f)}"/>`).join("")}${spokes}</g>
      <polygon class="shape" points="${shape}"/>
      <g class="labels">${labels}</g>
    </svg>
    <figcaption>all-time sets by muscle</figcaption>`;
  return fig;
}

// ---------- contact letter (in the envelope's sheet) ----------
// Sends to Formspree in the background so the visitor stays on the table.
sheetBody.addEventListener("submit", async e => {
  const form = e.target.closest("form.letter");
  if (!form) return;
  e.preventDefault();
  const status = form.querySelector(".letter-status");
  const button = form.querySelector(".letter-send");
  button.disabled = true;
  status.textContent = "";
  // the stamp comes down, presses the wax (the impression appears), and lifts away
  const wait = ms => new Promise(r => setTimeout(r, reduceMotion.matches ? 0 : ms));
  button.classList.add("pressing");
  await wait(600);
  button.classList.add("stamped");
  playSound("stamp");
  await wait(650);
  try {
    const res = await fetch(form.action, {
      method: "POST",
      body: new FormData(form),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(res.status);
    status.textContent = "sealed and sent. thanks for writing, I'll write back soon.";
    track("letter_sent");
    await wait(1600);
    closeSheet();   // the letter goes back into the envelope
  } catch {
    status.textContent = "hmm, that didn't send. try again, or message me on LinkedIn.";
    button.classList.remove("pressing", "stamped");
    button.disabled = false;
  }
});

closeBtn.addEventListener("click", closeSheet);
backdrop.addEventListener("click", closeSheet);
inspect.addEventListener("click", e => { if (e.target === inspect) closeSheet(); });
sheetBody.addEventListener("click", e => { if (e.target.closest(".light-close")) closeSheet(); });   // click beside it
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !inspect.hidden) closeSheet();
  // keep Tab inside whatever is picked up, so keyboard users don't get lost behind it
  if (e.key === "Tab" && !inspect.hidden) {
    const items = [...inspect.querySelectorAll("a[href], button:not([disabled]), input, textarea, [tabindex]:not([tabindex='-1'])")]
      .filter(el => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

// ---------- I Spy checklist + bonus finds ----------
// Main finds are listed on the card. Anything else that opens a sheet is a bonus.
const mainFinds = new Set([...document.querySelectorAll(".riddle li")].map(li => li.dataset.find));
const bonusFinds = new Set(objects.map(o => o.dataset.open).filter(n => !mainFinds.has(n)));
const found = new Set();
document.querySelector(".bonus-total").textContent = bonusFinds.size;

function markFound(name) {
  found.add(name);
  const li = document.querySelector(`.riddle li[data-find="${name}"]`);
  if (li) li.classList.add("found");
  const bonusFound = [...found].filter(n => bonusFinds.has(n)).length;
  document.querySelector(".bonus-count").textContent = bonusFound;
  const mainFound = [...found].filter(n => mainFinds.has(n)).length;
  if (mainFound === mainFinds.size && document.querySelector(".riddle-done").hidden) {
    document.querySelector(".riddle-done").hidden = false;
    celebrateWhenClosed = true;   // throw confetti once they're back at the table
  }
  announce(li ? `found it: ${li.textContent.replace(/[,.]$/, "")}. ${mainFound} of ${mainFinds.size}.` : "bonus find!");
}

// ---------- confetti, for finding everything ----------
// Little paper bits in the same shapes and colors as the scrapbook confetti
// sticker, thrown up from the I Spy card and falling over the table.
let celebrateWhenClosed = false;
function confetti() {
  track("found_everything");
  announce("you found everything!");
  if (reduceMotion.matches) return;
  const colors = ["#e6898a", "#2f5fd0", "#f3c64b", "#7fb6d9", "#c8312c"];
  const card = document.querySelector(".riddle").getBoundingClientRect();
  const layer = Object.assign(document.createElement("div"), { className: "confetti" });
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  for (let i = 0; i < 90; i++) {
    const bit = document.createElement("i");
    const round = Math.random() < 0.35;
    const w = round ? 9 : 7 + Math.random() * 7;
    bit.style.cssText = `left:${card.left + card.width / 2}px;top:${card.top + card.height / 3}px;width:${w}px;height:${round ? w : w / 2}px;background:${colors[i % colors.length]};border-radius:${round ? "50%" : "1px"}`;
    layer.append(bit);
    const angle = Math.random() * Math.PI * 2, speed = 180 + Math.random() * 420;
    const dx = Math.cos(angle) * speed, up = Math.sin(angle) * speed - 260;
    const fall = innerHeight * (0.5 + Math.random() * 0.6);
    const spin = (Math.random() - 0.5) * 1440;
    bit.animate([
      { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
      { transform: `translate(${dx * 0.7}px, ${up}px) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${dx}px, ${up + fall}px) rotate(${spin}deg)`, opacity: 0 },
    ], { duration: 1800 + Math.random() * 1200, easing: "cubic-bezier(.2,.6,.4,1)", fill: "forwards" });
  }
  setTimeout(() => layer.remove(), 3200);
}

// a hidden line that screen readers read out when something changes
const liveRegion = Object.assign(document.createElement("p"), { className: "visually-hidden" });
liveRegion.setAttribute("aria-live", "polite");
document.body.append(liveRegion);
function announce(text) { liveRegion.textContent = ""; setTimeout(() => (liveRegion.textContent = text), 50); }

// ---------- dragging ----------
// Press and move = drag. Press and release without moving = click (opens the sheet).
// Picking something up and putting it down straightens it, like tidying.
let drag = null;
let topZ = 10;

objects.forEach(obj => {
  obj.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    e.preventDefault(); // no native image-drag or text selection
    drag = {
      obj,
      startX: e.clientX,
      startY: e.clientY,
      left: obj.offsetLeft,
      top: obj.offsetTop,
      moved: false,
    };
    obj.setPointerCapture(e.pointerId);
  });

  obj.addEventListener("pointermove", e => {
    if (!drag || drag.obj !== obj) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return; // tiny wiggle = still a click
    if (!drag.moved) {
      drag.moved = true;
      obj.classList.add("dragging");
      obj.style.zIndex = ++topZ;
      playSound(soundFor(obj), "up");
    }
    // keep it on the mat
    const maxLeft = mat.clientWidth - obj.offsetWidth * 0.3;
    const maxTop = mat.clientHeight - obj.offsetHeight * 0.3;
    const left = Math.min(Math.max(drag.left + dx, -obj.offsetWidth * 0.7), maxLeft);
    const top = Math.min(Math.max(drag.top + dy, -obj.offsetHeight * 0.7), maxTop);
    // store as % so it still fits if the window resizes
    obj.style.left = (left / mat.clientWidth) * 100 + "%";
    obj.style.top = (top / mat.clientHeight) * 100 + "%";
  });

  obj.addEventListener("pointerup", () => {
    if (!drag || drag.obj !== obj) return;
    if (drag.moved) {
      obj.classList.remove("dragging");
      playSound(soundFor(obj), "down");
      obj.style.setProperty("--r", 0); // straightened
      obj.classList.add("tidied");
      obj.dataset.justDragged = "1";
      // the browser fires "click" right after this; ignore that one, then reset
      setTimeout(() => delete obj.dataset.justDragged, 0);
      checkTidy();
    }
    drag = null;
  });

  obj.addEventListener("pointercancel", () => {
    obj.classList.remove("dragging");
    drag = null;
  });

  obj.addEventListener("click", () => {
    if (obj.dataset.justDragged) return; // that was a drag, not a click
    openSheet(obj.dataset.open, obj);
  });
});

// ---------- tidy-up easter egg ----------
// "Organized" = every object has been picked up at least once (so it's straight)
// and nothing is piled on top of anything else. Any arrangement counts.
// Small overlaps are forgiven: each object's box is shrunk by a quarter on every
// side first, since photos and piles have empty corners.
function overlaps(a, b) {
  const shrink = r => {
    const px = r.width * 0.25, py = r.height * 0.25;
    return { l: r.left + px, r: r.right - px, t: r.top + py, b: r.bottom - py };
  };
  const A = shrink(a.getBoundingClientRect());
  const B = shrink(b.getBoundingClientRect());
  return A.l < B.r && B.l < A.r && A.t < B.b && B.t < A.b;
}

function checkTidy() {
  if (!objects.every(o => o.classList.contains("tidied"))) return;
  const piled = new Set();
  for (let i = 0; i < objects.length; i++)
    for (let j = i + 1; j < objects.length; j++)
      if (overlaps(objects[i], objects[j])) { piled.add(objects[i]); piled.add(objects[j]); }
  if (piled.size === 0) { if (!thanked) { track("tidied_table"); tidyNote.hidden = tidyDim.hidden = false; tidyNote.querySelector("button").focus(); } return; }
  // Almost there: everything's been moved, but some things are still on top of
  // each other. Give those a little wiggle as a hint.
  piled.forEach(o => {
    o.classList.remove("nudge");
    void o.offsetWidth; // restart the animation
    o.classList.add("nudge");
  });
}

// "you're welcome": the note goes away and the tidy table stays tidy
document.querySelector(".welcome-btn").addEventListener("click", () => {
  tidyNote.hidden = tidyDim.hidden = true;
  thanked = true;
});

// ---------- Finder window (laptop) ----------
// Click a folder to open it, ‹ to go back, a tag in the sidebar to filter.
sheetBody.addEventListener("click", e => {
  const finder = e.target.closest(".finder");
  if (!finder) return;
  const title = finder.querySelector(".finder-title");
  const back = finder.querySelector(".finder-back");
  const folders = [...finder.querySelectorAll(".folder")];
  const countShown = () =>
    (finder.querySelector(".finder-count").textContent = folders.filter(f => !f.hidden).length);

  const tab = e.target.closest(".folder-tab");
  if (tab && !finder.classList.contains("viewing")) {
    const folder = tab.closest(".folder");
    folder.classList.add("open");
    finder.classList.add("viewing");
    title.textContent = "things i've built › " + tab.querySelector("span").textContent.trim();
    track("open_project", { project: tab.querySelector("span").textContent.trim() });
    back.disabled = false;
    back.focus();
    return;
  }
  if (e.target.closest(".finder-back")) {
    folders.forEach(f => f.classList.remove("open"));
    finder.classList.remove("viewing");
    title.textContent = "things i've built";
    back.disabled = true;
    return;
  }
  const side = e.target.closest(".side-item");
  if (side) {
    finder.querySelectorAll(".side-item").forEach(b => b.classList.toggle("on", b === side));
    const tag = side.dataset.filter;
    folders.forEach(f => (f.hidden = tag !== "all" && f.dataset.tag !== tag));
    finder.querySelectorAll(".fgroup").forEach(g => (g.hidden = tag !== "all" && g.dataset.tag !== tag));
    if (finder.classList.contains("viewing")) finder.querySelector(".finder-back").click();
    countShown();
  }
});
