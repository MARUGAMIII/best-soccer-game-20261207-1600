// Match simulation: 7v7, ball physics, team AI, goalkeepers, restarts, golden goal.
// Coordinates are pitch units: x 0..1300 (left goal to right goal), y 0..640.
import { DIFFS, GOAL_HALF } from './config.js';
import { makeRng } from './random.js';

export const PW = 1300, PH = 640, CY = PH / 2;
export const EV = { KICK: 1, GOAL: 2, POST: 4, WHISTLE: 8, TACKLE: 16, SAVE: 32, FULLTIME: 64, RESTART: 128 };

const FORMATION = [ // [x fraction from own goal, y fraction, role, shirt]
  [0.035, 0.50, 'GK', 1], [0.20, 0.24, 'DF', 4], [0.20, 0.76, 'DF', 5],
  [0.42, 0.34, 'MF', 8], [0.42, 0.66, 'MF', 10], [0.66, 0.30, 'FW', 9], [0.66, 0.70, 'FW', 11],
];
const NAMES = [
  ['Kaito', 'Bram', 'Osei', 'Luca', 'Nico', 'Santi', 'Rey'],
  ['Milo', 'Tomas', 'Iker', 'Finn', 'Yara', 'Dario', 'Noel'],
];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class World {
  constructor(seed = 1) {
    this.rng = makeRng(seed);
    this.diff = 1; this.matchMinutes = 3;
    this.resetMatch();
  }
  resetMatch() {
    this.score = [0, 0];
    this.clock = 0; // game-minutes, 0..90 (+golden goal to 105)
    this.phase = 'kickoff'; // kickoff | play | goal | restart | fulltime
    this.phaseT = 0;
    this.golden = false;
    this.stats = { shots: [0, 0], passes: [0, 0], poss: [0, 0], saves: [0, 0], fouls: [0, 0] };
    this.banner = ''; this.bannerSub = '';
    this.commentary = 'The lanterns are lit. Ember Foxes in orange, Tide Rovers in teal.';
    this.lastScorer = '';
    this.players = [];
    for (let team = 0; team < 2; team++) {
      FORMATION.forEach(([fx, fy, role, shirt], i) => {
        this.players.push({
          team, idx: i, role, shirt, name: NAMES[team][i],
          x: 0, y: 0, vx: 0, vy: 0, face: team === 0 ? 0 : Math.PI,
          homeFx: fx, homeFy: fy, speed: role === 'GK' ? 250 : 268 + (i % 3) * 14,
          runPhase: this.rng.range(0, 6.28), stamina: 1, cool: 0, dive: 0, diveDir: 0,
          decideT: this.rng.range(0, 0.3), tx: 0, ty: 0,
        });
      });
    }
    this.ball = { x: PW / 2, y: CY, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: 0, spin: 0, receiver: null, shotBy: -1 };
    this.controlled = null;
    this.charge = 0; this.charging = false;
    this.restart = null;
    this.kickoff(0);
  }
  home(p) {
    const fx = p.team === 0 ? p.homeFx : 1 - p.homeFx;
    return { x: fx * PW, y: p.homeFy * PH };
  }
  attackDir(team) { return team === 0 ? 1 : -1; }
  goalX(team) { return team === 0 ? PW : 0; } // goal this team attacks
  kickoff(team) {
    for (const p of this.players) {
      const h = this.home(p);
      // pull everyone into their own half for kickoff
      p.x = p.team === 0 ? Math.min(h.x, PW / 2 - 30) : Math.max(h.x, PW / 2 + 30);
      p.y = h.y; p.vx = p.vy = 0; p.dive = 0;
      p.face = p.team === 0 ? 0 : Math.PI;
    }
    const taker = this.players.find((p) => p.team === team && p.role === 'FW');
    taker.x = PW / 2 - this.attackDir(team) * 16; taker.y = CY;
    this.ball.x = PW / 2; this.ball.y = CY; this.ball.vx = this.ball.vy = 0;
    this.ball.z = 0; this.ball.vz = 0; this.ball.owner = taker; this.ball.lastTouch = team;
    this.ball.receiver = null; this.ball.shotBy = -1;
    this.phase = 'kickoff'; this.phaseT = 1.15;
    this.banner = this.clock === 0 ? 'KICK OFF' : 'KICK OFF';
    this.bannerSub = team === 0 ? 'Ember Foxes to restart' : 'Tide Rovers to restart';
    this.pickControlled();
  }
  pickControlled() {
    const b = this.ball;
    if (b.owner && b.owner.team === 0 && b.owner.role !== 'GK') { this.controlled = b.owner; return; }
    let best = null, bd = 1e9;
    for (const p of this.players) {
      if (p.team !== 0 || p.role === 'GK') continue;
      const d = dist(p, b);
      if (d < bd) { bd = d; best = p; }
    }
    this.controlled = best;
  }
  switchPlayer() {
    const sorted = this.players.filter((p) => p.team === 0 && p.role !== 'GK')
      .sort((a, b) => dist(a, this.ball) - dist(b, this.ball));
    const i = sorted.indexOf(this.controlled);
    this.controlled = sorted[(i + 1) % Math.min(3, sorted.length)];
  }
  // ---- actions -----------------------------------------------------------
  pass(p, aimX, aimY, through = false) {
    const b = this.ball;
    if (b.owner !== p) return 0;
    let best = null, bs = -1e9;
    const aimA = Math.atan2(aimY - p.y, aimX - p.x);
    for (const m of this.players) {
      if (m.team !== p.team || m === p || m.role === 'GK') continue;
      const d = dist(p, m);
      if (d < 40) continue;
      const a = Math.atan2(m.y - p.y, m.x - p.x);
      let da = Math.abs(a - aimA); if (da > Math.PI) da = 2 * Math.PI - da;
      const score = -da * 420 - d * 0.25 + (m.x - p.x) * this.attackDir(p.team) * 0.35;
      if (score > bs) { bs = score; best = m; }
    }
    if (!best) return 0;
    const lead = through ? 0.55 : 0.22;
    const tx = clamp(best.x + best.vx * lead + this.attackDir(p.team) * (through ? 90 : 0), 20, PW - 20);
    const ty = clamp(best.y + best.vy * lead, 20, PH - 20);
    const d = Math.hypot(tx - b.x, ty - b.y);
    const sp = clamp(d * 2.1, 330, 760);
    b.vx = (tx - b.x) / d * sp; b.vy = (ty - b.y) / d * sp;
    b.owner = null; b.receiver = best; b.lastTouch = p.team; b.shotBy = -1; b.z = 0; b.vz = through ? 90 : 0;
    this.stats.passes[p.team]++;
    this.commentary = `${p.name} ${through ? 'slides it through' : 'finds'} ${best.name}.`;
    return EV.KICK;
  }
  shoot(p, aimX, aimY, power) {
    const b = this.ball;
    if (b.owner !== p) return 0;
    const gx = this.goalX(p.team);
    // aim blends the player's cursor with a sensible target inside the posts
    const ty = clamp(aimY, CY - GOAL_HALF + 14, CY + GOAL_HALF - 14);
    const tx = gx + this.attackDir(p.team) * 30;
    const useCursor = Math.abs(aimX - gx) < 420;
    const dx = (useCursor ? tx : aimX) - b.x, dy = (useCursor ? ty : aimY) - b.y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = 620 + power * 780;
    const err = (1 - p.stamina) * 0.03 + (power > 0.85 ? (power - 0.85) * 0.35 : 0);
    const ang = Math.atan2(dy, dx) + this.rng.range(-err, err);
    b.vx = Math.cos(ang) * sp; b.vy = Math.sin(ang) * sp;
    b.vz = power * 300; b.z = 2;
    b.owner = null; b.receiver = null; b.lastTouch = p.team; b.shotBy = p.team;
    this.stats.shots[p.team]++;
    this.commentary = `${p.name} lets fly${power > 0.75 ? ' — full power' : ''}!`;
    return EV.KICK;
  }
  skillBurst(p) {
    // F: knock the ball ahead and burst past a marker (short cooldown, costs stamina).
    const b = this.ball;
    if (b.owner !== p || p.cool > 0 || p.stamina < 0.18) return 0;
    p.cool = 1.1; p.stamina = Math.max(0, p.stamina - 0.18);
    p.vx += Math.cos(p.face) * 330; p.vy += Math.sin(p.face) * 330;
    this.commentary = `${p.name} knocks it past and goes!`;
    return EV.TACKLE;
  }
  tackle(p) {
    if (p.cool > 0) return 0;
    p.cool = 0.85;
    const b = this.ball;
    const lunge = 300;
    p.vx += Math.cos(p.face) * lunge; p.vy += Math.sin(p.face) * lunge;
    if (b.owner && b.owner.team !== p.team && dist(p, b.owner) < 52) {
      const behind = Math.cos(Math.atan2(b.owner.y - p.y, b.owner.x - p.x) - b.owner.face) < -0.55;
      if (behind && this.rng.next() < 0.45) {
        this.stats.fouls[p.team]++;
        this.commentary = `Foul by ${p.name}! The referee points to the spot of the offence.`;
        this.startRestart('freekick', b.owner.team, b.x, b.y);
        return EV.WHISTLE;
      }
      b.owner.cool = 0.5;
      b.owner = p; b.lastTouch = p.team; b.receiver = null;
      this.commentary = `${p.name} wins it cleanly!`;
      if (p.team === 0) this.controlled = p;
      return EV.TACKLE;
    }
    return 0;
  }
  startRestart(kind, team, x, y) {
    const b = this.ball;
    b.vx = b.vy = 0; b.z = 0; b.vz = 0; b.shotBy = -1; b.receiver = null;
    let taker;
    if (kind === 'goalkick') {
      taker = this.players.find((p) => p.team === team && p.role === 'GK');
      b.x = team === 0 ? 95 : PW - 95; b.y = CY + (y > CY ? 70 : -70);
      this.banner = 'GOAL KICK';
    } else if (kind === 'corner') {
      taker = this.players.filter((p) => p.team === team && p.role !== 'GK')
        .sort((a, c) => dist(a, { x, y }) - dist(c, { x, y }))[0];
      b.x = x < PW / 2 ? 14 : PW - 14; b.y = y < CY ? 14 : PH - 14;
      this.banner = 'CORNER';
      // crowd the box
      for (const p of this.players) {
        if (p.role === 'GK') continue;
        const inBox = team === 0 ? p.x > PW - 330 : p.x < 330;
        if (!inBox && this.rng.next() < 0.8) {
          p.x = team === 0 ? PW - this.rng.range(90, 300) : this.rng.range(90, 300);
          p.y = CY + this.rng.range(-170, 170);
        }
      }
    } else if (kind === 'throwin') {
      taker = this.players.filter((p) => p.team === team && p.role !== 'GK')
        .sort((a, c) => dist(a, { x, y }) - dist(c, { x, y }))[0];
      b.x = clamp(x, 30, PW - 30); b.y = y < CY ? 10 : PH - 10;
      this.banner = 'THROW-IN';
    } else { // freekick
      taker = this.players.filter((p) => p.team === team && p.role !== 'GK')
        .sort((a, c) => dist(a, { x, y }) - dist(c, { x, y }))[0];
      b.x = clamp(x, 40, PW - 40); b.y = clamp(y, 40, PH - 40);
      this.banner = 'FREE KICK';
    }
    taker.x = b.x - this.attackDir(team) * 20; taker.y = b.y;
    taker.face = Math.atan2(CY - b.y, PW / 2 - b.x);
    b.owner = taker; b.lastTouch = team;
    this.bannerSub = team === 0 ? 'Ember Foxes ball' : 'Tide Rovers ball';
    this.phase = 'restart'; this.phaseT = team === 0 ? 2.6 : 1.5;
    this.restart = { kind, team };
    this.pickControlled();
  }
  goal(team) {
    this.score[team]++;
    this.phase = 'goal'; this.phaseT = 3.4;
    const scorer = this.ball.shotBy === team ? this.lastShooterName : null;
    this.lastScorer = scorer || (team === 0 ? 'Ember Foxes' : 'Tide Rovers');
    this.banner = 'GOAL!';
    this.bannerSub = `${team === 0 ? 'Ember Foxes' : 'Tide Rovers'}  ${this.score[0]} – ${this.score[1]}`;
    this.commentary = `GOAL! ${this.lastScorer} scores for ${team === 0 ? 'the Ember Foxes' : 'the Tide Rovers'}! The lanterns sway!`;
    return EV.GOAL;
  }
  // ---- AI ----------------------------------------------------------------
  aiTarget(p, dt) {
    const b = this.ball, diff = DIFFS[this.diff];
    const dir = this.attackDir(p.team);
    const ownGoalX = p.team === 0 ? 0 : PW;
    if (p.role === 'GK') {
      const gx = ownGoalX + dir * 34;
      const t = clamp((b.x - ownGoalX) / (PW * 0.55), 0, 1);
      const gy = CY + clamp((b.y - CY) * (1 - t * 0.55), -GOAL_HALF + 16, GOAL_HALF - 16);
      return { x: gx + dir * (1 - t) * 46, y: gy, speed: p.speed * 1.15 };
    }
    const myBall = b.owner && b.owner.team === p.team;
    const theirBall = b.owner && b.owner.team !== p.team;
    if (b.owner === p) return null; // handled as dribbler
    if (b.receiver === p) return { x: b.x + b.vx * 0.18, y: b.y + b.vy * 0.18, speed: p.speed * 1.05 };
    if (!b.owner && b.shotBy < 0) {
      // loose ball: nearest two of each team chase
      const mates = this.players.filter((q) => q.team === p.team && q.role !== 'GK')
        .sort((a, c) => dist(a, b) - dist(c, b));
      if (mates.indexOf(p) < 2 && !(p.team === 0 && p === this.controlled)) {
        return { x: b.x + b.vx * 0.22, y: b.y + b.vy * 0.22, speed: p.speed };
      }
    }
    const h = this.home(p);
    const shiftX = (b.x - PW / 2) * 0.34, shiftY = (b.y - CY) * 0.22;
    let tx = h.x + shiftX, ty = h.y + shiftY;
    if (myBall) { tx += dir * (p.role === 'FW' ? 150 : 80); ty += (p.homeFy - 0.5) * 90; }
    if (theirBall) {
      tx -= dir * 40;
      // nearest pressers hunt the carrier
      const mates = this.players.filter((q) => q.team === p.team && q.role !== 'GK')
        .sort((a, c) => dist(a, b.owner) - dist(c, b.owner));
      const rank = mates.indexOf(p);
      const pressers = p.team === 1 ? diff.press : 2;
      if (rank < pressers && !(p.team === 0 && p === this.controlled)) {
        return { x: b.owner.x + b.owner.vx * 0.15, y: b.owner.y + b.owner.vy * 0.15, speed: p.speed * (p.team === 1 ? diff.aiSpeed + 0.04 : 0.98) };
      }
    }
    return { x: clamp(tx, 30, PW - 30), y: clamp(ty, 26, PH - 26), speed: p.speed * 0.92 };
  }
  aiDribble(p, dt) {
    // returns event bits; steers p via p.tx/p.ty + speed
    const b = this.ball, diff = DIFFS[this.diff];
    const dir = this.attackDir(p.team);
    const gx = this.goalX(p.team);
    p.decideT -= dt;
    const distGoal = Math.hypot(gx - p.x, CY - p.y);
    let nearestOpp = null, nd = 1e9;
    for (const q of this.players) if (q.team !== p.team && q.role !== 'GK') {
      const d = dist(p, q); if (d < nd) { nd = d; nearestOpp = q; }
    }
    if (p.role === 'GK') {
      if (p.decideT <= 0) {
        p.decideT = 0.6;
        const aim = { x: p.x + dir * 420, y: CY + this.rng.range(-190, 190) };
        return this.pass(p, aim.x, aim.y);
      }
      p.tx = p.x; p.ty = p.y; return 0;
    }
    if (p.decideT <= 0) {
      p.decideT = this.rng.range(0.28, 0.6) / diff.react;
      if (distGoal < 300 && Math.abs(p.y - CY) < 215 && this.rng.next() < 0.52 * diff.shot) {
        this.lastShooterName = p.name;
        return this.shoot(p, gx, CY + this.rng.range(-GOAL_HALF + 24, GOAL_HALF - 24), clamp(1.15 - distGoal / 420, 0.35, 0.92));
      }
      if (nd < 120 && this.rng.next() < 0.75) {
        return this.pass(p, p.x + dir * 300, p.y + this.rng.range(-220, 220), this.rng.next() < 0.3);
      }
      if (this.rng.next() < 0.16) return this.pass(p, p.x + dir * 260, p.y + this.rng.range(-260, 260));
    }
    // run at goal, veering away from the nearest defender and the touchline
    let ty = CY + (p.y - CY) * 0.55;
    if (nearestOpp && nd < 150) ty += (p.y < nearestOpp.y ? -1 : 1) * 130;
    p.tx = p.x + dir * 320; p.ty = clamp(ty, 50, PH - 50);
    p.aiSpeed = p.speed * diff.aiSpeed * (nd > 200 ? 1.08 : 0.96);
    return 0;
  }
  moveToward(p, tx, ty, speed, dt) {
    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 6) { p.vx *= 0.8; p.vy *= 0.8; return; }
    const want = Math.min(speed, d * 4);
    const ax = dx / d * want, ay = dy / d * want;
    const blend = 1 - Math.exp(-dt * 7);
    p.vx += (ax - p.vx) * blend; p.vy += (ay - p.vy) * blend;
  }
  // ---- step ---------------------------------------------------------------
  step(dt, input) {
    let ev = 0;
    const b = this.ball;
    this.phaseT -= dt;
    if (this.phase === 'kickoff' || this.phase === 'restart') {
      if (this.phaseT <= 0) {
        this.phase = 'play'; this.banner = '';
        if (this.restart && this.restart.team === 1) { /* AI plays it in below */ }
        this.restart = null;
        ev |= EV.WHISTLE;
      } else if (this.phase === 'restart' && this.restart && this.restart.team === 0 && input.pass) {
        this.phase = 'play'; this.banner = ''; this.restart = null;
        ev |= this.pass(b.owner, input.aimX, input.aimY, input.through);
      } else if (this.phase === 'restart' && this.restart && this.restart.team === 0 && input.shootReleased) {
        this.phase = 'play'; this.banner = ''; this.restart = null;
        this.lastShooterName = b.owner.name;
        ev |= this.shoot(b.owner, input.aimX, input.aimY, Math.max(0.45, input.power));
      }
      this.integrate(dt, input, true);
      return ev;
    }
    if (this.phase === 'goal') {
      this.integrate(dt, input, true);
      if (this.phaseT <= 0) {
        if (this.golden || this.clock >= 90) return this.fulltime();
        this.kickoff(this.ball.lastTouch === 0 ? 1 : 0);
      }
      return ev;
    }
    if (this.phase === 'fulltime') { this.integrate(dt, input, true); return ev; }

    // play
    this.clock += dt * (90 / (this.matchMinutes * 60));
    if (b.owner) this.stats.poss[b.owner.team] += dt;
    if (this.clock >= 90 && !this.golden) {
      if (this.score[0] !== this.score[1]) return this.fulltime();
      this.golden = true;
      this.banner = 'GOLDEN GOAL'; this.bannerSub = 'Next goal wins the Lantern Final';
      this.commentary = 'Level at ninety! Golden goal — next score takes the trophy.';
      ev |= EV.WHISTLE;
    }
    if (this.clock >= 105) return this.fulltime();

    // player input
    const c = this.controlled;
    if (input.switchPressed) this.switchPlayer();
    if (c) {
      const sprint = input.sprint && c.stamina > 0.05;
      const sp = c.speed * (sprint ? 1.34 : 1) * (b.owner === c ? 0.94 : 1);
      if (input.mx || input.my) {
        const m = Math.hypot(input.mx, input.my);
        this.moveToward(c, c.x + input.mx / m * 200, c.y + input.my / m * 200, sp, dt);
        c.face = Math.atan2(input.my, input.mx);
        c.stamina = clamp(c.stamina - (sprint ? dt * 0.24 : -dt * 0.05), 0, 1);
      } else {
        c.vx *= Math.exp(-dt * 6); c.vy *= Math.exp(-dt * 6);
        c.stamina = clamp(c.stamina + dt * 0.09, 0, 1);
        if (b.owner === c) c.face = Math.atan2(input.aimY - c.y, input.aimX - c.x);
      }
      if (b.owner === c) {
        if (input.burst) ev |= this.skillBurst(c);
        else if (input.pass) ev |= this.pass(c, input.aimX, input.aimY, input.through);
        else if (input.shootReleased) { this.lastShooterName = c.name; ev |= this.shoot(c, input.aimX, input.aimY, Math.max(0.22, input.power)); }
      } else if (input.tackle) ev |= this.tackle(c);
    }
    this.charge = input.charging ? input.power : 0;

    // AI
    for (const p of this.players) {
      p.cool = Math.max(0, p.cool - dt);
      if (p === c && p.team === 0) continue;
      if (b.owner === p) {
        if (p.team === 1 || p.role === 'GK') {
          ev |= this.aiDribble(p, dt);
          if (b.owner === p) this.moveToward(p, p.tx, p.ty, p.aiSpeed || p.speed * 0.9, dt);
        } else {
          // human team's other carrier (after a loose-ball pickup): hand control over
          this.controlled = p;
        }
      } else {
        const t = this.aiTarget(p, dt);
        if (t) this.moveToward(p, t.x, t.y, t.speed * (p.team === 1 ? DIFFS[this.diff].aiSpeed : 1), dt);
        // AI tackle when close to carrier (opponents sharper; your mates help too)
        if (b.owner && b.owner.team !== p.team && dist(p, b.owner) < 46 && p.cool <= 0
            && this.rng.next() < dt * (p.team === 1 ? 2.1 * DIFFS[this.diff].react : 0.9)) {
          p.face = Math.atan2(b.owner.y - p.y, b.owner.x - p.x);
          ev |= this.tackle(p);
        }
        // AI carrier-less GK distribution handled in aiDribble
      }
    }
    ev |= this.integrate(dt, input, false);
    // auto-switch when ball changes hands / goes loose far away
    if (!b.owner || b.owner.team === 1) {
      if (!c || dist(c, b) > 340) this.pickControlled();
    } else if (b.owner.team === 0 && b.owner.role !== 'GK') this.controlled = b.owner;
    return ev;
  }
  fulltime() {
    this.phase = 'fulltime'; this.phaseT = 0;
    this.banner = 'FULL TIME';
    this.bannerSub = this.score[0] === this.score[1] ? 'Honours even under the lanterns'
      : `${this.score[0] > this.score[1] ? 'Ember Foxes' : 'Tide Rovers'} lift the Lantern Cup`;
    this.commentary = this.bannerSub + '.';
    return EV.FULLTIME | EV.WHISTLE;
  }
  integrate(dt, input, frozen) {
    let ev = 0;
    const b = this.ball;
    for (const p of this.players) {
      if (frozen && this.phase !== 'goal') { p.vx *= 0.9; p.vy *= 0.9; }
      p.x = clamp(p.x + p.vx * dt, -30, PW + 30);
      p.y = clamp(p.y + p.vy * dt, -24, PH + 24);
      const sp = Math.hypot(p.vx, p.vy);
      p.runPhase += dt * sp * 0.055;
      if (sp > 30 && !(p.team === 0 && p === this.controlled && b.owner === p)) p.face = Math.atan2(p.vy, p.vx);
      p.dive = Math.max(0, p.dive - dt * 2.2);
      if (p !== this.controlled) p.stamina = clamp(p.stamina + dt * 0.04, 0, 1);
    }
    // soft separation
    for (let i = 0; i < this.players.length; i++) for (let j = i + 1; j < this.players.length; j++) {
      const a = this.players[i], c = this.players[j];
      const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 30) {
        const push = (30 - d) / d * 0.32;
        a.x -= dx * push; a.y -= dy * push; c.x += dx * push; c.y += dy * push;
      }
    }
    if (b.owner) {
      const o = b.owner;
      const ahead = 24 + Math.hypot(o.vx, o.vy) * 0.045;
      const tx = o.x + Math.cos(o.face) * ahead, ty = o.y + Math.sin(o.face) * ahead;
      const k = 1 - Math.exp(-dt * 16);
      b.x += (tx - b.x) * k; b.y += (ty - b.y) * k;
      b.vx = o.vx; b.vy = o.vy; b.z = Math.max(0, b.z - dt * 160);
      b.spin += Math.hypot(o.vx, o.vy) * dt * 0.05;
      return ev;
    }
    // loose ball
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.z > 0 || b.vz > 0) { b.z += b.vz * dt; b.vz -= 620 * dt; if (b.z < 0) { b.z = 0; b.vz = Math.abs(b.vz) > 120 ? -b.vz * 0.42 : 0; } }
    const fr = Math.exp(-dt * (b.z > 2 ? 0.12 : 0.85));
    b.vx *= fr; b.vy *= fr;
    b.spin += Math.hypot(b.vx, b.vy) * dt * 0.06;
    const speed = Math.hypot(b.vx, b.vy);

    // posts
    for (const gx of [0, PW]) for (const gy of [CY - GOAL_HALF, CY + GOAL_HALF]) {
      const dx = b.x - gx, dy = b.y - gy, d = Math.hypot(dx, dy);
      if (d < 13 && d > 0.01 && b.z < 46) {
        const nx = dx / d, ny = dy / d;
        const dot = b.vx * nx + b.vy * ny;
        if (dot < 0) { b.vx -= 1.72 * dot * nx; b.vy -= 1.72 * dot * ny; b.shotBy = -1; this.commentary = 'Off the post! So close!'; ev |= EV.POST; }
        b.x = gx + nx * 13; b.y = gy + ny * 13;
      }
    }
    // goal?
    if (this.phase === 'play' && Math.abs(b.y - CY) < GOAL_HALF && b.z < 52) {
      if (b.x > PW + 16) { b.vx *= 0.25; return ev | this.goal(0); }
      if (b.x < -16) { b.vx *= 0.25; return ev | this.goal(1); }
    }
    // goalkeeper saves / catches
    if (this.phase === 'play') for (const p of this.players) {
      if (p.role !== 'GK') continue;
      const d = dist(p, b);
      const reach = b.shotBy >= 0 && b.shotBy !== p.team ? 50 : 34;
      if (d < reach && b.z < 58) {
        if (b.shotBy >= 0 && b.shotBy !== p.team) {
          p.dive = 1; p.diveDir = b.y < p.y ? -1 : 1;
          this.stats.saves[p.team]++;
          if (speed < 640 && this.rng.next() < 0.55) {
            b.owner = p; b.lastTouch = p.team; b.shotBy = -1; p.decideT = 0.9;
            this.commentary = `${p.name} holds it! Safe hands.`;
          } else {
            const away = p.team === 0 ? 1 : -1;
            b.vx = away * this.rng.range(240, 420);
            b.vy = (b.y < CY ? -1 : 1) * this.rng.range(220, 430);
            b.lastTouch = p.team; b.shotBy = -1;
            this.commentary = `What a save by ${p.name}!`;
          }
          ev |= EV.SAVE;
        } else if (speed < 420) {
          b.owner = p; b.lastTouch = p.team; b.receiver = null; p.decideT = 0.8;
        }
        if (b.owner) return ev;
      }
    }
    // outfield pickup / interception
    if (this.phase === 'play' && b.z < 30) for (const p of this.players) {
      if (p.role === 'GK' || p.cool > 0.45) continue;
      const d = dist(p, b);
      const isReceiver = b.receiver === p;
      if (d < (isReceiver ? 34 : 26) && (speed < (isReceiver ? 780 : 520) || isReceiver)) {
        if (b.shotBy >= 0 && b.shotBy !== p.team && speed > 700) {
          // block: deflect
          b.vx = -b.vx * 0.3 + this.rng.range(-90, 90); b.vy = -b.vy * 0.3 + this.rng.range(-160, 160);
          b.lastTouch = p.team; b.shotBy = -1;
          this.commentary = `Blocked by ${p.name}!`;
          ev |= EV.TACKLE;
          break;
        }
        b.owner = p; b.lastTouch = p.team; b.receiver = null; b.shotBy = -1;
        p.face = Math.atan2(b.vy, b.vx);
        if (p.team === 0) this.controlled = p;
        break;
      }
    }
    if (b.owner) return ev;
    // boundaries
    if (this.phase === 'play') {
      if (b.y < -8 || b.y > PH + 8) {
        const team = b.lastTouch === 0 ? 1 : 0;
        this.commentary = 'Out of play. Throw-in.';
        this.startRestart('throwin', team, b.x, b.y);
        return ev | EV.RESTART | EV.WHISTLE;
      }
      if (b.x < -14 || b.x > PW + 14) {
        const rightEnd = b.x > PW;
        const attackingTeam = rightEnd ? 0 : 1;
        if (b.lastTouch === attackingTeam) {
          this.commentary = 'Behind for a goal kick.';
          this.startRestart('goalkick', 1 - attackingTeam, b.x, b.y);
        } else {
          this.commentary = 'Deflected behind — corner!';
          this.startRestart('corner', attackingTeam, b.x, b.y);
        }
        return ev | EV.RESTART | EV.WHISTLE;
      }
    } else {
      b.x = clamp(b.x, -40, PW + 40); b.y = clamp(b.y, -30, PH + 30);
    }
    return ev;
  }
  clockText() {
    const total = Math.floor(this.clock * 60);
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }
}
