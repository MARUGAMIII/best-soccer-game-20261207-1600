// Ember Derby entry: input, fixed-step loop, particles, sound hooks, screenshot scenes (?shot=).
import { H, LENGTHS, PITCH, STEP, W } from './config.js';
import { CY, EV, PH, PW, World } from './world.js';
import { drawScene, menuButtons, overButtons, sx, sy } from './render.js';
import { Sound } from './audio.js';
import { makeRng } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) || 1;
const world = new World(seed);
const sound = new Sound();
const fxRng = makeRng(seed * 31 + 7);

const ui = {
  screen: 'menu', time: 0, diff: 1, lenIdx: 1, hover: null,
  aimX: PW * 0.8, aimY: CY, particles: [], trail: [],
  excitement: 0, netRipple: 0, netSide: 0, shake: 0,
};
const keys = new Set();
const mouse = { x: W * 0.75, y: H / 2, down: false, downAt: 0 };
let pending = { pass: false, through: false, tackle: false, burst: false, shootReleased: false, power: 0, switchPressed: false };

function fit() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = '100vw'; canvas.style.height = '100vh';
  ctx.setTransform(dpr * canvas.clientWidth / W || dpr, 0, 0, dpr * canvas.clientHeight / H || dpr, 0, 0);
}
window.addEventListener('resize', fit);

function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('mousemove', (e) => {
  const g = toGame(e); mouse.x = g.x; mouse.y = g.y;
  ui.aimX = g.x - PITCH.x; ui.aimY = g.y - PITCH.y;
  ui.hover = null;
  const buttons = ui.screen === 'menu' ? menuButtons(ui) : ui.screen === 'over' ? overButtons() : [];
  for (const b of buttons) if (g.x >= b.x && g.x <= b.x + b.w && g.y >= b.y && g.y <= b.y + b.h) ui.hover = b.id;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  sound.unlock();
  const g = toGame(e);
  if (ui.screen === 'menu' || ui.screen === 'over') {
    const buttons = ui.screen === 'menu' ? menuButtons(ui) : overButtons();
    for (const b of buttons) {
      if (g.x >= b.x && g.x <= b.x + b.w && g.y >= b.y && g.y <= b.y + b.h) { activate(b.id); return; }
    }
    return;
  }
  if (ui.screen !== 'play') return;
  if (e.button === 2) { pending.pass = true; pending.through = e.shiftKey; }
  else if (e.button === 0) { mouse.down = true; mouse.downAt = performance.now(); }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0 && mouse.down) {
    mouse.down = false;
    if (ui.screen === 'play') {
      pending.shootReleased = true;
      pending.power = Math.min(1, (performance.now() - mouse.downAt) / 750);
    }
  }
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  sound.unlock();
  if (k === 'm') { sound.muted = !sound.muted; sound.setCrowd(sound.muted ? 0 : 0.06); }
  if (ui.screen === 'menu') {
    if (k === 'enter' || k === ' ') activate('kickoff');
    if (k === '1' || k === '2' || k === '3') ui.diff = Number(k) - 1;
    return;
  }
  if (ui.screen === 'over') {
    if (k === 'enter' || k === 'r') activate('rematch');
    if (k === 'escape') activate('menu');
    return;
  }
  if (k === 'p' || k === 'escape') ui.screen = ui.screen === 'pause' ? 'play' : 'pause';
  if (ui.screen === 'pause' && k === 'r') activate('rematch');
  if (ui.screen !== 'play') return;
  if (k === ' ') { pending.pass = true; pending.through = keys.has('shift'); }
  if (k === 'e' || k === 'l') pending.tackle = true;
  if (k === 'f') pending.burst = true;
  if (k === 'q' || k === 'tab') { e.preventDefault(); pending.switchPressed = true; }
  if (k === 'j') { pending.pass = true; pending.through = false; }
  if (k === 'k') { pending.shootReleased = true; pending.power = 0.72; }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function activate(id) {
  sound.unlock(); sound.ui();
  if (id === 'diff') { ui.diff = (ui.diff + 1) % 3; return; }
  if (id === 'len') { ui.lenIdx = (ui.lenIdx + 1) % LENGTHS.length; return; }
  if (id === 'menu') { ui.screen = 'menu'; world.resetMatch(); return; }
  if (id === 'kickoff' || id === 'rematch') {
    world.diff = ui.diff;
    world.matchMinutes = LENGTHS[ui.lenIdx];
    world.resetMatch();
    ui.screen = 'play'; ui.time = 0; ui.particles = []; ui.trail = [];
    sound.whistle(1); sound.setCrowd(0.07);
    status.textContent = 'Kick off. Ember Foxes against Tide Rovers.';
  }
}

function readInput() {
  let mx = 0, my = 0;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;
  if (keys.has('w') || keys.has('arrowup')) my -= 1;
  if (keys.has('s') || keys.has('arrowdown')) my += 1;
  const charging = mouse.down && world.ball.owner && world.ball.owner.team === 0;
  const input = {
    mx, my, aimX: ui.aimX, aimY: ui.aimY,
    sprint: keys.has('shift'),
    pass: pending.pass, through: pending.through, tackle: pending.tackle, burst: pending.burst,
    shootReleased: pending.shootReleased, switchPressed: pending.switchPressed,
    charging, power: charging ? Math.min(1, (performance.now() - mouse.downAt) / 750) : pending.power,
  };
  pending = { pass: false, through: false, tackle: false, burst: false, shootReleased: false, power: 0, switchPressed: false };
  return input;
}

function burst(x, y, colors, n, confetti = false) {
  for (let i = 0; i < n; i++) {
    ui.particles.push({
      x, y, vx: fxRng.range(-260, 260), vy: fxRng.range(-340, -40),
      life: fxRng.range(0.7, 1.8), r: fxRng.range(2, 5),
      color: fxRng.pick(colors), confetti, rot: fxRng.range(0, 6.28), vr: fxRng.range(-9, 9),
    });
  }
}
function handleEvents(ev) {
  const b = world.ball;
  if (ev & EV.KICK) { sound.thump(0.8); burst(sx(b.x), sy(b.y), ['#cfe8c9', '#8fce7a'], 7); }
  if (ev & EV.TACKLE) { sound.tackle(); burst(sx(b.x), sy(b.y), ['#d8c9a3', '#9db98a'], 12); }
  if (ev & EV.POST) { sound.post(); ui.shake = Math.max(ui.shake, 5); }
  if (ev & EV.SAVE) { sound.thump(1); ui.excitement = 1; burst(sx(b.x), sy(b.y), ['#ffffff', '#b8fff4'], 10); }
  if (ev & EV.WHISTLE) sound.whistle(world.phase === 'fulltime' ? 3 : 1);
  if (ev & EV.GOAL) {
    sound.goal(); ui.excitement = 1.6; ui.shake = 9;
    ui.netRipple = 1; ui.netSide = b.x > PW / 2 ? 1 : 0;
    burst(sx(b.x), sy(b.y), ['#ffd166', '#ff7a1a', '#12b5a5', '#ffffff', '#ff4d8d'], 130, true);
    status.textContent = world.commentary;
  }
  if (ev & EV.FULLTIME) {
    ui.screen = 'over';
    burst(W / 2, 240, ['#ffd166', '#ff7a1a', '#12b5a5', '#ffffff'], 160, true);
    status.textContent = `Full time. Ember Foxes ${world.score[0]}, Tide Rovers ${world.score[1]}.`;
  }
}

let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  ui.time += dt;
  ui.excitement = Math.max(0, ui.excitement - dt * 0.5);
  ui.netRipple = Math.max(0, ui.netRipple - dt * 0.8);
  ui.shake = Math.max(0, ui.shake - dt * 26);
  if (ui.screen === 'play') {
    acc += dt;
    const input = readInput();
    let first = true;
    while (acc >= STEP) {
      const ev = world.step(STEP, first ? input : { ...input, pass: false, tackle: false, burst: false, shootReleased: false, switchPressed: false });
      handleEvents(ev);
      first = false;
      acc -= STEP;
      if (ui.screen !== 'play') { acc = 0; break; }
    }
    // ball trail
    const b = world.ball;
    if (!b.owner && Math.hypot(b.vx, b.vy) > 380) {
      ui.trail.push({ x: sx(b.x), y: sy(b.y) - b.z * 0.72 });
      if (ui.trail.length > 14) ui.trail.shift();
    } else if (ui.trail.length) ui.trail.shift();
  }
  for (const pt of ui.particles) {
    pt.life -= dt * 0.75; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vy += 520 * dt; pt.vx *= Math.exp(-dt * 1.1); pt.rot += pt.vr * dt;
  }
  ui.particles = ui.particles.filter((pt) => pt.life > 0 && pt.y < H + 30);
  ctx.save();
  if (ui.shake > 0.2) ctx.translate(fxRng.range(-ui.shake, ui.shake), fxRng.range(-ui.shake, ui.shake));
  drawScene(ctx, world, ui);
  ctx.restore();
}

// ---- screenshot scenes: real simulation staged deterministically ----------
function stageShot(name) {
  world.diff = 1; world.matchMinutes = 3; world.resetMatch();
  const idle = { mx: 0, my: 0, aimX: PW * 0.85, aimY: CY - 40, sprint: false, pass: false, through: false, tackle: false, shootReleased: false, switchPressed: false, charging: false, power: 0, burst: false };
  const run = (seconds, inputFn) => {
    for (let i = 0; i < seconds / STEP; i++) {
      const ev = world.step(STEP, inputFn ? inputFn(i * STEP) : idle);
      if (ev & EV.GOAL) { ui.netRipple = 1; ui.netSide = world.ball.x > PW / 2 ? 1 : 0; }
    }
  };
  if (name === 'menu') {
    run(1.3); // kickoff settles, players in formation behind the menu
    world.phase = 'play'; world.banner = ''; world.clock = 0;
    ui.screen = 'menu';
  } else if (name === 'play') {
    // 63rd minute, 1-1: Ember winger driving at the Tide box, shot charging
    world.score = [1, 1]; world.clock = 63.4;
    run(1.3);
    world.phase = 'play'; world.banner = '';
    const winger = world.players.find((p) => p.team === 0 && p.shirt === 11);
    winger.x = PW - 330; winger.y = CY + 128; winger.face = -0.32;
    world.ball.owner = winger; world.ball.x = winger.x + 26; world.ball.y = winger.y - 8;
    world.controlled = winger; world.charge = 0.62;
    ui.aimX = PW + 10; ui.aimY = CY - 58;
    const spots = [[0, 4, PW - 470, CY - 60], [0, 8, PW - 520, CY + 170], [0, 9, PW - 250, CY - 96],
      [1, 4, PW - 215, CY + 60], [1, 5, PW - 180, CY - 130], [1, 8, PW - 420, CY - 190], [1, 10, PW - 455, CY + 215]];
    for (const [team, shirt, x, y] of spots) {
      const p = world.players.find((q) => q.team === team && q.shirt === shirt);
      p.x = x; p.y = y; p.vx = team === 0 ? 150 : -90; p.vy = 30;
    }
    ui.screen = 'play'; ui.time = 20;
    world.commentary = 'Rey drives at the Tide defence — the Lantern Final is alive!';
  } else if (name === 'goal') {
    world.score = [1, 1]; world.clock = 78.2;
    run(1.3);
    world.phase = 'play'; world.banner = '';
    const striker = world.players.find((p) => p.team === 0 && p.shirt === 9);
    striker.x = PW - 215; striker.y = CY + 52; striker.face = -0.18;
    world.ball.owner = striker; world.ball.x = striker.x + 25; world.ball.y = striker.y - 4;
    world.controlled = striker; world.lastShooterName = 'Santi';
    const keeper = world.players.find((p) => p.team === 1 && p.role === 'GK');
    keeper.x = PW - 30; keeper.y = CY - 58; // caught at the near post; far corner is open
    for (const p of world.players) {
      if (p.team === 1 && p.role !== 'GK' && p.x > PW - 330 && Math.abs(p.y - CY) < 150) p.y = CY + (p.y < CY ? -230 : 230);
    }
    world.shoot(striker, PW, CY + 64, 0.95);
    run(0.5);
    ui.screen = 'play'; ui.time = 22; ui.excitement = 1.6;
    burst(sx(world.ball.x), sy(world.ball.y), ['#ffd166', '#ff7a1a', '#12b5a5', '#ffffff', '#ff4d8d'], 130, true);
    for (const pt of ui.particles) { pt.x += pt.vx * 0.35; pt.y += pt.vy * 0.35 + 60; }
  } else if (name === 'end') {
    world.score = [2, 1]; world.clock = 90;
    world.stats = { shots: [11, 8], passes: [64, 57], poss: [96, 84], saves: [4, 5], fouls: [3, 4] };
    run(1.3);
    world.fulltime();
    ui.screen = 'over'; ui.time = 24;
    burst(W / 2, 220, ['#ffd166', '#ff7a1a', '#12b5a5', '#ffffff'], 150, true);
    for (const pt of ui.particles) { pt.x += pt.vx * 0.4; pt.y += pt.vy * 0.4 + 80; }
  }
}

fit();
const shot = params.get('shot');
if (shot) {
  stageShot(shot);
  drawScene(ctx, world, ui);
  document.title = `Ember Derby shot ${shot}`;
} else {
  requestAnimationFrame(frame);
}
