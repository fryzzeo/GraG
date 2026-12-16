import {
  type Arena,
  FIGHTER_RADIUS,
  type Fighter,
  type FighterInput,
  type FighterSide,
  type FighterTraits,
  type GrappleState,
  MAX_HP,
  type Platform,
  type RoundMetrics,
  type SimEvent,
  type Vec2,
} from "./types";

const MAX_SPEED = 1650;
const GRAPPLE_EXTEND_SPEED = 2780;
const GRAPPLE_RETRACT_SPEED = 3350;
const BASE_PULL_ACCEL = 2380;
export const MAX_GRAB_HOLD = 1.05;
const GRAPPLE_COOLDOWN = 0.13;
const RIBBON_NODES = 7;
const RIBBON_SEG_LEN = 8.5;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function createEmptyMetrics(): RoundMetrics {
  return {
    damageDealt: 0,
    damageTaken: 0,
    wallSelfDamage: 0,
    slamsLanded: 0,
    gravitySlamHits: 0,
    grabsLanded: 0,
    ramsLanded: 0,
    obstacleUses: 0,
    distanceTraveled: 0,
    idleTime: 0,
    repetitionPenalty: 0,
    uniqueActions: 0,
    noveltyScore: 50,
  };
}

function createGrappleState(x: number, y: number): GrappleState {
  return {
    mode: "idle",
    tipX: x,
    tipY: y,
    prevTipX: x,
    prevTipY: y,
    dirX: 1,
    dirY: 0,
    ropeLength: 0,
    anchorPlatformId: null,
    anchorOffsetX: 0,
    anchorOffsetY: 0,
    anchorSideWall: null,
    holdTime: 0,
    cooldown: 0,
    wavePhase: 0,
    waveAmp: 0,
    lastAimX: x,
    lastAimY: y,
    aimVelX: 0,
    aimVelY: 0,
    didDragAim: false,
    startAimX: x,
    startAimY: y,
  };
}

export interface CreateFighterOptions {
  id: FighterSide;
  x: number;
  y: number;
  label: string;
  isPlayer: boolean;
  isChampion: boolean;
  archetype: string;
  traits: FighterTraits;
}

export function createFighter(opts: CreateFighterOptions): Fighter {
  const facingX = opts.id === 0 ? 1 : -1;
  const ribbon = Array.from({ length: RIBBON_NODES }, (_, i) => ({
    x: opts.x - facingX * i * RIBBON_SEG_LEN,
    y: opts.y - 6 + i * 1.5,
  }));

  return {
    id: opts.id,
    label: opts.label,
    isPlayer: opts.isPlayer,
    isChampion: opts.isChampion,
    archetype: opts.archetype,
    x: opts.x,
    y: opts.y,
    vx: 0,
    vy: 0,
    radius: FIGHTER_RADIUS,
    hp: MAX_HP,
    maxHp: MAX_HP,
    displayHp: MAX_HP,
    traits: { ...opts.traits },
    grapple: createGrappleState(opts.x, opts.y),
    grounded: false,
    onWall: 0,
    facingX,
    facingY: 0,
    aimX: opts.x + facingX * 260,
    aimY: opts.y,
    showReticle: false,
    stunTimer: 0,
    grabbedBy: null,
    slamCooldown: 0,
    thrownTimer: 0,
    thrownBy: null,
    gravitySlamActive: false,
    hitFlash: 0,
    invulnTimer: 0,
    squashX: 1,
    squashY: 1,
    squashAngle: 0,
    spinAngle: 0,
    dustTimer: 0,
    ghostTimer: 0,
    boostSfxCooldown: 0,
    prevHolding: false,
    ribbon,
    afterimages: [],
    metrics: createEmptyMetrics(),
  };
}

interface RayHit {
  t: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
}

function segmentCircleHit(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  r: number
): RayHit | null {
  const dx = bx - ax;
  const dy = by - ay;
  const fx = ax - cx;
  const fy = ay - cy;
  const a = dx * dx + dy * dy;
  if (a < 1e-6) {
    if (fx * fx + fy * fy <= r * r) {
      return { t: 0, x: ax, y: ay, nx: 0, ny: -1 };
    }
    return null;
  }
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  disc = Math.sqrt(disc);
  const t1 = (-b - disc) / (2 * a);
  const t2 = (-b + disc) / (2 * a);
  const t = t1 >= 0 && t1 <= 1 ? t1 : t2 >= 0 && t2 <= 1 ? t2 : -1;
  if (t < 0) return null;
  const hx = ax + dx * t;
  const hy = ay + dy * t;
  const nd = Math.hypot(hx - cx, hy - cy) || 1;
  return { t, x: hx, y: hy, nx: (hx - cx) / nd, ny: (hy - cy) / nd };
}

function segmentAabbHit(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): RayHit | null {
  const dx = bx - ax;
  const dy = by - ay;
  let tmin = 0;
  let tmax = 1;
  let nx = 0;
  let ny = 0;

  if (Math.abs(dx) < 1e-6) {
    if (ax < minX || ax > maxX) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (minX - ax) * invD;
    let t2 = (maxX - ax) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = sign;
      ny = 0;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-6) {
    if (ay < minY || ay > maxY) return null;
  } else {
    const invD = 1 / dy;
    let t1 = (minY - ay) * invD;
    let t2 = (maxY - ay) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = 0;
      ny = sign;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  if (nx === 0 && ny === 0) ny = -1;
  return { t: tmin, x: ax + dx * tmin, y: ay + dy * tmin, nx, ny };
}

function triggerSquash(f: Fighter, sx: number, sy: number, angle: number): void {
  f.squashX = sx;
  f.squashY = sy;
  f.squashAngle = angle;
}

function releaseGrappleToRetract(f: Fighter, opp: Fighter, cooldown = GRAPPLE_COOLDOWN): void {
  if (f.grapple.mode === "grabbed" && opp.grabbedBy === f.id) {
    opp.grabbedBy = null;
  }
  f.grapple.mode = "retracting";
  f.grapple.anchorPlatformId = null;
  f.grapple.anchorSideWall = null;
  f.grapple.holdTime = 0;
  f.grapple.cooldown = Math.max(f.grapple.cooldown, cooldown);
  f.grapple.waveAmp = 6;
}

function findPlatform(arena: Arena, id: number | null): Platform | undefined {
  if (id === null) return undefined;
  for (const p of arena.platforms) {
    if (p.id === id) return p;
  }
  return undefined;
}

export interface StepOptions {
  /** Подавлять мелкие декоративные события при быстром прогоне (x5/x20) */
  emitCosmetics: boolean;
}

export function stepPhysics(
  fighters: [Fighter, Fighter],
  inputs: [FighterInput, FighterInput],
  arena: Arena,
  dt: number,
  events: SimEvent[],
  options: StepOptions = { emitCosmetics: true }
): void {
  // 1. Обновляем таймеры и прицел обоих бойцов
  for (let i = 0; i < 2; i++) {
    const f = fighters[i];
    const inp = inputs[i];

    f.aimX = inp.aimWorldX;
    f.aimY = inp.aimWorldY;
    f.showReticle = inp.showReticle;

    f.stunTimer = Math.max(0, f.stunTimer - dt);
    f.slamCooldown = Math.max(0, f.slamCooldown - dt);
    f.thrownTimer = Math.max(0, f.thrownTimer - dt);
    if (f.thrownTimer <= 0 && f.grabbedBy === null) {
      f.thrownBy = null;
    }
    f.hitFlash = Math.max(0, f.hitFlash - dt * 5.2);
    f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    f.boostSfxCooldown = Math.max(0, f.boostSfxCooldown - dt);
    f.grapple.cooldown = Math.max(0, f.grapple.cooldown - dt);
    f.grapple.wavePhase += dt * 38;
    f.grapple.waveAmp = Math.max(0, f.grapple.waveAmp - dt * 26);

    // Плавный «белый хвост» полосы HP
    if (f.displayHp > f.hp) {
      f.displayHp = Math.max(f.hp, f.displayHp - Math.max(22, (f.displayHp - f.hp) * 4.5) * dt);
    } else {
      f.displayHp = f.hp;
    }

    // Упругое возвращение squash & stretch
    f.squashX += (1 - f.squashX) * Math.min(1, dt * 16);
    f.squashY += (1 - f.squashY) * Math.min(1, dt * 16);

    // Затухание призрачных силуэтов
    for (let j = f.afterimages.length - 1; j >= 0; j--) {
      f.afterimages[j].alpha -= dt * 3.8;
      if (f.afterimages[j].alpha <= 0.01) {
        f.afterimages.splice(j, 1);
      }
    }
  }

  // 2. Обновляем механику захвата
  for (let i = 0; i < 2; i++) {
    const f = fighters[i];
    const opp = fighters[i === 0 ? 1 : 0];
    const inp = inputs[i];
    updateGrapple(f, opp, inp, arena, dt, events);
  }

  // 3. Проверка столкновения двух выпущенных крюков (парирование!)
  const g0 = fighters[0].grapple;
  const g1 = fighters[1].grapple;
  if (
    (g0.mode === "extending" || g1.mode === "extending") &&
    g0.mode !== "idle" &&
    g1.mode !== "idle" &&
    g0.mode !== "retracting" &&
    g1.mode !== "retracting"
  ) {
    const dx = g0.tipX - g1.tipX;
    const dy = g0.tipY - g1.tipY;
    if (dx * dx + dy * dy <= 32 * 32) {
      const mx = (g0.tipX + g1.tipX) * 0.5;
      const my = (g0.tipY + g1.tipY) * 0.5;
      releaseGrappleToRetract(fighters[0], fighters[1], 0.2);
      releaseGrappleToRetract(fighters[1], fighters[0], 0.2);
      events.push({ type: "grapple_clash", x: mx, y: my });
    }
  }

  // 4. Интеграция сил, зон ускорения и скоростей
  for (let i = 0; i < 2; i++) {
    const f = fighters[i];
    const inp = inputs[i];
    const prevX = f.x;
    const prevY = f.y;

    const isGrabbed = f.grabbedBy !== null;
    const gravMult = f.gravitySlamActive ? 1.62 : isGrabbed ? 0.35 : 1.0;
    f.vy += arena.gravity * gravMult * dt;

    // Лёгкое маневрирование и прыжок с земли (помогает и игроку, и ИИ)
    if (!isGrabbed && f.stunTimer <= 0.05) {
      const steer = clamp(inp.steerX, -1, 1);
      if (f.grounded) {
        f.vx += steer * 1550 * dt;
        if (inp.jump) {
          f.vy = -560;
          f.grounded = false;
          triggerSquash(f, 0.82, 1.24, 0);
        }
      } else {
        f.vx += steer * 560 * dt;
      }

      // Добровольный гравитационный удар вниз из воздуха
      if (
        inp.slamDive &&
        !f.grounded &&
        !f.gravitySlamActive &&
        f.grapple.mode === "idle" &&
        f.y < arena.bounds.bottom - 115
      ) {
        f.gravitySlamActive = true;
        f.vy = Math.max(f.vy, 1120);
        f.vx *= 0.45;
        triggerSquash(f, 0.72, 1.38, 0);
      }
    }

    // Зоны ускорения
    for (const z of arena.boostZones) {
      if (
        f.x + f.radius > z.x &&
        f.x - f.radius < z.x + z.w &&
        f.y + f.radius > z.y &&
        f.y - f.radius < z.y + z.h
      ) {
        f.vx += z.dirX * z.force * dt;
        f.vy += z.dirY * z.force * dt;
        if (f.boostSfxCooldown <= 0) {
          f.boostSfxCooldown = 0.42;
          f.metrics.obstacleUses++;
          if (options.emitCosmetics) {
            events.push({
              type: "boost",
              fighterId: f.id,
              x: f.x,
              y: f.y,
              dx: z.dirX,
              dy: z.dirY,
            });
          }
        }
      }
    }

    // Сопротивление воздуха и трение об пол
    const airDrag = Math.pow(0.995, dt * 60);
    f.vx *= airDrag;
    f.vy *= airDrag;

    if (f.grounded && f.grapple.mode !== "anchored" && !isGrabbed) {
      const floorFriction = Math.pow(0.885, dt * 60);
      f.vx *= floorFriction;

      // Пыль от трения при скольжении по полу
      if (options.emitCosmetics && Math.abs(f.vx) > 190) {
        f.dustTimer -= dt;
        if (f.dustTimer <= 0) {
          f.dustTimer = clamp(0.065 - Math.abs(f.vx) * 0.00003, 0.022, 0.065);
          events.push({
            type: "dust",
            x: f.x - Math.sign(f.vx) * 10,
            y: f.y + f.radius - 2,
            vx: -f.vx * 0.22 + (Math.random() - 0.5) * 40,
            vy: -35 - Math.random() * 65,
          });
        }
      }
    }

    // Ограничение максимальной скорости (исключаем туннелирование)
    const speed = Math.hypot(f.vx, f.vy);
    if (speed > MAX_SPEED) {
      const s = MAX_SPEED / speed;
      f.vx *= s;
      f.vy *= s;
    }

    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // Примечание: если зацеплен за якорь, применяем жёсткое маятниковое ограничение после шага
    if (f.grapple.mode === "anchored") {
      applyPendulumConstraint(f);
    }

    // Метрики перемещения и бездействия для эволюции
    const moved = Math.hypot(f.x - prevX, f.y - prevY);
    f.metrics.distanceTraveled += moved;
    if (moved < 0.85 && f.grapple.mode === "idle" && !isGrabbed) {
      f.metrics.idleTime += dt;
    }

    f.prevHolding = inp.holdGrapple;
  }

  // 5. Коллизии с батутами, платформами и стенами
  for (let i = 0; i < 2; i++) {
    const f = fighters[i];
    const opp = fighters[i === 0 ? 1 : 0];
    f.grounded = false;
    f.onWall = 0;

    resolveBouncePads(f, arena, events);

    // 2 прохода для надёжного разрешения углов платформ
    for (let pass = 0; pass < 2; pass++) {
      resolvePlatforms(f, opp, arena, events);
      resolveArenaBounds(f, opp, arena, events, options.emitCosmetics);
    }

    // Пыль от скольжения по стенам
    if (options.emitCosmetics && f.onWall !== 0 && !f.grounded && Math.abs(f.vy) > 220) {
      f.dustTimer -= dt;
      if (f.dustTimer <= 0) {
        f.dustTimer = 0.045;
        events.push({
          type: "dust",
          x: f.x + f.onWall * (f.radius - 2),
          y: f.y,
          vx: -f.onWall * (30 + Math.random() * 50),
          vy: -f.vy * 0.2,
        });
      }
    }
  }

  // 6. Столкновение бойцов между собой (таран на высокой скорости)
  resolveFighterCollision(fighters[0], fighters[1], events);

  // 7. Вторичная визуальная динамика: ориентация, лента, шлейфы
  for (let i = 0; i < 2; i++) {
    const f = fighters[i];
    updateVisualSecondary(f, fighters[i === 0 ? 1 : 0], arena.gravity, dt, options.emitCosmetics);
  }
}

function updateGrapple(
  f: Fighter,
  opp: Fighter,
  inp: FighterInput,
  arena: Arena,
  dt: number,
  events: SimEvent[]
): void {
  const g = f.grapple;

  // Запуск захвата при нажатии/удержании
  if (g.mode === "idle") {
    g.tipX = f.x;
    g.tipY = f.y;
    g.prevTipX = f.x;
    g.prevTipY = f.y;

    const canFire = inp.holdGrapple && g.cooldown <= 0 && f.stunTimer <= 0.14;
    // Если боец схвачен врагом, он всё равно может попытаться выстрелить контр-крюком при новом нажатии
    const counterAttempt = f.grabbedBy !== null ? inp.holdGrapple && !f.prevHolding : true;

    if (canFire && counterAttempt) {
      const dx = inp.aimWorldX - f.x;
      const dy = inp.aimWorldY - f.y;
      const d = Math.hypot(dx, dy);
      g.dirX = d > 1 ? dx / d : f.facingX;
      g.dirY = d > 1 ? dy / d : 0;
      g.tipX = f.x + g.dirX * (f.radius + 4);
      g.tipY = f.y + g.dirY * (f.radius + 4);
      g.prevTipX = f.x;
      g.prevTipY = f.y;
      g.mode = "extending";
      g.holdTime = 0;
      g.anchorPlatformId = null;
      g.anchorSideWall = null;
      g.waveAmp = 9;
      g.startAimX = inp.aimWorldX;
      g.startAimY = inp.aimWorldY;
      g.lastAimX = inp.aimWorldX;
      g.lastAimY = inp.aimWorldY;
      g.aimVelX = 0;
      g.aimVelY = 0;
      g.didDragAim = false;
      events.push({ type: "grapple_fire", fighterId: f.id, x: f.x, y: f.y });
    }
    return;
  }

  // Полёт крюка вперёд (с проверкой непрерывного отрезка против туннелирования)
  if (g.mode === "extending") {
    g.prevTipX = g.tipX;
    g.prevTipY = g.tipY;
    g.tipX += g.dirX * GRAPPLE_EXTEND_SPEED * dt;
    g.tipY += g.dirY * GRAPPLE_EXTEND_SPEED * dt;

    // Ищем ближайшее попадание среди: врага, платформ и стен камеры
    let bestT = 2;
    let hitKind: "none" | "enemy" | "platform" | "wall" = "none";
    let bestHit: RayHit | null = null;
    let bestPlatform: Platform | null = null;
    let bestSideWall: "left" | "right" | null = null;

    // Проверка попадания во врага (чуть увеличенный радиус для приятного захвата)
    const enemyHit = segmentCircleHit(
      g.prevTipX,
      g.prevTipY,
      g.tipX,
      g.tipY,
      opp.x,
      opp.y,
      opp.radius + 14
    );
    if (enemyHit && enemyHit.t < bestT) {
      bestT = enemyHit.t;
      hitKind = "enemy";
      bestHit = enemyHit;
    }

    // Проверка попадания в платформы
    for (const p of arena.platforms) {
      const visLeft = Math.max(p.x, arena.bounds.left);
      const visRight = Math.min(p.x + p.w, arena.bounds.right);
      if (visRight <= visLeft + 2) continue;
      const pHit = segmentAabbHit(
        g.prevTipX,
        g.prevTipY,
        g.tipX,
        g.tipY,
        visLeft,
        p.y,
        visRight,
        p.y + p.h
      );
      if (pHit && pHit.t < bestT) {
        bestT = pHit.t;
        hitKind = "platform";
        bestHit = pHit;
        bestPlatform = p;
      }
    }

    // Проверка попадания в стены / пол / потолок
    const b = arena.bounds;
    const dx = g.tipX - g.prevTipX;
    const dy = g.tipY - g.prevTipY;
    const wallCandidates: Array<{
      active: boolean;
      coord: number;
      p0: number;
      delta: number;
      nx: number;
      ny: number;
      side: "left" | "right" | null;
    }> = [
      { active: g.tipX <= b.left, coord: b.left, p0: g.prevTipX, delta: dx, nx: 1, ny: 0, side: "left" },
      { active: g.tipX >= b.right, coord: b.right, p0: g.prevTipX, delta: dx, nx: -1, ny: 0, side: "right" },
      { active: g.tipY <= b.top, coord: b.top, p0: g.prevTipY, delta: dy, nx: 0, ny: 1, side: null },
      { active: g.tipY >= b.bottom, coord: b.bottom, p0: g.prevTipY, delta: dy, nx: 0, ny: -1, side: null },
    ];

    for (const wc of wallCandidates) {
      if (!wc.active || Math.abs(wc.delta) < 1e-5) continue;
      const t = (wc.coord - wc.p0) / wc.delta;
      if (t >= 0 && t <= 1 && t < bestT) {
        bestT = t;
        hitKind = "wall";
        bestHit = {
          t,
          x: g.prevTipX + dx * t,
          y: g.prevTipY + dy * t,
          nx: wc.nx,
          ny: wc.ny,
        };
        bestSideWall = wc.side;
      }
    }

    if (hitKind === "enemy" && bestHit) {
      // Если враг в этот момент держал нас — срываем его захват со столкновением!
      if (f.grabbedBy === opp.id && opp.grapple.mode === "grabbed") {
        releaseGrappleToRetract(opp, f, 0.24);
        events.push({ type: "grapple_clash", x: bestHit.x, y: bestHit.y });
      }
      g.mode = "grabbed";
      g.tipX = opp.x;
      g.tipY = opp.y;
      g.holdTime = 0;
      g.waveAmp = 12;
      g.startAimX = inp.aimWorldX;
      g.startAimY = inp.aimWorldY;
      g.lastAimX = inp.aimWorldX;
      g.lastAimY = inp.aimWorldY;
      g.didDragAim = false;
      opp.grabbedBy = f.id;
      opp.thrownBy = f.id;
      opp.thrownTimer = Math.max(opp.thrownTimer, 0.3);
      f.metrics.grabsLanded++;
      triggerSquash(opp, 0.84, 1.2, Math.atan2(g.dirY, g.dirX));
      events.push({
        type: "grapple_grab",
        fighterId: f.id,
        targetId: opp.id,
        x: opp.x,
        y: opp.y,
      });

      // Если игрок уже отпустил кнопку в полёте — делаем мгновенный короткий рывок-бросок
      if (!inp.holdGrapple) {
        executeThrow(f, opp, inp, arena, events);
      }
      return;
    }

    if ((hitKind === "platform" || hitKind === "wall") && bestHit) {
      if (!inp.holdGrapple) {
        g.tipX = bestHit.x;
        g.tipY = bestHit.y;
        releaseGrappleToRetract(f, opp, 0.08);
        return;
      }
      // Зацеп за стену во время вражеского захвата помогает вырваться
      if (f.grabbedBy === opp.id && opp.grapple.mode === "grabbed") {
        releaseGrappleToRetract(opp, f, 0.22);
      }
      g.mode = "anchored";
      g.tipX = bestHit.x;
      g.tipY = bestHit.y;
      g.ropeLength = Math.max(48, Math.hypot(g.tipX - f.x, g.tipY - f.y));
      g.holdTime = 0;
      g.waveAmp = 10;
      if (hitKind === "platform" && bestPlatform) {
        g.anchorPlatformId = bestPlatform.id;
        g.anchorOffsetX = bestHit.x - bestPlatform.x;
        g.anchorOffsetY = bestHit.y - bestPlatform.y;
        bestPlatform.hookFlash = 1;
        f.metrics.obstacleUses++;
      } else {
        g.anchorSideWall = bestSideWall;
      }
      // Лёгкий стартовый рывок для мгновенного отклика
      const pullDx = g.tipX - f.x;
      const pullDy = g.tipY - f.y;
      const pullD = Math.hypot(pullDx, pullDy) || 1;
      f.vx += (pullDx / pullD) * 210 * f.traits.pullStrength;
      f.vy += (pullDy / pullD) * 210 * f.traits.pullStrength;
      events.push({
        type: "grapple_anchor",
        fighterId: f.id,
        x: bestHit.x,
        y: bestHit.y,
        nx: bestHit.nx,
        ny: bestHit.ny,
      });
      return;
    }

    // Превышена максимальная дальность или кнопка отпущена
    const distFromSelf = Math.hypot(g.tipX - f.x, g.tipY - f.y);
    if (distFromSelf >= f.traits.grappleRange || (!inp.holdGrapple && distFromSelf > 95)) {
      releaseGrappleToRetract(f, opp, GRAPPLE_COOLDOWN);
    }
    return;
  }

  // Притягивание себя к якорю с инерцией маятника
  if (g.mode === "anchored") {
    g.holdTime += dt;

    if (g.anchorPlatformId !== null) {
      const plat = findPlatform(arena, g.anchorPlatformId);
      if (!plat) {
        releaseGrappleToRetract(f, opp);
        return;
      }
      g.tipX = clamp(plat.x + g.anchorOffsetX, arena.bounds.left, arena.bounds.right);
      g.tipY = plat.y + g.anchorOffsetY;
    } else if (g.anchorSideWall === "left") {
      g.tipX = arena.bounds.left;
    } else if (g.anchorSideWall === "right") {
      g.tipX = arena.bounds.right;
    }

    if (!inp.holdGrapple || f.grabbedBy !== null) {
      // Небольшой импульс высвобождения на излёте маятника
      const spd = Math.hypot(f.vx, f.vy);
      if (!f.grounded && spd > 380 && spd < 1450) {
        f.vx *= 1.07;
        f.vy *= 1.07;
      }
      releaseGrappleToRetract(f, opp, 0.08);
      return;
    }

    const dx = g.tipX - f.x;
    const dy = g.tipY - f.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    // Активное подтягивание к точке зацепа
    const pullFactor = dist > 56 ? 1 : 0.25;
    const accel = BASE_PULL_ACCEL * f.traits.pullStrength * pullFactor;
    f.vx += nx * accel * dt;
    f.vy += ny * accel * dt;

    // Плавное сматывание троса (усиливает разгонную дугу)
    const reelSpeed = 430 * f.traits.pullStrength;
    g.ropeLength = Math.max(46, Math.min(g.ropeLength, dist) - reelSpeed * dt);

    // Если боец стремительно притягивает себя сверху вниз к полу — заряжаем гравитационный удар!
    if (ny > 0.72 && dist > 110 && f.vy > 480 && !f.grounded) {
      f.gravitySlamActive = true;
    }
    return;
  }

  // Удержание и раскручивание/швыряние врага (Hulk Master!)
  if (g.mode === "grabbed") {
    if (opp.grabbedBy !== f.id) {
      releaseGrappleToRetract(f, opp);
      return;
    }

    g.holdTime += dt;
    g.tipX = opp.x;
    g.tipY = opp.y;

    // Отслеживаем скорость движения курсора/пальца для хлёстких бросков
    const instVx = (inp.aimWorldX - g.lastAimX) / Math.max(dt, 1e-4);
    const instVy = (inp.aimWorldY - g.lastAimY) / Math.max(dt, 1e-4);
    g.aimVelX += (instVx - g.aimVelX) * 0.42;
    g.aimVelY += (instVy - g.aimVelY) * 0.42;
    g.lastAimX = inp.aimWorldX;
    g.lastAimY = inp.aimWorldY;
    if (Math.hypot(inp.aimWorldX - g.startAimX, inp.aimWorldY - g.startAimY) > 42) {
      g.didDragAim = true;
    }

    if (!inp.holdGrapple || g.holdTime >= MAX_GRAB_HOLD || f.grabbedBy !== null) {
      executeThrow(f, opp, inp, arena, events);
      return;
    }

    // Целевая точка врага на дуге в сторону курсора (позволяет впечатывать врага в пол/стены прямо в захвате!)
    const aimDx = inp.aimWorldX - f.x;
    const aimDy = inp.aimWorldY - f.y;
    const aimDist = Math.hypot(aimDx, aimDy);
    const aimNx = aimDist > 4 ? aimDx / aimDist : (opp.x >= f.x ? 1 : -1);
    const aimNy = aimDist > 4 ? aimDy / aimDist : 0.35;

    const currentDist = Math.hypot(opp.x - f.x, opp.y - f.y);
    const desiredOrbit = clamp(Math.min(aimDist, 235), 108, 235);
    const orbitDist = currentDist > desiredOrbit + 30
      ? Math.max(desiredOrbit, currentDist - 680 * f.traits.pullStrength * dt)
      : desiredOrbit;

    const targetX = f.x + aimNx * orbitDist;
    const targetY = f.y + aimNy * orbitDist;

    const stiffness = 112 * f.traits.pullStrength * (0.7 + f.traits.throwPower * 0.3);
    const damping = 11.5;
    const errX = targetX - opp.x;
    const errY = targetY - opp.y;
    const fx = errX * stiffness - opp.vx * damping;
    const fy = errY * stiffness - opp.vy * damping;

    opp.vx += fx * dt;
    opp.vy += fy * dt;
    opp.thrownBy = f.id;
    opp.thrownTimer = 0.25;

    // Если резко вбиваем врага в пол во время захвата — усиливаем гравитационный удар
    if (aimNy > 0.68 && opp.vy > 640) {
      opp.gravitySlamActive = true;
    }

    // Весомая отдача на держащего бойца
    f.vx -= fx * 0.16 * dt;
    f.vy -= fy * 0.14 * dt;
    return;
  }

  // Быстрый возврат крюка
  if (g.mode === "retracting") {
    g.prevTipX = g.tipX;
    g.prevTipY = g.tipY;
    const dx = f.x - g.tipX;
    const dy = f.y - g.tipY;
    const dist = Math.hypot(dx, dy);
    const step = GRAPPLE_RETRACT_SPEED * dt;
    if (dist <= step + 28) {
      g.mode = "idle";
      g.tipX = f.x;
      g.tipY = f.y;
    } else {
      g.tipX += (dx / dist) * step;
      g.tipY += (dy / dist) * step;
    }
  }
}

function executeThrow(
  f: Fighter,
  opp: Fighter,
  inp: FighterInput,
  arena: Arena,
  events: SimEvent[]
): void {
  const g = f.grapple;
  const aimDx = inp.aimWorldX - f.x;
  const aimDy = inp.aimWorldY - f.y;
  const aimDist = Math.hypot(aimDx, aimDy);
  const velMag = Math.hypot(g.aimVelX, g.aimVelY);

  let dirX = 0;
  let dirY = 0;

  if (g.didDragAim || velMag > 340) {
    const aNx = aimDist > 4 ? aimDx / aimDist : 0;
    const aNy = aimDist > 4 ? aimDy / aimDist : 0;
    const vNx = velMag > 4 ? g.aimVelX / velMag : 0;
    const vNy = velMag > 4 ? g.aimVelY / velMag : 0;
    const vWeight = clamp(velMag / 1600, 0.15, 0.55);
    dirX = aNx * (1 - vWeight) + vNx * vWeight;
    dirY = aNy * (1 - vWeight) + vNy * vWeight;
  } else {
    // Быстрый клик без протяжки: умный бросок в ближайшую стену или вниз об пол
    const distLeft = opp.x - arena.bounds.left;
    const distRight = arena.bounds.right - opp.x;
    const distBottom = arena.bounds.bottom - opp.y;
    if (distBottom > 120 && opp.y < arena.bounds.bottom - 140) {
      dirX = distLeft < distRight ? -0.42 : 0.42;
      dirY = 0.91;
    } else {
      dirX = distLeft < distRight ? -0.94 : 0.94;
      dirY = -0.34;
    }
  }

  const dLen = Math.hypot(dirX, dirY) || 1;
  dirX /= dLen;
  dirY /= dLen;

  const whipBonus = clamp(velMag * 0.16, 0, 340);
  const throwSpeed = clamp((1090 + whipBonus) * f.traits.throwPower, 920, 1600);

  opp.vx = dirX * throwSpeed;
  opp.vy = dirY * throwSpeed;
  opp.grabbedBy = null;
  opp.thrownBy = f.id;
  opp.thrownTimer = 1.05;
  opp.stunTimer = Math.max(opp.stunTimer, 0.4);

  if (dirY > 0.56) {
    opp.gravitySlamActive = true;
  }

  // Отдача бросающего
  f.vx -= dirX * 260;
  f.vy -= dirY * 220;
  triggerSquash(f, 0.84, 1.2, Math.atan2(dirY, dirX));
  triggerSquash(opp, 1.32, 0.72, Math.atan2(dirY, dirX));

  events.push({
    type: "throw",
    fighterId: f.id,
    targetId: opp.id,
    x: opp.x,
    y: opp.y,
    power: f.traits.throwPower,
  });

  releaseGrappleToRetract(f, opp, 0.18);
}

function applyPendulumConstraint(f: Fighter): void {
  const g = f.grapple;
  const dx = f.x - g.tipX;
  const dy = f.y - g.tipY;
  const dist = Math.hypot(dx, dy);
  if (dist > g.ropeLength && dist > 1) {
    const nx = dx / dist;
    const ny = dy / dist;
    // Мягко возвращаем позицию на окружность натянутого троса
    const pullBack = (dist - g.ropeLength) * 0.65;
    f.x -= nx * pullBack;
    f.y -= ny * pullBack;

    // Убираем радиальную скорость от якоря, сохраняя всю тангенциальную инерцию маятника
    const outward = f.vx * nx + f.vy * ny;
    if (outward > 0) {
      f.vx -= nx * outward * 0.96;
      f.vy -= ny * outward * 0.96;
    }
  }
}

function resolveBouncePads(f: Fighter, arena: Arena, events: SimEvent[]): void {
  for (const pad of arena.bouncePads) {
    if (pad.x + pad.w < arena.bounds.left || pad.x > arena.bounds.right) continue;
    const closestX = clamp(f.x, pad.x, pad.x + pad.w);
    const closestY = clamp(f.y, pad.y, pad.y + pad.h);
    const dx = f.x - closestX;
    const dy = f.y - closestY;
    if (dx * dx + dy * dy <= f.radius * f.radius) {
      let nx = 0;
      let ny = 0;
      if (pad.orientation === "up") {
        ny = -1;
        f.y = pad.y - f.radius - 1;
        f.vy = Math.min(-pad.strength, -Math.abs(f.vy) * 1.15);
      } else if (pad.orientation === "down") {
        ny = 1;
        f.y = pad.y + pad.h + f.radius + 1;
        f.vy = Math.max(pad.strength, Math.abs(f.vy) * 1.15);
      } else if (pad.orientation === "right") {
        nx = 1;
        f.x = pad.x + pad.w + f.radius + 1;
        f.vx = Math.max(pad.strength, Math.abs(f.vx) * 1.15);
        f.vy = Math.min(f.vy, -240);
      } else {
        nx = -1;
        f.x = pad.x - f.radius - 1;
        f.vx = Math.min(-pad.strength, -Math.abs(f.vx) * 1.15);
        f.vy = Math.min(f.vy, -240);
      }

      pad.compress = 1;
      f.grounded = false;
      f.gravitySlamActive = false;
      f.metrics.obstacleUses++;
      triggerSquash(f, ny !== 0 ? 0.72 : 1.34, ny !== 0 ? 1.34 : 0.72, 0);
      events.push({
        type: "bounce",
        fighterId: f.id,
        x: closestX,
        y: closestY,
        nx,
        ny,
      });
    }
  }
}

function resolvePlatforms(
  f: Fighter,
  opp: Fighter,
  arena: Arena,
  events: SimEvent[]
): void {
  for (const p of arena.platforms) {
    const minX = Math.max(p.x, arena.bounds.left);
    const maxX = Math.min(p.x + p.w, arena.bounds.right);
    if (maxX <= minX + 6) continue;
    const minY = p.y;
    const maxY = p.y + p.h;

    const closestX = clamp(f.x, minX, maxX);
    const closestY = clamp(f.y, minY, maxY);
    const dx = f.x - closestX;
    const dy = f.y - closestY;
    const distSq = dx * dx + dy * dy;
    if (distSq >= f.radius * f.radius) continue;

    let nx = 0;
    let ny = 0;
    let overlap = 0;

    if (distSq > 1e-4) {
      const dist = Math.sqrt(distSq);
      nx = dx / dist;
      ny = dy / dist;
      overlap = f.radius - dist;
    } else {
      // Центр оказался внутри — выталкиваем по минимальной оси
      const penLeft = f.x - minX;
      const penRight = maxX - f.x;
      const penTop = f.y - minY;
      const penBottom = maxY - f.y;
      const m = Math.min(penLeft, penRight, penTop, penBottom);
      if (m === penTop) {
        ny = -1;
        overlap = penTop + f.radius;
      } else if (m === penBottom) {
        ny = 1;
        overlap = penBottom + f.radius;
      } else if (m === penLeft) {
        nx = -1;
        overlap = penLeft + f.radius;
      } else {
        nx = 1;
        overlap = penRight + f.radius;
      }
    }

    f.x += nx * overlap;
    f.y += ny * overlap;

    const relVx = f.vx - p.vx;
    const relVy = f.vy - p.vy;
    const impact = -(relVx * nx + relVy * ny);

    if (impact > 0) {
      const contactX = closestX;
      const contactY = closestY;
      const bounced = handleSurfaceImpact(
        f,
        opp,
        impact,
        nx,
        ny,
        contactX,
        contactY,
        "platform",
        events
      );
      if (bounced) {
        p.hookFlash = Math.max(p.hookFlash, 0.75);
      }
      if (ny < -0.65) {
        f.grounded = true;
        f.vx += p.vx * 0.08;
      } else if (Math.abs(nx) > 0.7) {
        f.onWall = nx > 0 ? -1 : 1;
      }
    }
  }
}

function resolveArenaBounds(
  f: Fighter,
  opp: Fighter,
  arena: Arena,
  events: SimEvent[],
  emitCosmetics: boolean
): void {
  const b = arena.bounds;
  const r = f.radius;

  // Пол
  if (f.y + r > b.bottom) {
    f.y = b.bottom - r;
    const impact = f.vy;
    if (impact > 0) {
      handleSurfaceImpact(f, opp, impact, 0, -1, f.x, b.bottom, "floor", events);
      if (emitCosmetics && impact > 260 && impact <= 520) {
        for (let k = 0; k < 3; k++) {
          events.push({
            type: "dust",
            x: f.x + (Math.random() - 0.5) * 18,
            y: b.bottom - 2,
            vx: (Math.random() - 0.5) * 150,
            vy: -40 - Math.random() * 80,
          });
        }
      }
    }
    f.grounded = true;
  }

  // Потолок
  if (f.y - r < b.top) {
    f.y = b.top + r;
    const impact = -f.vy;
    if (impact > 0) {
      handleSurfaceImpact(f, opp, impact, 0, 1, f.x, b.top, "ceiling", events);
    }
  }

  // Левая стена
  if (f.x - r < b.left) {
    f.x = b.left + r;
    const impact = -f.vx;
    if (impact > 0) {
      handleSurfaceImpact(f, opp, impact, 1, 0, b.left, f.y, "wall", events);
    }
    f.onWall = -1;
  }

  // Правая стена
  if (f.x + r > b.right) {
    f.x = b.right - r;
    const impact = f.vx;
    if (impact > 0) {
      handleSurfaceImpact(f, opp, impact, -1, 0, b.right, f.y, "wall", events);
    }
    f.onWall = 1;
  }
}

function handleSurfaceImpact(
  f: Fighter,
  opp: Fighter,
  impactSpeed: number,
  nx: number,
  ny: number,
  cx: number,
  cy: number,
  surface: "floor" | "wall" | "ceiling" | "platform",
  events: SimEvent[]
): boolean {
  const isHostile = f.thrownTimer > 0 || f.grabbedBy !== null;
  const isGravityDive = f.gravitySlamActive && ny < -0.55;
  const attacker = isHostile && f.thrownBy !== null ? opp : null;

  let didSlam = false;

  // Сценарий А: Боец сам выполнил гравитационный удар об пол/платформу (создаёт ударную волну!)
  if (isGravityDive && !isHostile && impactSpeed > 440) {
    f.gravitySlamActive = false;
    const waveRadius = 195 * f.traits.gravitySlam;
    const distToOpp = Math.hypot(opp.x - cx, opp.y - cy);
    events.push({
      type: "gravity_wave",
      attackerId: f.id,
      x: cx,
      y: cy,
      radius: waveRadius,
    });
    triggerSquash(f, 1.44, 0.62, 0);

    if (distToOpp <= waveRadius + opp.radius && opp.slamCooldown <= 0) {
      const falloff = 1 - clamp(distToOpp / (waveRadius + opp.radius + 40), 0, 0.65);
      const dmg = Math.round(clamp(20 * f.traits.gravitySlam * falloff, 8, 30));
      applyDamage(opp, f, dmg, true, true, cx, cy, events);
      const pushX = opp.x - cx;
      const pushY = Math.min(-0.65, opp.y - cy);
      const pd = Math.hypot(pushX, pushY) || 1;
      opp.vx += (pushX / pd) * 860 * falloff * f.traits.gravitySlam;
      opp.vy += -680 * falloff * f.traits.gravitySlam;
      opp.thrownBy = f.id;
      opp.thrownTimer = 0.7;
      opp.stunTimer = Math.max(opp.stunTimer, 0.34);
      opp.slamCooldown = 0.2;
      events.push({
        type: "slam",
        victimId: opp.id,
        attackerId: f.id,
        x: opp.x,
        y: opp.y,
        nx: 0,
        ny: -1,
        damage: dmg,
        intensity: clamp(0.85 * falloff * f.traits.gravitySlam, 0.55, 1.25),
        isGravity: true,
        surface,
      });
    } else {
      events.push({
        type: "slam",
        victimId: f.id,
        attackerId: null,
        x: cx,
        y: cy,
        nx,
        ny,
        damage: 0,
        intensity: 0.7,
        isGravity: true,
        surface,
      });
    }
    f.vy = -impactSpeed * 0.2;
    return true;
  }

  // Сценарий Б: Врага впечатали в стену / пол / потолок / платформу (броском или прямо в захвате)
  if (isHostile && attacker && impactSpeed > 470 && f.slamCooldown <= 0) {
    const powerScale = 0.58 + attacker.traits.throwPower * 0.42;
    const isGravHit = isGravityDive || (ny < -0.6 && impactSpeed > 940);
    const gravScale = isGravHit ? 1 + (attacker.traits.gravitySlam - 0.75) * 0.45 : 1;
    const damage = Math.round(clamp((impactSpeed - 370) * 0.036 * powerScale * gravScale, 7, 36));
    const intensity = clamp((impactSpeed - 380) / 860, 0.35, 1.32);

    applyDamage(f, attacker, damage, true, isGravHit, cx, cy, events);
    f.slamCooldown = 0.18;
    f.stunTimer = Math.max(f.stunTimer, clamp(0.24 + intensity * 0.26, 0.24, 0.56));
    f.gravitySlamActive = false;

    const angle = Math.atan2(ny, nx);
    triggerSquash(f, 0.6, 1.46, angle);

    if (isGravHit) {
      events.push({
        type: "gravity_wave",
        attackerId: attacker.id,
        x: cx,
        y: cy,
        radius: 175 * attacker.traits.gravitySlam,
      });
    }

    events.push({
      type: "slam",
      victimId: f.id,
      attackerId: attacker.id,
      x: cx,
      y: cy,
      nx,
      ny,
      damage,
      intensity,
      isGravity: isGravHit,
      surface,
    });
    didSlam = true;
  } else if (!isHostile && impactSpeed > 1060 && f.slamCooldown <= 0) {
    // Сценарий В: Сверхжёсткий собственный удар об стену (небольшой штраф за неосторожность)
    const selfDmg = Math.round(clamp((impactSpeed - 1000) * 0.015, 2, 7));
    f.hp = Math.max(1, f.hp - selfDmg); // Самоудар не добивает, оставляя зрелищный шанс
    f.metrics.wallSelfDamage += selfDmg;
    f.hitFlash = 0.55;
    f.slamCooldown = 0.25;
    f.gravitySlamActive = false;
    triggerSquash(f, 0.74, 1.28, Math.atan2(ny, nx));
    events.push({
      type: "slam",
      victimId: f.id,
      attackerId: null,
      x: cx,
      y: cy,
      nx,
      ny,
      damage: selfDmg,
      intensity: 0.45,
      isGravity: false,
      surface,
    });
    didSlam = true;
  } else if (impactSpeed > 260) {
    f.gravitySlamActive = false;
    const compress = clamp(impactSpeed / 1400, 0.08, 0.26);
    triggerSquash(f, 1 - compress, 1 + compress * 1.15, Math.atan2(ny, nx));
  }

  // Упругий отскок от поверхности
  const restitution = didSlam ? (isGravityDive ? 0.34 : 0.5) : isHostile ? 0.44 : 0.22;
  const vDot = f.vx * nx + f.vy * ny;
  if (vDot < 0) {
    f.vx -= (1 + restitution) * vDot * nx;
    f.vy -= (1 + restitution) * vDot * ny;
    if (Math.abs(f.vy) < 42 && ny < -0.7 && !didSlam) {
      f.vy = 0;
    }
  }

  return didSlam;
}

function resolveFighterCollision(a: Fighter, b: Fighter, events: SimEvent[]): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = a.radius + b.radius;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || distSq < 1e-6) return;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  a.x -= nx * overlap * 0.5;
  a.y -= ny * overlap * 0.5;
  b.x += nx * overlap * 0.5;
  b.y += ny * overlap * 0.5;

  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal > 0) return;

  const closing = -velAlongNormal;
  const restitution = 0.72;
  const impulse = (-(1 + restitution) * velAlongNormal) * 0.5;

  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;

  // Скоростной таран (вознаграждает разгон на маятнике!)
  const inGrab = a.grabbedBy !== null || b.grabbedBy !== null;
  if (!inGrab && closing > 510) {
    const speedA = Math.hypot(a.vx, a.vy);
    const speedB = Math.hypot(b.vx, b.vy);
    const attacker = speedA >= speedB ? a : b;
    const victim = attacker === a ? b : a;
    if (victim.invulnTimer <= 0) {
      const dmg = Math.round(clamp((closing - 450) * 0.022, 5, 17));
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      applyDamage(victim, attacker, dmg, false, false, mx, my, events);
      attacker.metrics.ramsLanded++;
      victim.invulnTimer = 0.24;
      victim.stunTimer = Math.max(victim.stunTimer, 0.22);
      victim.thrownBy = attacker.id;
      victim.thrownTimer = 0.55;
      const pushSign = victim === b ? 1 : -1;
      victim.vx += pushSign * nx * 240;
      victim.vy += pushSign * ny * 200 - 90;
      triggerSquash(victim, 0.72, 1.32, Math.atan2(ny, nx));
      events.push({
        type: "ram",
        victimId: victim.id,
        attackerId: attacker.id,
        x: mx,
        y: my,
        damage: dmg,
        intensity: clamp((closing - 460) / 720, 0.35, 1.0),
      });
    }
  }
}

function applyDamage(
  victim: Fighter,
  attacker: Fighter,
  damage: number,
  isSlam: boolean,
  isGravity: boolean,
  x: number,
  y: number,
  events: SimEvent[]
): void {
  if (victim.hp <= 0 || damage <= 0) return;
  const prevHp = victim.hp;
  victim.hp = Math.max(0, victim.hp - damage);
  const actual = prevHp - victim.hp;
  victim.hitFlash = 1;
  victim.metrics.damageTaken += actual;
  attacker.metrics.damageDealt += actual;
  if (isSlam) attacker.metrics.slamsLanded++;
  if (isGravity) attacker.metrics.gravitySlamHits++;

  if (prevHp > 0 && victim.hp <= 0) {
    events.push({
      type: "ko",
      winnerId: attacker.id,
      loserId: victim.id,
      x,
      y,
    });
  }
}

function updateVisualSecondary(
  f: Fighter,
  opp: Fighter,
  gravity: number,
  dt: number,
  emitCosmetics: boolean
): void {
  // Направление взгляда
  let lookX = opp.x - f.x;
  let lookY = opp.y - f.y;
  if (f.grapple.mode !== "idle") {
    lookX = f.grapple.tipX - f.x;
    lookY = f.grapple.tipY - f.y;
  } else if (f.isPlayer) {
    lookX = f.aimX - f.x;
    lookY = f.aimY - f.y;
  }
  const ld = Math.hypot(lookX, lookY) || 1;
  f.facingX += (lookX / ld - f.facingX) * Math.min(1, dt * 14);
  f.facingY += (lookY / ld - f.facingY) * Math.min(1, dt * 14);

  // Вращение тела при оглушении / полёте после броска
  if (f.stunTimer > 0.05 || f.thrownTimer > 0.25) {
    f.spinAngle += (f.vx >= 0 ? 1 : -1) * Math.min(18, Math.hypot(f.vx, f.vy) * 0.018) * dt;
  } else {
    f.spinAngle *= Math.pow(0.76, dt * 60);
  }

  // Кинетическая лента / шарф (цепочка точек с дистанционными ограничениями)
  const anchorX = f.x - f.facingX * 8;
  const anchorY = f.y - 6;
  f.ribbon[0].x = anchorX;
  f.ribbon[0].y = anchorY;
  for (let i = 1; i < f.ribbon.length; i++) {
    const node = f.ribbon[i];
    const prev = f.ribbon[i - 1];
    node.y += gravity * 0.00028 * (dt * 60);
    node.x -= f.facingX * 0.35;
    const dx = node.x - prev.x;
    const dy = node.y - prev.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > RIBBON_SEG_LEN) {
      node.x = prev.x + (dx / dist) * RIBBON_SEG_LEN;
      node.y = prev.y + (dy / dist) * RIBBON_SEG_LEN;
    }
  }

  // Скоростные призрачные силуэты
  if (!emitCosmetics) return;
  const speed = Math.hypot(f.vx, f.vy);
  if (speed > 760 || f.thrownTimer > 0.1 || f.gravitySlamActive) {
    f.ghostTimer -= dt;
    if (f.ghostTimer <= 0) {
      f.ghostTimer = 0.032;
      f.afterimages.push({
        x: f.x,
        y: f.y,
        scaleX: f.squashX,
        scaleY: f.squashY,
        angle: Math.atan2(f.vy, f.vx),
        alpha: f.gravitySlamActive ? 0.42 : 0.26,
      });
      if (f.afterimages.length > 7) {
        f.afterimages.shift();
      }
    }
  }
}

export function getThrowPreviewVector(f: Fighter, opp: Fighter): Vec2 {
  const g = f.grapple;
  const aimDx = f.aimX - f.x;
  const aimDy = f.aimY - f.y;
  const aimDist = Math.hypot(aimDx, aimDy);
  const velMag = Math.hypot(g.aimVelX, g.aimVelY);

  let dx = aimDist > 4 ? aimDx / aimDist : opp.x - f.x;
  let dy = aimDist > 4 ? aimDy / aimDist : opp.y - f.y;
  if (velMag > 340) {
    const vNx = g.aimVelX / velMag;
    const vNy = g.aimVelY / velMag;
    const w = clamp(velMag / 1600, 0.15, 0.5);
    dx = dx * (1 - w) + vNx * w;
    dy = dy * (1 - w) + vNy * w;
  }
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}
