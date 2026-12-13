// Утро: morning routine player.
// Song is one MP3; each step plays a slice of it. Edit SEGMENTS to adjust cut points (seconds).
// Each slice = one verse + the chorus that follows it (the chorus is the "well done" for that step).
// Cut points come from Whisper word timings: the gap between the end of a chorus and the next verse.
const SEGMENTS = [
  // [start, end]  what plays                                 picture
  // Ends run right up to where the next verse starts singing (a slice may overlap the next slice's start;
  // they never play together), so the last "сам" and the music after it aren't clipped.
  [0.0,    36.60],  // intro + verse 1 (wake up) + chorus        1-wake
  [36.45,  53.00],  // verse 2 (toilet) + chorus                 2-toilet
  [52.70,  85.30],  // verse 3 (teeth) + chorus                  3-teeth
  [85.10,  114.05], // verse 4 (stairs) + chorus                 4-stairs
  [113.85, 138.55], // verse 5 (breakfast) + chorus              5-breakfast
  [138.40, 184.70], // verse 6 (dressing) + chorus               6-dressing
  [184.55, 228.0],  // verse 7 (out) + final chorus + outro      7-out
];
const CARDS = ["1-wake", "2-toilet", "3-teeth", "4-stairs", "5-breakfast", "6-dressing", "7-out"];
const COLOURS = ["#ff7a1a", "#2fa4ff", "#a259ff", "#ff4d6d", "#ffb703", "#06c39b", "#ef476f", "#ff7a1a"];
const FADE_IN = 0.05, FADE_OUT = 0.25;   // seconds: short, gentle fade at the end of each step
const LOCK_AFTER_TAP = 1500;            // ms the Done button ignores taps after a step starts

const $ = (id) => document.getElementById(id);
let ctx, buffer, src, gain, step = -1, lockedUntil = 0, wakeLock = null, loading = null;

// Preload images
const PRELOADED = CARDS.map((c) => { const i = new Image(); i.src = `img/${c}.jpg`; return i; });

async function loadAudio() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const data = await (await fetch("audio/song.mp3")).arrayBuffer();
  buffer = await ctx.decodeAudioData(data);
}

function stopAudio() {
  if (!src) return;
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(gain.gain.value, t);
  gain.gain.linearRampToValueAtTime(0, t + 0.02);
  src.stop(t + 0.03);
  src = null;
}

function playSegment(i, onEnd) {
  stopAudio();
  const [a, b] = SEGMENTS[i];
  const end = Math.min(b, buffer.duration), dur = end - a, t = ctx.currentTime + 0.05;
  src = ctx.createBufferSource(); src.buffer = buffer;
  gain = ctx.createGain(); src.connect(gain).connect(ctx.destination);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(1, t + FADE_IN);
  const fs = t + Math.max(FADE_IN, dur - FADE_OUT);
  gain.gain.setValueAtTime(1, fs);
  gain.gain.setTargetAtTime(0, fs, FADE_OUT / 4);   // smooth curve, mostly gone by the end
  const me = src;
  src.onended = () => { if (me === src && onEnd) onEnd(); };
  src.start(t, a, dur);
}

function setBg(i) { document.body.style.background = COLOURS[i % COLOURS.length];
  document.querySelector('meta[name=theme-color]').content = COLOURS[i % COLOURS.length]; }

function renderDots() {
  $("dots").innerHTML = CARDS.map((_, i) => `<i class="${i < step ? "done" : i === step ? "now" : ""}"></i>`).join("");
}

function showCard(i, animate) {
  const pic = $("pic"), img = $("picImg");
  const src = `img/${CARDS[i]}.jpg`;
  pic.getAnimations().forEach((a) => a.cancel());
  if (animate && pic.animate) {
    const out = pic.animate([{ transform: "none", opacity: 1 }, { transform: "translateX(-120%) rotate(-8deg)", opacity: 0 }],
                            { duration: 350, easing: "ease-in", fill: "forwards" });
    out.onfinish = () => {
      img.src = src;
      out.cancel();
      pic.animate([{ transform: "translateX(120%) rotate(8deg)", opacity: 0 }, { transform: "none", opacity: 1 }],
                  { duration: 400, easing: "ease-out" });
    };
    setTimeout(() => { if (!img.src.endsWith(src)) img.src = src; out.cancel(); }, 900);   // safety net
  } else {
    img.src = src;
  }
  setBg(i); renderDots();
  const btn = $("doneBtn");
  btn.classList.remove("ready"); btn.classList.add("locked");
  lockedUntil = Date.now() + LOCK_AFTER_TAP;
  setTimeout(() => btn.classList.remove("locked"), LOCK_AFTER_TAP);
  playSegment(i, () => btn.classList.add("ready"));   // pulse once the verse has finished
}

function next() {
  if (Date.now() < lockedUntil) return;
  if (paused) setPaused(false);
  tickBurst();
  step++;
  if (step < CARDS.length) { showCard(step, true); }
  else finish();
}

function finish() {
  $("card").classList.add("hidden"); $("finish").classList.remove("hidden");
  setBg(COLOURS.length - 1);
  confetti(260);
  setTimeout(() => confetti(200), 2500);
  setTimeout(() => confetti(200), 6000);
}

async function start() {
  $("playBtn").disabled = true;
  try { await (loading || (loading = loadAudio())); } catch (e) { alert("audio: " + e); $("playBtn").disabled = false; return; }
  if (ctx.state === "suspended") await ctx.resume();
  await requestWake();
  $("start").classList.add("hidden"); $("card").classList.remove("hidden");
  step = 0; showCard(0, false);
}

async function requestWake() {
  try {
    if (!("wakeLock" in navigator)) return;
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener("release", () => { wakeLock = null; });
  } catch (e) {}
}

// ---------- back / pause ----------
let paused = false;
function setPaused(p) {
  paused = p;
  $("pauseBtn").innerHTML = p ? ICON_PLAY : ICON_PAUSE;
  if (ctx) (p ? ctx.suspend() : ctx.resume());
}
const ICON_PAUSE = '<svg viewBox="0 0 100 100"><rect x="24" y="18" width="18" height="64" rx="5"/><rect x="58" y="18" width="18" height="64" rx="5"/></svg>';
const ICON_PLAY = '<svg viewBox="0 0 100 100"><polygon points="28,16 84,50 28,84"/></svg>';
$("pauseBtn").addEventListener("click", () => setPaused(!paused));
$("backBtn").addEventListener("click", () => {
  if (step <= 0) { setPaused(false); showCard(0, false); return; }   // first card: just restart its verse
  setPaused(false); step--; showCard(step, false);
});

// ---------- parent controls (hidden) ----------
// double-tap the picture = replay the current verse
let lastTap = 0;
$("pic").addEventListener("click", () => {
  const now = Date.now();
  if (now - lastTap < 350 && step >= 0 && step < CARDS.length) playSegment(step, () => $("doneBtn").classList.add("ready"));
  lastTap = now;
});
// long-press the dots for 3 s = restart
let pressStart = 0;
$("dots").addEventListener("pointerdown", () => { pressStart = Date.now(); });
$("dots").addEventListener("pointerup", () => {
  const held = Date.now() - pressStart;
  if (held > 3000) { stopAudio(); location.reload(); }
});

// ---------- effects ----------
function tickBurst() {
  const t = $("bigTick"); t.classList.remove("go"); void t.offsetWidth; t.classList.add("go");
  confetti(120);
  if (navigator.vibrate) navigator.vibrate(60);
}

const cv = $("fx"), g = cv.getContext("2d"); let parts = [], running = false;
function resize() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }
addEventListener("resize", resize); resize();
function confetti(n) {
  const cols = ["#ffd60a", "#ff4d6d", "#2fa4ff", "#2ecc71", "#a259ff", "#ffffff"];
  const W = cv.width, H = cv.height;
  for (let k = 0; k < n; k++) parts.push({ x: W / 2, y: H * 0.75, vx: (Math.random() - .5) * W * .03,
    vy: -(Math.random() * .035 + .02) * H, r: (Math.random() * 8 + 6) * devicePixelRatio, a: Math.random() * 6,
    va: (Math.random() - .5) * .4, c: cols[k % cols.length], life: 1 });
  if (!running) { running = true; requestAnimationFrame(tick); }
}
function tick() {
  g.clearRect(0, 0, cv.width, cv.height);
  parts.forEach((p) => { p.vy += cv.height * .0012; p.x += p.vx; p.y += p.vy; p.a += p.va; p.life -= .006;
    g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.globalAlpha = Math.max(p.life, 0); g.fillStyle = p.c;
    g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); g.restore(); });
  parts = parts.filter((p) => p.life > 0 && p.y < cv.height + 50);
  if (parts.length) requestAnimationFrame(tick); else { running = false; g.clearRect(0, 0, cv.width, cv.height); }
}

$("playBtn").addEventListener("click", start);
$("doneBtn").addEventListener("click", next);
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState === "visible" && wakeLock === null && step >= 0) {
    await requestWake();
  }
});
loading = loadAudio().catch(() => (loading = null));   // start decoding early

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
