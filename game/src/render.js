// Canvas rendering: lantern-lit night stadium, striped pitch, animated players, broadcast HUD.
import { H, PITCH, TEAMS, W, GOAL_HALF } from './config.js';
import { CY, PH, PW } from './world.js';
import { makeRng } from './random.js';

export const sx = (x) => PITCH.x + x;
export const sy = (y) => PITCH.y + y;
const crowdRng = makeRng(77);
const CROWD = Array.from({ length: 2600 }, () => ({
  x: crowdRng.next() * W, y: crowdRng.next(), c: crowdRng.pick(['#f4a261', '#e9c46a', '#2a9d8f', '#e76f51', '#f1fa8c', '#a8dadc', '#ffb4a2', '#90e0a8']),
  p: crowdRng.range(0, 6.28),
}));
const LANTERNS = Array.from({ length: 26 }, (_, i) => ({ x: 40 + i * (W - 80) / 25, p: i * 0.7 }));

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, s, x, y, size, color, align = 'center', weight = 800, font = 'system-ui, sans-serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}

export function drawScene(ctx, world, ui) {
  const t = ui.time;
  // night sky + stands
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#070b24'); sky.addColorStop(0.35, '#101a3d'); sky.addColorStop(1, '#0a2418');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // stars
  const sr = makeRng(5);
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  for (let i = 0; i < 90; i++) { const x = sr.next() * W, y = sr.next() * 90; ctx.globalAlpha = 0.25 + sr.next() * 0.6; ctx.fillRect(x, y, 2, 2); }
  ctx.globalAlpha = 1;
  // crowd bands top and bottom
  for (const band of [{ y: 34, h: 84 }, { y: H - 62, h: 58 }]) {
    ctx.fillStyle = '#141c3a'; ctx.fillRect(0, band.y, W, band.h);
    for (const c of CROWD) {
      const y = band.y + 6 + c.y * (band.h - 12) + Math.sin(t * 3 + c.p) * (ui.excitement > 0.5 ? 2.4 : 0.8);
      ctx.fillStyle = c.c; ctx.globalAlpha = 0.82;
      ctx.beginPath(); ctx.arc(c.x, y, 3.1, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // lantern strings
  ctx.strokeStyle = 'rgba(255,209,102,.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  LANTERNS.forEach((l, i) => { const y = 26 + Math.sin(i / 25 * Math.PI) * 16; i ? ctx.lineTo(l.x, y) : ctx.moveTo(l.x, y); });
  ctx.stroke();
  for (const l of LANTERNS) {
    const i = LANTERNS.indexOf(l);
    const y = 26 + Math.sin(i / 25 * Math.PI) * 16 + 12 + Math.sin(t * 1.6 + l.p) * 2;
    const glow = ctx.createRadialGradient(l.x, y, 1, l.x, y, 30);
    glow.addColorStop(0, 'rgba(255,190,80,.85)'); glow.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(l.x, y, 30, 0, 6.29); ctx.fill();
    ctx.fillStyle = i % 2 ? '#ff9f1c' : '#ffd166';
    ctx.beginPath(); ctx.ellipse(l.x, y, 7, 10, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(120,50,0,.7)'; ctx.lineWidth = 1; ctx.stroke();
  }
  // ad boards
  const boards = ['EMBER DERBY', 'LANTERN CUP FINAL', 'TIDE & EMBER', 'NIGHT FOOTBALL', 'GO EMBER', 'GO TIDE', 'LANTERN CUP', 'EMBER DERBY'];
  boards.forEach((s, i) => {
    const bw = W / boards.length;
    ctx.fillStyle = i % 2 ? '#0b2a4a' : '#5c1a08';
    ctx.fillRect(i * bw + 2, PITCH.y - 34, bw - 4, 30);
    ctx.strokeStyle = i % 2 ? '#12b5a5' : '#ff7a1a'; ctx.lineWidth = 2;
    ctx.strokeRect(i * bw + 2, PITCH.y - 34, bw - 4, 30);
    text(ctx, s, i * bw + bw / 2, PITCH.y - 18, 17, i % 2 ? '#b8fff4' : '#ffd166');
  });
  // side boards behind each goal + floodlight pylons
  for (const side of [0, 1]) {
    const bx2 = side ? W - 74 : 26;
    ctx.save(); ctx.translate(bx2 + 24, H / 2); ctx.rotate(side ? Math.PI / 2 : -Math.PI / 2);
    ctx.fillStyle = side ? '#0b2a4a' : '#5c1a08'; ctx.fillRect(-300, -22, 600, 44);
    ctx.strokeStyle = side ? '#12b5a5' : '#ff7a1a'; ctx.lineWidth = 2.4; ctx.strokeRect(-300, -22, 600, 44);
    text(ctx, side ? 'TIDE ROVERS · EST. BY THE HARBOUR' : 'EMBER FOXES · EST. BY THE FORGE', 0, 1, 25, side ? '#b8fff4' : '#ffd166');
    ctx.restore();
  }
  for (const [fx, fy] of [[86, 128], [W - 86, 128], [86, H - 96], [W - 86, H - 96]]) {
    const glow = ctx.createRadialGradient(fx, fy, 2, fx, fy, 130);
    glow.addColorStop(0, 'rgba(255,246,200,.5)'); glow.addColorStop(1, 'rgba(255,246,200,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(fx, fy, 130, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#2a3350'; ctx.fillRect(fx - 3, fy, 6, 44);
    ctx.fillStyle = '#fff6c8';
    for (let r2 = 0; r2 < 2; r2++) for (let c2 = 0; c2 < 3; c2++) { ctx.beginPath(); ctx.arc(fx - 13 + c2 * 13, fy - 8 + r2 * 13, 4.6, 0, 6.29); ctx.fill(); }
  }
  drawPitch(ctx, t);
  // drifting lantern embers over the pitch
  const er = makeRng(99);
  for (let i = 0; i < 46; i++) {
    const ex = (er.next() * W + t * (9 + er.next() * 14)) % W;
    const ey = 140 + er.next() * 640 + Math.sin(t * 1.4 + i * 1.7) * 13;
    ctx.globalAlpha = 0.16 + er.next() * 0.3;
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.arc(ex, ey, 1.6 + er.next() * 1.8, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawGoals(ctx, world, ui);
  // aim reticle + pass lane hints
  if (ui.screen === 'play' && world.ball.owner && world.ball.owner.team === 0) drawAim(ctx, world, ui);
  // entities sorted by y
  const ents = [...world.players.map((p) => ({ y: p.y, p })), { y: world.ball.y + 1, ball: true }]
    .sort((a, b) => a.y - b.y);
  for (const e of ents) {
    if (e.ball) drawBall(ctx, world, ui);
    else drawPlayer(ctx, e.p, world, ui);
  }
  drawParticles(ctx, ui);
  // floodlight wash + vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,10,.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  drawHud(ctx, world, ui);
  if (world.banner && ui.screen === 'play') drawBanner(ctx, world, ui);
  if (ui.screen === 'menu') drawMenu(ctx, world, ui);
  if (ui.screen === 'pause') drawPause(ctx, ui);
  if (ui.screen === 'over') drawOver(ctx, world, ui);
}

function drawPitch(ctx, t) {
  const { x, y, w, h } = PITCH;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 34;
  ctx.fillStyle = '#14632f'; ctx.fillRect(x - 46, y - 6, w + 92, h + 12);
  ctx.restore();
  const stripes = 16;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#1a7a38' : '#166e33';
    ctx.fillRect(x + i * w / stripes, y, w / stripes + 1, h);
  }
  // mowing sheen
  const sheen = ctx.createLinearGradient(x, y, x, y + h);
  sheen.addColorStop(0, 'rgba(255,255,210,.13)'); sheen.addColorStop(0.5, 'rgba(255,255,210,0)');
  sheen.addColorStop(1, 'rgba(0,40,0,.16)');
  ctx.fillStyle = sheen; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 3.4;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 96, 0, 6.29); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 5, 0, 6.29); ctx.fill();
  for (const side of [0, 1]) {
    const gx = side ? x + w : x, dir = side ? -1 : 1;
    ctx.strokeRect(side ? gx - 178 : gx, y + h / 2 - 198, 178, 396); // box
    ctx.strokeRect(side ? gx - 66 : gx, y + h / 2 - 104, 66, 208);   // six-yard
    ctx.beginPath(); ctx.arc(gx + dir * 124, y + h / 2, 5, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(gx + dir * 124, y + h / 2, 78, side ? Math.PI * 0.62 : -Math.PI * 0.38, side ? Math.PI * 1.38 : Math.PI * 0.38); ctx.stroke();
  }
  // corner arcs + flags
  for (const [cx, cy, a0] of [[x, y, 0], [x + w, y, Math.PI / 2], [x, y + h, -Math.PI / 2], [x + w, y + h, Math.PI]]) {
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2); ctx.stroke();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 30); ctx.stroke();
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath(); ctx.moveTo(cx, cy - 30); ctx.lineTo(cx + 17 + Math.sin(t * 6 + cx) * 3, cy - 24); ctx.lineTo(cx, cy - 18); ctx.closePath(); ctx.fill();
  }
}

function drawGoals(ctx, world, ui) {
  for (const side of [0, 1]) {
    const gx = sx(side ? PW : 0), dir = side ? 1 : -1;
    const top = sy(CY - GOAL_HALF), bot = sy(CY + GOAL_HALF), depth = 46;
    // net box
    ctx.fillStyle = 'rgba(230,245,255,.14)';
    ctx.beginPath();
    ctx.moveTo(gx, top); ctx.lineTo(gx + dir * depth, top + 14); ctx.lineTo(gx + dir * depth, bot - 14); ctx.lineTo(gx, bot);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.2;
    const ripple = ui.netRipple > 0 && ui.netSide === side ? Math.sin(ui.time * 34) * 7 * ui.netRipple : 0;
    for (let i = 1; i < 6; i++) {
      const yy = top + (bot - top) * i / 6;
      ctx.beginPath(); ctx.moveTo(gx, yy);
      ctx.quadraticCurveTo(gx + dir * depth * 0.6 + ripple, yy, gx + dir * depth, yy + (yy < sy(CY) ? 8 : -8)); ctx.stroke();
    }
    for (let i = 1; i < 4; i++) {
      const xx = gx + dir * depth * i / 4;
      ctx.beginPath(); ctx.moveTo(xx, top + 14 * i / 4); ctx.lineTo(xx + ripple * 0.5, bot - 14 * i / 4); ctx.stroke();
    }
    // posts
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, bot); ctx.stroke();
    ctx.fillStyle = '#fff';
    for (const py of [top, bot]) { ctx.beginPath(); ctx.arc(gx, py, 6.5, 0, 6.29); ctx.fill(); }
    ctx.lineCap = 'butt';
  }
}

function drawAim(ctx, world, ui) {
  const b = world.ball;
  const ax = sx(ui.aimX), ay = sy(ui.aimY);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,209,102,.55)'; ctx.lineWidth = 2.4; ctx.setLineDash([8, 9]);
  ctx.beginPath(); ctx.moveTo(sx(b.x), sy(b.y)); ctx.lineTo(ax, ay); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(ax, ay, 15 + Math.sin(ui.time * 7) * 2.5, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ax - 24, ay); ctx.lineTo(ax - 8, ay); ctx.moveTo(ax + 8, ay); ctx.lineTo(ax + 24, ay);
  ctx.moveTo(ax, ay - 24); ctx.lineTo(ax, ay - 8); ctx.moveTo(ax, ay + 8); ctx.lineTo(ax, ay + 24);
  ctx.stroke();
  if (world.charge > 0.02) {
    const bx = sx(b.owner.x) - 34, by = sy(b.owner.y) + 34;
    ctx.fillStyle = 'rgba(0,0,0,.55)'; rr(ctx, bx, by, 68, 10, 5); ctx.fill();
    ctx.fillStyle = world.charge > 0.85 ? '#ff3b30' : world.charge > 0.55 ? '#ffb703' : '#7bf1a8';
    rr(ctx, bx + 1.5, by + 1.5, 65 * world.charge, 7, 4); ctx.fill();
  }
  ctx.restore();
}

function drawPlayer(ctx, p, world, ui) {
  const team = TEAMS[p.team];
  const x = sx(p.x), y = sy(p.y);
  const speed = Math.hypot(p.vx, p.vy);
  const run = Math.min(1, speed / 240);
  const bob = Math.abs(Math.sin(p.runPhase)) * 3.2 * run;
  const lean = clampNum(p.vx * 0.012, -4, 4);
  const diveOff = p.dive > 0 ? p.diveDir * p.dive * 30 : 0;
  // shadow
  ctx.fillStyle = 'rgba(0,30,10,.4)';
  ctx.beginPath(); ctx.ellipse(x + 3, y + 21, 17, 6.5, 0, 0, 6.29); ctx.fill();
  // controlled marker
  if (p === world.controlled && ui.screen === 'play') {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(x, y + 20, 24 + Math.sin(ui.time * 6) * 2, 9.5, 0, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(x - 8, y - 56 - Math.sin(ui.time * 6) * 3); ctx.lineTo(x + 8, y - 56 - Math.sin(ui.time * 6) * 3);
    ctx.lineTo(x, y - 44 - Math.sin(ui.time * 6) * 3); ctx.closePath(); ctx.fill();
  }
  if (world.ball.receiver === p) {
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2.4; ctx.setLineDash([5, 6]);
    ctx.beginPath(); ctx.ellipse(x, y + 20, 21, 8.5, 0, 0, 6.29); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.save();
  const hop = world.phase === 'goal' && p.team === world.ball.lastTouch ? Math.abs(Math.sin(ui.time * 9 + p.idx)) * 13 : 0;
  ctx.translate(x + lean, y - bob - hop + diveOff * 0.35);
  ctx.scale(1.13, 1.13);
  if (p.dive > 0) ctx.rotate(p.diveDir * p.dive * 0.85);
  const legSwing = Math.sin(p.runPhase) * 11 * run;
  const skin = team.skin[p.idx], hair = team.hair[p.idx];
  // legs (shorts colour socks)
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    const lx = s * 6.5, fx = lx + legSwing * s, fy = 20 - Math.abs(Math.cos(p.runPhase)) * 4 * run;
    ctx.strokeStyle = skin; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(lx, 6); ctx.lineTo((lx + fx) / 2, 13); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.strokeStyle = team.secondary; ctx.lineWidth = 7.6;
    ctx.beginPath(); ctx.moveTo((lx + fx) / 2, 13.5); ctx.lineTo(fx, fy - 1); ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.ellipse(fx + 3, fy + 1.5, 6.5, 3.4, 0, 0, 6.29); ctx.fill();
  }
  // shorts
  ctx.fillStyle = p.role === 'GK' ? '#16161f' : team.secondary;
  rr(ctx, -12.5, -3, 25, 13, 4); ctx.fill();
  // torso jersey with sash/stripe
  const jersey = p.role === 'GK' ? (p.team === 0 ? '#ffe14d' : '#ff4d8d') : team.primary;
  ctx.fillStyle = jersey;
  rr(ctx, -14, -30, 28, 29, 8); ctx.fill();
  ctx.save(); rr(ctx, -14, -30, 28, 29, 8); ctx.clip();
  ctx.fillStyle = p.team === 0 ? 'rgba(122,31,18,.85)' : 'rgba(11,42,74,.85)';
  ctx.beginPath(); ctx.moveTo(-14, -8); ctx.lineTo(14, -30); ctx.lineTo(14, -18); ctx.lineTo(-14, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = team.trim; ctx.fillRect(-14, -6, 28, 3.4);
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.4; rr(ctx, -14, -30, 28, 29, 8); ctx.stroke();
  // arms
  const armSwing = Math.cos(p.runPhase) * 8 * run;
  for (const s of [-1, 1]) {
    const reach = p.dive > 0 ? 26 : 0;
    ctx.strokeStyle = jersey; ctx.lineWidth = 7.5;
    ctx.beginPath(); ctx.moveTo(s * 13, -26); ctx.lineTo(s * (18 + reach * 0.4), -13 + armSwing * s - reach * 0.5); ctx.stroke();
    ctx.strokeStyle = skin; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(s * (18 + reach * 0.4), -13 + armSwing * s - reach * 0.5);
    ctx.lineTo(s * (20 + reach), -3 + armSwing * s - reach); ctx.stroke();
    if (p.role === 'GK') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s * (20 + reach), -3 + armSwing * s - reach, 5.4, 0, 6.29); ctx.fill(); }
  }
  // head
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -41, 10.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.arc(0, -44.5, 10.5, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  rr(ctx, -10.5, -52, 21, 7, 3.5); ctx.fill();
  // face toward movement (simple eyes offset)
  const ex = clampNum(Math.cos(p.face) * 3.4, -3.4, 3.4);
  ctx.fillStyle = '#1c1c1c';
  ctx.beginPath(); ctx.arc(ex - 3.6, -40, 1.5, 0, 6.29); ctx.arc(ex + 3.6, -40, 1.5, 0, 6.29); ctx.fill();
  // shirt number
  text(ctx, String(p.shirt), 0, -16, 13, '#ffffff');
  ctx.restore();
  ctx.lineCap = 'butt';
  // name tag for carrier / controlled
  if (world.ball.owner === p || p === world.controlled) {
    text(ctx, p.name.toUpperCase(), x, y - 66, 13, 'rgba(255,255,255,.92)');
  }
}
const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function drawBall(ctx, world, ui) {
  const b = world.ball;
  const x = sx(b.x), gy = sy(b.y), y = gy - b.z * 0.72;
  const r = 11 + b.z * 0.035;
  // trail
  if (ui.trail.length > 1) {
    ctx.save();
    for (let i = 0; i < ui.trail.length; i++) {
      const tp = ui.trail[i];
      ctx.globalAlpha = i / ui.trail.length * 0.3;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(tp.x, tp.y, r * (0.4 + 0.6 * i / ui.trail.length), 0, 6.29); ctx.fill();
    }
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(0,30,10,.42)';
  ctx.beginPath(); ctx.ellipse(x + 2 + b.z * 0.12, gy + 9, r * (1 - Math.min(0.45, b.z / 260)), r * 0.34, 0, 0, 6.29); ctx.fill();
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.2, x, y, r);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.75, '#eef2f5'); grad.addColorStop(1, '#b9c4cc');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,40,.5)'; ctx.lineWidth = 1.3; ctx.stroke();
  // pentagon patches rotating with spin
  ctx.fillStyle = '#18222e';
  for (let i = 0; i < 5; i++) {
    const a = b.spin + i * Math.PI * 2 / 5;
    const px = x + Math.cos(a) * r * 0.62, py = y + Math.sin(a) * r * 0.62;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const aa = a + k * Math.PI * 2 / 5;
      const vx = px + Math.cos(aa) * r * 0.3, vy = py + Math.sin(aa) * r * 0.3;
      k ? ctx.lineTo(vx, vy) : ctx.moveTo(vx, vy);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, 6.29); ctx.fill();
}

function drawParticles(ctx, ui) {
  for (const pt of ui.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
    ctx.fillStyle = pt.color;
    if (pt.confetti) { ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot); ctx.fillRect(-4, -2.4, 8, 4.8); ctx.restore(); }
    else { ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.29); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, world, ui) {
  // broadcast scorebug, top-left
  const bx = 26, by = 114;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgba(8,12,28,.88)'; rr(ctx, bx, by, 372, 58, 12); ctx.fill();
  ctx.restore();
  ctx.fillStyle = TEAMS[0].primary; rr(ctx, bx, by, 12, 58, 6); ctx.fill();
  text(ctx, 'EMB', bx + 52, by + 20, 21, '#ffd166');
  text(ctx, 'TID', bx + 52, by + 42, 21, '#b8fff4');
  text(ctx, String(world.score[0]), bx + 104, by + 20, 26, '#fff');
  text(ctx, String(world.score[1]), bx + 104, by + 42, 26, '#fff');
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(bx + 132, by + 8); ctx.lineTo(bx + 132, by + 50); ctx.stroke();
  text(ctx, world.golden ? 'GOLDEN GOAL' : 'LANTERN FINAL', bx + 252, by + 18, 15, world.golden ? '#ffb703' : 'rgba(255,255,255,.75)');
  text(ctx, world.clockText(), bx + 252, by + 42, 27, '#fff');
  // stamina of controlled player
  if (world.controlled && ui.screen === 'play') {
    const st = world.controlled.stamina;
    ctx.fillStyle = 'rgba(8,12,28,.8)'; rr(ctx, bx, by + 66, 190, 20, 8); ctx.fill();
    text(ctx, 'SPRINT', bx + 38, by + 76, 12, 'rgba(255,255,255,.8)');
    ctx.fillStyle = st > 0.3 ? '#7bf1a8' : '#ff5964';
    rr(ctx, bx + 74, by + 70.5, 106 * st, 11, 5); ctx.fill();
  }
  // commentary ticker, bottom centre
  if (ui.screen === 'play') {
    ctx.fillStyle = 'rgba(8,12,28,.82)';
    const tw = Math.min(1060, 60 + world.commentary.length * 10.5);
    rr(ctx, W / 2 - tw / 2, H - 46, tw, 34, 17); ctx.fill();
    ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.arc(W / 2 - tw / 2 + 24, H - 29, 6, 0, 6.29); ctx.fill();
    text(ctx, world.commentary, W / 2 + 14, H - 28, 19, '#f4f6ff', 'center', 600);
  }
  // radar, bottom-right
  if (ui.screen === 'play') {
    const rx = W - 252, ry = H - 158, rw = 226, rh = 112;
    ctx.fillStyle = 'rgba(8,20,14,.78)'; rr(ctx, rx, ry, rw, rh, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.6;
    ctx.strokeRect(rx + 8, ry + 8, rw - 16, rh - 16);
    ctx.beginPath(); ctx.moveTo(rx + rw / 2, ry + 8); ctx.lineTo(rx + rw / 2, ry + rh - 8); ctx.stroke();
    for (const p of world.players) {
      ctx.fillStyle = TEAMS[p.team].primary;
      ctx.beginPath(); ctx.arc(rx + 8 + p.x / PW * (rw - 16), ry + 8 + p.y / PH * (rh - 16), p === world.controlled ? 5 : 3.8, 0, 6.29); ctx.fill();
      if (p === world.controlled) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke(); }
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(rx + 8 + world.ball.x / PW * (rw - 16), ry + 8 + world.ball.y / PH * (rh - 16), 3.4, 0, 6.29); ctx.fill();
  }
  // controls hint, bottom-left
  if (ui.screen === 'play' && ui.time < 14) {
    ctx.fillStyle = 'rgba(8,12,28,.78)'; rr(ctx, 26, H - 118, 430, 104, 12); ctx.fill();
    const lines = ['WASD / Arrows — move      Shift — sprint', 'Mouse — aim      Click hold/release — shoot', 'Space / Right-click — pass    E — tackle    F — burst', 'Q — switch player    P — pause    M — mute'];
    lines.forEach((s, i) => text(ctx, s, 44, H - 96 + i * 24, 16.5, 'rgba(244,246,255,.92)', 'left', 600));
  }
}

function drawBanner(ctx, world, ui) {
  const big = world.banner === 'GOAL!' || world.banner === 'FULL TIME' || world.banner === 'GOLDEN GOAL';
  const scale = big ? 1 + Math.max(0, 0.25 - Math.abs(world.phaseT - 3.1)) : 1;
  ctx.save();
  ctx.translate(W / 2, 300); ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(6,8,24,.72)';
  rr(ctx, -380, -74, 760, 148, 22); ctx.fill();
  ctx.strokeStyle = world.banner === 'GOAL!' ? '#ffb703' : 'rgba(255,209,102,.75)'; ctx.lineWidth = 3.4;
  rr(ctx, -380, -74, 760, 148, 22); ctx.stroke();
  text(ctx, world.banner, 0, -24, big ? 84 : 62, world.banner === 'GOAL!' ? '#ffd166' : '#ffffff');
  text(ctx, world.bannerSub, 0, 40, 29, 'rgba(244,246,255,.94)', 'center', 650);
  ctx.restore();
}

export function menuButtons(ui) {
  return [
    { id: 'kickoff', x: W / 2 - 190, y: 618, w: 380, h: 72, label: 'KICK OFF' },
    { id: 'diff', x: W / 2 - 390, y: 516, w: 360, h: 62, label: `Difficulty: ${['Rookie', 'Pro', 'Legend'][ui.diff]}` },
    { id: 'len', x: W / 2 + 30, y: 516, w: 360, h: 62, label: `Match: ${[2, 3, 5][ui.lenIdx]} minutes` },
  ];
}
function drawMenu(ctx, world, ui) {
  ctx.fillStyle = 'rgba(4,6,20,.58)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'EMBER DERBY', W / 2, 196, 118, '#ffd166');
  text(ctx, '—  THE LANTERN FINAL  —', W / 2, 266, 34, '#b8fff4', 'center', 700);
  text(ctx, 'Ember Foxes  vs  Tide Rovers  ·  7-a-side under the lanterns', W / 2, 318, 27, '#f4f6ff', 'center', 600);
  const cards = [
    ['MOVE', 'WASD / Arrows + Shift sprint'],
    ['AIM & SHOOT', 'Mouse aims, hold & release click'],
    ['PASS · TACKLE', 'Space / right-click · E to win it'],
    ['WIN', 'Most goals at 90:00 — level? Golden goal'],
  ];
  cards.forEach(([h, s], i) => {
    const x = W / 2 - 620 + i * 318;
    ctx.fillStyle = 'rgba(10,16,38,.88)'; rr(ctx, x, 372, 296, 104, 16); ctx.fill();
    ctx.strokeStyle = i % 2 ? '#12b5a5' : '#ff7a1a'; ctx.lineWidth = 2.6; rr(ctx, x, 372, 296, 104, 16); ctx.stroke();
    text(ctx, h, x + 148, 404, 23, i % 2 ? '#b8fff4' : '#ffd166');
    // wrap by hand: two lines max
    const words = s.split(' '); let line = '', ly = 438;
    for (const w of words) {
      if ((line + ' ' + w).length > 26) { text(ctx, line, x + 148, ly, 19, '#eef2ff', 'center', 550); line = w; ly += 25; }
      else line = line ? line + ' ' + w : w;
    }
    text(ctx, line, x + 148, ly, 19, '#eef2ff', 'center', 550);
  });
  for (const b of menuButtons(ui)) {
    const hot = ui.hover === b.id;
    ctx.fillStyle = b.id === 'kickoff' ? (hot ? '#ff8c2e' : '#ff7a1a') : (hot ? 'rgba(30,44,86,.96)' : 'rgba(14,22,48,.94)');
    rr(ctx, b.x, b.y, b.w, b.h, 16); ctx.fill();
    ctx.strokeStyle = b.id === 'kickoff' ? '#ffd166' : 'rgba(184,255,244,.6)'; ctx.lineWidth = 3;
    rr(ctx, b.x, b.y, b.w, b.h, 16); ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.id === 'kickoff' ? 36 : 25, b.id === 'kickoff' ? '#2a1000' : '#f4f6ff');
  }
  text(ctx, 'Q switch player · P pause · M mute · Enter kick off', W / 2, 742, 21, 'rgba(244,246,255,.85)', 'center', 600);
}
function drawPause(ctx, ui) {
  ctx.fillStyle = 'rgba(4,6,20,.62)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, 380, 84, '#ffd166');
  text(ctx, 'P or Esc to resume · R restart match · M mute', W / 2, 462, 27, '#f4f6ff', 'center', 600);
}
export function overButtons() {
  return [
    { id: 'rematch', x: W / 2 - 390, y: 640, w: 360, h: 68, label: 'REMATCH' },
    { id: 'menu', x: W / 2 + 30, y: 640, w: 360, h: 68, label: 'MAIN MENU' },
  ];
}
function drawOver(ctx, world, ui) {
  ctx.fillStyle = 'rgba(4,6,20,.6)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'FULL TIME', W / 2, 196, 92, '#ffd166');
  text(ctx, `EMBER FOXES  ${world.score[0]} – ${world.score[1]}  TIDE ROVERS`, W / 2, 282, 46, '#ffffff');
  text(ctx, world.bannerSub, W / 2, 342, 30, '#b8fff4', 'center', 650);
  const poss = world.stats.poss[0] + world.stats.poss[1] || 1;
  const rows = [
    ['Shots', world.stats.shots[0], world.stats.shots[1]],
    ['Passes', world.stats.passes[0], world.stats.passes[1]],
    ['Possession', `${Math.round(world.stats.poss[0] / poss * 100)}%`, `${Math.round(world.stats.poss[1] / poss * 100)}%`],
    ['Saves', world.stats.saves[0], world.stats.saves[1]],
    ['Fouls', world.stats.fouls[0], world.stats.fouls[1]],
  ];
  ctx.fillStyle = 'rgba(10,16,38,.9)'; rr(ctx, W / 2 - 330, 392, 660, 216, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,.7)'; ctx.lineWidth = 2.6; rr(ctx, W / 2 - 330, 392, 660, 216, 18); ctx.stroke();
  rows.forEach(([label, a, b], i) => {
    const y = 428 + i * 40;
    text(ctx, String(a), W / 2 - 210, y, 26, '#ffd166');
    text(ctx, label, W / 2, y, 23, 'rgba(244,246,255,.9)', 'center', 600);
    text(ctx, String(b), W / 2 + 210, y, 26, '#b8fff4');
  });
  for (const b of overButtons()) {
    const hot = ui.hover === b.id;
    ctx.fillStyle = b.id === 'rematch' ? (hot ? '#ff8c2e' : '#ff7a1a') : (hot ? 'rgba(30,44,86,.96)' : 'rgba(14,22,48,.94)');
    rr(ctx, b.x, b.y, b.w, b.h, 16); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; rr(ctx, b.x, b.y, b.w, b.h, 16); ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 30, b.id === 'rematch' ? '#2a1000' : '#f4f6ff');
  }
}
