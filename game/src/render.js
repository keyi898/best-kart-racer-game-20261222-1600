// render.js — pseudo-3D sunset renderer: parallax sky and sea, projected
// road segments with rumble strips and lane paint, roadside sprites, rival
// karts with name plates, the start gantry, particles and the full HUD.

import { SEG_LEN, ROAD_W, TOTAL_LAPS } from './track.js';
import { signSprite, RACERS } from './sprites.js';
import { ITEMS } from './items.js';

export const VIEW_W = 1280, VIEW_H = 720;
const CAM_H = 1180, CAM_DEPTH = 0.84, DRAW_DIST = 115, FOG_DENSITY = 4.2;

const ROAD = ['#4b4b63', '#53536c'], GRASS = ['#2f9e68', '#37ad72'], SAND = ['#e8c98f', '#e2bd7d'];
const RUMBLE_COL = ['#e8452c', '#fff6ea'];

function project(p, camX, camY, camZ) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = p.world.y - camY;
  p.camera.z = p.world.z - camZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + p.screen.scale * p.camera.x * VIEW_W / 2);
  p.screen.y = Math.round(VIEW_H / 2 - p.screen.scale * p.camera.y * VIEW_H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * VIEW_W / 2);
}
function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] || 'th'); }
export function fmtTime(sec) {
  if (!isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export class Renderer {
  constructor(canvas, bank, mapPoints) {
    this.ctx = canvas.getContext('2d');
    this.bank = bank; this.mapPoints = mapPoints;
    this.skyOffset = 0; this.hillOffset = 0; this.time = 0;
  }

  draw(state, dt) {
    const { ctx } = this; this.time += dt;
    const track = state.track, segs = track.segments;
    const baseSeg = segs[Math.floor(state.camZ / SEG_LEN) % track.count];
    const basePct = (state.camZ % SEG_LEN) / SEG_LEN;
    const playerSeg = segs[Math.floor(state.playerZ / SEG_LEN) % track.count];
    const playerPct = (state.playerZ % SEG_LEN) / SEG_LEN;
    const playerY = playerSeg.p1.world.y + (playerSeg.p2.world.y - playerSeg.p1.world.y) * playerPct;
    const maxY = VIEW_H;

    this.drawSky(state, baseSeg, dt);
    // --- road pass, near to far with hill clipping ---
    let x = 0, dx = -(baseSeg.curve * basePct);
    let clipY = maxY;
    for (let n = 0; n < DRAW_DIST; n++) {
      const seg = segs[(baseSeg.index + n) % track.count];
      seg.looped = seg.index < baseSeg.index;
      seg.fog = Math.exp(-FOG_DENSITY * Math.pow(n / DRAW_DIST, 2.1));
      seg.clip = clipY;
      const camZ = state.camZ - (seg.looped ? track.length : 0);
      project(seg.p1, state.playerX * ROAD_W - x, playerY + CAM_H, camZ);
      project(seg.p2, state.playerX * ROAD_W - x - dx, playerY + CAM_H, camZ);
      x += dx; dx += seg.curve;
      if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= clipY) continue;
      this.drawSegment(state, seg);
      clipY = seg.p1.screen.y;
    }
    // --- sprites & karts, far to near ---
    for (let n = DRAW_DIST - 1; n > 0; n--) {
      const seg = segs[(baseSeg.index + n) % track.count];
      for (const spr of seg.sprites) this.drawRoadside(state, seg, spr);
      for (const pad of seg.pads) this.drawPad(seg, pad);
      for (const slick of seg.slicks) this.drawSlick(seg, slick);
      for (const crate of seg.crates) if (!crate.taken) this.drawCrate(state, seg, crate);
      for (const kart of seg.karts) this.drawRival(state, seg, kart);
      if (seg.index === 1) this.drawGantry(seg);
      // fog wash
      if (seg.fog < 0.98) {
        ctx.fillStyle = `rgba(255,150,105,${(1 - seg.fog) * 0.55})`;
        ctx.fillRect(0, seg.p2.screen.y, VIEW_W, seg.p1.screen.y - seg.p2.screen.y);
      }
    }
    for (const proj of state.projectiles) this.drawProjectile(state, proj);
    if (state.screen !== 'title') this.drawPlayer(state);
    this.drawParticles(state);
    if (state.speedRatio > 0.82) this.drawSpeedLines(state);
    this.drawHud(state);
    if (state.screen === 'title') this.drawTitle(state);
    if (state.screen === 'countdown') this.drawCountdown(state);
    if (state.screen === 'finished') this.drawResults(state);
    if (state.paused) this.drawPaused();
  }

  drawSky(state, baseSeg, dt) {
    const { ctx } = this;
    this.skyOffset = (this.skyOffset + baseSeg.curve * state.speedRatio * dt * 6) % VIEW_W;
    this.hillOffset = (this.hillOffset + baseSeg.curve * state.speedRatio * dt * 16) % VIEW_W;
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.62);
    sky.addColorStop(0, '#2c1a5e'); sky.addColorStop(0.38, '#7a2f7d');
    sky.addColorStop(0.66, '#e85d75'); sky.addColorStop(0.88, '#ff9e57'); sky.addColorStop(1, '#ffc46b');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // sun with banded retro stripes
    const sunX = VIEW_W * 0.72 - this.skyOffset * 0.25, sunY = 252;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
    glow.addColorStop(0, 'rgba(255,214,120,.85)'); glow.addColorStop(1, 'rgba(255,150,90,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
    ctx.save(); ctx.beginPath(); ctx.arc(sunX, sunY, 96, 0, 7); ctx.clip();
    const sg = ctx.createLinearGradient(0, sunY - 96, 0, sunY + 96);
    sg.addColorStop(0, '#ffe9a8'); sg.addColorStop(0.6, '#ffb257'); sg.addColorStop(1, '#ff7a45');
    ctx.fillStyle = sg; ctx.fillRect(sunX - 96, sunY - 96, 192, 192);
    ctx.fillStyle = 'rgba(122,47,125,.55)';
    [34, 52, 72].forEach((off, i) => ctx.fillRect(sunX - 96, sunY + off, 192, 4 + i * 3));
    ctx.restore();
    // clouds
    ctx.fillStyle = 'rgba(255,205,190,.75)';
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 263 - this.skyOffset * (0.5 + i * 0.06) - this.time * 3) % (VIEW_W + 320) + VIEW_W + 320) % (VIEW_W + 320) - 160;
      const cy = 52 + (i % 4) * 44, s = 0.7 + (i % 3) * 0.35;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 74 * s, 17 * s, 0, 0, 7); ctx.ellipse(cx + 42 * s, cy + 7 * s, 52 * s, 13 * s, 0, 0, 7);
      ctx.ellipse(cx - 48 * s, cy + 8 * s, 46 * s, 12 * s, 0, 0, 7); ctx.fill();
    }
    // distant headlands + sea sparkle band
    this.ridge(this.hillOffset * 0.55, 318, 74, '#5b2a6e', 0.9);
    this.ridge(this.hillOffset, 348, 52, '#3d2058', 1);
    const sea = ctx.createLinearGradient(0, 336, 0, 420);
    sea.addColorStop(0, 'rgba(255,158,87,.0)'); sea.addColorStop(1, 'rgba(255,158,87,.28)');
    ctx.fillStyle = sea; ctx.fillRect(0, 336, VIEW_W, 90);
  }
  ridge(offset, baseY, amp, color, alpha) {
    const { ctx } = this; ctx.fillStyle = color; ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.moveTo(0, baseY + amp);
    for (let px = 0; px <= VIEW_W; px += 32) {
      const t = (px + offset) / 190;
      ctx.lineTo(px, baseY - Math.abs(Math.sin(t) * amp) - Math.sin(t * 2.7) * amp * 0.28);
    }
    ctx.lineTo(VIEW_W, baseY + amp); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  }

  drawSegment(state, seg) {
    const { ctx } = this;
    const p1 = seg.p1.screen, p2 = seg.p2.screen, c = seg.color;
    const ground = seg.shortcut ? SAND[c] : GRASS[c];
    ctx.fillStyle = ground; ctx.fillRect(0, p2.y, VIEW_W, p1.y - p2.y);
    // sandy shoulder inside the shortcut cut
    if (seg.shortcut) {
      poly(ctx, p1.x - p1.w * 1.75, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w * 1.75, p2.y, SAND[1 - c]);
    }
    const r1 = p1.w / 5.5, r2 = p2.w / 5.5;
    poly(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, RUMBLE_COL[c]);
    poly(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, RUMBLE_COL[c]);
    poly(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, ROAD[c]);
    // edge lines
    const e1 = Math.max(1, p1.w / 42), e2 = Math.max(1, p2.w / 42);
    poly(ctx, p1.x - p1.w + e1 * 2, p1.y, p1.x - p1.w + e1 * 4, p1.y, p2.x - p2.w + e2 * 4, p2.y, p2.x - p2.w + e2 * 2, p2.y, 'rgba(255,246,234,.9)');
    poly(ctx, p1.x + p1.w - e1 * 4, p1.y, p1.x + p1.w - e1 * 2, p1.y, p2.x + p2.w - e2 * 2, p2.y, p2.x + p2.w - e2 * 4, p2.y, 'rgba(255,246,234,.9)');
    // lane dashes
    if (c === 0) {
      for (const lane of [-1 / 3, 1 / 3]) {
        const lw1 = Math.max(1, p1.w / 64), lw2 = Math.max(1, p2.w / 64);
        poly(ctx, p1.x + lane * p1.w - lw1, p1.y, p1.x + lane * p1.w + lw1, p1.y,
          p2.x + lane * p2.w + lw2, p2.y, p2.x + lane * p2.w - lw2, p2.y, 'rgba(255,226,150,.92)');
      }
    }
    // start/finish chequer band
    if (seg.index === 0 || seg.index === 1) {
      const rows = 2, cols = 10;
      for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
        if ((r + i) % 2) continue;
        const t0 = r / rows, t1 = (r + 1) / rows;
        const yA = p1.y + (p2.y - p1.y) * t0, yB = p1.y + (p2.y - p1.y) * t1;
        const xA = p1.x + (p2.x - p1.x) * t0, xB = p1.x + (p2.x - p1.x) * t1;
        const wA = p1.w + (p2.w - p1.w) * t0, wB = p1.w + (p2.w - p1.w) * t1;
        poly(ctx, xA - wA + 2 * wA * i / cols, yA, xA - wA + 2 * wA * (i + 1) / cols, yA,
          xB - wB + 2 * wB * (i + 1) / cols, yB, xB - wB + 2 * wB * i / cols, yB, '#f7f2e8');
      }
      ctx.fillStyle = '#22222e';
      ctx.fillRect(p2.x - p2.w, p2.y - 1, p2.w * 2, 2);
    }
  }

  spriteDest(seg, offset, worldW, img) {
    const scale = seg.p1.screen.scale;
    const destW = worldW * scale * VIEW_W / 2;
    const destH = destW * img.height / img.width;
    const destX = seg.p1.screen.x + scale * offset * ROAD_W * VIEW_W / 2 - destW / 2;
    const destY = seg.p1.screen.y - destH;
    return { destX, destY, destW, destH, clipH: Math.max(0, destY + destH - seg.clip) };
  }
  blit(img, d) {
    if (d.destW < 2 || d.destY > VIEW_H) return;
    const clip = Math.min(d.clipH, d.destH);
    if (clip >= d.destH) return;
    this.ctx.drawImage(img, 0, 0, img.width, img.height * (1 - clip / d.destH),
      d.destX, d.destY, d.destW, d.destH - clip);
  }

  drawRoadside(state, seg, spr) {
    const bank = this.bank;
    let img, worldW;
    switch (spr.kind) {
      case 'palm': img = bank.palm; worldW = 1500; break;
      case 'lamp': img = bank.lamp; worldW = 520; break;
      case 'rock': img = bank.rock; worldW = 1500; break;
      case 'umbrella': img = bank.umbrella; worldW = 1250; break;
      case 'flag': img = bank.flags[spr.hue || 0]; worldW = 560; break;
      case 'sign': img = signSprite(bank, spr.label); worldW = 1900; break;
      case 'grandstand': img = bank.grandstand; worldW = 5200; break;
      case 'lighthouse': img = bank.lighthouse; worldW = 2100; break;
      case 'ferris': img = bank.ferris; worldW = 4600; break;
      default: return;
    }
    this.blit(img, this.spriteDest(seg, spr.offset, worldW * (spr.scale || 1), img));
  }

  drawPad(seg, pad) {
    const { ctx } = this, p1 = seg.p1.screen, p2 = seg.p2.screen;
    const cx1 = p1.x + pad.offset * p1.w, cx2 = p2.x + pad.offset * p2.w;
    const w1 = p1.w * 0.30, w2 = p2.w * 0.30;
    const pulse = 0.75 + 0.25 * Math.sin(this.time * 7 + seg.index);
    poly(ctx, cx1 - w1, p1.y, cx1 + w1, p1.y, cx2 + w2, p2.y, cx2 - w2, p2.y, `rgba(55,224,200,${0.30 * pulse})`);
    ctx.fillStyle = `rgba(190,255,246,${0.95 * pulse})`;
    ctx.beginPath();
    ctx.moveTo(cx1 - w1 * 0.72, p1.y); ctx.lineTo(cx1, p1.y - (p1.y - p2.y) * 1.6 - w1 * 0.14);
    ctx.lineTo(cx1 + w1 * 0.72, p1.y); ctx.lineTo(cx1 + w1 * 0.34, p1.y);
    ctx.lineTo(cx1, p1.y - (p1.y - p2.y) * 0.9 - w1 * 0.06); ctx.lineTo(cx1 - w1 * 0.34, p1.y);
    ctx.closePath(); ctx.fill();
  }
  drawSlick(seg, slick) {
    const { ctx } = this, p = seg.p1.screen;
    const cx = p.x + slick.offset * p.w, w = p.w * 0.42;
    ctx.fillStyle = 'rgba(24,90,48,.88)';
    ctx.beginPath(); ctx.ellipse(cx, p.y - w * 0.05, w, Math.max(2, w * 0.20), 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(120,230,150,.8)'; ctx.lineWidth = Math.max(1, w * 0.05);
    ctx.beginPath(); ctx.ellipse(cx, p.y - w * 0.05, w * 0.66, Math.max(1.5, w * 0.12), 0, 0, 7); ctx.stroke();
  }
  drawCrate(state, seg, crate) {
    const img = this.bank.crate;
    const bob = Math.sin(this.time * 3.2 + crate.bob) * 0.05;
    const d = this.spriteDest(seg, crate.offset, 640, img);
    d.destY -= d.destH * (0.32 + bob);
    // soft glow disc under the crate
    const { ctx } = this;
    ctx.fillStyle = 'rgba(255,210,60,.16)';
    ctx.beginPath(); ctx.ellipse(d.destX + d.destW / 2, seg.p1.screen.y - 2, d.destW * 0.42, Math.max(2, d.destW * 0.10), 0, 0, 7); ctx.fill();
    this.blit(img, d);
  }

  drawRival(state, seg, kart) {
    const img = this.bank.karts[kart.racerIndex];
    const pct = kart.percent;
    const scale = seg.p1.screen.scale + (seg.p2.screen.scale - seg.p1.screen.scale) * pct;
    const destW = 1080 * scale * VIEW_W / 2, destH = destW * img.height / img.width;
    const roadX = seg.p1.screen.x + (seg.p2.screen.x - seg.p1.screen.x) * pct;
    const roadY = seg.p1.screen.y + (seg.p2.screen.y - seg.p1.screen.y) * pct;
    const roadW = seg.p1.screen.w + (seg.p2.screen.w - seg.p1.screen.w) * pct;
    const cx = roadX + kart.offset * roadW;
    const bounce = Math.abs(Math.sin(this.time * 18 + kart.bouncePhase)) * destH * 0.012 * (kart.speed > 0 ? 1 : 0);
    const { ctx } = this;
    ctx.save();
    ctx.translate(cx, roadY - bounce);
    if (kart.spin > 0) ctx.rotate(Math.sin(kart.spin * 22) * 0.5);
    else if (kart.drifting) ctx.rotate(kart.driftDir * 0.16);
    if (kart.shield > 0) {
      ctx.fillStyle = 'rgba(120,240,255,.28)'; ctx.strokeStyle = 'rgba(190,255,255,.85)'; ctx.lineWidth = Math.max(2, destW * 0.02);
      ctx.beginPath(); ctx.arc(0, -destH * 0.42, destW * 0.56, 0, 7); ctx.fill(); ctx.stroke();
    }
    if (kart.boost > 0) this.flames(0, -destH * 0.06, destW * 0.34, kart.star > 0);
    ctx.drawImage(img, -destW / 2, -destH, destW, destH);
    ctx.restore();
    // name plate when close enough to read
    if (destW > 64 && state.screen !== 'title') {
      const label = `${ordinal(kart.position)} ${RACERS[kart.racerIndex].name}`;
      ctx.font = `800 ${Math.min(21, Math.max(12, destW * 0.11))}px Trebuchet MS, sans-serif`;
      const tw = ctx.measureText(label).width + 18;
      const ly = roadY - destH - 30;
      ctx.fillStyle = 'rgba(24,12,44,.72)'; rr(ctx, cx - tw / 2, ly, tw, 25, 12); ctx.fill();
      ctx.fillStyle = RACERS[kart.racerIndex].body;
      ctx.beginPath(); ctx.arc(cx - tw / 2 + 13, ly + 12.5, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff6ea'; ctx.textAlign = 'center'; ctx.fillText(label, cx + 7, ly + 18);
    }
  }

  flames(cx, baseY, len, rainbow) {
    const { ctx } = this;
    for (const s of [-1, 1]) {
      const fx = cx + s * len * 0.42, flick = 0.8 + Math.random() * 0.45;
      const g = ctx.createLinearGradient(0, baseY, 0, baseY + len * flick);
      if (rainbow) { g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#ffd23c'); g.addColorStop(0.75, '#ff2e88'); g.addColorStop(1, 'rgba(139,61,255,0)'); }
      else { g.addColorStop(0, '#fff6d8'); g.addColorStop(0.35, '#ffb257'); g.addColorStop(0.75, '#ff5a3c'); g.addColorStop(1, 'rgba(255,60,40,0)'); }
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(fx - len * 0.16, baseY); ctx.quadraticCurveTo(fx, baseY + len * flick, fx + len * 0.16, baseY);
      ctx.closePath(); ctx.fill();
    }
  }

  drawGantry(seg) {
    const { ctx } = this, p = seg.p1.screen;
    if (p.w < 30) return;
    const postH = p.w * 1.05, x1 = p.x - p.w * 1.22, x2 = p.x + p.w * 1.22;
    ctx.fillStyle = '#2c2f47';
    ctx.fillRect(x1 - p.w * 0.045, p.y - postH, p.w * 0.09, postH);
    ctx.fillRect(x2 - p.w * 0.045, p.y - postH, p.w * 0.09, postH);
    const bh = Math.max(14, p.w * 0.34);
    const g = ctx.createLinearGradient(0, p.y - postH - bh, 0, p.y - postH);
    g.addColorStop(0, '#ff7a45'); g.addColorStop(1, '#d93b3b');
    ctx.fillStyle = g; rr(ctx, x1 - p.w * 0.1, p.y - postH - bh, (x2 - x1) + p.w * 0.2, bh, bh * 0.22); ctx.fill();
    ctx.strokeStyle = '#ffe9c9'; ctx.lineWidth = Math.max(2, bh * 0.07);
    rr(ctx, x1 - p.w * 0.06, p.y - postH - bh * 0.92, (x2 - x1) + p.w * 0.12, bh * 0.84, bh * 0.18); ctx.stroke();
    // chequer trim
    const sq = bh * 0.30;
    for (let i = 0; i * sq < (x2 - x1) + p.w * 0.2; i++) {
      ctx.fillStyle = i % 2 ? '#22222e' : '#fff6ea';
      ctx.fillRect(x1 - p.w * 0.1 + i * sq, p.y - postH - bh, sq, sq * 0.55);
    }
    if (bh > 26) {
      ctx.fillStyle = '#fff8ec'; ctx.textAlign = 'center';
      ctx.font = `900 ${bh * 0.52}px Trebuchet MS, sans-serif`;
      ctx.fillText('EMBER COVE · SUNSET GP', p.x, p.y - postH - bh * 0.16);
    }
  }

  drawProjectile(state, proj) {
    // Project relative to the camera the same way rivals are placed.
    const track = state.track;
    const rel = ((proj.z - state.camZ) % track.length + track.length) % track.length;
    if (rel > DRAW_DIST * SEG_LEN || rel < 200) return;
    const seg = track.segments[Math.floor(proj.z / SEG_LEN) % track.count];
    const d = this.spriteDest(seg, proj.offset, 300, this.bank.crate);
    const { ctx } = this, r = Math.max(3, d.destW * 0.5);
    const cx = d.destX + d.destW / 2, cy = seg.p1.screen.y - r * 1.1;
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.15, cx, cy, r);
    g.addColorStop(0, '#c98d54'); g.addColorStop(1, '#6e4520');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(40,22,8,.8)';
    for (const [dx, dy] of [[-0.3, -0.2], [0.25, -0.25], [0, 0.2]]) { ctx.beginPath(); ctx.arc(cx + dx * r, cy + dy * r, r * 0.13, 0, 7); ctx.fill(); }
  }

  drawPlayer(state) {
    const { ctx } = this;
    const img = this.bank.karts[0];
    const w = 372, h = w * img.height / img.width;
    const cx = VIEW_W / 2 + state.steerVisual * 26 + (state.drifting ? state.driftDir * 34 : 0);
    const bounce = state.offroad && state.speedRatio > 0.15 ? Math.sin(this.time * 46) * 4 : Math.sin(this.time * 14) * 1.6 * state.speedRatio;
    const baseY = VIEW_H + 26 + bounce;
    ctx.save(); ctx.translate(cx, baseY);
    ctx.rotate(state.steerVisual * 0.045 + (state.drifting ? state.driftDir * 0.20 : 0) + (state.spin > 0 ? Math.sin(state.spin * 20) * 0.55 : 0));
    if (state.shield > 0) {
      ctx.fillStyle = 'rgba(120,240,255,.20)'; ctx.strokeStyle = 'rgba(190,255,255,.9)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -h * 0.44, w * 0.58, 0, 7); ctx.fill(); ctx.stroke();
    }
    if (state.boost > 0) this.flames(0, -h * 0.10, 150, state.star > 0);
    ctx.drawImage(img, -w / 2, -h, w, h);
    ctx.restore();
    // drift charge bar + sparks label
    if (state.drifting || state.driftCharge > 0.02) {
      const bw = 220, bx = VIEW_W / 2 - bw / 2, by = VIEW_H - 58;
      ctx.fillStyle = 'rgba(24,12,44,.66)'; rr(ctx, bx - 8, by - 24, bw + 16, 46, 14); ctx.fill();
      ctx.fillStyle = '#fff6ea'; ctx.font = '800 15px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(state.driftCharge >= 1 ? 'MAX DRIFT — RELEASE!' : 'DRIFT CHARGE', VIEW_W / 2, by - 6);
      ctx.fillStyle = 'rgba(255,255,255,.22)'; rr(ctx, bx, by + 2, bw, 12, 6); ctx.fill();
      const col = state.driftCharge >= 1 ? '#ffd23c' : state.driftCharge > 0.5 ? '#37e0c8' : '#7df9ff';
      ctx.fillStyle = col; rr(ctx, bx, by + 2, bw * Math.min(1, state.driftCharge), 12, 6); ctx.fill();
    }
  }

  drawParticles(state) {
    const { ctx } = this;
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  drawSpeedLines(state) {
    const { ctx } = this;
    ctx.strokeStyle = 'rgba(255,246,234,.35)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.sin(this.time * 9 + i) * 0.05;
      const r0 = 430 + Math.random() * 90, r1 = r0 + 60 + Math.random() * 70;
      ctx.beginPath();
      ctx.moveTo(VIEW_W / 2 + Math.cos(a) * r0 * 1.35, VIEW_H / 2 + Math.sin(a) * r0 * 0.72);
      ctx.lineTo(VIEW_W / 2 + Math.cos(a) * r1 * 1.35, VIEW_H / 2 + Math.sin(a) * r1 * 0.72);
      ctx.stroke();
    }
  }

  panel(x, y, w, h, r = 18) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(24,12,44,.72)'; rr(ctx, x, y, w, h, r); ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,140,.55)'; ctx.lineWidth = 2; rr(ctx, x, y, w, h, r); ctx.stroke();
  }

  drawHud(state) {
    if (state.screen === 'title') return;
    const { ctx } = this;
    // position + lap, top-left
    this.panel(22, 20, 252, 104);
    ctx.textAlign = 'left'; ctx.fillStyle = '#ffd23c';
    ctx.font = '900 58px Trebuchet MS, sans-serif';
    ctx.fillText(ordinal(state.position), 40, 82);
    ctx.fillStyle = '#fff6ea'; ctx.font = '800 24px Trebuchet MS, sans-serif';
    ctx.fillText(`of ${state.fieldSize}`, 150, 82);
    ctx.font = '900 27px Trebuchet MS, sans-serif'; ctx.fillStyle = '#7df9ff';
    ctx.fillText(`LAP ${Math.min(state.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 40, 114);
    // time + best lap, top-right
    this.panel(VIEW_W - 262, 20, 240, 104);
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff6ea';
    ctx.font = '900 40px Trebuchet MS, sans-serif';
    ctx.fillText(fmtTime(state.raceTime), VIEW_W - 42, 68);
    ctx.font = '700 20px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffc98c';
    ctx.fillText(`BEST ${fmtTime(state.bestLap)}`, VIEW_W - 42, 100);
    if (state.screen === 'finished') return;
    // standings tower, left
    const rows = state.standings;
    this.panel(22, 140, 196, 34 + rows.length * 30);
    ctx.textAlign = 'left'; ctx.font = '900 17px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffc98c';
    ctx.fillText('STANDINGS', 38, 166);
    rows.forEach((r, i) => {
      const y = 196 + i * 30;
      if (r.isPlayer) { ctx.fillStyle = 'rgba(255,210,60,.28)'; rr(ctx, 30, y - 21, 180, 27, 8); ctx.fill(); }
      ctx.fillStyle = RACERS[r.racerIndex].body;
      ctx.beginPath(); ctx.arc(48, y - 7, 8, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fff6ea'; ctx.font = `${r.isPlayer ? '900' : '700'} 19px Trebuchet MS, sans-serif`;
      ctx.fillText(`${i + 1}. ${RACERS[r.racerIndex].name}${r.finished ? ' 🏁' : ''}`, 64, y);
    });
    // minimap, bottom-left
    this.drawMinimap(state);
    // speedo + item slot, bottom-right (speed on top, item beneath)
    const kmh = Math.round(state.speedRatio * 132);
    this.panel(VIEW_W - 262, VIEW_H - 150, 240, 128);
    ctx.textAlign = 'right'; ctx.fillStyle = state.boost > 0 ? '#ffd23c' : '#fff6ea';
    ctx.font = '900 46px Trebuchet MS, sans-serif';
    ctx.fillText(String(kmh), VIEW_W - 96, VIEW_H - 102);
    ctx.font = '800 20px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffc98c';
    ctx.fillText('km/h', VIEW_W - 42, VIEW_H - 102);
    this.drawItemSlot(state, VIEW_W - 238, VIEW_H - 88);
    // banner messages (lap / item / final lap)
    if (state.banner && state.banner.t > 0) {
      const a = Math.min(1, state.banner.t / 0.4);
      ctx.globalAlpha = a; ctx.textAlign = 'center';
      ctx.font = '900 54px Trebuchet MS, sans-serif';
      ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(24,12,44,.85)';
      ctx.strokeText(state.banner.text, VIEW_W / 2, 168);
      ctx.fillStyle = state.banner.color || '#ffd23c';
      ctx.fillText(state.banner.text, VIEW_W / 2, 168);
      if (state.banner.sub) {
        ctx.font = '800 26px Trebuchet MS, sans-serif'; ctx.lineWidth = 7;
        ctx.strokeText(state.banner.sub, VIEW_W / 2, 206);
        ctx.fillStyle = '#fff6ea'; ctx.fillText(state.banner.sub, VIEW_W / 2, 206);
      }
      ctx.globalAlpha = 1;
    }
    // wrong-way / offroad hint
    if (state.offroad && state.screen === 'race') {
      ctx.textAlign = 'center'; ctx.font = '900 26px Trebuchet MS, sans-serif';
      ctx.fillStyle = '#ffb257'; ctx.fillText('OFF ROAD — SAND SLOWS YOU!', VIEW_W / 2, VIEW_H - 96);
    }
  }

  drawItemSlot(state, x, y) {
    const { ctx } = this;
    const item = state.item;
    ctx.fillStyle = item ? 'rgba(255,210,60,.92)' : 'rgba(255,255,255,.14)';
    rr(ctx, x, y, 66, 54, 13); ctx.fill();
    ctx.strokeStyle = item ? '#fff6ea' : 'rgba(255,255,255,.4)'; ctx.lineWidth = 3; rr(ctx, x, y, 66, 54, 13); ctx.stroke();
    if (item) {
      this.drawItemIcon(item.id, x + 33, y + 27, 40);
      if (item.count > 1) {
        ctx.fillStyle = '#d93b3b'; ctx.beginPath(); ctx.arc(x + 60, y + 6, 13, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '900 19px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('×' + item.count, x + 60, y + 13);
      }
      ctx.fillStyle = '#fff6ea'; ctx.font = '800 17px Trebuchet MS, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(ITEMS[item.id].label, x + 78, y + 24);
      ctx.fillStyle = '#ffc98c'; ctx.font = '700 15px Trebuchet MS, sans-serif';
      ctx.fillText('SPACE / click', x + 78, y + 46);
    } else {
      ctx.fillStyle = 'rgba(255,246,234,.75)'; ctx.font = '900 30px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('?', x + 33, y + 38);
      ctx.font = '700 15px Trebuchet MS, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffc98c';
      ctx.fillText('grab a crate!', x + 78, y + 34);
    }
  }

  drawItemIcon(id, cx, cy, s) {
    const { ctx } = this; ctx.save(); ctx.translate(cx, cy);
    if (id === 'pepper' || id === 'triple') {
      const drawOne = (dx, dy, sc) => {
        ctx.save(); ctx.translate(dx, dy); ctx.scale(sc, sc); ctx.rotate(0.5);
        ctx.fillStyle = '#e8321e'; ctx.beginPath();
        ctx.moveTo(0, -s * 0.42); ctx.quadraticCurveTo(s * 0.34, -s * 0.1, s * 0.10, s * 0.34);
        ctx.quadraticCurveTo(0, s * 0.5, -s * 0.16, s * 0.30);
        ctx.quadraticCurveTo(-s * 0.30, -s * 0.08, 0, -s * 0.42); ctx.fill();
        ctx.fillStyle = '#27b463'; ctx.beginPath(); ctx.ellipse(0, -s * 0.44, s * 0.20, s * 0.11, 0.3, 0, 7); ctx.fill();
        ctx.restore();
      };
      if (id === 'triple') { drawOne(-s * 0.3, s * 0.08, 0.8); drawOne(s * 0.3, s * 0.08, 0.8); }
      drawOne(0, -s * 0.05, 1);
    } else if (id === 'shield') {
      const g = ctx.createRadialGradient(-s * 0.15, -s * 0.18, 3, 0, 0, s * 0.48);
      g.addColorStop(0, 'rgba(220,255,255,.95)'); g.addColorStop(0.6, 'rgba(120,240,255,.55)'); g.addColorStop(1, 'rgba(55,180,224,.75)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s * 0.46, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.ellipse(-s * 0.17, -s * 0.2, s * 0.13, s * 0.07, -0.6, 0, 7); ctx.fill();
    } else if (id === 'coconut') {
      const g = ctx.createRadialGradient(-s * 0.14, -s * 0.16, 3, 0, 0, s * 0.48);
      g.addColorStop(0, '#c98d54'); g.addColorStop(1, '#6e4520');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s * 0.45, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(40,22,8,.85)';
      for (const [dx, dy] of [[-0.16, -0.1], [0.15, -0.12], [0, 0.14]]) { ctx.beginPath(); ctx.arc(dx * s, dy * s, s * 0.07, 0, 7); ctx.fill(); }
    } else if (id === 'slick') {
      ctx.fillStyle = '#1e7a42';
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        ctx.beginPath(); ctx.ellipse(Math.cos(a) * s * 0.2, Math.sin(a) * s * 0.14, s * 0.30, s * 0.13, a, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#37c46b'; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.3, s * 0.17, 0.3, 0, 7); ctx.fill();
    } else if (id === 'star') {
      ctx.fillStyle = '#ffd23c'; ctx.strokeStyle = '#e88a00'; ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.22 : s * 0.5;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  drawMinimap(state) {
    const { ctx } = this;
    const x = 22, y = VIEW_H - 196, w = 196, h = 174;
    this.panel(x, y, w, h);
    ctx.fillStyle = '#ffc98c'; ctx.font = '900 15px Trebuchet MS, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('EMBER COVE', x + 14, y + 24);
    const px = (p) => x + 18 + p.x * (w - 36), py = (p) => y + 36 + p.y * (h - 52);
    ctx.strokeStyle = 'rgba(255,246,234,.9)'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
    ctx.beginPath();
    this.mapPoints.forEach((p, i) => i ? ctx.lineTo(px(p), py(p)) : ctx.moveTo(px(p), py(p)));
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#4b4b63'; ctx.lineWidth = 3.5; ctx.stroke();
    // start tick
    const s0 = this.mapPoints[0];
    ctx.fillStyle = '#fff'; ctx.fillRect(px(s0) - 5, py(s0) - 2, 10, 4);
    for (const dot of state.mapDots) {
      const p = this.mapPoints[Math.floor(dot.frac * this.mapPoints.length) % this.mapPoints.length];
      ctx.fillStyle = RACERS[dot.racerIndex].body;
      ctx.beginPath(); ctx.arc(px(p), py(p), dot.isPlayer ? 7 : 5, 0, 7); ctx.fill();
      ctx.strokeStyle = dot.isPlayer ? '#fff' : 'rgba(24,12,44,.7)';
      ctx.lineWidth = dot.isPlayer ? 3 : 1.5; ctx.stroke();
    }
  }

  drawTitle(state) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(20,8,40,.34)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.font = '900 30px Trebuchet MS, sans-serif'; ctx.fillStyle = '#7df9ff';
    ctx.fillText('★ SUNSET GRAND PRIX ★', VIEW_W / 2, 118);
    ctx.font = '900 104px Trebuchet MS, sans-serif';
    ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(24,12,44,.9)';
    ctx.strokeText('EMBER COVE', VIEW_W / 2, 222);
    const g = ctx.createLinearGradient(0, 130, 0, 230);
    g.addColorStop(0, '#ffe9a8'); g.addColorStop(0.55, '#ff9e57'); g.addColorStop(1, '#ff5a3c');
    ctx.fillStyle = g; ctx.fillText('EMBER COVE', VIEW_W / 2, 222);
    ctx.font = '900 62px Trebuchet MS, sans-serif'; ctx.lineWidth = 12;
    ctx.strokeText('KART CLUB', VIEW_W / 2, 292);
    ctx.fillStyle = '#fff6ea'; ctx.fillText('KART CLUB', VIEW_W / 2, 292);
    this.panel(VIEW_W / 2 - 430, 326, 860, 196, 24);
    ctx.fillStyle = '#fff6ea'; ctx.font = '800 27px Trebuchet MS, sans-serif';
    ctx.fillText('8 karts · 3 laps · drift-boost · item crates · one sneaky shortcut', VIEW_W / 2, 372);
    ctx.font = '700 23px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffc98c';
    ctx.fillText('WASD / arrows drive — SHIFT drift — SPACE item — P pause', VIEW_W / 2, 414);
    ctx.fillText('Mouse: hold a side to steer, click the middle for your item', VIEW_W / 2, 448);
    const pulse = 0.72 + 0.28 * Math.sin(this.time * 4.5);
    ctx.globalAlpha = pulse; ctx.fillStyle = '#ffd23c'; ctx.font = '900 38px Trebuchet MS, sans-serif';
    ctx.fillText('▶  CLICK OR PRESS ENTER TO RACE', VIEW_W / 2, 500);
    ctx.globalAlpha = 1;
    // rival liveries strip
    RACERS.forEach((r, i) => {
      const img = this.bank.karts[i], w = 118, h = w * img.height / img.width;
      const x = VIEW_W / 2 + (i - 3.5) * 128;
      ctx.drawImage(img, x - w / 2, 586 - h / 2, w, h);
      ctx.fillStyle = '#fff6ea'; ctx.font = '800 17px Trebuchet MS, sans-serif';
      ctx.fillText(i === 0 ? 'YOU · Pip' : r.name, x, 652);
    });
  }

  drawCountdown(state) {
    const { ctx } = this;
    const n = Math.ceil(state.countdown);
    ctx.textAlign = 'center';
    ctx.font = '900 34px Trebuchet MS, sans-serif'; ctx.fillStyle = '#7df9ff';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(24,12,44,.85)';
    const label = state.countdown > 0.15 ? 'ON THE GRID — 3 LAPS' : 'GO!';
    ctx.strokeText(label, VIEW_W / 2, 150); ctx.fillText(label, VIEW_W / 2, 150);
    // start lights
    const lit = state.countdown > 2.15 ? 1 : state.countdown > 1.15 ? 2 : state.countdown > 0.15 ? 3 : 0;
    this.panel(VIEW_W / 2 - 132, 176, 264, 92, 20);
    for (let i = 0; i < 3; i++) {
      const cx = VIEW_W / 2 + (i - 1) * 80, cy = 222;
      const on = state.countdown <= 0.15 ? '#27c46b' : (i < lit ? '#e8321e' : '#4a2440');
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 44);
      glow.addColorStop(0, on); glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, 44, 0, 7); ctx.fill();
      ctx.fillStyle = on; ctx.beginPath(); ctx.arc(cx, cy, 27, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(cx - 9, cy - 10, 9, 6, -0.6, 0, 7); ctx.fill();
    }
    ctx.font = '900 120px Trebuchet MS, sans-serif'; ctx.lineWidth = 16;
    const big = state.countdown > 0.15 ? String(Math.min(3, n)) : 'GO!';
    ctx.strokeText(big, VIEW_W / 2, 392);
    ctx.fillStyle = state.countdown > 0.15 ? '#ffd23c' : '#37e08a';
    ctx.fillText(big, VIEW_W / 2, 392);
  }

  drawResults(state) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(20,8,40,.45)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    this.panel(VIEW_W / 2 - 360, 62, 720, 596, 26);
    ctx.textAlign = 'center';
    ctx.font = '900 58px Trebuchet MS, sans-serif';
    ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(24,12,44,.9)';
    const head = state.position === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(state.position).toUpperCase()}`;
    ctx.strokeText(head, VIEW_W / 2, 140);
    const g = ctx.createLinearGradient(0, 92, 0, 144);
    g.addColorStop(0, '#ffe9a8'); g.addColorStop(1, '#ff7a45');
    ctx.fillStyle = g; ctx.fillText(head, VIEW_W / 2, 140);
    ctx.font = '800 25px Trebuchet MS, sans-serif'; ctx.fillStyle = '#7df9ff';
    ctx.fillText(`${TOTAL_LAPS} laps · your time ${fmtTime(state.finishTime)} · best lap ${fmtTime(state.bestLap)}`, VIEW_W / 2, 182);
    state.standings.forEach((r, i) => {
      const y = 232 + i * 50;
      if (r.isPlayer) { ctx.fillStyle = 'rgba(255,210,60,.16)'; rr(ctx, VIEW_W / 2 - 322, y - 36, 644, 46, 12); ctx.fill(); }
      const img = this.bank.karts[r.racerIndex];
      ctx.drawImage(img, VIEW_W / 2 - 316, y - 40, 62, 62 * img.height / img.width);
      ctx.textAlign = 'left'; ctx.fillStyle = '#fff6ea';
      ctx.font = `${r.isPlayer ? '900' : '800'} 29px Trebuchet MS, sans-serif`;
      ctx.fillText(`${ordinal(i + 1)}  ${RACERS[r.racerIndex].name}${r.isPlayer ? ' (you)' : ''}`, VIEW_W / 2 - 240, y);
      ctx.font = '700 22px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffc98c';
      ctx.fillText(RACERS[r.racerIndex].team, VIEW_W / 2 + 60, y);
      ctx.textAlign = 'right'; ctx.fillStyle = '#fff6ea'; ctx.font = '800 25px Trebuchet MS, sans-serif';
      ctx.fillText(r.finished ? fmtTime(r.finishTime) : (r.gapText || ''), VIEW_W / 2 + 316, y);
      ctx.textAlign = 'center';
    });
    const pulse = 0.72 + 0.28 * Math.sin(this.time * 4.5);
    ctx.globalAlpha = pulse; ctx.fillStyle = '#ffd23c'; ctx.font = '900 32px Trebuchet MS, sans-serif';
    ctx.fillText('ENTER / CLICK — RACE AGAIN', VIEW_W / 2, 636);
    ctx.globalAlpha = 1;
  }

  drawPaused() {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(20,8,40,.55)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff6ea';
    ctx.font = '900 72px Trebuchet MS, sans-serif'; ctx.fillText('PAUSED', VIEW_W / 2, 330);
    ctx.font = '800 28px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ffc98c';
    ctx.fillText('P resume · R restart · M mute', VIEW_W / 2, 384);
  }
}
