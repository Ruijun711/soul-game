// 票選之魂 — 2D 橫向魂類（虛構台灣政治諷刺）。美術全部以程式繪製，未使用影像模型。
(() => {
"use strict";

// ------------------------------------------------------------------ 基本設定
const VW = 480, VH = 270, S = 3;
const cv = document.getElementById("game");
const ctx = cv.getContext("2d");
ctx.imageSmoothingEnabled = false;
const FONT = '"Microsoft JhengHei","PingFang TC","Noto Sans TC","Heiti TC",sans-serif';
const GROUND = 232, LEVEL_W = 3480, ARENA_X = 2900, GRAV = 1300;

function fit() {
  const k = Math.min(innerWidth / VW, innerHeight / VH);
  cv.style.width = Math.floor(VW * k) + "px";
  cv.style.height = Math.floor(VH * k) + "px";
}
addEventListener("resize", fit); fit();

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
function seeded(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// ------------------------------------------------------------------ 輸入
const keys = {}, pressed = {};
const KEYMAP = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down", Space: "jump", ShiftLeft: "roll", ShiftRight: "roll", KeyJ: "light",
  KeyK: "heavy", KeyL: "heal", KeyE: "use", Enter: "ok", Escape: "back" };
addEventListener("keydown", e => {
  const k = KEYMAP[e.code]; if (!k) return;
  e.preventDefault();
  if (!keys[k]) pressed[k] = true;
  keys[k] = true;
  audioInit();
});
addEventListener("keyup", e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
const buffer = {};
function bufferInputs(now) { for (const k in pressed) if (pressed[k]) buffer[k] = now; }
function take(k, now, win = 0.16) { if (buffer[k] !== undefined && now - buffer[k] <= win) { delete buffer[k]; return true; } return false; }

// ------------------------------------------------------------------ 音效
let AC = null;
function audioInit() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } }
function sfx(type) {
  if (!AC) return;
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.connect(g); g.connect(AC.destination);
  const P = { swing: ["triangle", 520, 220, 0.08, 0.08], hit: ["square", 180, 60, 0.1, 0.12], hurt: ["sawtooth", 220, 70, 0.25, 0.15],
    roll: ["sine", 160, 90, 0.12, 0.08], heal: ["sine", 440, 880, 0.35, 0.1], horn: ["square", 330, 320, 0.35, 0.08],
    die: ["sawtooth", 200, 40, 1.2, 0.18], boss: ["sawtooth", 90, 60, 0.6, 0.15], pick: ["triangle", 660, 1320, 0.2, 0.1],
    rest: ["sine", 330, 660, 0.8, 0.1], slam: ["square", 90, 30, 0.35, 0.2], shoot: ["triangle", 900, 500, 0.08, 0.05],
    win: ["triangle", 523, 1046, 1.2, 0.12] }[type];
  if (!P) return;
  o.type = P[0]; o.frequency.setValueAtTime(P[1], t); o.frequency.exponentialRampToValueAtTime(P[2], t + P[3]);
  g.gain.setValueAtTime(P[4], t); g.gain.exponentialRampToValueAtTime(0.0001, t + P[3]);
  o.start(t); o.stop(t + P[3] + 0.02);
}

// ------------------------------------------------------------------ 精靈圖
const SPR = {};
const flashCache = new Map();
function loadSprites() {
  const jobs = [];
  for (const [name, d] of Object.entries(window.SPRITE_DATA)) {
    const ent = { w: d.w, h: d.h, ax: d.ax, ay: d.ay, clips: d.clips, v: {} };
    for (const [vn, frames] of Object.entries(d.variants)) {
      ent.v[vn] = {};
      for (const [fn, url] of Object.entries(frames)) {
        const img = new Image(); img.src = url; ent.v[vn][fn] = img;
        jobs.push(new Promise(r => { img.onload = r; img.onerror = r; }));
      }
    }
    ent.def = Object.keys(ent.v)[0];
    SPR[name] = ent;
  }
  return Promise.all(jobs);
}
function whiteOf(img) {
  let c = flashCache.get(img);
  if (!c) {
    c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    x.globalCompositeOperation = "source-in"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    flashCache.set(img, c);
  }
  return c;
}
function drawSpr(name, frame, x, y, facing = 1, o = {}) {
  const s = SPR[name], img = s.v[o.variant || s.def][frame];
  if (!img) return;
  const src = o.flash ? whiteOf(img) : img;
  ctx.save();
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  const px = Math.round(x), py = Math.round(y);
  ctx.translate(px, py);
  if (o.rot) ctx.rotate(o.rot);
  if (facing < 0) ctx.scale(-1, 1);
  ctx.drawImage(src, -s.ax, -s.ay);
  ctx.restore();
}
function clipFrame(name, clip, t) {
  const c = SPR[name].clips[clip];
  const n = c.frames.length, i = Math.floor(t * 1000 / c.ms);
  return c.frames[c.loop ? i % n : Math.min(i, n - 1)];
}

// ------------------------------------------------------------------ 關卡
const solids = [
  { x: -200, y: GROUND, w: LEVEL_W + 400, h: 200 },
  { x: -40, y: -200, w: 40, h: 500 },
  { x: LEVEL_W, y: -200, w: 60, h: 500 },
  // 街道
  { x: 520, y: GROUND - 18, w: 34, h: 18, kind: "crate" },
  // 夜市
  { x: 1240, y: 192, w: 80, h: 6, one: true, kind: "plank" },
  { x: 1380, y: 164, w: 70, h: 6, one: true, kind: "plank" },
  { x: 1545, y: GROUND - 22, w: 44, h: 22, kind: "stall" },
  { x: 1700, y: 186, w: 100, h: 6, one: true, kind: "plank" },
  { x: 1950, y: 172, w: 80, h: 6, one: true, kind: "plank" },
  { x: 2200, y: 192, w: 90, h: 6, one: true, kind: "plank" },
  { x: 2360, y: GROUND - 26, w: 38, h: 26, kind: "stall" },
];
const gateSolid = { x: ARENA_X - 10, y: -200, w: 10, h: 440, gate: true };
const OFFICES = [{ x: 980, name: "街道服務處" }, { x: 2770, name: "殿堂前服務處" }];
const ZONES = [
  { x: 0, name: "選舉夜街道" }, { x: 1120, name: "廟口夜市" }, { x: 2620, name: "議事殿堂大門" }, { x: ARENA_X + 20, name: "議事殿堂" }
];
const ENEMY_DEFS = [
  { t: "worker", x: 330 }, { t: "worker", x: 640 }, { t: "waver", x: 820 },
  { t: "worker", x: 1200 }, { t: "imp", x: 1420, y: 130 }, { t: "worker", x: 1660 },
  { t: "truck", x: 1980 }, { t: "imp", x: 1900, y: 120 }, { t: "imp", x: 2260, y: 130 },
  { t: "waver", x: 2480 }, { t: "worker", x: 2560 },
];

// ------------------------------------------------------------------ 背景（預先繪製）
function mk(w, h) { const c = document.createElement("canvas"); c.width = w * S; c.height = h * S; const x = c.getContext("2d"); x.scale(S, S); x.imageSmoothingEnabled = false; return [c, x]; }
const FAR_K = 0.25, MID_K = 0.6;
let farC, midC;
function txt(x, s, px, py, size, color, align = "center", weight = "bold") {
  x.font = `${weight} ${size}px ${FONT}`; x.fillStyle = color; x.textAlign = align; x.textBaseline = "middle"; x.fillText(s, px, py);
}
function vtxt(x, s, px, py, size, color) { for (let i = 0; i < s.length; i++) txt(x, s[i], px, py + i * (size + 1), size, color); }

function buildBackgrounds() {
  const r = seeded(7);
  // 遠景：城市剪影
  const fw = Math.ceil(LEVEL_W * FAR_K + VW + 40);
  let x; [farC, x] = mk(fw, VH);
  x.fillStyle = "#f4e6b0"; x.beginPath(); x.arc(380, 48, 16, 0, 7); x.fill();
  x.fillStyle = "#1a1830"; x.beginPath(); x.arc(386, 44, 15, 0, 7); x.fill();
  for (let i = 0; i < 60; i++) { x.fillStyle = r() < 0.5 ? "#9aa0d0" : "#e8d8a0"; x.fillRect(Math.floor(r() * fw), Math.floor(r() * 110), 1, 1); }
  let bx = 0;
  while (bx < fw) {
    const w = 18 + Math.floor(r() * 26), h = 50 + Math.floor(r() * 70);
    x.fillStyle = "#1c1b34"; x.fillRect(bx, GROUND - h, w, h + 40);
    for (let wy = GROUND - h + 4; wy < GROUND - 8; wy += 6) for (let wx = bx + 3; wx < bx + w - 3; wx += 5)
      if (r() < 0.35) { x.fillStyle = r() < 0.7 ? "#e8c870" : "#80c0e0"; x.fillRect(wx, wy, 2, 2); }
    bx += w + 2 + Math.floor(r() * 6);
  }
  // 一座高塔剪影
  x.fillStyle = "#24223e";
  for (let i = 0; i < 8; i++) x.fillRect(160 + i * 1, GROUND - 60 - i * 14, 30 - i * 2, 14);
  x.fillRect(172, GROUND - 190, 4, 30);
  x.fillStyle = "#ff5050"; x.fillRect(173, GROUND - 192, 2, 2);

  // 中景
  const mw = Math.ceil(LEVEL_W * MID_K + VW + 40);
  [midC, x] = mk(mw, VH);
  const r2 = seeded(42);
  const toMid = wx => wx * MID_K;
  // 街道：騎樓透天厝
  const SIGNS = ["牙醫", "當舖", "檳榔", "便當", "眼鏡", "補習班", "按摩", "KTV", "麵店", "藥局"];
  const BANN = ["拜託拜託", "凍蒜", "請投一票", "選我就對了", "連任第十屆", "感謝鄉親"];
  let sx = 0, si = 0;
  while (sx < toMid(1150)) {
    const w = 44 + Math.floor(r2() * 20), h = 110 + Math.floor(r2() * 40);
    x.fillStyle = ["#3a3048", "#40364a", "#352c40", "#463a44"][si % 4];
    x.fillRect(sx, GROUND - h, w, h);
    x.fillStyle = "#231c2c"; x.fillRect(sx, GROUND - 36, w, 36);
    x.fillStyle = "#5a4a58"; x.fillRect(sx, GROUND - 38, w, 3);
    for (let fl = GROUND - h + 10; fl < GROUND - 48; fl += 22) {
      x.fillStyle = r2() < 0.6 ? "#f0d080" : "#2a2436"; x.fillRect(sx + 6, fl, 12, 10);
      x.fillStyle = r2() < 0.5 ? "#f0d080" : "#2a2436"; x.fillRect(sx + w - 18, fl, 12, 10);
      x.fillStyle = "#6a6070"; x.fillRect(sx + 4, fl + 11, w - 8, 2);
    }
    // 直式招牌
    const col = ["#e04040", "#40b0e0", "#f0c040", "#e060c0", "#60e080"][si % 5];
    x.fillStyle = "#16121e"; x.fillRect(sx + w - 12, GROUND - h + 14, 12, 52);
    x.strokeStyle = col; x.lineWidth = 1; x.strokeRect(sx + w - 11.5, GROUND - h + 14.5, 11, 51);
    vtxt(x, SIGNS[si % SIGNS.length], sx + w - 6, GROUND - h + 22, 8, col);
    // 競選布條
    if (si % 2 === 0) {
      x.fillStyle = si % 4 === 0 ? "#c82838" : "#e07020";
      x.fillRect(sx + 8, GROUND - 70, w - 22, 14);
      txt(x, BANN[(si / 2) % BANN.length], sx + 8 + (w - 22) / 2, GROUND - 63, 8, "#fff4c0");
    }
    // 機車
    for (let m = 0; m < 2; m++) {
      const mx = sx + 6 + m * 18;
      x.fillStyle = ["#a03030", "#3060a0", "#d0d0d0", "#30a060"][(si + m) % 4];
      x.fillRect(mx, GROUND - 12, 14, 5); x.fillRect(mx + 10, GROUND - 18, 3, 7);
      x.fillStyle = "#101014"; x.fillRect(mx, GROUND - 7, 4, 4); x.fillRect(mx + 10, GROUND - 7, 4, 4);
    }
    sx += w; si++;
  }
  // 夜市與廟
  const m0 = toMid(1150), m1 = toMid(2620);
  // 廟
  const tx = toMid(1780);
  x.fillStyle = "#5a1a1a"; x.fillRect(tx - 60, GROUND - 100, 120, 100);
  x.fillStyle = "#8a2a20"; x.fillRect(tx - 70, GROUND - 110, 140, 12);
  x.beginPath(); x.moveTo(tx - 84, GROUND - 120); x.quadraticCurveTo(tx, GROUND - 104, tx + 84, GROUND - 120);
  x.lineTo(tx + 72, GROUND - 108); x.lineTo(tx - 72, GROUND - 108); x.closePath(); x.fillStyle = "#c08a30"; x.fill();
  x.beginPath(); x.moveTo(tx - 60, GROUND - 140); x.quadraticCurveTo(tx, GROUND - 126, tx + 60, GROUND - 140);
  x.lineTo(tx + 50, GROUND - 124); x.lineTo(tx - 50, GROUND - 124); x.closePath(); x.fill();
  x.fillStyle = "#e0b040"; x.fillRect(tx - 4, GROUND - 150, 8, 10);
  x.fillStyle = "#2a0c0c"; x.fillRect(tx - 18, GROUND - 60, 36, 60);
  x.fillStyle = "#e0b040"; x.fillRect(tx - 26, GROUND - 92, 52, 14);
  txt(x, "選天宮", tx, GROUND - 85, 10, "#5a1a1a");
  x.fillStyle = "#6a2018"; for (const c of [-50, -34, 34, 50]) x.fillRect(tx + c - 3, GROUND - 98, 6, 98);
  // 攤位
  const FOOD = ["雞排", "珍奶", "臭豆腐", "蚵仔煎", "大腸包小腸", "滷味", "地瓜球", "烤玉米"];
  let fx = m0 + 10, fi = 0;
  while (fx < m1 - 30) {
    if (Math.abs(fx + 30 - tx) < 100) { fx += 30; continue; }
    const w = 54;
    x.fillStyle = "#2a2230"; x.fillRect(fx, GROUND - 40, w, 40);
    x.fillStyle = ["#e04848", "#f0a030", "#40a0d0", "#e060a0"][fi % 4];
    x.fillRect(fx - 3, GROUND - 56, w + 6, 16);
    for (let s2 = 0; s2 < w + 6; s2 += 8) { x.fillStyle = "#fff0d0"; x.fillRect(fx - 3 + s2, GROUND - 42, 4, 3); }
    txt(x, FOOD[fi % FOOD.length], fx + w / 2, GROUND - 48, 9, "#ffffff");
    x.fillStyle = "#f0d070"; x.fillRect(fx + 4, GROUND - 36, w - 8, 3);
    x.fillStyle = "#6a5040"; x.fillRect(fx + 2, GROUND - 22, w - 4, 4);
    fx += w + 14; fi++;
  }
  // 燈籠串
  for (let lx = m0; lx < m1; lx += 3) {
    const yy = GROUND - 120 + Math.sin((lx - m0) / 40 * Math.PI) * -8;
    x.fillStyle = "#4a3a30"; x.fillRect(lx, yy, 2, 1);
  }
  for (let lx = m0 + 10; lx < m1; lx += 20) {
    const yy = GROUND - 120 + Math.sin((lx - m0) / 40 * Math.PI) * -8;
    x.fillStyle = "#ff4030"; x.fillRect(lx - 3, yy + 1, 6, 7); x.fillStyle = "#ffd070"; x.fillRect(lx - 1, yy + 3, 2, 3);
  }
  // 殿堂（大門與內部）
  const h0 = toMid(2620);
  x.fillStyle = "#2a2430"; x.fillRect(h0, 0, mw - h0, VH);
  x.fillStyle = "#3a3444"; x.fillRect(h0, 30, mw - h0, 8);
  for (let c = h0 + 20; c < mw; c += 46) {
    x.fillStyle = "#c8c0b0"; x.fillRect(c, 40, 12, GROUND - 40);
    x.fillStyle = "#e8e0d0"; x.fillRect(c + 2, 40, 3, GROUND - 40);
    x.fillStyle = "#a8a090"; x.fillRect(c - 3, 36, 18, 6); x.fillRect(c - 3, GROUND - 6, 18, 6);
  }
  const hallSigns = ["肅靜", "迴避", "議事殿堂", "連任萬歲"];
  for (let i = 0; i < 6; i++) {
    const cx2 = h0 + 60 + i * 92;
    x.fillStyle = "#8a1820"; x.fillRect(cx2, 60, 28, 70);
    x.fillStyle = "#e0b040"; x.fillRect(cx2, 60, 28, 3); x.fillRect(cx2, 127, 28, 3);
    vtxt(x, hallSigns[i % hallSigns.length], cx2 + 14, 72, 10, "#f0d070");
  }
  const pod = toMid(3300);
  x.fillStyle = "#5a3a24"; x.fillRect(pod - 40, GROUND - 46, 80, 46);
  x.fillStyle = "#e0b040"; x.fillRect(pod - 40, GROUND - 46, 80, 4);
  txt(x, "主席台", pod, GROUND - 28, 11, "#f0d070");
}

// ------------------------------------------------------------------ 遊戲狀態
let G0;
const SAVE_KEY = "piaoxuan_soul_v1";
function newGame() {
  return { votes: 0, hpLv: 0, stLv: 0, atkLv: 0, office: -1, drop: null, bossDead: false, deaths: 0, time: 0 };
}
function lvl(g) { return g.hpLv + g.stLv + g.atkLv; }
function upCost(g) { return Math.floor(150 * Math.pow(1.25, lvl(g))); }
const maxHp = g => 100 + 15 * g.hpLv, maxSt = g => 100 + 12 * g.stLv, atkMul = g => 1 + 0.12 * g.atkLv;
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(G0)); } catch (e) {} }
function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && typeof s.votes === "number") return s; } catch (e) {} return null; }

let P, enemies, boss, projs, parts, warns, texts, cam, scene, hitstop, shake, banner, menu, gateClosed, fade, now, zoneIdx, msg;

function spawnPoint() { return G0.office >= 0 ? OFFICES[G0.office].x + 30 : 40; }
function makePlayer() {
  return { x: spawnPoint(), y: GROUND, vx: 0, vy: 0, bw: 6, bh: 24, face: 1, onGround: true, st: "idle", t: 0,
    hp: maxHp(G0), sp: maxSt(G0), spDelay: 0, bento: 3, invul: 0, combo: 0, queued: false, hitSet: null, coyote: 0, anim: 0, healDone: false };
}
function makeEnemy(d) {
  const base = { type: d.t, x: d.x, y: d.y || GROUND, home: d.x, homeY: d.y || GROUND, vx: 0, vy: 0, face: -1, st: "idle", t: 0, flash: 0, anim: Math.random(), aggro: false, onGround: true, dead: false, deadT: 0, cd: rnd(0.5, 1.5), say: null };
  const T = { worker: { hp: 45, bw: 6, bh: 26, votes: 40 }, waver: { hp: 85, bw: 6, bh: 26, votes: 80 },
    truck: { hp: 150, bw: 32, bh: 30, votes: 130 }, imp: { hp: 26, bw: 7, bh: 14, votes: 30 } }[d.t];
  return Object.assign(base, T, { max: T.hp });
}
function makeBoss() {
  return { x: 3320, y: GROUND, vx: 0, vy: 0, bw: 16, bh: 64, face: -1, st: "sleep", t: 0, hp: 900, max: 900, phase: 1,
    flash: 0, anim: 0, cd: 1.2, last: "", say: null, onGround: true, dead: false, hitSet: null, extra: 0 };
}
function resetWorld(fromDeath) {
  P = makePlayer();
  enemies = ENEMY_DEFS.map(makeEnemy);
  boss = G0.bossDead ? null : makeBoss();
  projs = []; parts = []; warns = []; texts = [];
  gateClosed = false; hitstop = 0; shake = 0; menu = null; msg = null;
  cam = { x: clamp(P.x - 200, 0, LEVEL_W - VW) };
  zoneIdx = -1;
  fade = { a: 1, to: 0 };
}

// ------------------------------------------------------------------ 物理
function allSolids() { return gateClosed ? solids.concat([gateSolid]) : solids; }
function moveBody(e, dt, opt = {}) {
  if (!opt.fly) e.vy = Math.min(e.vy + GRAV * dt, 700);
  const sol = allSolids();
  e.hitWall = false;
  e.x += e.vx * dt;
  for (const s of sol) {
    if (s.one) continue;
    if (e.x + e.bw > s.x && e.x - e.bw < s.x + s.w && e.y > s.y + 0.5 && e.y - e.bh < s.y + s.h) {
      if (e.vx > 0 || (e.vx === 0 && e.x < s.x + s.w / 2)) e.x = s.x - e.bw; else e.x = s.x + s.w + e.bw;
      e.hitWall = true;
    }
  }
  const oldY = e.y;
  e.y += e.vy * dt;
  e.onGround = false;
  for (const s of sol) {
    if (!(e.x + e.bw > s.x && e.x - e.bw < s.x + s.w)) continue;
    if (s.one) {
      if (e.vy >= 0 && oldY <= s.y + 0.5 && e.y >= s.y && !e.dropThrough) { e.y = s.y; e.vy = 0; e.onGround = true; }
      continue;
    }
    if (e.y > s.y && e.y - e.bh < s.y + s.h) {
      if (e.vy >= 0 && oldY <= s.y + 1) { e.y = s.y; e.vy = 0; e.onGround = true; }
      else if (e.vy < 0) { e.y = s.y + s.h + e.bh; e.vy = 0; }
    }
  }
}
const hurtbox = e => ({ x: e.x - e.bw, y: e.y - e.bh, w: e.bw * 2, h: e.bh });
function frontBox(e, x0, x1, y0, y1) {
  return e.face > 0 ? { x: e.x + x0, y: e.y + y0, w: x1 - x0, h: y1 - y0 } : { x: e.x - x1, y: e.y + y0, w: x1 - x0, h: y1 - y0 };
}

// ------------------------------------------------------------------ 特效
function burst(x, y, n, colors, sp = 120, life = 0.5, g = 400) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = rnd(sp * 0.3, sp);
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: rnd(life * 0.5, life), t: 0, c: colors[i % colors.length], g, s: Math.random() < 0.3 ? 2 : 1 });
  }
}
function say(e, text, dur = 1.2) { e.say = { text, t: dur }; }
function floatText(x, y, text, color) { texts.push({ x, y, text, color, t: 1.0 }); }

// ------------------------------------------------------------------ 玩家
function hurtPlayer(dmg, fromX, kb = 140) {
  if (P.invul > 0 || P.st === "dead" || (P.st === "roll" && P.t > 0.03 && P.t < 0.34)) return false;
  P.hp -= dmg; sfx("hurt"); shake = Math.max(shake, 4); hitstop = 0.06;
  burst(P.x, P.y - 14, 8, ["#ff4040", "#ffffff"]);
  if (P.hp <= 0) { P.hp = 0; P.st = "dead"; P.t = 0; P.vx = 0; sfx("die"); G0.deaths++; return true; }
  const dir = P.x < fromX ? -1 : 1;
  P.st = "hurt"; P.t = 0; P.vx = dir * kb; P.vy = -150; P.invul = 0.7; P.queued = false;
  return true;
}
function useStamina(n) { if (P.sp < 1) return false; P.sp -= n; P.spDelay = 0.6; return true; }

function updatePlayer(dt) {
  P.t += dt; P.anim += dt;
  if (P.invul > 0) P.invul -= dt;
  const can = ["idle", "run", "air"].includes(P.st);
  const dirIn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  P.coyote = P.onGround ? 0.08 : P.coyote - dt;

  if (P.st === "dead") { P.vx *= 0.9; moveBody(P, dt); return; }

  // 服務處互動
  const off = nearOffice();
  if (can && P.onGround && off >= 0 && take("use", now)) { openOffice(off); return; }
  if (can && take("heal", now)) {
    if (P.bento > 0 && P.onGround) { P.st = "heal"; P.t = 0; P.healDone = false; P.vx = 0; }
    else if (P.bento <= 0) floatText(P.x, P.y - 34, "沒便當了", "#c0c0c0");
  }
  if (can && P.onGround && take("roll", now) && useStamina(22)) {
    P.st = "roll"; P.t = 0; if (dirIn) P.face = dirIn; sfx("roll");
  } else if (can && take("light", now) && useStamina(14)) {
    startSwing("light", 0);
  } else if (can && take("heavy", now) && useStamina(30)) {
    startSwing("heavy", 0);
  } else if (can && P.coyote > 0 && take("jump", now)) {
    if (keys.down) P.dropT = 0.25;
    else { P.vy = -440; P.onGround = false; P.coyote = 0; P.st = "air"; }
  }
  if (P.dropT > 0) P.dropT -= dt;

  switch (P.st) {
    case "idle": case "run": case "air": {
      const sp = 115;
      P.vx = dirIn * sp;
      if (dirIn) P.face = dirIn;
      if (!keys.jump && P.vy < -150) P.vy = -150;
      P.dropThrough = P.dropT > 0;
      P.st = !P.onGround ? "air" : (dirIn ? "run" : "idle");
      break;
    }
    case "roll": {
      const k = P.t / 0.42;
      P.vx = P.face * (k < 0.7 ? 200 : 200 * (1 - (k - 0.7) / 0.3));
      if (P.t >= 0.42) P.st = "idle";
      break;
    }
    case "light": case "heavy": updateSwing(dt); break;
    case "heal":
      P.vx = 0;
      if (!P.healDone && P.t >= 0.55) {
        P.healDone = true; P.bento--; const h = Math.round(maxHp(G0) * 0.45); P.hp = Math.min(maxHp(G0), P.hp + h);
        sfx("heal"); burst(P.x, P.y - 16, 12, ["#80ff90", "#fff1b8"], 60, 0.7, -60); floatText(P.x, P.y - 36, "+" + h, "#80ff90");
      }
      if (P.t >= 1.0) P.st = "idle";
      break;
    case "hurt":
      P.vx *= 0.9;
      if (P.t >= 0.35 && P.onGround) P.st = "idle";
      break;
  }
  moveBody(P, dt);
  P.x = clamp(P.x, 8, LEVEL_W - 8);

  if (P.spDelay > 0) P.spDelay -= dt;
  else if (!["light", "heavy", "roll"].includes(P.st)) P.sp = Math.min(maxSt(G0), P.sp + 55 * dt);
}

const SWING = {
  light: [{ dur: 0.34, a0: 0.09, a1: 0.19, dmg: 20, box: [2, 30, -28, -6] }, { dur: 0.34, a0: 0.09, a1: 0.19, dmg: 20, box: [2, 30, -28, -6] }, { dur: 0.44, a0: 0.12, a1: 0.24, dmg: 30, box: [2, 34, -30, -4] }],
  heavy: [{ dur: 0.78, a0: 0.42, a1: 0.54, dmg: 48, box: [0, 38, -38, 0] }],
};
function startSwing(kind, idx) {
  const dirIn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (dirIn) P.face = dirIn;
  P.st = kind; P.t = 0; P.combo = idx; P.queued = false; P.hitSet = new Set(); P.swung = false;
}
function updateSwing(dt) {
  const sw = SWING[P.st][P.combo];
  P.vx = (P.t < 0.1 ? P.face * 70 : P.vx * 0.8);
  if (!P.onGround) P.vx *= 0.9;
  if (P.t >= sw.a0 && !P.swung) { P.swung = true; sfx("swing"); }
  if (P.t >= sw.a0 && P.t <= sw.a1) {
    const box = frontBox(P, sw.box[0], sw.box[1], sw.box[2], sw.box[3]);
    const dmg = Math.round(sw.dmg * atkMul(G0) * rnd(0.95, 1.05));
    for (const e of enemies) if (!e.dead && !P.hitSet.has(e) && overlap(box, hurtbox(e))) { P.hitSet.add(e); hitEnemy(e, dmg, P.st === "heavy"); }
    if (boss && !boss.dead && boss.st !== "sleep" && !P.hitSet.has(boss) && overlap(box, hurtbox(boss))) { P.hitSet.add(boss); hitBoss(dmg); }
  }
  if (P.st === "light" && P.t > 0.12 && take("light", now, 0.3)) P.queued = true;
  if (P.t >= sw.dur) {
    if (P.st === "light" && P.queued && P.combo < 2 && useStamina(14)) startSwing("light", P.combo + 1);
    else P.st = "idle";
  }
}

// ------------------------------------------------------------------ 敵人
function hitEnemy(e, dmg, heavy) {
  e.hp -= dmg; e.flash = 0.1; hitstop = Math.max(hitstop, heavy ? 0.08 : 0.05); sfx("hit");
  burst(e.x, e.y - e.bh * 0.6, 7, ["#ffffff", "#ffe070"], 140, 0.3);
  if (e.hp <= 0) {
    e.dead = true; e.deadT = 0; G0.votes += e.votes; floatText(e.x, e.y - e.bh - 6, "+" + e.votes + " 票", "#ffe070");
    burst(e.x, e.y - e.bh / 2, 14, ["#ffffff", "#f0f0f0", "#d02028"], 150, 0.8); return;
  }
  const stagger = e.type === "worker" || e.type === "imp" || (e.type === "waver" && heavy);
  if (stagger) { e.st = "stun"; e.t = 0; e.vx = (e.x < P.x ? -1 : 1) * (heavy ? 120 : 70); }
  e.aggro = true;
}
function updateEnemy(e, dt) {
  e.anim += dt; e.t += dt;
  if (e.flash > 0) e.flash -= dt;
  if (e.say) { e.say.t -= dt; if (e.say.t <= 0) e.say = null; }
  if (e.dead) { e.deadT += dt; return; }
  const dx = P.x - e.x, dist = Math.abs(dx), dy = Math.abs(P.y - e.y);
  const pAlive = P.st !== "dead";
  if (!e.aggro && pAlive && dist < (e.type === "imp" ? 240 : 220) && dy < (e.type === "imp" ? 170 : 70)) { e.aggro = true; if (Math.random() < 0.7) say(e, pick(e.type)); }
  if (!pAlive || Math.abs(e.x - e.home) > 360 || (gateClosed && P.x > ARENA_X)) e.aggro = false;
  const T = e.type;
  if (T === "imp") return updateImp(e, dt, dx, dist);
  if (T === "truck") return updateTruck(e, dt, dx, dist, dy);

  if (e.st === "stun") { e.vx *= 0.85; if (e.t > 0.3) { e.st = "idle"; e.cd = 0.3; } }
  else if (e.st === "wind") {
    e.vx = 0;
    if (e.t >= (T === "worker" ? 0.5 : 0.75)) { e.st = "atk"; e.t = 0; e.hitDone = false; if (T === "waver") sfx("swing"); }
  } else if (e.st === "atk") {
    e.vx = 0;
    const box = T === "worker" ? frontBox(e, 2, 26, -26, -8) : frontBox(e, 4, 46, -26, -4);
    if (!e.hitDone && e.t < 0.18 && overlap(box, hurtbox(P))) { if (hurtPlayer(T === "worker" ? 16 : 26, e.x, T === "waver" ? 200 : 140)) e.hitDone = true; }
    if (T === "worker" && e.t < 0.02) burst(e.x + e.face * 14, e.y - 18, 6, ["#ffffff", "#c8c8d8"], 90, 0.5, 200);
    if (e.t >= 0.25) { e.st = "idle"; e.cd = T === "worker" ? 0.7 : 1.0; }
  } else {
    e.cd -= dt;
    if (e.aggro) {
      e.face = dx > 0 ? 1 : -1;
      const reach = T === "worker" ? 22 : 42;
      if (dist > reach) { e.vx = e.face * (T === "worker" ? 48 : 32); e.st = "walk"; }
      else { e.vx = 0; e.st = "idle"; if (e.cd <= 0 && dy < 30) { e.st = "wind"; e.t = 0; } }
    } else {
      if (Math.abs(e.x - e.home) > 40) e.face = e.x > e.home ? -1 : 1;
      e.vx = e.face * 20; e.st = "walk";
    }
  }
  moveBody(e, dt);
  if (e.hitWall && e.st === "walk" && !e.aggro) e.face *= -1;
}
const SAYS = { worker: ["拜託拜託！", "凍蒜！", "參考一下！", "支持一下！"], waver: ["凍蒜！凍蒜！", "衝衝衝！"], truck: ["叭叭！"], imp: ["你哪位？", "已檢舉", "笑死", "帶風向"] };
const pick = t => SAYS[t][Math.floor(Math.random() * SAYS[t].length)];

function updateImp(e, dt, dx, dist) {
  if (e.st === "stun") { e.vx *= 0.9; e.vy *= 0.9; if (e.t > 0.35) e.st = "idle"; }
  else if (e.aggro) {
    e.face = dx > 0 ? 1 : -1;
    const tx = P.x - e.face * 90 + Math.sin(e.anim * 0.8) * 30, ty = P.y - 80 + Math.sin(e.anim * 2.3) * 10;
    e.vx += (clamp((tx - e.x) * 2, -90, 90) - e.vx) * dt * 3;
    e.vy += (clamp((ty - e.y) * 2, -90, 90) - e.vy) * dt * 3;
    e.cd -= dt;
    if (e.cd <= 0) {
      e.cd = 2.4; sfx("shoot");
      const sx = e.x, sy = e.y - 8, ang = Math.atan2(P.y - 14 - sy, P.x - sx);
      projs.push({ k: "comment", x: sx, y: sy, vx: Math.cos(ang) * 130, vy: Math.sin(ang) * 130, g: 0, w: 10, h: 8, dmg: 12, life: 3 });
      if (Math.random() < 0.4) say(e, pick("imp"));
    }
  } else { e.vx = clamp(e.home - e.x, -60, 60) + Math.sin(e.anim) * 20; e.vy = (e.homeY + Math.sin(e.anim * 2) * 6 - e.y); }
  e.x += e.vx * dt; e.y += e.vy * dt;
  e.y = Math.min(e.y, GROUND - 30);
  e.x = Math.min(e.x, ARENA_X - 24);
}
function updateTruck(e, dt, dx, dist, dy) {
  const front = (dx > 0 ? 1 : -1) === e.face;
  if (e.st === "honk") {
    e.vx = 0;
    if (e.t >= 0.85) { e.st = "charge"; e.t = 0; e.hitDone = false; }
  } else if (e.st === "charge") {
    e.vx = e.face * 290;
    if (!e.hitDone && overlap(hurtbox(e), hurtbox(P))) { if (hurtPlayer(30, e.x - e.face * 40, 260)) e.hitDone = true; }
    if (e.hitWall || e.t > 1.6) { e.st = "cool"; e.t = 0; e.vx = 0; if (e.hitWall) { shake = 5; sfx("slam"); burst(e.x + e.face * 34, e.y - 16, 10, ["#c0c0c0", "#ffe060"]); } }
  } else if (e.st === "cool") {
    e.vx = 0;
    if (e.t > 1.3) { e.st = "idle"; e.face = dx > 0 ? 1 : -1; }
  } else {
    if (e.aggro && dist < 300 && dy < 40) {
      if (!front && e.t > 0.6) { e.face *= -1; e.t = 0; }
      if (front) { e.st = "honk"; e.t = 0; sfx("horn"); say(e, "叭叭！", 0.9); }
    } else {
      if (Math.abs(e.x - e.home) > 80) e.face = e.x > e.home ? -1 : 1;
      e.vx = e.face * 30;
    }
  }
  moveBody(e, dt);
}

// ------------------------------------------------------------------ Boss
function hitBoss(dmg) {
  if (boss.st === "transition") { floatText(boss.x, boss.y - 80, "無效", "#a0a0a0"); return; }
  boss.hp -= dmg; boss.flash = 0.1; hitstop = Math.max(hitstop, 0.05); sfx("hit");
  burst(boss.x + (P.x - boss.x) * 0.4, boss.y - 40, 8, ["#ffffff", "#ffe070"], 150, 0.3);
  if (boss.hp <= 0) {
    boss.hp = 0; boss.dead = true; boss.st = "dead"; boss.t = 0; sfx("win"); shake = 8;
    projs = []; warns = [];
    return;
  }
  if (boss.phase === 1 && boss.hp <= boss.max / 2) {
    boss.phase = 2; boss.st = "transition"; boss.t = 0; boss.vx = 0; say(boss, "我抗議！！", 1.8); sfx("boss"); shake = 6;
    projs = projs.filter(p => p.k !== "wave"); warns = [];
  }
}
const BOSS_ATK1 = ["charge", "throw", "mic"], BOSS_ATK2 = ["charge", "throw", "mic", "rain", "leap", "leap"];
function bossChoose(dist) {
  let list = (boss.phase === 1 ? BOSS_ATK1 : BOSS_ATK2).filter(a => a !== boss.last);
  if (dist < 70) list = list.filter(a => a !== "throw");
  const a = list[Math.floor(Math.random() * list.length)];
  boss.last = a; boss.t = 0;
  const r = boss.phase === 2;
  switch (a) {
    case "charge": boss.st = "charge_w"; say(boss, "拍桌！", 0.8); break;
    case "throw": boss.st = "throw_w"; say(boss, "看看這份資料！", 1.0); break;
    case "mic": boss.st = "mic_w"; say(boss, "喂喂喂～", 0.9); break;
    case "rain": boss.st = "rain"; boss.extra = 0; say(boss, "灑票啦！", 1.6); break;
    case "leap": boss.st = "leap_w"; say(boss, "主席台是我的！", 1.0); break;
  }
  if (r) boss.cdMul = 0.7; else boss.cdMul = 1;
}
function updateBoss(dt) {
  const b = boss; b.t += dt; b.anim += dt;
  if (b.flash > 0) b.flash -= dt;
  if (b.say) { b.say.t -= dt; if (b.say.t <= 0) b.say = null; }
  const dx = P.x - b.x, dist = Math.abs(dx);
  const r = b.phase === 2, spd = r ? 0.75 : 1;
  const faceP = () => { b.face = dx > 0 ? 1 : -1; };
  switch (b.st) {
    case "sleep": b.vx = 0; break;
    case "intro": b.vx = 0; if (b.t > 2.2) { b.st = "idle"; b.t = 0; b.cd = 0.6; } break;
    case "idle":
      faceP();
      if (P.st === "dead") { b.vx = 0; break; }
      b.vx = dist > 110 ? b.face * (r ? 55 : 40) : 0;
      b.cd -= dt;
      if (b.cd <= 0) { b.vx = 0; bossChoose(dist); }
      break;
    case "charge_w": b.vx = 0; if (b.t < 0.2) faceP(); if (b.t >= 0.7 * spd) { b.st = "charge"; b.t = 0; b.hitDone = false; sfx("boss"); } break;
    case "charge": {
      b.vx = b.face * (r ? 360 : 310);
      const box = { x: b.x - 22, y: b.y - 60, w: 44, h: 60 };
      if (!b.hitDone && overlap(box, hurtbox(P))) { if (hurtPlayer(30, b.x, 240)) b.hitDone = true; }
      if (b.hitWall || b.t > 0.75) { b.st = "recover"; b.t = 0; b.vx = 0; if (b.hitWall) { shake = 7; sfx("slam"); } }
      break;
    }
    case "throw_w": b.vx = 0; faceP(); if (b.t >= 0.55 * spd) {
      b.st = "throw"; b.t = 0; sfx("shoot");
      const n = r ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const tt = 0.85 + i * 0.12, tx = P.x + (i - (n - 1) / 2) * 45;
        const sx = b.x + b.face * 30, sy = b.y - 46;
        projs.push({ k: "folder", x: sx, y: sy, vx: (tx - sx) / tt, vy: -(600 * tt) / 2 + (GROUND - 10 - sy) / tt, g: 600, w: 10, h: 7, dmg: 20, life: 3, spin: 0 });
      }
    } break;
    case "throw": b.vx = 0; if (b.t > 0.4) { b.st = "recover"; b.t = 0; } break;
    case "mic_w": b.vx = 0; faceP(); if (b.t >= 0.75 * spd) { b.st = "mic"; b.t = 0; b.extra = 0; } break;
    case "mic":
      b.vx = 0;
      if (b.extra === 0 || (r && b.extra === 1 && b.t > 0.55)) {
        b.extra++; sfx("boss"); shake = Math.max(shake, 2);
        projs.push({ k: "wave", x: b.x + b.face * 30, y: GROUND, vx: b.face * 210, vy: 0, g: 0, w: 14, h: 34, dmg: 24, life: 3, ground: true });
      }
      if (b.t > (r ? 1.0 : 0.6)) { b.st = "recover"; b.t = 0; }
      break;
    case "rain":
      b.vx = 0;
      if (b.t > 0.4 && b.extra < 14 && b.t > 0.4 + b.extra * 0.16) {
        b.extra++;
        const tx = clamp(P.x + rnd(-110, 110), ARENA_X + 10, LEVEL_W - 10);
        warns.push({ x: tx, t: 0, dur: 0.6 });
      }
      if (b.t > 3.0) { b.st = "recover"; b.t = 0; }
      break;
    case "leap_w": b.vx = 0; faceP(); if (b.t >= 0.5) {
      b.st = "leap"; b.t = 0; const T = 0.8, tx = clamp(P.x, ARENA_X + 30, LEVEL_W - 30);
      b.vx = (tx - b.x) / T; b.vy = -GRAV * T / 2; b.onGround = false; b.hitDone = false;
    } break;
    case "leap":
      if (b.t > 0.1 && b.onGround) {
        b.vx = 0; shake = 9; sfx("slam"); burst(b.x, b.y, 20, ["#c8c0b0", "#ffe070"], 160, 0.6);
        if (Math.abs(P.x - b.x) < 40 && P.y > b.y - 40) hurtPlayer(36, b.x, 260);
        for (const d of [-1, 1]) projs.push({ k: "shock", x: b.x + d * 30, y: GROUND, vx: d * 230, vy: 0, g: 0, w: 12, h: 14, dmg: 18, life: 1.1, ground: true });
        b.st = "recover"; b.t = 0;
      }
      break;
    case "recover": b.vx = 0; if (b.t > (r ? 0.55 : 0.8)) { b.st = "idle"; b.t = 0; b.cd = rnd(0.5, 1.2) * (b.cdMul || 1); } break;
    case "transition": b.vx = 0; if (b.t > 2.0) { b.st = "idle"; b.t = 0; b.cd = 0.4; } break;
    case "dead": b.vx = 0; break;
  }
  moveBody(b, dt);
  b.x = clamp(b.x, ARENA_X + 20, LEVEL_W - 20);
}
function bossFrame(b) {
  switch (b.st) {
    case "charge_w": return "slam_wind";
    case "charge": return "slam";
    case "throw_w": return "throw_wind";
    case "throw": return "throw";
    case "mic_w": case "mic": case "transition": case "rain": return "mic";
    case "leap_w": case "recover": return "crouch";
    case "leap": return "leap";
    case "dead": return "crouch";
    default: return clipFrame("boss", "idle", b.anim);
  }
}

// ------------------------------------------------------------------ 投射物
function updateProjs(dt) {
  for (const p of projs) {
    p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.spin !== undefined) p.spin += dt * 10;
    const box = p.ground ? { x: p.x - p.w / 2, y: p.y - p.h, w: p.w, h: p.h } : { x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h };
    if (overlap(box, hurtbox(P)) && hurtPlayer(p.dmg, p.x - p.vx * 0.01)) p.life = 0;
    if (!p.ground && p.y > GROUND - 2) { p.life = 0; burst(p.x, GROUND - 2, 4, ["#e8c878", "#ffffff"], 60, 0.3); }
    if (p.ground && (p.x < ARENA_X - 4 || p.x > LEVEL_W)) p.life = 0;
  }
  projs = projs.filter(p => p.life > 0);
  for (const w of warns) {
    w.t += dt;
    if (w.t >= w.dur && !w.fired) { w.fired = true; projs.push({ k: "ballot", x: w.x, y: -10, vx: 0, vy: 420, g: 0, w: 6, h: 8, dmg: 15, life: 2 }); }
  }
  warns = warns.filter(w => w.t < w.dur + 0.1);
}

// ------------------------------------------------------------------ 服務處
function nearOffice() { for (let i = 0; i < OFFICES.length; i++) if (Math.abs(P.x - OFFICES[i].x) < 28) return i; return -1; }
function openOffice(i) {
  G0.office = i; P.hp = maxHp(G0); P.sp = maxSt(G0); P.bento = 3; P.st = "idle"; P.vx = 0;
  enemies = ENEMY_DEFS.map(makeEnemy); projs = []; sfx("rest");
  menu = { sel: 0, office: i, t: 0 };
  save();
}
const MENU_ITEMS = [
  { k: "hp", label: "增加血量", desc: g => `血量上限 ${maxHp(g)} → ${maxHp(g) + 15}` },
  { k: "st", label: "增加耐力", desc: g => `耐力上限 ${maxSt(g)} → ${maxSt(g) + 12}` },
  { k: "atk", label: "增加攻擊", desc: g => `攻擊倍率 ${atkMul(g).toFixed(2)} → ${(atkMul(g) + 0.12).toFixed(2)}` },
  { k: "leave", label: "離開服務處", desc: () => "繼續拜票之路" },
];
function updateMenu() {
  menu.t += 1 / 60;
  if (pressed.up) menu.sel = (menu.sel + MENU_ITEMS.length - 1) % MENU_ITEMS.length;
  if (pressed.down) menu.sel = (menu.sel + 1) % MENU_ITEMS.length;
  if (pressed.back || pressed.use) { menu = null; return; }
  if (pressed.light || pressed.ok || pressed.jump) {
    const it = MENU_ITEMS[menu.sel];
    if (it.k === "leave") { menu = null; return; }
    const c = upCost(G0);
    if (G0.votes >= c) {
      G0.votes -= c; if (it.k === "hp") G0.hpLv++; if (it.k === "st") G0.stLv++; if (it.k === "atk") G0.atkLv++;
      P.hp = maxHp(G0); P.sp = maxSt(G0); sfx("pick"); save();
    } else { sfx("hurt"); menu.err = 0.8; }
  }
  if (menu && menu.err > 0) menu.err -= 1 / 60;
}

// ------------------------------------------------------------------ 主流程
function update(dt) {
  now += dt;
  if (scene === "title") {
    if (pressed.ok || pressed.jump || pressed.light) {
      const sv = loadSave();
      G0 = pressed.ok && sv && !sv.bossDead ? sv : newGame();
      if (pressed.ok && sv && sv.bossDead) G0 = newGame();
      resetWorld(); scene = "play"; now = 0;
    }
    return;
  }
  if (scene === "end") {
    if (pressed.ok) { scene = "title"; try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
    return;
  }
  bufferInputs(now);
  G0.time += dt;
  if (fade.a !== fade.to) fade.a += Math.sign(fade.to - fade.a) * Math.min(Math.abs(fade.to - fade.a), dt * 2);
  if (menu) { for (const k in buffer) delete buffer[k]; updateMenu(); return; }
  if (hitstop > 0) { hitstop -= dt; return; }

  updatePlayer(dt);
  for (const e of enemies) updateEnemy(e, dt);
  enemies = enemies.filter(e => !(e.dead && e.deadT > 0.7));
  if (boss) {
    if (boss.st === "sleep" && P.x > ARENA_X + 30 && P.st !== "dead") {
      gateClosed = true; boss.st = "intro"; boss.t = 0; sfx("boss"); shake = 5; say(boss, "年輕人，你也想選？", 2.0);
      banner = { text: "萬年議員", sub: "連任第十屆 · 議事殿堂之主", t: 0 };
    }
    updateBoss(dt);
    if (boss.dead && boss.t > 3.5) {
      G0.bossDead = true; G0.votes += 3000; boss = null; gateClosed = false; save();
      msg = { text: "凍蒜！", sub: "你當選了", color: "#ffd040", t: 0 };
    }
  }
  updateProjs(dt);

  // 掉落的選票
  if (G0.drop && P.st !== "dead" && Math.abs(P.x - G0.drop.x) < 14 && Math.abs(P.y - G0.drop.y) < 30) {
    G0.votes += G0.drop.n; floatText(P.x, P.y - 36, "撿回 " + G0.drop.n + " 票", "#ffe070"); sfx("pick"); G0.drop = null;
  }
  for (const p of parts) { p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y > GROUND && p.g > 0) { p.y = GROUND; p.vy *= -0.3; p.vx *= 0.6; } }
  parts = parts.filter(p => p.t < p.life);
  for (const t of texts) { t.t -= dt; t.y -= 18 * dt; }
  texts = texts.filter(t => t.t > 0);

  // 攝影機
  let target = P.x - VW / 2 + P.face * 30;
  let lo = 0, hi = LEVEL_W - VW;
  if (gateClosed) lo = ARENA_X - 10;
  cam.x += (clamp(target, lo, hi) - cam.x) * Math.min(1, dt * 6);
  cam.x = clamp(cam.x, lo, hi);
  if (shake > 0) shake = Math.max(0, shake - dt * 20);

  // 區域名稱
  let zi = 0; for (let i = 0; i < ZONES.length; i++) if (P.x >= ZONES[i].x) zi = i;
  if (zi !== zoneIdx) { if (zoneIdx !== -1 && zi !== 3) banner = { text: ZONES[zi].name, t: 0 }; zoneIdx = zi; }
  if (banner) { banner.t += dt; if (banner.t > 3) banner = null; }
  if (msg) {
    msg.t += dt;
    if (msg.text === "凍蒜！" && msg.t > 4.5) { scene = "end"; msg = null; }
  }

  // 死亡
  if (P.st === "dead") {
    if (P.t > 0.9 && !msg) msg = { text: "你落選了", sub: "", color: "#c02020", t: 0 };
    if (P.t > 4.2) {
      G0.drop = G0.votes > 0 ? { x: P.x, y: P.y, n: G0.votes } : null;
      G0.votes = 0; save(); resetWorld(true); msg = null;
    }
  }
}

// ------------------------------------------------------------------ 繪製
function T(s, x, y, size, color, align = "center", stroke = null, weight = "bold") {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (stroke) { ctx.lineWidth = Math.max(1, size / 6); ctx.strokeStyle = stroke; ctx.lineJoin = "round"; ctx.strokeText(s, x, y); }
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
function bubble(text, x, y) {
  ctx.font = `bold 8px ${FONT}`;
  const w = Math.ceil(ctx.measureText(text).width) + 8;
  ctx.fillStyle = "#fffbe8"; ctx.fillRect(Math.round(x - w / 2), Math.round(y - 12), w, 12);
  ctx.fillRect(Math.round(x - 2), Math.round(y), 4, 2);
  ctx.strokeStyle = "#1b1424"; ctx.lineWidth = 0.6; ctx.strokeRect(Math.round(x - w / 2) + 0.3, Math.round(y - 12) + 0.3, w - 0.6, 11.4);
  T(text, x, y - 6, 8, "#1b1424");
}
function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, "#0c0b1e"); g.addColorStop(0.6, "#2a1c40"); g.addColorStop(1, "#5a2a48");
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
}
function drawGround(cx) {
  const x0 = Math.floor(cx) - 2, x1 = x0 + VW + 4;
  // 街道柏油
  const seg = (a, b, top, fill, line) => {
    const s = Math.max(a, x0), e = Math.min(b, x1); if (s >= e) return;
    ctx.fillStyle = top; ctx.fillRect(s, GROUND, e - s, 3);
    ctx.fillStyle = fill; ctx.fillRect(s, GROUND + 3, e - s, VH - GROUND);
    if (line) line(s, e);
  };
  seg(0, 1120, "#6a6070", "#2c2834", (s, e) => { ctx.fillStyle = "#e8e0a0"; for (let x = Math.floor(s / 40) * 40; x < e; x += 40) ctx.fillRect(x, GROUND + 18, 20, 2); });
  seg(1120, 2620, "#8a5a40", "#3a2a2a", (s, e) => { ctx.fillStyle = "#4a3434"; for (let x = Math.floor(s / 16) * 16; x < e; x += 16) ctx.fillRect(x, GROUND + 3, 1, 40); ctx.fillRect(s, GROUND + 14, e - s, 1); ctx.fillRect(s, GROUND + 26, e - s, 1); });
  seg(2620, LEVEL_W + 60, "#d8d0c0", "#9a9080", (s, e) => { ctx.fillStyle = "#8a2028"; ctx.fillRect(Math.max(s, ARENA_X), GROUND + 3, Math.max(0, e - Math.max(s, ARENA_X)), 8); ctx.fillStyle = "#b0a898"; for (let x = Math.floor(s / 32) * 32; x < e; x += 32) ctx.fillRect(x, GROUND + 11, 1, 30); });
  // 路燈
  for (let lx = 100; lx < 1120; lx += 210) if (lx > x0 - 20 && lx < x1 + 20) {
    ctx.fillStyle = "#3a3a48"; ctx.fillRect(lx, GROUND - 80, 3, 80); ctx.fillRect(lx, GROUND - 80, 14, 3);
    ctx.fillStyle = "#ffe8a0"; ctx.fillRect(lx + 10, GROUND - 77, 5, 2);
    ctx.fillStyle = "rgba(255,232,160,0.08)"; ctx.beginPath(); ctx.moveTo(lx + 12, GROUND - 76); ctx.lineTo(lx - 14, GROUND); ctx.lineTo(lx + 38, GROUND); ctx.fill();
  }
  // 教學提示
  const tips = [[60, "← → 移動　空白鍵 跳躍"], [230, "J 輕攻擊（可連段）　K 重攻擊"], [420, "Shift 翻滾（無敵、耗耐力）"], [700, "L 吃便當補血"], [930, "E 進入服務處：休息、升級"], [1050, "死亡會掉落選票，回原地可撿回"]];
  for (const [tx, s] of tips) if (tx > x0 - 120 && tx < x1 + 120) T(s, tx, GROUND + 24, 7, "#a8a0b8", "left");
}
function drawSolids() {
  for (const s of solids) {
    if (s.kind === "crate") { ctx.fillStyle = "#6a4a2a"; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.fillStyle = "#8a6a40"; ctx.fillRect(s.x + 2, s.y + 2, s.w - 4, 2); ctx.fillRect(s.x + 2, s.y + s.h - 4, s.w - 4, 2); T("選舉公報", s.x + s.w / 2, s.y + s.h / 2 + 1, 5, "#f0e0c0"); }
    if (s.kind === "plank") { ctx.fillStyle = "#7a4a2a"; ctx.fillRect(s.x, s.y, s.w, 4); ctx.fillStyle = "#a06a3a"; ctx.fillRect(s.x, s.y, s.w, 1); ctx.fillStyle = "#4a2a1a"; ctx.fillRect(s.x + 4, s.y + 4, 2, GROUND - s.y - 4); ctx.fillRect(s.x + s.w - 6, s.y + 4, 2, GROUND - s.y - 4); }
    if (s.kind === "stall") { ctx.fillStyle = "#c0c0c8"; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.fillStyle = "#8a8a98"; ctx.fillRect(s.x, s.y + s.h - 3, s.w, 3); ctx.fillStyle = "#e04040"; ctx.fillRect(s.x, s.y, s.w, 3); T("攤車", s.x + s.w / 2, s.y + s.h / 2 + 1, 6, "#3a3a48"); }
  }
  if (gateClosed) {
    const t = now * 4;
    for (let y = 0; y < GROUND; y += 2) { ctx.fillStyle = `rgba(255,${120 + 60 * Math.sin(t + y * 0.1) | 0},60,${0.35 + 0.2 * Math.sin(t + y * 0.2)})`; ctx.fillRect(ARENA_X - 8 + Math.sin(t + y * 0.15) * 2, y, 6, 2); }
  }
}
function drawOffices() {
  OFFICES.forEach((o, i) => {
    drawSpr("office", "office", o.x, GROUND, 1, { variant: G0.office === i ? "lit" : "dark" });
    T(o.name.length > 4 ? "服務處" : "服務處", o.x, GROUND - 46, 9, "#ffe070", "center", "#5a1010");
    if (G0.office === i) { ctx.fillStyle = `rgba(255,210,120,${0.08 + 0.04 * Math.sin(now * 3)})`; ctx.beginPath(); ctx.arc(o.x, GROUND - 14, 34, 0, 7); ctx.fill(); }
  });
}
function drawPlayer() {
  const st = P.st;
  let f = "idle0", rot = 0;
  if (st === "idle") f = clipFrame("player", "idle", P.anim);
  else if (st === "run") f = clipFrame("player", "run", P.anim);
  else if (st === "air") f = P.vy < 0 ? "jump" : "fall";
  else if (st === "roll") f = "roll" + Math.min(3, Math.floor(P.t / 0.42 * 4));
  else if (st === "light") { const sw = SWING.light[P.combo]; f = P.t < sw.a0 ? "l_wind" : P.t < sw.a1 + 0.04 ? "l_hit" : "l_follow"; }
  else if (st === "heavy") f = P.t < 0.42 ? "h_wind" : "h_slam";
  else if (st === "heal") f = P.t < 0.35 ? "heal0" : "heal1";
  else if (st === "hurt") f = "hurt";
  else if (st === "dead") { f = "hurt"; rot = -Math.min(1, P.t * 2) * Math.PI / 2 * P.face; }
  const blink = P.invul > 0 && Math.floor(P.invul * 20) % 2 === 0;
  drawSpr("player", f, P.x, P.y, P.face, { alpha: blink ? 0.4 : (st === "dead" ? Math.max(0, 1 - (P.t - 1.5) / 1.5) : 1), rot });
  // 斬擊特效
  if (st === "light" || st === "heavy") {
    const sw = SWING[st][P.combo];
    if (P.t >= sw.a0 && P.t <= sw.a1 + 0.05) {
      const k = (P.t - sw.a0) / (sw.a1 + 0.05 - sw.a0);
      ctx.save(); ctx.translate(Math.round(P.x), Math.round(P.y - 18)); ctx.scale(P.face, 1);
      ctx.strokeStyle = st === "heavy" ? `rgba(255,190,80,${1 - k})` : `rgba(255,255,255,${0.9 - k * 0.8})`;
      ctx.lineWidth = st === "heavy" ? 4 : 2.5;
      const R = st === "heavy" ? 26 : 20;
      ctx.beginPath();
      if (st === "heavy") ctx.arc(4, 0, R, -Math.PI * 0.6, -Math.PI * 0.6 + Math.PI * 1.0 * Math.min(1, k * 2));
      else if (P.combo === 1) ctx.arc(4, 0, R, Math.PI * 0.4, Math.PI * 0.4 - Math.PI * 0.8 * Math.min(1, k * 2), true);
      else ctx.arc(4, 0, R, -Math.PI * 0.45, -Math.PI * 0.45 + Math.PI * 0.85 * Math.min(1, k * 2));
      ctx.stroke(); ctx.restore();
    }
  }
}
function drawEnemy(e) {
  const al = e.dead ? Math.max(0, 1 - e.deadT / 0.7) : 1;
  const o = { flash: e.flash > 0, alpha: al };
  let f;
  switch (e.type) {
    case "worker": f = e.st === "wind" ? "wind" : e.st === "atk" ? "throw" : e.st === "walk" ? clipFrame("worker", "walk", e.anim) : "walk1"; drawSpr("worker", f, e.x, e.y, e.face, o); break;
    case "waver": f = e.st === "wind" ? "wind" : e.st === "atk" ? "swing" : clipFrame("waver", "idle", e.anim); drawSpr("waver", f, e.x, e.y, e.face, o); break;
    case "truck": {
      f = (e.st === "charge" || Math.abs(e.vx) > 1) ? clipFrame("truck", "drive", e.anim * (e.st === "charge" ? 3 : 1)) : "drive0";
      const sh = e.st === "honk" ? Math.round(Math.sin(e.t * 60)) : 0;
      drawSpr("truck", f, e.x + sh, e.y, e.face, o);
      ctx.save(); ctx.globalAlpha = al; T("凍蒜", Math.round(e.x + sh - e.face * 9), Math.round(e.y - 21), 11, "#d02020"); ctx.restore();
      if (e.st === "honk") { ctx.fillStyle = `rgba(255,240,120,${0.5 + 0.5 * Math.sin(now * 30)})`; ctx.fillRect(Math.round(e.x + e.face * 30) - 1, e.y - 18, 3, 3); }
      break;
    }
    case "imp": f = clipFrame("imp", "fly", e.anim); drawSpr("imp", f, e.x, e.y, e.face, o); break;
  }
  if (!e.dead && e.hp < e.max) {
    const w = e.type === "truck" ? 40 : 20, y = e.y - (e.type === "truck" ? 46 : e.type === "imp" ? 22 : e.type === "waver" ? 32 : 32);
    ctx.fillStyle = "#200810"; ctx.fillRect(Math.round(e.x - w / 2), y, w, 2);
    ctx.fillStyle = "#d03030"; ctx.fillRect(Math.round(e.x - w / 2), y, Math.round(w * e.hp / e.max), 2);
  }
  if (e.say && !e.dead) bubble(e.say.text, e.x, e.y - (e.type === "truck" ? 50 : e.type === "waver" ? 58 : e.type === "imp" ? 24 : 36));
}
function drawBoss() {
  const b = boss; if (!b) return;
  let al = 1;
  if (b.st === "dead") al = Math.max(0, 1 - (b.t - 1.0) / 2);
  const shakeX = b.st === "transition" || (b.st === "dead" && b.t < 1.2) ? Math.round(Math.sin(now * 50) * 1.5) : 0;
  const variant = b.phase === 2 && !(b.st === "transition" && b.t < 0.6 && Math.floor(b.t * 20) % 2) ? "rage" : "calm";
  if (b.phase === 2 && b.st !== "dead") { ctx.fillStyle = `rgba(255,60,40,${0.12 + 0.06 * Math.sin(now * 6)})`; ctx.beginPath(); ctx.ellipse(b.x, b.y - 34, 34, 42, 0, 0, 7); ctx.fill(); }
  drawSpr("boss", bossFrame(b), b.x + shakeX, b.y, b.face, { variant, flash: b.flash > 0, alpha: al });
  if (b.st === "charge_w" || b.st === "leap_w" || b.st === "throw_w" || b.st === "mic_w") {
    if (Math.floor(now * 12) % 2) { ctx.fillStyle = "#ffef80"; ctx.fillRect(Math.round(b.x + b.face * 8) - 1, b.y - 76, 3, 6); ctx.fillRect(Math.round(b.x + b.face * 8) - 1, b.y - 68, 3, 2); }
  }
  if (b.say) bubble(b.say.text, b.x, b.y - 84);
  if (b.st === "dead" && b.t > 0.5 && b.t < 3) for (let i = 0; i < 2; i++) parts.push({ x: b.x + rnd(-20, 20), y: b.y - rnd(10, 70), vx: rnd(-30, 30), vy: rnd(-80, -20), life: 0.8, t: 0, c: Math.random() < 0.5 ? "#ffffff" : "#d02028", g: 100, s: 2 });
}
function drawProjs() {
  for (const p of projs) {
    if (p.k === "comment") drawSpr("items", "comment", p.x, p.y + 5, p.vx < 0 ? -1 : 1);
    else if (p.k === "folder") drawSpr("items", "folder", p.x, p.y + 5, 1, { rot: p.spin });
    else if (p.k === "ballot") drawSpr("items", "ballot", p.x, p.y + 5, 1);
    else if (p.k === "wave" || p.k === "shock") {
      ctx.save(); ctx.translate(Math.round(p.x), p.y);
      const col = p.k === "wave" ? "#80e0ff" : "#ffd070";
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = col; ctx.globalAlpha = 0.9 - i * 0.25; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(-Math.sign(p.vx) * i * 5, -p.h / 2, 3 + i, p.h / 2, 0, 0, 7); ctx.stroke();
      }
      ctx.restore();
    }
  }
  for (const w of warns) {
    const k = w.t / w.dur;
    ctx.fillStyle = `rgba(255,60,60,${0.3 + 0.5 * k})`; ctx.fillRect(Math.round(w.x - 5 * k - 2), GROUND - 2, Math.round(10 * k + 4), 2);
  }
}
function drawDrop() {
  if (!G0.drop) return;
  const d = G0.drop;
  ctx.fillStyle = `rgba(255,220,90,${0.25 + 0.15 * Math.sin(now * 4)})`; ctx.beginPath(); ctx.arc(d.x, d.y - 8, 12, 0, 7); ctx.fill();
  drawSpr("items", "votebox", d.x, d.y + Math.sin(now * 3) * 1.5 - 1, 1);
}
function bar(x, y, w, h, v, max, col, back = "#200810") {
  ctx.fillStyle = "#0a0810"; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = back; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * clamp(v / max, 0, 1)), h);
}
function drawHUD() {
  const mh = maxHp(G0), ms = maxSt(G0);
  bar(10, 10, Math.round(mh * 0.9), 5, P.hp, mh, "#c82838");
  bar(10, 18, Math.round(ms * 0.9), 3, P.sp, ms, "#38a858", "#0a2010");
  for (let i = 0; i < 3; i++) drawSpr("items", "bento", 16 + i * 13, 37, 1, { alpha: i < P.bento ? 1 : 0.25 });
  drawSpr("items", "ballot", VW - 64, 21, 1);
  T(String(G0.votes), VW - 56, 15, 10, "#fff4c0", "left", "#1b1424");
  T("選票", VW - 70, 15, 7, "#c8b090", "right");
  if (boss && boss.st !== "sleep") {
    const w = 260, x = (VW - w) / 2, y = VH - 22;
    T("萬年議員", x, y - 7, 8, "#f0e0c0", "left", "#1b1424");
    bar(x, y, w, 4, boss.hp, boss.max, boss.phase === 2 ? "#e04020" : "#a82030");
  }
  const oi = nearOffice();
  if (oi >= 0 && !menu && P.st !== "dead") T("E 進入服務處", P.x - cam.x, P.y - 44, 8, "#ffffff", "center", "#1b1424");
  if (banner) {
    const a = banner.t < 0.5 ? banner.t / 0.5 : banner.t > 2.4 ? Math.max(0, (3 - banner.t) / 0.6) : 1;
    ctx.globalAlpha = a;
    ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(0, 96, VW, banner.sub ? 52 : 36);
    T(banner.text, VW / 2, 114, 18, "#f0e0c0", "center", "#1b1424");
    if (banner.sub) T(banner.sub, VW / 2, 136, 8, "#c8b090");
    ctx.globalAlpha = 1;
  }
  if (msg) {
    const a = Math.min(1, msg.t / 0.8);
    ctx.globalAlpha = a * 0.6; ctx.fillStyle = "#000"; ctx.fillRect(0, 100, VW, 64); ctx.globalAlpha = a;
    T(msg.text, VW / 2, 128, 30, msg.color, "center", "#000");
    if (msg.sub) T(msg.sub, VW / 2, 154, 10, "#f0e0c0");
    ctx.globalAlpha = 1;
  }
  if (menu) drawMenu();
}
function drawMenu() {
  ctx.fillStyle = "rgba(10,6,14,0.82)"; ctx.fillRect(0, 0, VW, VH);
  T(OFFICES[menu.office].name, VW / 2, 34, 16, "#ffe070", "center", "#5a1010");
  T("已休息：血量、耐力、便當補滿（敵人也復活了）", VW / 2, 54, 8, "#c8c0b0");
  T(`持有選票 ${G0.votes}　　升級費用 ${upCost(G0)}　　等級 ${lvl(G0) + 1}`, VW / 2, 72, 9, "#fff4c0");
  MENU_ITEMS.forEach((it, i) => {
    const y = 100 + i * 30, sel = i === menu.sel;
    ctx.fillStyle = sel ? "rgba(200,60,50,0.5)" : "rgba(255,255,255,0.06)"; ctx.fillRect(VW / 2 - 120, y - 11, 240, 24);
    T((sel ? "▶ " : "") + it.label, VW / 2 - 110, y - 2, 10, sel ? "#ffffff" : "#c0b8c8", "left");
    T(it.desc(G0), VW / 2 + 112, y + 6, 7, "#a8a0b0", "right");
  });
  T("↑↓ 選擇　J／Enter 確定　E／Esc 離開", VW / 2, 228, 8, "#a8a0b8");
  if (menu.err > 0) T("選票不足！", VW / 2, 246, 10, "#ff6060");
}
function drawTitle() {
  drawSky();
  ctx.drawImage(farC, 0, 0, VW * S, VH * S, 0, 0, VW, VH);
  ctx.drawImage(midC, 0, 0, VW * S, VH * S, 0, 0, VW, VH);
  ctx.fillStyle = "rgba(6,4,12,0.62)"; ctx.fillRect(0, 0, VW, VH);
  T("票選之魂", VW / 2, 70, 40, "#e8d8b0", "center", "#2a0808");
  T("一場關於選票、便當與萬年議員的硬核拜票之旅", VW / 2, 104, 9, "#c8b090");
  const sv = loadSave();
  const blink = Math.floor(now * 2) % 2 === 0;
  if (blink) T("按 空白鍵 開始新遊戲", VW / 2, 146, 11, "#ffffff");
  if (sv && !sv.bossDead) T("按 Enter 繼續上次進度", VW / 2, 164, 9, "#ffe070");
  const lines = ["← → 移動　空白鍵 跳躍　↓+空白 穿過木板", "J 輕攻擊　K 重攻擊　Shift 翻滾", "L 吃便當補血　E 服務處休息與升級"];
  lines.forEach((l, i) => T(l, VW / 2, 196 + i * 14, 8, "#a8a0b8"));
  T("本作人物與情節純屬虛構．美術為程式繪製", VW / 2, 256, 7, "#6a6078");
  drawSpr("player", clipFrame("player", "idle", now), 120, 150, 1);
  drawSpr("boss", clipFrame("boss", "idle", now), 372, 160, -1);
}
function drawEnd() {
  ctx.fillStyle = "#0a0810"; ctx.fillRect(0, 0, VW, VH);
  T("凍蒜！", VW / 2, 60, 36, "#ffd040", "center", "#3a1a00");
  T("萬年議員終於退休了。選天宮的鞭炮響了一整夜。", VW / 2, 104, 9, "#f0e0c0");
  T("你成為了新任里長……　至於下一屆？那又是另一場拜票之路。", VW / 2, 120, 9, "#f0e0c0");
  const m = Math.floor(G0.time / 60), s = Math.floor(G0.time % 60);
  T(`遊玩時間 ${m} 分 ${s} 秒　　落選次數 ${G0.deaths}　　等級 ${lvl(G0) + 1}`, VW / 2, 156, 9, "#fff4c0");
  T("按 Enter 回到標題", VW / 2, 200, 10, Math.floor(now * 2) % 2 ? "#ffffff" : "#a8a0b8");
  drawSpr("player", "idle0", VW / 2, 250, 1);
}
function render() {
  ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.imageSmoothingEnabled = false;
  if (scene === "title") { drawTitle(); return; }
  if (scene === "end") { drawEnd(); return; }
  drawSky();
  const cx = cam.x + (shake ? rnd(-shake, shake) : 0), cy = shake ? rnd(-shake, shake) * 0.5 : 0;
  const farX = Math.floor(cam.x * FAR_K), midX = Math.floor(cam.x * MID_K);
  ctx.drawImage(farC, farX * S, 0, VW * S, VH * S, 0, cy * 0.3, VW, VH);
  ctx.drawImage(midC, midX * S, 0, VW * S, VH * S, 0, cy * 0.6, VW, VH);
  ctx.save(); ctx.translate(-Math.round(cx), Math.round(cy));
  drawGround(cx); drawSolids(); drawOffices(); drawDrop();
  for (const e of enemies) drawEnemy(e);
  drawBoss();
  drawPlayer();
  drawProjs();
  for (const p of parts) { ctx.globalAlpha = Math.max(0, 1 - p.t / p.life); ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s); }
  ctx.globalAlpha = 1;
  for (const t of texts) { ctx.globalAlpha = Math.min(1, t.t * 2); T(t.text, t.x, t.y, 8, t.color, "center", "#1b1424"); }
  ctx.globalAlpha = 1;
  ctx.restore();
  // 暗角
  const vg = ctx.createRadialGradient(VW / 2, VH / 2, 120, VW / 2, VH / 2, 300);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.5)");
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
  drawHUD();
  if (fade.a > 0) { ctx.fillStyle = `rgba(0,0,0,${fade.a})`; ctx.fillRect(0, 0, VW, VH); }
}

// ------------------------------------------------------------------ 迴圈
let last = 0, acc = 0;
const STEP = 1 / 60;
function frame(ts) {
  const t = ts / 1000;
  acc += Math.min(0.1, t - (last || t)); last = t;
  while (acc >= STEP) { update(STEP); for (const k in pressed) pressed[k] = false; acc -= STEP; }
  render();
  requestAnimationFrame(frame);
}
scene = "title"; now = 0;
// 供自動測試使用
window.__game = { get P() { return P; }, get boss() { return boss; }, get G() { return G0; }, get enemies() { return enemies; }, get scene() { return scene; }, keys, pressed, update, render };
loadSprites().then(() => { buildBackgrounds(); requestAnimationFrame(frame); });
})();
