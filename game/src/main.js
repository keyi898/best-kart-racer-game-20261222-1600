// main.js — Ember Cove Kart Club game logic: grid start, countdown, player
// physics with drift-boost, seven AI rivals on a racing line with fair
// rubber-banding, item crates and projectiles, lap timing and results.

import { buildTrack, minimapPoints, segmentAt, SEG_LEN, TOTAL_LAPS } from './track.js';
import { buildSpriteBank, RACERS } from './sprites.js';
import { Renderer, VIEW_W, VIEW_H } from './render.js';
import { drawItem, ITEMS, BOOST_TIME } from './items.js';
import { SoundBank } from './audio.js';

const MAX_SPEED = 5450;                 // world units per second
const BOOST_SPEED = 6950;
const ACCEL = 2750, BRAKE = 6200, DECEL = 1150;
const OFFROAD_LIMIT = 2450, SHORTCUT_LIMIT = 4650;
const CAM_BEHIND = 1450;
const FIELD = RACERS.length;

const canvas = document.getElementById('game');
const track = buildTrack();
const bank = buildSpriteBank();
const renderer = new Renderer(canvas, bank, minimapPoints(track));
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

let seed = 987654321;
function rand() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

const state = {
  track, screen: 'title', paused: false,
  camZ: 0, playerZ: 0, playerX: 0, speedRatio: 0, steerVisual: 0,
  drifting: false, driftDir: 0, driftCharge: 0, offroad: false,
  boost: 0, shield: 0, star: 0, spin: 0,
  position: FIELD, fieldSize: FIELD, lap: 1,
  raceTime: 0, bestLap: Infinity, finishTime: 0,
  item: null, standings: [], mapDots: [], particles: [], projectiles: [],
  banner: null, countdown: 0,
};

let karts = [];
let lapStart = 0, lastLapIndex = 0, shortcutBannerLap = -1, countBeeped = 9;
const keys = {};
let mouseSteer = 0;

function makeKart(racerIndex, gridSlot) {
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  return {
    racerIndex, isPlayer: racerIndex === 0,
    totalDist: -2600 - row * 1750,
    offset: col === 0 ? -0.42 : 0.42,
    speed: 0, percent: 0, position: gridSlot + 1,
    skill: racerIndex === 0 ? 1 : 0.905 + rand() * 0.075,
    laneBias: (rand() - 0.5) * 0.55, wanderPhase: rand() * 6.28,
    item: null, itemTimer: 2 + rand() * 4,
    boost: 0, shield: 0, star: 0, spin: 0,
    drifting: false, driftDir: 0, finished: false, finishTime: 0,
    bouncePhase: rand() * 6.28, gapText: '',
  };
}

function resetRace() {
  seed = 987654321;
  // Player starts at the back of the grid — eight karts, plenty to pass.
  const order = [1, 2, 3, 4, 5, 6, 7, 0];
  karts = order.map((racerIndex, slot) => makeKart(racerIndex, slot));
  for (const seg of track.segments) { seg.karts = []; seg.slicks = []; }
  for (const seg of track.segments) for (const c of seg.crates) c.taken = 0;
  state.projectiles = []; state.particles = [];
  state.raceTime = 0; state.bestLap = Infinity; state.finishTime = 0;
  state.item = null; state.banner = null; state.paused = false;
  state.drifting = false; state.driftCharge = 0; state.boost = 0;
  state.shield = 0; state.star = 0; state.spin = 0; state.lap = 1;
  lapStart = 0; lastLapIndex = 0; shortcutBannerLap = -1; countBeeped = 9;
  syncPlayer();
  updateStandings();
}

function player() { return karts.find(k => k.isPlayer); }

function setBanner(text, sub = '', color = '#ffd23c', dur = 2.2) {
  state.banner = { text, sub, color, t: dur };
}

function startCountdown() {
  resetRace();
  state.screen = 'countdown';
  state.countdown = 3.4;
  sound.ensure(); sound.startEngine();
}

function grantItem(kart) {
  const id = drawItem(kart.position, FIELD, rand);
  kart.item = { id, count: id === 'triple' ? 3 : 1 };
  if (kart.isPlayer) {
    state.item = kart.item;
    setBanner(ITEMS[id].label.toUpperCase() + '!', ITEMS[id].blurb + ' — SPACE to use', ITEMS[id].color, 1.9);
    sound.pickup();
  } else {
    kart.itemTimer = 1.2 + rand() * 3.6;
  }
}

function useItem(kart) {
  if (!kart.item || kart.spin > 0) return;
  const id = kart.item.id;
  if (id === 'pepper' || id === 'triple') {
    kart.boost = Math.max(kart.boost, BOOST_TIME[id]);
    if (kart.isPlayer) { sound.boost(); spawnParticles('boost'); }
  } else if (id === 'star') {
    kart.star = BOOST_TIME.star; kart.boost = Math.max(kart.boost, BOOST_TIME.star);
    if (kart.isPlayer) { sound.boost(); setBanner('COMET STAR!', 'Unstoppable — ram rivals to spin them', '#ffd23c', 1.6); }
  } else if (id === 'shield') {
    kart.shield = 9;
    if (kart.isPlayer) sound.shieldUp();
  } else if (id === 'coconut') {
    state.projectiles.push({
      z: kart.totalDist + 900, offset: kart.offset,
      speed: kart.speed + 4200, owner: kart.racerIndex, life: 2.6,
    });
    if (kart.isPlayer) sound.throwItem();
  } else if (id === 'slick') {
    const seg = segmentAt(track, kart.totalDist - 700);
    seg.slicks.push({ offset: kart.offset, ttl: 14, owner: kart.racerIndex, arm: 1.2 });
    if (kart.isPlayer) sound.throwItem();
  }
  kart.item.count -= 1;
  if (kart.item.count <= 0) kart.item = null;
  if (kart.isPlayer) state.item = kart.item;
}

function hitKart(kart, cause) {
  if (kart.star > 0) return false;
  if (kart.shield > 0) {
    kart.shield = 0;
    if (kart.isPlayer) { setBanner('SHIELD SAVED YOU!', '', '#37e0c8', 1.4); sound.shieldUp(); }
    return false;
  }
  kart.spin = 1.15;
  kart.speed *= 0.32;
  if (kart.isPlayer) { setBanner('SPUN OUT!', cause, '#ff5a3c', 1.6); sound.hit(); spawnParticles('hit'); }
  return true;
}

function spawnParticles(kind) {
  const cx = VIEW_W / 2, cy = VIEW_H - 92;
  const conf = {
    boost: { n: 26, colors: ['#ffd23c', '#ff7a45', '#fff6ea'], spread: 150, up: 60 },
    drift: { n: 3, colors: ['#7df9ff', '#37e0c8', '#ffd23c'], spread: 190, up: 90 },
    hit: { n: 30, colors: ['#ff5a3c', '#ffd23c', '#ffffff'], spread: 260, up: 220 },
    sand: { n: 4, colors: ['#e8c98f', '#d9b878'], spread: 170, up: 130 },
    confetti: { n: 130, colors: ['#ff5a3c', '#ffd23c', '#37e0c8', '#ff2e88', '#7df9ff'], spread: 560, up: 420 },
  }[kind];
  if (!conf) return;
  for (let i = 0; i < conf.n; i++) {
    state.particles.push({
      x: cx + (Math.random() - 0.5) * conf.spread,
      y: cy + (Math.random() - 0.5) * 30,
      vx: (Math.random() - 0.5) * conf.spread * 1.6,
      vy: -Math.random() * conf.up,
      size: 2.5 + Math.random() * 4.5,
      color: conf.colors[Math.floor(Math.random() * conf.colors.length)],
      life: 0.55 + Math.random() * 0.7, maxLife: 1.1,
    });
  }
}

function curveAt(dist) { return segmentAt(track, dist + 900).curve; }

function updateAI(kart, dt) {
  const me = player();
  if (kart.spin > 0) { kart.spin -= dt; kart.speed = Math.max(0, kart.speed - DECEL * 2.2 * dt); }
  const curve = Math.abs(curveAt(kart.totalDist));
  let target = MAX_SPEED * kart.skill * (1 - Math.min(0.40, curve * 0.062));
  // Fair rubber-banding: bounded, and only while the race is live.
  if (state.screen === 'race' && !kart.isPlayer) {
    const gap = me.totalDist - kart.totalDist;
    if (gap > 9000) target *= 1.045;
    else if (gap < -14000) target *= 0.962;
  }
  if (kart.boost > 0) { kart.boost -= dt; target = BOOST_SPEED * (0.94 + kart.skill * 0.06); }
  if (kart.shield > 0) kart.shield -= dt;
  if (kart.star > 0) kart.star -= dt;
  const rate = kart.speed < target ? ACCEL * 0.82 : BRAKE * 0.55;
  kart.speed += Math.sign(target - kart.speed) * Math.min(Math.abs(target - kart.speed), rate * dt);
  // Racing line: hug the inside of bends, wander a little, dodge karts ahead.
  const segCurve = curveAt(kart.totalDist);
  let want = Math.max(-0.78, Math.min(0.78, -segCurve * 0.16 + kart.laneBias * 0.5
    + Math.sin(state.raceTime * 0.35 + kart.wanderPhase) * 0.18));
  for (const other of karts) {
    if (other === kart) continue;
    const ahead = other.totalDist - kart.totalDist;
    if (ahead > 0 && ahead < 2100 && Math.abs(other.offset - kart.offset) < 0.5) {
      want = kart.offset + (kart.offset <= other.offset ? -0.72 : 0.72);
      if (ahead < 950) kart.speed = Math.min(kart.speed, other.speed + 260);
    }
  }
  const steerRate = 1.15 * dt * (0.4 + kart.speed / MAX_SPEED);
  kart.offset += Math.max(-steerRate, Math.min(steerRate, (want - kart.offset) * dt * 1.7));
  kart.offset = Math.max(-0.92, Math.min(0.92, kart.offset));
  kart.drifting = curve > 2.6 && kart.speed > MAX_SPEED * 0.62;
  kart.driftDir = segCurve > 0 ? 1 : -1;
  // Item use.
  if (kart.item && state.screen === 'race') {
    kart.itemTimer -= dt;
    if (kart.itemTimer <= 0) useItem(kart);
  }
  kart.totalDist += kart.speed * dt;
}

function updatePlayer(dt, autopilot) {
  const me = player();
  const seg = segmentAt(track, me.totalDist);
  const speedRatio = me.speed / MAX_SPEED;
  state.offroad = Math.abs(me.offset) > 1;
  const onShortcut = seg.shortcut && me.offset < -1 && me.offset > -1.85;
  if (onShortcut && shortcutBannerLap !== state.lap && state.screen === 'race') {
    shortcutBannerLap = state.lap;
    setBanner('SHELL COVE CUT!', 'The sandy shortcut — brave line, real gain', '#7df9ff', 1.8);
  }
  let steer = 0, throttle = false, braking = false, driftKey = false;
  if (autopilot) {
    const want = Math.max(-0.7, Math.min(0.7, -curveAt(me.totalDist) * 0.15));
    steer = Math.max(-1, Math.min(1, (want - me.offset) * 2.2));
    throttle = true;
  } else {
    steer = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0) + mouseSteer;
    steer = Math.max(-1, Math.min(1, steer));
    throttle = !!(keys.ArrowUp || keys.KeyW || mouseSteer !== 0);
    braking = !!(keys.ArrowDown || keys.KeyS);
    driftKey = !!(keys.ShiftLeft || keys.ShiftRight || keys.KeyK);
  }
  state.steerVisual += (steer - state.steerVisual) * Math.min(1, dt * 10);

  if (me.spin > 0) {
    me.spin -= dt;
    me.speed = Math.max(0, me.speed - DECEL * 2.4 * dt);
    state.drifting = false; state.driftCharge = 0;
  } else {
    // Drift: hold Shift while steering at speed to charge a release boost.
    const canDrift = driftKey && Math.abs(steer) > 0.25 && me.speed > MAX_SPEED * 0.44;
    if (canDrift && !state.drifting) { state.drifting = true; state.driftDir = Math.sign(steer); state.driftCharge = 0; }
    if (state.drifting) {
      if (!driftKey || me.speed < MAX_SPEED * 0.3) {
        if (state.driftCharge >= 0.98) { me.boost = Math.max(me.boost, BOOST_TIME.drift2); sound.boost(); spawnParticles('boost'); }
        else if (state.driftCharge >= 0.45) { me.boost = Math.max(me.boost, BOOST_TIME.drift1); sound.boost(); }
        state.drifting = false; state.driftCharge = 0;
      } else {
        state.driftCharge = Math.min(1.15, state.driftCharge + dt / 1.25);
        me.speed = Math.max(MAX_SPEED * 0.52, me.speed - 420 * dt);
        spawnParticles('drift');
        if (Math.random() < 0.5) sound.driftSpark(state.driftCharge);
      }
    }
    const steerPower = (state.drifting ? 2.9 : 2.05) * (0.35 + Math.min(1, speedRatio) * 0.85);
    me.offset += steer * steerPower * dt;
    // Centrifugal push out of bends — the racing line matters.
    me.offset -= seg.curve * speedRatio * speedRatio * dt * 0.30;
    me.offset = Math.max(-2.55, Math.min(2.55, me.offset));

    let limit = me.boost > 0 ? BOOST_SPEED : MAX_SPEED;
    if (state.offroad && !onShortcut) limit = Math.min(limit, OFFROAD_LIMIT);
    if (onShortcut) limit = Math.min(limit, SHORTCUT_LIMIT);
    if (me.boost > 0) me.boost -= dt;
    if (me.shield > 0) me.shield -= dt;
    if (me.star > 0) me.star -= dt;
    if (throttle) me.speed += ACCEL * dt * (me.boost > 0 ? 1.5 : 1);
    else me.speed -= DECEL * dt;
    if (braking) me.speed -= BRAKE * dt;
    if (me.speed > limit) me.speed = Math.max(limit, me.speed - DECEL * 2.6 * dt);
    me.speed = Math.max(0, Math.min(BOOST_SPEED, me.speed));
    if (state.offroad && me.speed > 900 && Math.random() < 0.65) spawnParticles('sand');
  }
  me.totalDist += me.speed * dt;
  if (state.screen === 'race') sound.setEngine(Math.min(1.15, me.speed / MAX_SPEED), me.boost > 0);
}

function checkPickupsAndHazards(dt) {
  for (const kart of karts) {
    const seg = segmentAt(track, kart.totalDist);
    for (const crate of seg.crates) {
      if (!crate.taken && !kart.item && Math.abs(crate.offset - kart.offset) < 0.34 && kart.speed > 400) {
        crate.taken = 6;
        grantItem(kart);
      }
    }
    for (const pad of seg.pads) {
      if (Math.abs(pad.offset - kart.offset) < 0.34 && kart.speed > 600) {
        if (kart.boost < BOOST_TIME.pad - 0.05) {
          kart.boost = BOOST_TIME.pad;
          if (kart.isPlayer) { sound.boost(); spawnParticles('boost'); }
        }
      }
    }
    for (const slick of seg.slicks) {
      if (slick.arm <= 0 && slick.owner !== kart.racerIndex && Math.abs(slick.offset - kart.offset) < 0.40 && kart.spin <= 0) {
        if (hitKart(kart, 'Seaweed slick!')) slick.ttl = 0;
      }
    }
  }
  for (const seg of track.segments) {
    for (const crate of seg.crates) if (crate.taken > 0) crate.taken = Math.max(0, crate.taken - dt);
    for (const slick of seg.slicks) { slick.ttl -= dt; slick.arm -= dt; }
    seg.slicks = seg.slicks.filter(s => s.ttl > 0);
  }
}

function updateProjectiles(dt) {
  for (const proj of state.projectiles) {
    proj.z += proj.speed * dt;
    proj.life -= dt;
    // Home gently toward the nearest kart ahead in a similar lane.
    let best = null, bestGap = 1e9;
    for (const kart of karts) {
      if (kart.racerIndex === proj.owner) continue;
      const gap = kart.totalDist - proj.z;
      if (gap > -300 && gap < 5200 && gap < bestGap) { best = kart; bestGap = gap; }
    }
    if (best) proj.offset += Math.max(-dt * 1.6, Math.min(dt * 1.6, (best.offset - proj.offset) * dt * 2.4));
    if (best && Math.abs(bestGap) < 620 && Math.abs(best.offset - proj.offset) < 0.46) {
      hitKart(best, 'Coconut to the helmet!');
      proj.life = 0;
    }
  }
  state.projectiles = state.projectiles.filter(p => p.life > 0);
}

function checkKartCollisions() {
  for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
    const a = karts[i], b = karts[j];
    const dz = Math.abs(a.totalDist - b.totalDist);
    const dx = Math.abs(a.offset - b.offset);
    if (dz < 780 && dx < 0.44) {
      const push = (0.44 - dx) / 2 + 0.01;
      const dir = a.offset <= b.offset ? -1 : 1;
      a.offset += dir * push; b.offset -= dir * push;
      if (a.star > 0 && b.spin <= 0) hitKart(b, 'Comet Star ram!');
      else if (b.star > 0 && a.spin <= 0) hitKart(a, 'Comet Star ram!');
      else {
        const slower = a.speed < b.speed ? a : b;
        const faster = slower === a ? b : a;
        faster.speed = Math.max(slower.speed, faster.speed - 900);
        if ((a.isPlayer || b.isPlayer) && Math.random() < 0.3) { sound.hit(); spawnParticles('hit'); }
      }
    }
  }
}

function updateStandings() {
  const sorted = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalDist - a.totalDist;
  });
  sorted.forEach((k, i) => { k.position = i + 1; });
  state.standings = sorted;
  state.position = player().position;
  state.mapDots = karts.map(k => ({
    racerIndex: k.racerIndex, isPlayer: k.isPlayer,
    frac: (((k.totalDist % track.length) + track.length) % track.length) / track.length,
  }));
}

function syncPlayer() {
  const me = player();
  state.playerZ = ((me.totalDist % track.length) + track.length) % track.length;
  state.camZ = ((me.totalDist - CAM_BEHIND) % track.length + track.length) % track.length;
  state.playerX = me.offset;
  state.speedRatio = Math.min(1.2, me.speed / MAX_SPEED);
  state.boost = me.boost; state.shield = me.shield; state.star = me.star; state.spin = me.spin;
  state.item = me.item;
  // Place rivals into their segments for the renderer.
  for (const seg of track.segments) seg.karts = [];
  for (const kart of karts) {
    if (kart.isPlayer) continue;
    const seg = segmentAt(track, kart.totalDist);
    kart.percent = (((kart.totalDist % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
    seg.karts.push(kart);
  }
}

function checkLapAndFinish() {
  const me = player();
  const lapIndex = Math.floor(me.totalDist / track.length); // 0 on lap 1
  if (lapIndex > lastLapIndex && state.screen === 'race') {
    const lapTime = state.raceTime - lapStart;
    if (lastLapIndex >= 0 && lapTime > 5) state.bestLap = Math.min(state.bestLap, lapTime);
    lapStart = state.raceTime;
    lastLapIndex = lapIndex;
    if (lapIndex === TOTAL_LAPS - 1) { setBanner('FINAL LAP!', 'Bring it home, Pip', '#ff2e88', 2.4); sound.lap(); }
    else if (lapIndex < TOTAL_LAPS) { setBanner(`LAP ${lapIndex + 1}`, `Last lap ${lapTime.toFixed(1)}s`, '#7df9ff', 2.0); sound.lap(); }
  }
  state.lap = Math.min(TOTAL_LAPS, Math.max(1, lapIndex + 1));
  for (const kart of karts) {
    if (!kart.finished && kart.totalDist >= TOTAL_LAPS * track.length) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
    }
  }
  if (me.finished && state.screen === 'race') {
    state.screen = 'finished';
    state.finishTime = me.finishTime;
    const finalLap = state.raceTime - lapStart;
    if (finalLap > 5) state.bestLap = Math.min(state.bestLap, finalLap);
    for (const kart of karts) {
      if (!kart.finished) {
        const remain = TOTAL_LAPS * track.length - kart.totalDist;
        kart.gapText = '+' + (remain / Math.max(2600, kart.speed)).toFixed(1) + 's';
      }
    }
    updateStandings();
    spawnParticles('confetti');
    sound.fanfare();
    sound.setEngine(0.15, false);
  }
}

function update(dt) {
  if (state.banner) state.banner.t -= dt;
  for (const p of state.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt;
  }
  state.particles = state.particles.filter(p => p.life > 0);

  if (state.screen === 'title') {
    // Attract mode: the whole field races itself behind the title.
    updatePlayer(dt, true);
    for (const kart of karts) if (!kart.isPlayer) updateAI(kart, dt);
    checkPickupsAndHazards(dt); updateProjectiles(dt); checkKartCollisions();
    if (player().totalDist > track.length * 0.9) { resetRace(); spreadAttract(); }
  } else if (state.screen === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== countBeeped && n >= 1 && n <= 3) { countBeeped = n; sound.countBeep(false); }
    if (state.countdown <= 0.15 && countBeeped !== 0) {
      countBeeped = 0; sound.countBeep(true);
      setBanner('GO!', 'Drift the hairpin, grab the crates', '#37e08a', 1.5);
    }
    if (state.countdown <= 0) { state.screen = 'race'; state.raceTime = 0; lapStart = 0; }
    // Revving on the grid: tiny shuffle, no travel.
    for (const kart of karts) kart.speed = 0;
  } else if (state.screen === 'race' || state.screen === 'finished') {
    state.raceTime += dt;
    updatePlayer(dt, state.screen === 'finished');
    for (const kart of karts) if (!kart.isPlayer) updateAI(kart, dt);
    checkPickupsAndHazards(dt);
    updateProjectiles(dt);
    checkKartCollisions();
    checkLapAndFinish();
  }
  updateStandings();
  syncPlayer();
}

// ---- scripted screenshot states (real renders of the game's own code) ----
function place(kart, dist, offset, speed) {
  kart.totalDist = dist; kart.offset = offset; kart.speed = speed;
}
function setupShot(name) {
  resetRace();
  const me = player();
  const byRacer = (i) => karts.find(k => k.racerIndex === i);
  if (name === 'grid') {
    state.screen = 'countdown'; state.countdown = 2.35;
    // Tighten the grid so all eight karts read in frame.
    karts.forEach((k, i) => { k.totalDist = me.totalDist + (7 - i) * 1220; });
    me.offset = 0.42;
  } else if (name === 'race') {
    state.screen = 'race'; state.raceTime = 17.8; state.bestLap = 15.9;
    const base = track.length + 36 * SEG_LEN; // lap 2, crates ahead at seg 44
    place(me, base, -0.18, 6100); me.boost = 0.9;
    me.item = { id: 'pepper', count: 1 };
    place(byRacer(1), base + 1950, 0.55, 5400);
    place(byRacer(2), base + 3550, -0.52, 5350);
    place(byRacer(3), base + 5600, 0.18, 5300);
    place(byRacer(4), base + 9200, -0.3, 5250);
    place(byRacer(5), base - 2400, 0.5, 5200);
    place(byRacer(6), base - 5200, -0.55, 5100);
    place(byRacer(7), base - 8600, 0.2, 5000);
    setBanner('LAP 2/3', 'Crates ahead — Zara is in reach!', '#7df9ff', 99);
    spawnParticles('boost');
  } else if (name === 'item') {
    state.screen = 'race'; state.raceTime = 33.4; state.bestLap = 15.6;
    const base = track.length * 1 + 96 * SEG_LEN; // lighthouse bend, crates at 104
    place(me, base, 0.22, 5900); me.shield = 6; me.boost = 0.4;
    me.item = { id: 'coconut', count: 1 };
    place(byRacer(1), base + 9000, -0.2, 5350);
    place(byRacer(2), base + 5600, 0.45, 5300);
    place(byRacer(3), base + 3100, -0.5, 5280);
    place(byRacer(4), base + 1500, 0.62, 5200);
    place(byRacer(5), base - 2100, -0.4, 5150);
    place(byRacer(6), base - 4800, 0.35, 5050);
    place(byRacer(7), base - 7900, -0.15, 4950);
    state.projectiles.push({ z: base + 1250, offset: 0.45, speed: 9000, owner: 0, life: 2 });
    setBanner('BUBBLE SHIELD UP!', 'Coconut ready — SPACE to hurl it', '#37e0c8', 99);
  } else if (name === 'finish') {
    state.screen = 'finished'; state.raceTime = 47.9; state.bestLap = 15.2;
    const base = TOTAL_LAPS * track.length - 900;
    place(me, base + 1600, 0.1, 5600); me.finished = true; me.finishTime = 47.9;
    const gaps = [2600, 5400, 8200, 11800, 15600, 20100, 25400];
    [1, 2, 3, 4, 5, 6, 7].forEach((r, i) => {
      const k = byRacer(r);
      place(k, base + 1600 - gaps[i], [-0.45, 0.4, -0.2, 0.55, -0.6, 0.25, -0.35][i], 5200);
      k.gapText = '+' + (gaps[i] / 5200).toFixed(1) + 's';
    });
    state.finishTime = 47.9;
    spawnParticles('confetti');
  }
  lastLapIndex = Math.floor(me.totalDist / track.length);
  state.lap = Math.min(TOTAL_LAPS, Math.max(1, lastLapIndex + 1));
  updateStandings(); syncPlayer();
}

// ---- input ----
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  sound.ensure();
  if (e.code === 'Enter' && (state.screen === 'title' || state.screen === 'finished')) startCountdown();
  if (e.code === 'Space' && state.screen === 'race') useItem(player());
  if (e.code === 'KeyP' && (state.screen === 'race' || state.screen === 'countdown')) state.paused = !state.paused;
  if (e.code === 'KeyR' && state.screen !== 'title') startCountdown();
  if (e.code === 'KeyM') { sound.muted = !sound.muted; }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('pointerdown', (e) => {
  sound.ensure(); sound.startEngine();
  const rect = canvas.getBoundingClientRect();
  const fx = (e.clientX - rect.left) / rect.width;
  if (state.screen === 'title' || state.screen === 'finished') { startCountdown(); return; }
  if (fx < 0.38) mouseSteer = -1;
  else if (fx > 0.62) mouseSteer = 1;
  else if (state.screen === 'race') useItem(player());
});
addEventListener('pointerup', () => { mouseSteer = 0; });
canvas.addEventListener('pointerleave', () => { mouseSteer = 0; });

// Title attract mode: spread the field up the road so the logo stays clear.
function spreadAttract() {
  karts.forEach((k, i) => {
    k.totalDist = 5200 + i * 3400;
    k.offset = [-0.5, 0.45, -0.2, 0.6, -0.62, 0.15, -0.38, 0.3][i];
    k.speed = 4300;
  });
  syncPlayer();
}

// ---- boot + main loop ----
resetRace();
if (shotMode) setupShot(shotMode);
else { state.screen = 'title'; spreadAttract(); }

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.paused && !shotMode) update(dt);
  renderer.draw(state, shotMode ? 0.016 : dt);
}
requestAnimationFrame(frame);

// Exposed for headless verification of the race logic.
window.__emberCove = { state, karts: () => karts, update, startCountdown, useItem, track };
