// sprites.js — every picture in the game is painted here onto offscreen
// canvases: eight distinct karts, palms, lamps, grandstands, a lighthouse,
// item crates and more. No image files, no borrowed art.

export const RACERS = [
  { name: 'Pip',     team: 'Ember Works',   body: '#ff5a3c', trim: '#ffd23c', helmet: '#fff3e0', suit: '#20304d' },
  { name: 'Zara',    team: 'Violet Vipers', body: '#8b3dff', trim: '#37e0c8', helmet: '#2b1055', suit: '#f2e9ff' },
  { name: 'Milo',    team: 'Harbour Hogs',  body: '#1fa8dd', trim: '#ffffff', helmet: '#ffcf3f', suit: '#0d3b57' },
  { name: 'Juniper', team: 'Palm Racers',   body: '#27b463', trim: '#ffe45e', helmet: '#0e4d2e', suit: '#eafff1' },
  { name: 'Theo',    team: 'Café Racers',   body: '#f4f1ea', trim: '#d93b3b', helmet: '#d93b3b', suit: '#333333' },
  { name: 'Cleo',    team: 'Sunset Sirens', body: '#ff2e88', trim: '#7df9ff', helmet: '#ffe45e', suit: '#4a0e2e' },
  { name: 'Bram',    team: 'Rock Lobsters', body: '#ff8a1e', trim: '#263238', helmet: '#263238', suit: '#fff2df' },
  { name: 'Suki',    team: 'Moon Moths',    body: '#ffd23c', trim: '#5b3df0', helmet: '#5b3df0', suit: '#2c2150' },
];

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

// A kart seen from behind-three-quarter: fat rear tyres, wing, exhausts,
// driver with helmet and number roundel. Painted big, scaled down in game.
export function paintKart(racer, number) {
  const c = canvas(360, 300), x = c.getContext('2d');
  const cx = 180;
  // ground shadow
  x.fillStyle = 'rgba(20,8,30,.38)'; x.beginPath(); x.ellipse(cx, 272, 148, 26, 0, 0, 7); x.fill();
  // rear tyres
  for (const s of [-1, 1]) {
    const tx = cx + s * 118;
    const g = x.createLinearGradient(tx - 42, 0, tx + 42, 0);
    g.addColorStop(0, '#15151c'); g.addColorStop(0.45, '#3c3c4a'); g.addColorStop(1, '#101016');
    x.fillStyle = g; rr(x, tx - 42, 178, 84, 96, 26); x.fill();
    x.fillStyle = racer.trim; x.beginPath(); x.arc(tx, 226, 21, 0, 7); x.fill();
    x.fillStyle = '#22222e'; x.beginPath(); x.arc(tx, 226, 11, 0, 7); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.20)'; x.lineWidth = 5;
    for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(tx - 34, 198 + i * 26); x.lineTo(tx + 34, 190 + i * 26); x.stroke(); }
    // front tyres peeking out
    x.fillStyle = '#1b1b24'; rr(x, cx + s * 96 - 26, 150, 52, 62, 18); x.fill();
  }
  // chassis / body shell
  const body = x.createLinearGradient(0, 120, 0, 260);
  body.addColorStop(0, shade(racer.body, 1.25)); body.addColorStop(0.55, racer.body); body.addColorStop(1, shade(racer.body, 0.62));
  x.fillStyle = body;
  x.beginPath();
  x.moveTo(cx - 108, 252); x.quadraticCurveTo(cx - 118, 176, cx - 70, 150);
  x.quadraticCurveTo(cx, 128, cx + 70, 150); x.quadraticCurveTo(cx + 118, 176, cx + 108, 252);
  x.quadraticCurveTo(cx, 270, cx - 108, 252); x.closePath(); x.fill();
  // side pods + stripe
  x.fillStyle = shade(racer.body, 0.78);
  rr(x, cx - 116, 196, 52, 44, 16); x.fill(); rr(x, cx + 64, 196, 52, 44, 16); x.fill();
  x.fillStyle = racer.trim; rr(x, cx - 15, 146, 30, 112, 12); x.fill();
  // seat + driver torso
  x.fillStyle = '#23232f'; rr(x, cx - 52, 108, 104, 78, 24); x.fill();
  x.fillStyle = racer.suit; rr(x, cx - 44, 116, 88, 66, 26); x.fill();
  x.fillStyle = racer.trim; rr(x, cx - 44, 150, 88, 12, 6); x.fill();
  // arms to the wheel
  x.strokeStyle = racer.suit; x.lineWidth = 21; x.lineCap = 'round';
  x.beginPath(); x.moveTo(cx - 40, 138); x.quadraticCurveTo(cx - 66, 128, cx - 48, 108); x.stroke();
  x.beginPath(); x.moveTo(cx + 40, 138); x.quadraticCurveTo(cx + 66, 128, cx + 48, 108); x.stroke();
  x.fillStyle = '#1c1c26'; x.beginPath(); x.ellipse(cx, 104, 46, 15, 0, 0, 7); x.fill();
  x.strokeStyle = '#45455a'; x.lineWidth = 6; x.beginPath(); x.ellipse(cx, 104, 46, 15, 0, 0, 7); x.stroke();
  // helmet with visor stripe and shine
  const helm = x.createRadialGradient(cx - 16, 44, 8, cx, 72, 58);
  helm.addColorStop(0, shade(racer.helmet.startsWith('#') ? racer.helmet : '#ffffff', 1.3));
  helm.addColorStop(1, shade(racer.helmet.startsWith('#') ? racer.helmet : '#cccccc', 0.72));
  x.fillStyle = helm; x.beginPath(); x.arc(cx, 74, 47, 0, 7); x.fill();
  x.fillStyle = racer.body; x.beginPath(); x.arc(cx, 74, 47, Math.PI * 1.08, Math.PI * 1.92); x.lineTo(cx, 74); x.fill();
  x.fillStyle = 'rgba(16,20,38,.88)'; rr(x, cx - 40, 66, 80, 17, 8); x.fill();
  x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.ellipse(cx - 20, 46, 15, 8, -0.6, 0, 7); x.fill();
  // rear wing on struts
  x.fillStyle = '#23232f'; rr(x, cx - 62, 128, 13, 44, 5); x.fill(); rr(x, cx + 49, 128, 13, 44, 5); x.fill();
  const wing = x.createLinearGradient(0, 104, 0, 140);
  wing.addColorStop(0, shade(racer.body, 1.2)); wing.addColorStop(1, shade(racer.body, 0.66));
  x.fillStyle = wing; rr(x, cx - 118, 104, 236, 34, 13); x.fill();
  x.fillStyle = racer.trim; rr(x, cx - 118, 104, 236, 9, 5); x.fill();
  x.fillStyle = '#fff'; x.font = '900 25px Trebuchet MS, sans-serif'; x.textAlign = 'center';
  x.fillText(racer.name.toUpperCase(), cx, 132);
  // number roundel + exhausts
  x.fillStyle = '#fff8ec'; x.beginPath(); x.arc(cx, 216, 27, 0, 7); x.fill();
  x.strokeStyle = racer.body; x.lineWidth = 5; x.stroke();
  x.fillStyle = '#23232f'; x.font = '900 34px Trebuchet MS, sans-serif'; x.fillText(String(number), cx, 229);
  for (const s of [-1, 1]) {
    x.fillStyle = '#8d93a6'; x.beginPath(); x.ellipse(cx + s * 58, 256, 15, 10, 0, 0, 7); x.fill();
    x.fillStyle = '#26262f'; x.beginPath(); x.ellipse(cx + s * 58, 256, 9, 6, 0, 0, 7); x.fill();
  }
  return c;
}

export function paintPalm() {
  const c = canvas(260, 380), x = c.getContext('2d');
  x.strokeStyle = '#7a4a2b'; x.lineWidth = 17; x.lineCap = 'round';
  x.beginPath(); x.moveTo(118, 378); x.quadraticCurveTo(112, 240, 150, 128); x.stroke();
  x.strokeStyle = 'rgba(60,32,16,.55)'; x.lineWidth = 4;
  for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(112 + i * 6, 340 - i * 36); x.lineTo(132 + i * 6, 332 - i * 36); x.stroke(); }
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 0.92 + i * (Math.PI * 0.92 / 8);
    const ex = 150 + Math.cos(a) * 118, ey = 122 + Math.sin(a) * 74 + 44;
    x.strokeStyle = i % 2 ? '#1e9e57' : '#27c46b'; x.lineWidth = 13;
    x.beginPath(); x.moveTo(150, 122); x.quadraticCurveTo(150 + Math.cos(a) * 70, 122 + Math.sin(a) * 66 - 26, ex, ey); x.stroke();
  }
  x.fillStyle = '#8a5a30';
  for (const [dx, dy] of [[-14, 8], [12, 12], [0, 22]]) { x.beginPath(); x.arc(150 + dx, 124 + dy, 13, 0, 7); x.fill(); }
  return c;
}

export function paintLamp() {
  const c = canvas(90, 320), x = c.getContext('2d');
  x.fillStyle = '#2e3448'; rr(x, 40, 60, 10, 258, 4); x.fill();
  x.beginPath(); x.moveTo(45, 62); x.quadraticCurveTo(45, 26, 74, 24); x.lineWidth = 9; x.strokeStyle = '#2e3448'; x.stroke();
  const glow = x.createRadialGradient(76, 34, 2, 76, 34, 42);
  glow.addColorStop(0, 'rgba(255,226,150,.95)'); glow.addColorStop(1, 'rgba(255,226,150,0)');
  x.fillStyle = glow; x.beginPath(); x.arc(76, 34, 42, 0, 7); x.fill();
  x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(76, 32, 11, 0, 7); x.fill();
  return c;
}

export function paintRock() {
  const c = canvas(220, 140), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 10, 0, 140);
  g.addColorStop(0, '#9a8fb5'); g.addColorStop(1, '#5d5478');
  x.fillStyle = g;
  x.beginPath(); x.moveTo(8, 136); x.lineTo(38, 62); x.lineTo(92, 22); x.lineTo(150, 44); x.lineTo(198, 92); x.lineTo(212, 136); x.closePath(); x.fill();
  x.fillStyle = 'rgba(255,255,255,.28)';
  x.beginPath(); x.moveTo(92, 22); x.lineTo(150, 44); x.lineTo(118, 84); x.lineTo(70, 66); x.closePath(); x.fill();
  x.fillStyle = 'rgba(46,160,90,.8)';
  x.beginPath(); x.ellipse(66, 128, 44, 13, 0, 0, 7); x.fill();
  x.beginPath(); x.ellipse(160, 130, 38, 11, 0, 0, 7); x.fill();
  return c;
}

export function paintUmbrella() {
  const c = canvas(240, 230), x = c.getContext('2d');
  x.strokeStyle = '#e8e2d4'; x.lineWidth = 7; x.beginPath(); x.moveTo(120, 96); x.lineTo(112, 226); x.stroke();
  const cols = ['#ff5a3c', '#fff3e0', '#1fa8dd', '#fff3e0'];
  for (let i = 0; i < 4; i++) {
    x.fillStyle = cols[i]; x.beginPath(); x.moveTo(120, 34);
    x.arc(120, 96, 112, Math.PI + i * Math.PI / 4, Math.PI + (i + 1) * Math.PI / 4); x.closePath(); x.fill();
  }
  x.fillStyle = '#ffd23c'; x.beginPath(); x.arc(120, 30, 9, 0, 7); x.fill();
  return c;
}

export function paintSign(label) {
  const c = canvas(340, 190), x = c.getContext('2d');
  x.fillStyle = '#4a3626'; rr(x, 52, 108, 14, 80, 4); x.fill(); rr(x, 274, 108, 14, 80, 4); x.fill();
  const g = x.createLinearGradient(0, 8, 0, 120);
  g.addColorStop(0, '#ff7a45'); g.addColorStop(1, '#d93b3b');
  x.fillStyle = g; rr(x, 6, 8, 328, 106, 18); x.fill();
  x.strokeStyle = '#ffe9c9'; x.lineWidth = 6; rr(x, 15, 17, 310, 88, 13); x.stroke();
  x.fillStyle = '#fff8ec'; x.textAlign = 'center';
  x.font = `900 ${label.length > 12 ? 34 : 46}px Trebuchet MS, sans-serif`;
  x.fillText(label, 170, 80);
  return c;
}

export function paintFlag(hue) {
  const cols = ['#ff5a3c', '#ffd23c', '#27c46b', '#1fa8dd', '#ff2e88', '#8b3dff'];
  const c = canvas(110, 300), x = c.getContext('2d');
  x.fillStyle = '#e8e2d4'; rr(x, 8, 6, 7, 292, 3); x.fill();
  x.fillStyle = cols[hue % cols.length];
  x.beginPath(); x.moveTo(15, 12); x.quadraticCurveTo(62, 2, 104, 20); x.quadraticCurveTo(62, 40, 15, 52); x.closePath(); x.fill();
  x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.arc(44, 27, 10, 0, 7); x.fill();
  return c;
}

export function paintGrandstand() {
  const c = canvas(560, 330), x = c.getContext('2d');
  x.fillStyle = '#3c3f58'; rr(x, 20, 120, 520, 196, 10); x.fill();
  const crowd = ['#ff5a3c', '#ffd23c', '#37e0c8', '#ff2e88', '#f4f1ea', '#1fa8dd', '#27c46b'];
  let s = 7; const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let row = 0; row < 7; row++) for (let i = 0; i < 44; i++) {
    x.fillStyle = crowd[Math.floor(rand() * crowd.length)];
    x.beginPath(); x.arc(44 + i * 11.4 + rand() * 4, 150 + row * 22 + rand() * 5, 5.2, 0, 7); x.fill();
  }
  x.fillStyle = '#23263e'; rr(x, 6, 66, 548, 34, 12); x.fill();
  x.fillStyle = '#ff7a45'; rr(x, 6, 96, 548, 12, 5); x.fill();
  x.fillStyle = '#fff8ec'; x.font = '900 30px Trebuchet MS, sans-serif'; x.textAlign = 'center';
  x.fillText('EMBER COVE KART CLUB', 280, 92);
  x.fillStyle = '#2c2f47'; rr(x, 34, 100, 12, 26, 3); x.fill(); rr(x, 514, 100, 12, 26, 3); x.fill();
  return c;
}

export function paintLighthouse() {
  const c = canvas(220, 520), x = c.getContext('2d');
  for (let i = 0; i < 6; i++) {
    x.fillStyle = i % 2 ? '#e8452c' : '#fff6ea';
    const w1 = 96 - i * 7, w2 = 96 - (i + 1) * 7, y1 = 500 - i * 66, y2 = 500 - (i + 1) * 66;
    x.beginPath(); x.moveTo(110 - w1 / 2, y1); x.lineTo(110 + w1 / 2, y1); x.lineTo(110 + w2 / 2, y2); x.lineTo(110 - w2 / 2, y2); x.closePath(); x.fill();
  }
  x.fillStyle = '#23263e'; rr(x, 72, 62, 76, 46, 8); x.fill();
  const glow = x.createRadialGradient(110, 84, 4, 110, 84, 92);
  glow.addColorStop(0, 'rgba(255,240,170,.95)'); glow.addColorStop(1, 'rgba(255,240,170,0)');
  x.fillStyle = glow; x.beginPath(); x.arc(110, 84, 92, 0, 7); x.fill();
  x.fillStyle = '#ffedb0'; x.beginPath(); x.arc(110, 84, 19, 0, 7); x.fill();
  x.fillStyle = '#c2331f'; x.beginPath(); x.moveTo(62, 66); x.lineTo(110, 18); x.lineTo(158, 66); x.closePath(); x.fill();
  x.fillStyle = '#5d5478'; x.beginPath(); x.ellipse(110, 508, 102, 20, 0, 0, 7); x.fill();
  return c;
}

export function paintFerris() {
  const c = canvas(460, 520), x = c.getContext('2d');
  x.strokeStyle = '#e8e2d4'; x.lineWidth = 13; x.lineCap = 'round';
  x.beginPath(); x.moveTo(230, 240); x.lineTo(120, 512); x.moveTo(230, 240); x.lineTo(340, 512); x.stroke();
  x.strokeStyle = 'rgba(255,233,201,.92)'; x.lineWidth = 9;
  x.beginPath(); x.arc(230, 240, 208, 0, 7); x.stroke();
  x.beginPath(); x.arc(230, 240, 150, 0, 7); x.stroke();
  const cols = ['#ff5a3c', '#ffd23c', '#37e0c8', '#ff2e88', '#1fa8dd', '#27c46b'];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, px = 230 + Math.cos(a) * 208, py = 240 + Math.sin(a) * 208;
    x.strokeStyle = 'rgba(255,233,201,.55)'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(230, 240); x.lineTo(px, py); x.stroke();
    x.fillStyle = cols[i % cols.length]; rr(x, px - 21, py - 4, 42, 34, 10); x.fill();
    x.fillStyle = 'rgba(255,255,255,.85)'; rr(x, px - 13, py + 3, 26, 12, 5); x.fill();
  }
  x.fillStyle = '#ffd23c'; x.beginPath(); x.arc(230, 240, 24, 0, 7); x.fill();
  return c;
}

// A floating item crate: striped gift box with a glowing question star.
export function paintCrate() {
  const c = canvas(180, 180), x = c.getContext('2d');
  const glow = x.createRadialGradient(90, 92, 8, 90, 92, 88);
  glow.addColorStop(0, 'rgba(255,210,60,.55)'); glow.addColorStop(1, 'rgba(255,210,60,0)');
  x.fillStyle = glow; x.beginPath(); x.arc(90, 92, 88, 0, 7); x.fill();
  const g = x.createLinearGradient(0, 34, 0, 150);
  g.addColorStop(0, '#37e0c8'); g.addColorStop(1, '#128a7d');
  x.fillStyle = g; rr(x, 34, 40, 112, 104, 16); x.fill();
  x.strokeStyle = '#eafffb'; x.lineWidth = 6; rr(x, 34, 40, 112, 104, 16); x.stroke();
  x.fillStyle = '#ffd23c'; rr(x, 78, 40, 24, 104, 6); x.fill(); rr(x, 34, 80, 112, 24, 6); x.fill();
  x.fillStyle = '#fff8ec'; x.font = '900 62px Trebuchet MS, sans-serif'; x.textAlign = 'center';
  x.strokeStyle = '#b3540e'; x.lineWidth = 8; x.strokeText('?', 90, 118); x.fillText('?', 90, 118);
  return c;
}

export function buildSpriteBank() {
  return {
    karts: RACERS.map((r, i) => paintKart(r, i + 1)),
    palm: paintPalm(), lamp: paintLamp(), rock: paintRock(), umbrella: paintUmbrella(),
    grandstand: paintGrandstand(), lighthouse: paintLighthouse(), ferris: paintFerris(),
    crate: paintCrate(),
    flags: [0, 1, 2, 3, 4, 5].map(paintFlag),
    signs: {},
  };
}
export function signSprite(bank, label) {
  if (!bank.signs[label]) bank.signs[label] = paintSign(label);
  return bank.signs[label];
}
