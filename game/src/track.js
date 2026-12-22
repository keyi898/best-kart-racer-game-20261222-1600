// track.js — the Ember Cove circuit: a closed loop of road segments with
// curves, hills, roadside scenery, item crates, boost pads and one shortcut.
// Everything is generated from a hand-tuned layout table; no external assets.

export const SEG_LEN = 200;          // world units per segment
export const ROAD_W = 2100;          // half-width of the tarmac
export const RUMBLE = 3;             // segments per rumble-strip colour band
export const TOTAL_LAPS = 3;

// Each leg: [segments, curve, hill]. Curve sign steers the bend, hill is the
// total rise over the leg. The legs sum to a full lap of the cove.
const LEGS = [
  [26, 0, 0],        // start straight under the gantry
  [30, 2.2, 900],    // climbing right sweeper past the grandstand
  [22, 0, 500],      // crest straight, item crates
  [34, -3.4, -600],  // long left around the lighthouse point
  [18, 0, -900],     // dive toward the harbour
  [28, 4.6, 0],      // tight right hairpin (drift country)
  [24, 0, 300],      // harbour straight, boost pads
  [30, -2.6, 1100],  // uphill left through the palm grove
  [20, 1.8, 400],    // S-bend entry
  [20, -1.8, -400],  // S-bend exit
  [26, 0, -700],     // sunset straight along the sea wall
  [32, 3.2, -500],   // final right onto the home straight
];

const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

export function buildTrack() {
  const segs = [];
  let y = 0;
  const push = (curve, y1, y2) => {
    const n = segs.length;
    segs.push({
      index: n, curve,
      p1: { world: { y: y1, z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { y: y2, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      sprites: [], karts: [], crates: [], pads: [], slicks: [],
      fog: 0, clip: 0, looped: false, color: Math.floor(n / RUMBLE) % 2,
    });
  };
  for (const [count, curve, hill] of LEGS) {
    const startY = y, endY = y + hill;
    const enter = Math.floor(count / 3), leave = Math.floor(count / 3);
    const hold = count - enter - leave;
    for (let i = 0; i < enter; i++) push(easeIn(0, curve, i / enter), easeInOut(startY, endY, i / count), easeInOut(startY, endY, (i + 1) / count));
    for (let i = 0; i < hold; i++) push(curve, easeInOut(startY, endY, (enter + i) / count), easeInOut(startY, endY, (enter + i + 1) / count));
    for (let i = 0; i < leave; i++) push(easeInOut(curve, 0, i / leave), easeInOut(startY, endY, (enter + hold + i) / count), easeInOut(startY, endY, (enter + hold + i + 1) / count));
    y = endY;
  }
  // Flatten the seam so the loop joins smoothly.
  const lastY = segs[segs.length - 1].p2.world.y;
  for (let i = 0; i < segs.length; i++) {
    const t = i / segs.length;
    segs[i].p1.world.y -= lastY * t;
    segs[i].p2.world.y -= lastY * ((i + 1) / segs.length);
  }
  decorate(segs);
  return { segments: segs, length: segs.length * SEG_LEN, count: segs.length };
}

// Deterministic pseudo-random so every load (and screenshot) matches.
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function decorate(segs) {
  const rand = rng(20261222);
  const at = (i) => segs[((i % segs.length) + segs.length) % segs.length];
  // Roadside scenery, denser near the start/finish festival area.
  for (let i = 6; i < segs.length; i += 2) {
    const seg = segs[i], r = rand();
    const side = rand() < 0.5 ? -1 : 1;
    if (r < 0.34) seg.sprites.push({ kind: 'palm', offset: side * (1.7 + rand() * 1.6), scale: 0.9 + rand() * 0.7 });
    else if (r < 0.46) seg.sprites.push({ kind: 'lamp', offset: side * 1.28, scale: 1 });
    else if (r < 0.56) seg.sprites.push({ kind: 'rock', offset: side * (2.1 + rand() * 2), scale: 0.7 + rand() });
    else if (r < 0.64) seg.sprites.push({ kind: 'umbrella', offset: side * (2.4 + rand() * 1.4), scale: 0.9 + rand() * 0.5 });
    else if (r < 0.70 && i > 24 && i < 262) seg.sprites.push({ kind: 'sign', offset: side * 1.45, scale: 1, label: pickSign(rand) });
    if (rand() < 0.30) seg.sprites.push({ kind: 'palm', offset: -side * (2.6 + rand() * 2.4), scale: 1.1 + rand() * 0.8 });
    if (rand() < 0.16) seg.sprites.push({ kind: 'flag', offset: side * 1.22, scale: 1, hue: Math.floor(rand() * 6) });
  }
  // Landmarks.
  at(14).sprites.push({ kind: 'grandstand', offset: -3.6, scale: 1.15 });
  at(30).sprites.push({ kind: 'grandstand', offset: 3.8, scale: 1.05 });
  at(96).sprites.push({ kind: 'lighthouse', offset: -4.3, scale: 1.45 });
  at(150).sprites.push({ kind: 'ferris', offset: 4.2, scale: 2.0 });
  at(214).sprites.push({ kind: 'lighthouse', offset: 3.8, scale: 1.5 });
  // Item crate rows: five across the road so a line always offers a pickup.
  for (const base of [44, 104, 162, 220, 258]) {
    for (const off of [-0.72, -0.36, 0, 0.36, 0.72]) at(base).crates.push({ offset: off, taken: 0, bob: rand() * 6.28 });
  }
  // Boost pads in pairs on the fast straights.
  for (const base of [70, 186, 252]) {
    at(base).pads.push({ offset: -0.45 }); at(base).pads.push({ offset: 0.45 });
  }
  // The Shell-Cove shortcut: a sandy cut inside the hairpin (segments 128-146).
  // Riding the inside shoulder there does not slow you and the racing line is
  // shorter in feel — brave drivers gain; the sand still rumbles.
  for (let i = 128; i <= 146; i++) at(i).shortcut = true;
  at(126).sprites.push({ kind: 'sign', offset: -1.5, scale: 1.15, label: 'SHELL COVE CUT →' });
}

const SIGNS = ['EMBER COVE', 'KART CLUB', 'SUNSET GP', 'TURBO!', 'DRIFT →', 'LAP IT!', 'COVE CAFÉ', 'GO GO GO'];
function pickSign(rand) { return SIGNS[Math.floor(rand() * SIGNS.length)]; }

export function segmentAt(track, z) {
  const n = track.count;
  return track.segments[Math.floor(z / SEG_LEN) % n < 0 ? Math.floor(z / SEG_LEN) % n + n : Math.floor(z / SEG_LEN) % n];
}

// A top-down outline for the minimap: a hand-shaped closed loop echoing the
// circuit (start straight, lighthouse point, hairpin, sea wall), sampled
// smooth so the HUD map reads at a glance.
export function minimapPoints(track) {
  const ctrl = [
    [0.30, 0.92], [0.52, 0.88], [0.74, 0.78], [0.90, 0.58], [0.86, 0.34],
    [0.66, 0.22], [0.52, 0.34], [0.40, 0.20], [0.20, 0.24], [0.10, 0.46],
    [0.22, 0.66], [0.14, 0.84],
  ];
  const pts = [], per = Math.max(4, Math.floor(track.count / ctrl.length));
  for (let i = 0; i < ctrl.length; i++) {
    const p0 = ctrl[(i + ctrl.length - 1) % ctrl.length], p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % ctrl.length], p3 = ctrl[(i + 2) % ctrl.length];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push({ x: cr(p0[0], p1[0], p2[0], p3[0]), y: cr(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  return pts;
}
