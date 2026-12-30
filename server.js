const express = require('express');
const http = require('http');
const os = require('os');
const path = require('path');
const { Server } = require('socket.io');

let QRCode = null;
try {
  QRCode = require('qrcode');
} catch (_) {
  QRCode = null;
}

const app = express();
const srv = http.createServer(app);
const io = new Server(srv, {
  cors: { origin: '*' },
  pingInterval: 10000,
  pingTimeout: 20000,
});

app.use(express.static(path.join(__dirname, 'public')));

// ─── Constants & Helpers ──────────────────────────────────────────────────────
const W = 960;
const H = 540;
const TICK_RATE = 30;
const MATCH_SECONDS = 90;
const TOUR_SECONDS = 75;
const MAX_ONLINE = 6;
const MIN_FFA_COMBATANTS = 4;

const GUNS = {
  laser: { cd: 9, dmg: 10, sp: 12.5, n: 1, spread: 0, life: 56, ammo: 0 },
  spread: { cd: 19, dmg: 8, sp: 10.6, n: 5, spread: 0.14, life: 42, ammo: 10 },
  rocket: { cd: 30, dmg: 34, sp: 8.6, n: 1, spread: 0, life: 95, ammo: 7, splash: 58 },
  rail: { cd: 27, dmg: 32, sp: 0, n: 1, spread: 0, life: 0, ammo: 6, hitscan: true },
};

const BOT_NAMES = [
  'Nova', 'Orion', 'Vex', 'Lyra', 'Kael', 'Echo', 'Atlas', 'Zed',
  'Valkyrie', 'Pulse', 'Drift', 'Aegis', 'Helios', 'Nyx', 'Cipher', 'Vega',
  'Kestrel', 'Titan', 'Rift', 'Sable',
];

const ARENAS = [
  {
    id: 'nebula',
    name: 'Nebula Drift',
    theme: 'nebula',
    obstacles: [
      { x: 480, y: 270, r: 34 },
      { x: 245, y: 155, r: 22 },
      { x: 715, y: 385, r: 22 },
      { x: 715, y: 155, r: 19 },
      { x: 245, y: 385, r: 19 },
    ],
  },
  {
    id: 'belt',
    name: 'Asteroid Belt',
    theme: 'belt',
    obstacles: [
      { x: 320, y: 270, r: 28 },
      { x: 640, y: 270, r: 28 },
      { x: 480, y: 125, r: 24 },
      { x: 480, y: 415, r: 24 },
      { x: 185, y: 130, r: 18 },
      { x: 775, y: 410, r: 18 },
    ],
  },
  {
    id: 'reactor',
    name: 'Reactor Ring',
    theme: 'reactor',
    obstacles: [
      { x: 480, y: 270, r: 46 },
      { x: 225, y: 270, r: 20 },
      { x: 735, y: 270, r: 20 },
      { x: 480, y: 95, r: 16 },
      { x: 480, y: 445, r: 16 },
    ],
  },
];

const PICKUP_TYPES = ['spread', 'rocket', 'rail', 'heal', 'shield', 'speed'];
const HULL_TYPES = ['interceptor', 'striker', 'vanguard'];

const rnd = (n = 1) => Math.random() * n;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const clean = (s) =>
  String(s || 'P1')
    .replace(/[^\w]/g, '')
    .trim()
    .slice(0, 2)
    .toUpperCase() || 'P1';
const cleanHull = (h) => (HULL_TYPES.includes(h) ? h : 'interceptor');
const cleanColor = (c) => (Number.isInteger(+c) ? clamp(+c, 0, 7) : 0);
const cleanCode = (c) =>
  String(c || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);

let botSeq = 1;
let shotSeq = 1;
let itemSeq = 1;

function makeBots(n, usedNames = new Set()) {
  const pool = BOT_NAMES.filter((x) => !usedNames.has(x));
  const out = [];
  for (let i = 0; i < n; i++) {
    const pick = pool.length
      ? pool.splice(Math.floor(rnd(pool.length)), 1)[0]
      : 'Bot ' + (i + 1);
    out.push({
      id: `bot_${botSeq++}`,
      name: pick,
      bot: true,
      hull: HULL_TYPES[Math.floor(rnd(HULL_TYPES.length))],
      color: i % 8,
    });
  }
  return out;
}

function getLanAddresses(port) {
  const nets = os.networkInterfaces();
  const urls = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push({ name, ip: net.address, url: `http://${net.address}:${port}` });
      }
    }
  }
  // Prefer common private LAN ranges (192.168.*, 10.*, 172.16-31.*)
  urls.sort((a, b) => {
    const score = (ip) =>
      ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2;
    return score(a.ip) - score(b.ip);
  });
  return urls;
}

function pickArena(arenaId) {
  if (arenaId && arenaId !== 'random') {
    const found = ARENAS.find((a) => a.id === arenaId);
    if (found) return found;
  }
  return ARENAS[Math.floor(rnd(ARENAS.length))];
}

function buildObstacles(arena) {
  return arena.obstacles.map((o, idx) => ({
    id: idx,
    x: o.x,
    y: o.y,
    r: o.r,
    seed: (idx + 1) * 137 + arena.id.length * 41,
  }));
}

function segmentCircleHit(x1, y1, x2, y2, cx, cy, r) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return dist(x1, y1, cx, cy) <= r ? 0 : null;
  const t = clamp(((cx - x1) * dx + (cy - y1) * dy) / lenSq, 0, 1);
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  const d = dist(px, py, cx, cy);
  if (d > r) return null;
  // Return exact entry fraction slightly back
  const inside = Math.sqrt(Math.max(0, r * r - d * d)) / Math.sqrt(lenSq);
  return Math.max(0, t - inside);
}

// ─── Match Simulation ─────────────────────────────────────────────────────────
class Match {
  constructor(players, seconds, arenaId = 'random', isDuel = false) {
    this.arena = pickArena(arenaId);
    this.obstacles = buildObstacles(this.arena);
    this.isDuel = isDuel;
    this.ships = [];
    for (let i = 0; i < players.length; i++) {
      this.ships.push(this.createShip(players[i], i, players.length));
    }
    this.shots = [];
    this.items = [];
    this.events = [];
    this.time = seconds * TICK_RATE;
    this.maxTime = this.time;
    this.winner = null;
    this.tick = 0;
    this.countdown = isDuel ? 45 : 0; // 1.5s ready-go for duels
    this.endTick = 0;

    // Seed 2 initial pickups so arena feels immediately alive
    this.spawnItem();
    this.spawnItem();
  }

  findSafeSpawn(minEnemyDist = 180) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = 68 + rnd(W - 136);
      const y = 68 + rnd(H - 136);
      if (this.obstacles.some((o) => dist(x, y, o.x, o.y) < o.r + 36)) continue;
      if (
        this.ships &&
        this.ships.some(
          (s) => s.hp > 0 && dist(x, y, s.x, s.y) < (attempt < 25 ? minEnemyDist : 95)
        )
      ) {
        continue;
      }
      return { x, y };
    }
    return { x: W / 2 + (rnd(200) - 100), y: 80 + rnd(H - 160) };
  }

  createShip(p, i, total) {
    const usedColors = new Set((this.ships || []).map((s) => s.color));
    let color = Number.isInteger(p.color) ? clamp(p.color, 0, 7) : i % 8;
    if (usedColors.has(color)) {
      for (let c = 0; c < 8; c++) {
        if (!usedColors.has(c)) {
          color = c;
          break;
        }
      }
    }

    let x, y, a;
    if (total === 2) {
      x = i === 0 ? 110 : W - 110;
      y = H / 2;
      a = i === 0 ? 0 : Math.PI;
    } else {
      const spot = [
        [105, 105],
        [W - 105, H - 105],
        [W - 105, 105],
        [105, H - 105],
        [W / 2, 72],
        [W / 2, H - 72],
      ][i % 6];
      x = spot[0];
      y = spot[1];
      if (this.obstacles.some((o) => dist(x, y, o.x, o.y) < o.r + 32)) {
        const s = this.findSafeSpawn(130);
        x = s.x;
        y = s.y;
      }
      a = Math.atan2(H / 2 - y, W / 2 - x);
    }

    return {
      id: p.id,
      name: p.name,
      bot: !!p.bot,
      hull: cleanHull(p.hull),
      color,
      x,
      y,
      vx: 0,
      vy: 0,
      a,
      hp: 100,
      maxHp: 100,
      shield: 0,
      shieldHp: 0,
      fast: 0,
      invuln: 55,
      dash: 0,
      dashCd: 0,
      gun: 'laser',
      ammo: 0,
      cd: 0,
      kills: 0,
      deaths: 0,
      streak: 0,
      damage: 0,
      dead: 0,
      lastHitBy: null,
      in: { x: 0, y: 0, f: false, d: false, aim: null },
    };
  }

  addHumanLate(p) {
    // Drop a new real player into an ongoing online match without resetting it!
    if (this.ships.some((s) => s.id === p.id)) return;
    // If there are more than 4 combatants and a bot is present, swap one bot out smoothly
    if (this.ships.length >= MIN_FFA_COMBATANTS) {
      const botIdx = this.ships.findIndex((s) => s.bot);
      if (botIdx >= 0 && this.ships.length >= MAX_ONLINE) {
        this.ships.splice(botIdx, 1);
      } else if (botIdx >= 0 && this.ships.length > MIN_FFA_COMBATANTS) {
        this.ships.splice(botIdx, 1);
      }
    }
    const s = this.createShip(p, this.ships.length, Math.max(4, this.ships.length + 1));
    const safe = this.findSafeSpawn(170);
    s.x = safe.x;
    s.y = safe.y;
    s.a = Math.atan2(H / 2 - s.y, W / 2 - s.x);
    this.ships.push(s);
    this.events.push({ t: 'spawn', x: s.x, y: s.y, c: s.color, name: s.name });
  }

  spawnItem() {
    if (this.items.length >= 6) return;
    for (let attempt = 0; attempt < 25; attempt++) {
      const x = 60 + rnd(W - 120);
      const y = 60 + rnd(H - 120);
      if (this.obstacles.some((o) => dist(x, y, o.x, o.y) < o.r + 30)) continue;
      if (this.items.some((it) => dist(x, y, it.x, it.y) < 70)) continue;
      const t = PICKUP_TYPES[Math.floor(rnd(PICKUP_TYPES.length))];
      this.items.push({
        id: itemSeq++,
        t,
        x,
        y,
        vx: (rnd(1) - 0.5) * 0.55,
        vy: (rnd(1) - 0.5) * 0.55,
        age: 0,
      });
      return;
    }
  }

  resolveObstaclePush(entity, radius) {
    for (const o of this.obstacles) {
      const dx = entity.x - o.x;
      const dy = entity.y - o.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const minD = o.r + radius;
      if (d < minD) {
        const nx = dx / d;
        const ny = dy / d;
        entity.x = o.x + nx * minD;
        entity.y = o.y + ny * minD;
        if (entity.vx !== undefined) {
          const vn = entity.vx * nx + entity.vy * ny;
          if (vn < 0) {
            entity.vx -= vn * nx * 1.15;
            entity.vy -= vn * ny * 1.15;
          }
        }
      }
    }
  }

  applyDamage(victim, amount, attackerId, hitX, hitY, sourceGun) {
    if (victim.hp <= 0 || victim.invuln > 0 || amount <= 0) return;
    if (victim.shield > 0 && victim.shieldHp > 0) {
      const absorbed = Math.min(victim.shieldHp, amount);
      victim.shieldHp -= absorbed;
      amount -= absorbed;
      this.events.push({ t: 'shieldHit', x: hitX, y: hitY, id: victim.id });
      if (victim.shieldHp <= 0) {
        victim.shield = 0;
        this.events.push({ t: 'shieldBreak', x: victim.x, y: victim.y, id: victim.id });
      }
      if (amount <= 0) return;
    }

    const dmg = Math.round(amount);
    victim.hp = Math.max(0, victim.hp - dmg);
    victim.lastHitBy = attackerId;

    const attacker = this.ships.find((s) => s.id === attackerId);
    if (attacker && attacker.id !== victim.id) {
      attacker.damage += dmg;
    }

    this.events.push({
      t: 'hit',
      x: hitX,
      y: hitY,
      dmg,
      id: victim.id,
      by: attackerId,
      g: sourceGun,
    });

    if (victim.hp <= 0) {
      victim.dead = 95;
      victim.deaths++;
      victim.streak = 0;
      victim.vx *= 0.25;
      victim.vy *= 0.25;
      if (attacker && attacker.id !== victim.id) {
        attacker.kills++;
        attacker.streak++;
        this.events.push({
          t: 'kill',
          x: victim.x,
          y: victim.y,
          c: victim.color,
          victim: victim.name,
          victimId: victim.id,
          killer: attacker.name,
          killerId: attacker.id,
          streak: attacker.streak,
          g: sourceGun,
        });
      } else {
        this.events.push({
          t: 'kill',
          x: victim.x,
          y: victim.y,
          c: victim.color,
          victim: victim.name,
          victimId: victim.id,
          killer: null,
          streak: 0,
          g: sourceGun,
        });
      }
    }
  }

  fireRail(s, g) {
    const range = 1100;
    const x1 = s.x + Math.cos(s.a) * 18;
    const y1 = s.y + Math.sin(s.a) * 18;
    let endT = 1;
    let ex = x1 + Math.cos(s.a) * range;
    let ey = y1 + Math.sin(s.a) * range;

    // Intersect with obstacles
    for (const o of this.obstacles) {
      const hitT = segmentCircleHit(x1, y1, ex, ey, o.x, o.y, o.r);
      if (hitT !== null && hitT < endT) {
        endT = hitT;
      }
    }

    // Also clamp to arena walls
    const dx = Math.cos(s.a) * range;
    const dy = Math.sin(s.a) * range;
    if (dx > 0) endT = Math.min(endT, (W - x1) / dx);
    if (dx < 0) endT = Math.min(endT, (0 - x1) / dx);
    if (dy > 0) endT = Math.min(endT, (H - y1) / dy);
    if (dy < 0) endT = Math.min(endT, (0 - y1) / dy);
    endT = clamp(endT, 0, 1);

    ex = x1 + dx * endT;
    ey = y1 + dy * endT;

    // Piercing hit check along beam
    for (const target of this.ships) {
      if (target.id === s.id || target.hp <= 0) continue;
      const ht = segmentCircleHit(x1, y1, ex, ey, target.x, target.y, 19);
      if (ht !== null) {
        const hx = x1 + (ex - x1) * ht;
        const hy = y1 + (ey - y1) * ht;
        this.applyDamage(target, g.dmg, s.id, hx, hy, 'rail');
      }
    }

    this.events.push({
      t: 'rail',
      x1,
      y1,
      x2: ex,
      y2: ey,
      by: s.id,
      c: s.color,
    });
  }

  explodeRocket(q) {
    const splash = GUNS.rocket.splash;
    this.events.push({ t: 'boom', x: q.x, y: q.y, r: splash, g: 'rocket' });
    for (const s of this.ships) {
      if (s.hp <= 0) continue;
      const d = dist(q.x, q.y, s.x, s.y);
      if (d <= splash) {
        // Don't heavily self-damage if barely clipping own tail
        const falloff = clamp(1 - d / (splash + 12), 0.3, 1);
        const dmg = q.o === s.id ? q.d * falloff * 0.35 : q.d * falloff;
        if (q.o !== s.id || d < 24) {
          this.applyDamage(s, dmg, q.o, s.x, s.y, 'rocket');
          const nx = (s.x - q.x) / (d || 1);
          const ny = (s.y - q.y) / (d || 1);
          s.vx += nx * 5.2 * falloff;
          s.vy += ny * 5.2 * falloff;
        }
      }
    }
  }

  step(respawn) {
    this.events = [];
    if (this.winner) return;

    if (this.countdown > 0) {
      this.countdown--;
      return;
    }

    this.tick++;
    this.time = Math.max(0, this.time - 1);

    // Spawn pickups periodically
    if (this.tick % 110 === 18) this.spawnItem();

    // Move pickups & bounce off walls/obstacles
    for (const it of this.items) {
      it.age++;
      it.x += it.vx;
      it.y += it.vy;
      if (it.x < 34 || it.x > W - 34) {
        it.vx *= -1;
        it.x = clamp(it.x, 34, W - 34);
      }
      if (it.y < 34 || it.y > H - 34) {
        it.vy *= -1;
        it.y = clamp(it.y, 34, H - 34);
      }
      for (const o of this.obstacles) {
        const d = dist(it.x, it.y, o.x, o.y);
        if (d < o.r + 22) {
          const nx = (it.x - o.x) / (d || 1);
          const ny = (it.y - o.y) / (d || 1);
          it.x = o.x + nx * (o.r + 22);
          it.y = o.y + ny * (o.r + 22);
          it.vx = nx * 0.45;
          it.vy = ny * 0.45;
        }
      }
    }

    // Update ships
    for (const s of this.ships) {
      if (s.hp <= 0) {
        if (respawn && --s.dead <= 0) {
          const safe = this.findSafeSpawn(185);
          s.hp = 100;
          s.gun = 'laser';
          s.ammo = 0;
          s.shield = 0;
          s.shieldHp = 0;
          s.fast = 0;
          s.invuln = 60;
          s.vx = 0;
          s.vy = 0;
          s.x = safe.x;
          s.y = safe.y;
          this.events.push({ t: 'spawn', x: s.x, y: s.y, c: s.color, name: s.name });
        }
        continue;
      }

      if (s.bot) this.think(s);

      if (s.cd > 0) s.cd--;
      if (s.shield > 0) {
        s.shield--;
        if (s.shield <= 0) s.shieldHp = 0;
      }
      if (s.fast > 0) s.fast--;
      if (s.invuln > 0) s.invuln--;
      if (s.dash > 0) s.dash--;
      if (s.dashCd > 0) s.dashCd--;

      const ix = clamp(+s.in.x || 0, -1, 1);
      const iy = clamp(+s.in.y || 0, -1, 1);
      const mag = Math.hypot(ix, iy);
      const nx = mag > 1 ? ix / mag : ix;
      const ny = mag > 1 ? iy / mag : iy;

      // Dash trigger
      if (s.in.d && s.dashCd <= 0) {
        let da = s.a;
        if (mag > 0.2) da = Math.atan2(ny, nx);
        s.vx = Math.cos(da) * 14.5;
        s.vy = Math.sin(da) * 14.5;
        s.dash = 9;
        s.dashCd = 85;
        this.events.push({ t: 'dash', x: s.x, y: s.y, a: da, id: s.id, c: s.color });
      }

      const maxSpeed = s.fast > 0 ? 6.8 : 4.85;
      const accel = s.fast > 0 ? 1.15 : 0.85;

      if (s.dash > 0) {
        s.vx *= 0.94;
        s.vy *= 0.94;
      } else if (mag > 0.05) {
        s.vx += nx * accel;
        s.vy += ny * accel;
        const spd = Math.hypot(s.vx, s.vy);
        if (spd > maxSpeed) {
          s.vx = (s.vx / spd) * maxSpeed;
          s.vy = (s.vy / spd) * maxSpeed;
        }
      } else {
        s.vx *= 0.82;
        s.vy *= 0.82;
        if (Math.hypot(s.vx, s.vy) < 0.08) {
          s.vx = 0;
          s.vy = 0;
        }
      }

      s.x += s.vx;
      s.y += s.vy;

      // Arena walls with slight soft bounce
      const margin = 20;
      if (s.x < margin) { s.x = margin; s.vx = Math.abs(s.vx) * 0.25; }
      if (s.x > W - margin) { s.x = W - margin; s.vx = -Math.abs(s.vx) * 0.25; }
      if (s.y < margin) { s.y = margin; s.vy = Math.abs(s.vy) * 0.25; }
      if (s.y > H - margin) { s.y = H - margin; s.vy = -Math.abs(s.vy) * 0.25; }

      // Asteroid collisions
      this.resolveObstaclePush(s, 18);

      // Aim angle: explicit mouse aim if provided, otherwise movement dir
      if (typeof s.in.aim === 'number' && Number.isFinite(s.in.aim)) {
        s.a = s.in.aim;
      } else if (mag > 0.15) {
        s.a = Math.atan2(ny, nx);
      }

      // Firing
      if (s.in.f && s.cd <= 0) {
        const g = GUNS[s.gun];
        const fireMult = s.fast > 0 ? 0.72 : 1;
        s.cd = Math.max(4, Math.round(g.cd * fireMult));
        if (g.hitscan) {
          this.fireRail(s, g);
        } else {
          for (let k = 0; k < g.n; k++) {
            const ang = s.a + (k - (g.n - 1) / 2) * g.spread;
            const muzzleX = s.x + Math.cos(ang) * 20;
            const muzzleY = s.y + Math.sin(ang) * 20;
            this.shots.push({
              id: shotSeq++,
              x: muzzleX,
              y: muzzleY,
              vx: Math.cos(ang) * g.sp,
              vy: Math.sin(ang) * g.sp,
              a: ang,
              o: s.id,
              d: g.dmg,
              g: s.gun,
              c: s.color,
              life: g.life,
            });
          }
          // Subtle recoil
          if (s.gun === 'rocket' || s.gun === 'spread') {
            s.vx -= Math.cos(s.a) * 1.1;
            s.vy -= Math.sin(s.a) * 1.1;
          }
          this.events.push({
            t: 'shot',
            x: s.x + Math.cos(s.a) * 18,
            y: s.y + Math.sin(s.a) * 18,
            a: s.a,
            g: s.gun,
            by: s.id,
          });
        }

        if (s.gun !== 'laser' && --s.ammo <= 0) {
          s.gun = 'laser';
          s.ammo = 0;
        }
      }

      // Pickups
      this.items = this.items.filter((it) => {
        if (dist(it.x, it.y, s.x, s.y) > 29) return true;
        if (it.t === 'heal') {
          s.hp = Math.min(s.maxHp, s.hp + 40);
        } else if (it.t === 'shield') {
          s.shield = 210;
          s.shieldHp = 65;
        } else if (it.t === 'speed') {
          s.fast = 195;
        } else {
          s.gun = it.t;
          s.ammo = GUNS[it.t].ammo;
        }
        this.events.push({ t: 'pickup', x: it.x, y: it.y, kind: it.t, id: s.id });
        return false;
      });
    }

    // Ship-vs-ship soft separation
    for (let i = 0; i < this.ships.length; i++) {
      const a = this.ships[i];
      if (a.hp <= 0) continue;
      for (let j = i + 1; j < this.ships.length; j++) {
        const b = this.ships[j];
        if (b.hp <= 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.001;
        if (d < 34) {
          const push = (34 - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }

    // Advance shots
    this.shots = this.shots.filter((q) => {
      q.x += q.vx;
      q.y += q.vy;
      q.life--;

      // Rocket slight acceleration
      if (q.g === 'rocket') {
        q.vx *= 1.028;
        q.vy *= 1.028;
      }

      // Arena bounds
      if (q.x < -10 || q.x > W + 10 || q.y < -10 || q.y > H + 10 || q.life <= 0) {
        if (q.g === 'rocket') this.explodeRocket(q);
        return false;
      }

      // Asteroid hits
      if (this.obstacles.some((o) => dist(q.x, q.y, o.x, o.y) < o.r + 4)) {
        if (q.g === 'rocket') this.explodeRocket(q);
        else this.events.push({ t: 'spark', x: q.x, y: q.y, g: q.g });
        return false;
      }

      // Ship hits
      const victim = this.ships.find(
        (s) => s.id !== q.o && s.hp > 0 && dist(s.x, s.y, q.x, q.y) < 20
      );
      if (victim) {
        if (q.g === 'rocket') {
          this.explodeRocket(q);
        } else {
          this.applyDamage(victim, q.d, q.o, q.x, q.y, q.g);
        }
        return false;
      }
      return true;
    });

    // Win conditions
    const alive = this.ships.filter((s) => s.hp > 0);
    if (this.time <= 0 || (!respawn && alive.length < 2)) {
      const ranked = [...this.ships].sort((a, b) =>
        respawn
          ? b.kills - a.kills || b.damage - a.damage || b.hp - a.hp
          : b.hp - a.hp || b.kills - a.kills || b.damage - a.damage
      );
      this.winner = ranked[0]?.id || null;
      this.endTick = this.tick;
    }
  }

  think(s) {
    const foes = this.ships
      .filter((o) => o !== s && o.hp > 0)
      .sort((a, b) => dist(a.x, a.y, s.x, s.y) - dist(b.x, b.y, s.x, s.y));
    const foe = foes[0];
    if (!foe) {
      s.in = { x: 0, y: 0, f: false, d: false, aim: s.a };
      return;
    }

    // Look for close useful pickup
    let targetItem = null;
    if (s.hp < 55 || s.gun === 'laser') {
      const good = this.items
        .filter((it) => (s.hp < 55 && it.t === 'heal') || it.t !== 'heal')
        .sort((a, b) => dist(a.x, a.y, s.x, s.y) - dist(b.x, b.y, s.x, s.y));
      if (good[0] && dist(good[0].x, good[0].y, s.x, s.y) < 220) {
        targetItem = good[0];
      }
    }

    const dx = foe.x - s.x;
    const dy = foe.y - s.y;
    const d = Math.hypot(dx, dy) || 1;

    // Predictive lead aiming
    const projSp = GUNS[s.gun].hitscan ? 999 : GUNS[s.gun].sp;
    const leadT = projSp > 100 ? 0 : Math.min(20, d / projSp);
    const aimX = foe.x + foe.vx * leadT;
    const aimY = foe.y + foe.vy * leadT;
    const aimAng = Math.atan2(aimY - s.y, aimX - s.x);

    let mx = 0;
    let my = 0;
    if (targetItem) {
      const tx = targetItem.x - s.x;
      const ty = targetItem.y - s.y;
      const td = Math.hypot(tx, ty) || 1;
      mx = tx / td;
      my = ty / td;
    } else {
      const desiredRange = s.gun === 'spread' ? 145 : s.gun === 'rail' ? 320 : 230;
      const rangeFactor = d > desiredRange + 40 ? 1 : d < desiredRange - 50 ? -0.9 : 0.05;
      const strafeSign = Math.sin(this.tick / 38 + s.color * 1.7) >= 0 ? 1 : -1;
      mx = (dx / d) * rangeFactor - (dy / d) * strafeSign * 0.78;
      my = (dy / d) * rangeFactor + (dx / d) * strafeSign * 0.78;
    }

    // Soft asteroid avoidance
    for (const o of this.obstacles) {
      const ox = s.x - o.x;
      const oy = s.y - o.y;
      const od = Math.hypot(ox, oy) || 1;
      if (od < o.r + 68) {
        const push = (o.r + 68 - od) / 48;
        mx += (ox / od) * push * 1.6;
        my += (oy / od) * push * 1.6;
      }
    }

    // Keep away from edges
    if (s.x < 65) mx += 1;
    if (s.x > W - 65) mx -= 1;
    if (s.y < 65) my += 1;
    if (s.y > H - 65) my -= 1;

    // Avoid firing straight into close asteroid
    const blocked = this.obstacles.some(
      (o) => segmentCircleHit(s.x, s.y, foe.x, foe.y, o.x, o.y, o.r - 2) !== null
    );

    const incomingDanger = this.shots.some(
      (q) => q.o !== s.id && q.g === 'rocket' && dist(q.x, q.y, s.x, s.y) < 88
    );

    const mlen = Math.hypot(mx, my) || 1;
    s.in = {
      x: mx / mlen,
      y: my / mlen,
      f: !blocked && d < (s.gun === 'rail' ? 560 : 410) && rnd(1) < (s.hp < 35 ? 0.55 : 0.42),
      d: (incomingDanger || (s.hp < 40 && rnd(1) < 0.035)) && s.dashCd <= 0,
      aim: aimAng + (rnd(1) - 0.5) * 0.09,
    };
  }

  view() {
    return {
      arena: this.arena.id,
      arenaName: this.arena.name,
      obstacles: this.obstacles,
      time: Math.ceil(this.time / TICK_RATE),
      maxTime: Math.ceil(this.maxTime / TICK_RATE),
      countdown: this.countdown > 0 ? Math.ceil(this.countdown / 15) : 0,
      winner: this.winner,
      tick: this.tick,
      ships: this.ships.map((s) => ({
        id: s.id,
        name: s.name,
        bot: s.bot,
        hull: s.hull,
        color: s.color,
        x: Math.round(s.x * 10) / 10,
        y: Math.round(s.y * 10) / 10,
        vx: Math.round(s.vx * 10) / 10,
        vy: Math.round(s.vy * 10) / 10,
        a: Math.round(s.a * 100) / 100,
        hp: s.hp,
        maxHp: s.maxHp,
        shield: s.shield,
        shieldHp: s.shieldHp,
        fast: s.fast,
        invuln: s.invuln,
        dash: s.dash,
        dashCd: s.dashCd,
        gun: s.gun,
        ammo: s.ammo,
        kills: s.kills,
        deaths: s.deaths,
        streak: s.streak,
        damage: s.damage,
      })),
      shots: this.shots.map((q) => ({
        id: q.id,
        x: Math.round(q.x * 10) / 10,
        y: Math.round(q.y * 10) / 10,
        a: Math.round(q.a * 100) / 100,
        g: q.g,
        c: q.c,
      })),
      items: this.items.map((it) => ({
        id: it.id,
        t: it.t,
        x: Math.round(it.x * 10) / 10,
        y: Math.round(it.y * 10) / 10,
      })),
      events: this.events,
    };
  }
}

// ─── Rooms & Tournaments ──────────────────────────────────────────────────────
const rooms = new Map();

function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(rnd(chars.length))];
    if (!rooms.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X');
}

function newRoom(code, type, host = null, arena = 'random') {
  const r = {
    code,
    type, // 'practice' | 'online' | 'tour'
    host,
    arena,
    members: new Map(),
    match: null,
    matches: [],
    byes: [],
    t: null,
    max: 8,
    wait: 0,
    chat: [],
  };
  rooms.set(code, r);
  return r;
}

function syncOnlineBots(r) {
  if (!r.match) return;
  const humans = r.match.ships.filter((s) => !s.bot);
  const bots = r.match.ships.filter((s) => s.bot);
  const desiredTotal = Math.max(MIN_FFA_COMBATANTS, humans.length);
  const desiredBots = Math.max(0, desiredTotal - humans.length);
  if (bots.length < desiredBots) {
    const used = new Set(r.match.ships.map((s) => s.name));
    const extras = makeBots(desiredBots - bots.length, used);
    for (const b of extras) r.match.addHumanLate(b);
  }
}

function startArena(r) {
  const humans = [...r.members.values()].slice(0, MAX_ONLINE);
  const used = new Set(humans.map((h) => h.name));
  const fill = Math.max(0, MIN_FFA_COMBATANTS - humans.length);
  r.match = new Match([...humans, ...makeBots(fill, used)], MATCH_SECONDS, r.arena, false);
  r.wait = 0;
}

function emitLobby(r) {
  const payload = {
    code: r.code,
    max: r.max,
    host: r.host,
    arena: r.arena,
    players: [...r.members.values()].map((p) => ({
      id: p.id,
      name: p.name,
      play: p.play,
      color: p.color,
      hull: p.hull,
      isHost: p.id === r.host,
    })),
    chat: r.chat.slice(-15),
  };
  io.to(r.code).emit('lobby', payload);
}

function nextRound(r) {
  const t = r.t;
  const alive = t.players.filter((p) => !p.out);
  if (alive.length < 2) {
    const champ = alive[0];
    t.champ = champ ? champ.name : 'Nobody';
    t.champId = champ ? champ.id : null;
    t.title = 'Tournament Complete';
    r.matches = [];
    r.byes = [];
    return;
  }

  alive.sort(() => Math.random() - 0.5);
  t.round++;
  t.title =
    alive.length === 2
      ? 'GRAND FINAL'
      : alive.length <= 4
      ? 'SEMIFINALS'
      : alive.length <= 8
      ? 'QUARTERFINALS'
      : `ROUND ${t.round}`;

  r.matches = [];
  r.byes = [];

  for (let i = 0; i + 1 < alive.length; i += 2) {
    const duel = new Match([alive[i], alive[i + 1]], TOUR_SECONDS, r.arena, true);
    r.matches.push(duel);
  }
  if (alive.length % 2 === 1) {
    const byePlayer = alive[alive.length - 1];
    byePlayer.byes = (byePlayer.byes || 0) + 1;
    r.byes.push(byePlayer.id);
  }
  r.wait = 0;
}

function getPresence() {
  let online = 0;
  let lobbies = 0;
  let playing = 0;
  for (const r of rooms.values()) {
    online += r.members.size;
    if (r.type === 'tour' && !r.t) lobbies++;
    if (r.type === 'online' || r.type === 'practice' || (r.type === 'tour' && r.t && !r.t.champ)) {
      playing += r.members.size;
    }
  }
  return { online, playing, lobbies };
}

// ─── HTTP API ─────────────────────────────────────────────────────────────────
app.get('/api/info', (req, res) => {
  const port = srv.address()?.port || process.env.PORT || 3000;
  const lan = getLanAddresses(port);
  res.json({
    port,
    lan,
    hasQr: !!QRCode,
    arenas: ARENAS.map(({ id, name }) => ({ id, name })),
    ...getPresence(),
  });
});

app.get('/api/qr', async (req, res) => {
  const text = String(req.query.text || '').slice(0, 300);
  if (!text) return res.status(400).send('Missing text');
  if (!QRCode) return res.status(503).send('QR library unavailable');
  try {
    const png = await QRCode.toBuffer(text, {
      width: 280,
      margin: 2,
      color: { dark: '#050816', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(png);
  } catch (err) {
    res.status(500).send('QR generation failed');
  }
});

// ─── Socket Handlers ──────────────────────────────────────────────────────────
io.on('connection', (sock) => {
  let room = null;
  let me = null;

  sock.emit('presence', getPresence());

  function leave() {
    if (!room) return;
    const r = room;
    room = null;
    r.members.delete(sock.id);
    sock.leave(r.code);

    if (r.type === 'tour') {
      if (r.t) {
        for (const m of r.matches) {
          const s = m.ships.find((sh) => sh.id === sock.id);
          if (s && s.hp > 0) {
            s.hp = 0;
            s.in = { x: 0, y: 0, f: false, d: false, aim: null };
          }
        }
        const p = r.t.players.find((pl) => pl.id === sock.id);
        if (p && !r.matches.some((m) => m.ships.some((sh) => sh.id === p.id))) {
          p.out = true;
        }
      }
      if (!r.members.size) {
        rooms.delete(r.code);
      } else if (r.host === sock.id && !r.t) {
        io.to(r.code).emit('closed', 'The host closed the tournament lobby.');
        rooms.delete(r.code);
      } else if (!r.t) {
        emitLobby(r);
      } else if (r.host === sock.id) {
        // Reassign host to next connected human so rematch still works
        const nextHost = [...r.members.keys()][0];
        if (nextHost) r.host = nextHost;
      }
    } else {
      // Practice or online
      if (r.match) {
        const s = r.match.ships.find((sh) => sh.id === sock.id);
        if (s) s.bot = true; // Let bot take over ship smoothly
      }
      if (!r.members.size) {
        rooms.delete(r.code);
      } else {
        syncOnlineBots(r);
      }
    }
    me = null;
  }

  function enter(r, d, play = true) {
    room = r;
    me = {
      id: sock.id,
      name: clean(d?.name),
      play,
      hull: cleanHull(d?.hull),
      color: cleanColor(d?.color),
    };
    r.members.set(sock.id, me);
    sock.join(r.code);
  }

  function isNameTaken(r, name, excludeId = null) {
    const target = clean(name);
    for (const [id, p] of r.members.entries()) {
      if (id !== excludeId && p.name.toUpperCase() === target) return true;
    }
    if (r.match) {
      for (const s of r.match.ships) {
        if (!s.bot && s.id !== excludeId && s.name.toUpperCase() === target) return true;
      }
    }
    return false;
  }

  sock.on('play', (d) => {
    const reqName = clean(d?.name);
    const practice = d?.mode === 'practice';
    const arenaId = d?.arena || 'random';
    let r =
      !practice &&
      [...rooms.values()].find(
        (rm) => rm.type === 'online' && rm.members.size < MAX_ONLINE
      );

    if (r && isNameTaken(r, reqName, sock.id)) {
      return sock.emit(
        'playOops',
        `The name "${reqName}" is already taken in this match. Choose another 2-letter tag.`
      );
    }

    leave();

    if (!r) {
      r = newRoom(
        (practice ? 'P' : 'O') + sock.id.slice(0, 6) + Math.floor(rnd(99)),
        practice ? 'practice' : 'online',
        sock.id,
        arenaId
      );
      enter(r, d, true);
      startArena(r);
    } else {
      enter(r, d, true);
      if (!r.match || r.match.winner) {
        startArena(r);
      } else {
        // FIX: Join ongoing online match cleanly without resetting everyone!
        r.match.addHumanLate(me);
      }
    }
    sock.emit('joinedMode', { mode: practice ? 'practice' : 'online', code: r.code });
  });

  sock.on('create', (d) => {
    leave();
    const code = genCode();
    const r = newRoom(code, 'tour', sock.id, d?.arena || 'random');
    r.max = clamp(parseInt(d?.max, 10) || 8, 2, 20);
    enter(r, d, d?.play !== false);
    emitLobby(r);
  });

  sock.on('join', (d) => {
    const code = cleanCode(d?.code);
    if (code.length !== 4) {
      return sock.emit('oops', 'Enter a valid 4-character lobby code.');
    }
    const r = rooms.get(code);
    if (!r || r.type !== 'tour') {
      return sock.emit('oops', `No tournament lobby found with code "${code}".`);
    }
    if (r.t) {
      return sock.emit('oops', 'That tournament has already started.');
    }
    const playingCount = [...r.members.values()].filter((p) => p.play).length;
    if (playingCount >= r.max) {
      return sock.emit('oops', 'That lobby is full.');
    }
    const reqName = clean(d?.name);
    if (isNameTaken(r, reqName, sock.id)) {
      return sock.emit(
        'oops',
        `The name "${reqName}" is already taken in this lobby. Choose another 2-letter tag.`
      );
    }
    leave();
    enter(r, d, true);
    io.to(r.code).emit('lobbySound', 'join');
    emitLobby(r);
  });

  sock.on('lobbyChat', (msg) => {
    const r = room;
    if (!r || r.type !== 'tour' || !me) return;
    const text = String(msg || '').trim().slice(0, 60);
    if (!text) return;
    r.chat.push({ name: me.name, color: me.color, text, ts: Date.now() });
    if (r.chat.length > 30) r.chat.shift();
    emitLobby(r);
  });

  sock.on('togglePlay', () => {
    const r = room;
    if (!r || r.type !== 'tour' || r.t || !me || r.host !== sock.id) return;
    const playingCount = [...r.members.values()].filter((p) => p.play).length;
    if (!me.play && playingCount >= r.max) return;
    me.play = !me.play;
    emitLobby(r);
  });

  sock.on('kick', (targetId) => {
    const r = room;
    if (!r || r.type !== 'tour' || r.t || r.host !== sock.id || targetId === sock.id) return;
    const targetSock = io.sockets.sockets.get(targetId);
    if (targetSock && r.members.has(targetId)) {
      targetSock.emit('kicked', 'You were removed from the lobby by the host.');
      targetSock.emit('forceMenu');
      r.members.delete(targetId);
      targetSock.leave(r.code);
      emitLobby(r);
    }
  });

  sock.on('start', () => {
    const r = room;
    if (!r || r.type !== 'tour' || r.host !== sock.id || r.t) return;
    const humans = [...r.members.values()].filter((p) => p.play);
    const used = new Set(humans.map((h) => h.name));
    const fillCount = Math.max(0, r.max - humans.length);
    const list = [...humans, ...makeBots(fillCount, used)];
    if (list.length < 2) return;
    r.t = {
      players: list.map((p) => ({
        id: p.id,
        name: p.name,
        bot: !!p.bot,
        color: p.color,
        hull: p.hull,
        wins: 0,
        kills: 0,
        byes: 0,
        out: false,
      })),
      round: 0,
      title: '',
      champ: null,
      champId: null,
    };
    nextRound(r);
  });

  sock.on('input', (d) => {
    if (!room) return;
    const x = clamp(+d?.x || 0, -1, 1);
    const y = clamp(+d?.y || 0, -1, 1);
    const f = !!d?.f;
    const dash = !!d?.d;
    const aim = typeof d?.aim === 'number' && Number.isFinite(d.aim) ? d.aim : null;
    const targets = room.match ? [room.match] : room.matches;
    for (const m of targets) {
      const s = m?.ships.find((sh) => sh.id === sock.id);
      if (s) s.in = { x, y, f, d: dash, aim };
    }
  });

  sock.on('watch', (dir) => {
    const delta = dir === -1 ? -1 : 1;
    sock.data.watch = (sock.data.watch || 0) + delta;
  });

  sock.on('again', () => {
    const r = room;
    if (!r) return;
    if (r.type !== 'tour') {
      if (r.match?.winner) startArena(r);
    } else if (r.host === sock.id && r.t?.champ) {
      r.t = null;
      r.matches = [];
      r.byes = [];
      emitLobby(r);
    }
  });

  sock.on('pingCheck', (ts) => {
    sock.emit('pongCheck', ts);
  });

  sock.on('leave', leave);
  sock.on('disconnect', leave);
});

// ─── Main Simulation Loop ─────────────────────────────────────────────────────
setInterval(() => {
  for (const r of rooms.values()) {
    if (r.type !== 'tour') {
      if (!r.match) continue;
      r.match.step(true);
      io.to(r.code).emit('state', {
        mode: r.type,
        match: r.match.view(),
        roomPlayers: r.members.size,
      });
      continue;
    }

    const t = r.t;
    if (!t) continue;

    if (!t.champ) {
      for (const m of r.matches) {
        const wasWinner = m.winner;
        m.step(false);
        if (!wasWinner && m.winner) {
          for (const s of m.ships) {
            const p = t.players.find((pl) => pl.id === s.id);
            if (!p) continue;
            p.kills += s.kills;
            if (s.id === m.winner) p.wins++;
            else p.out = true;
          }
        }
      }
      if (r.matches.length === 0 || r.matches.every((m) => m.winner)) {
        if (++r.wait > 125) {
          nextRound(r);
        }
      }
    }

    const table = {
      title: t.title,
      round: t.round,
      champ: t.champ,
      champId: t.champId,
      host: r.host,
      code: r.code,
      waitingNext: !t.champ && r.matches.length > 0 && r.matches.every((m) => m.winner),
      nextIn: Math.max(0, Math.ceil((125 - r.wait) / TICK_RATE)),
      byes: r.byes,
      players: t.players.map((p) => ({
        id: p.id,
        name: p.name,
        bot: p.bot,
        color: p.color,
        wins: p.wins,
        kills: p.kills,
        byes: p.byes || 0,
        out: p.out,
        isBye: r.byes.includes(p.id),
      })),
    };

    for (const id of r.members.keys()) {
      const s = io.sockets.sockets.get(id);
      if (!s) continue; // Null guard fixes crash on abrupt disconnect!

      if (t.champ || r.matches.length === 0) {
        s.emit('state', {
          mode: 'tour',
          match: null,
          table,
          mine: false,
          index: 0,
          total: 0,
        });
        continue;
      }

      let idx = r.matches.findIndex((m) => m.ships.some((sh) => sh.id === id));
      const mine = idx >= 0;
      const isBye = r.byes.includes(id);
      if (!mine) {
        const len = r.matches.length;
        idx = ((s.data.watch || 0) % len + len) % len;
      }
      s.emit('state', {
        mode: 'tour',
        match: r.matches[idx].view(),
        table,
        mine,
        isBye,
        index: idx + 1,
        total: r.matches.length,
      });
    }
  }
}, 1000 / TICK_RATE);

setInterval(() => {
  io.emit('presence', getPresence());
}, 3500);

const PORT = process.env.PORT || 3000;
srv.listen(PORT, '0.0.0.0', () => {
  const lan = getLanAddresses(PORT);
  console.log(`\n🚀 Star Brawl server running!`);
  console.log(`   Local:   http://localhost:${PORT}`);
  if (lan.length) {
    console.log(`   Phone/LAN: ${lan[0].url}`);
  }
  console.log('');
});
