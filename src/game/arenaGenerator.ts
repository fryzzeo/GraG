import {
  type Arena,
  type ArenaThemeId,
  type BoostZone,
  type BounceOrientation,
  type BouncePad,
  type ClosingWallsConfig,
  type Platform,
  WALL_THICKNESS,
  WORLD_H,
  WORLD_W,
} from "./types";

const BASE_GRAVITY = 1120;

const THEMES: ArenaThemeId[] = [
  "monolith",
  "cascade",
  "pendulum",
  "press",
  "resonance",
  "slipstream",
  "citadel",
  "vault",
];

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRange(rng: () => number, min: number, max: number): number {
  return min + (max - min) * rng();
}

function makePlatform(
  id: number,
  x: number,
  y: number,
  w: number,
  h: number,
  opts?: Partial<Pick<Platform, "moveAmpX" | "moveAmpY" | "moveSpeed" | "movePhase">>
): Platform {
  return {
    id,
    x,
    y,
    w,
    h,
    baseX: x,
    baseY: y,
    moveAmpX: opts?.moveAmpX ?? 0,
    moveAmpY: opts?.moveAmpY ?? 0,
    moveSpeed: opts?.moveSpeed ?? 0,
    movePhase: opts?.movePhase ?? 0,
    vx: 0,
    vy: 0,
    hookFlash: 0,
  };
}

function makeBouncePad(
  id: number,
  x: number,
  y: number,
  w: number,
  h: number,
  orientation: BounceOrientation,
  strength = 1080
): BouncePad {
  return {
    id,
    x,
    y,
    w,
    h,
    orientation,
    strength,
    compress: 0,
  };
}

function makeBoostZone(
  id: number,
  x: number,
  y: number,
  w: number,
  h: number,
  dirX: number,
  dirY: number,
  force = 2400
): BoostZone {
  const len = Math.hypot(dirX, dirY) || 1;
  return {
    id,
    x,
    y,
    w,
    h,
    dirX: dirX / len,
    dirY: dirY / len,
    force,
  };
}

export function generateArena(roundNumber: number, previousTheme?: ArenaThemeId): Arena {
  const seed = ((roundNumber * 2654435761) ^ Math.floor(Math.random() * 1_000_000)) >>> 0;
  const rng = createRng(seed);

  const candidates = THEMES.filter((t) => t !== previousTheme);
  // В первом раунде даём эффектную и читаемую арену с платформами, батутом и простором
  const themeId: ArenaThemeId =
    roundNumber === 1
      ? rng() < 0.5
        ? "cascade"
        : "pendulum"
      : candidates[Math.floor(rng() * candidates.length)];

  const left = WALL_THICKNESS;
  const right = WORLD_W - WALL_THICKNESS;
  const top = WALL_THICKNESS;
  const bottom = WORLD_H - WALL_THICKNESS;
  const cx = WORLD_W / 2;

  const platforms: Platform[] = [];
  const bouncePads: BouncePad[] = [];
  const boostZones: BoostZone[] = [];

  let nextPlatId = 1;
  let nextPadId = 1;
  let nextZoneId = 1;

  let name = "Монолит";
  let modifierLabel = "Стандарт";
  let gravity = BASE_GRAVITY;
  let gravityLabel = "1.0G";

  // Редкая вариация гравитации для разнообразия эволюции
  const gravRoll = rng();
  if (roundNumber > 1 && gravRoll < 0.16) {
    gravity = 790;
    gravityLabel = "0.7G";
  } else if (roundNumber > 1 && gravRoll > 0.87) {
    gravity = 1420;
    gravityLabel = "1.3G";
  }

  const closingWalls: ClosingWallsConfig = {
    enabled: false,
    startDelay: 4.5,
    speed: 24,
    minGap: 400,
    offset: 0,
  };

  let spawnOffsetY = 0;

  switch (themeId) {
    case "monolith": {
      name = "Монолит";
      modifierLabel = "Опорные блоки";
      const pillarH = Math.round(pickRange(rng, 130, 175));
      const pillarY = Math.round(pickRange(rng, 255, 315));
      // Центральный подвесной монолит
      platforms.push(makePlatform(nextPlatId++, cx - 28, pillarY, 56, pillarH));
      // Две верхние симметричные площадки для зацепа
      const topY = Math.round(pickRange(rng, 185, 225));
      const sideOffset = Math.round(pickRange(rng, 275, 340));
      platforms.push(makePlatform(nextPlatId++, cx - sideOffset - 130, topY, 130, 26));
      platforms.push(makePlatform(nextPlatId++, cx + sideOffset, topY, 130, 26));
      // Центральный батут под монолитом
      bouncePads.push(makeBouncePad(nextPadId++, cx - 80, bottom - 16, 160, 16, "up", 1140));
      break;
    }

    case "cascade": {
      name = "Каскад";
      modifierLabel = "Платформы и батуты";
      const midW = Math.round(pickRange(rng, 190, 240));
      const midY = Math.round(pickRange(rng, 250, 300));
      platforms.push(makePlatform(nextPlatId++, cx - midW / 2, midY, midW, 28));

      const lowY = Math.round(pickRange(rng, 455, 495));
      const lowX = Math.round(pickRange(rng, 190, 245));
      platforms.push(makePlatform(nextPlatId++, left + lowX, lowY, 155, 26));
      platforms.push(makePlatform(nextPlatId++, right - lowX - 155, lowY, 155, 26));

      // Батуты по центру и в углах
      bouncePads.push(makeBouncePad(nextPadId++, cx - 68, bottom - 16, 136, 16, "up", 1120));
      bouncePads.push(makeBouncePad(nextPadId++, left, 270, 16, 120, "right", 1040));
      bouncePads.push(makeBouncePad(nextPadId++, right - 16, 270, 16, 120, "left", 1040));
      break;
    }

    case "pendulum": {
      name = "Маятник";
      modifierLabel = "Подвижные якоря";
      const speed = pickRange(rng, 1.15, 1.65);
      // Центральный парящий якорь
      platforms.push(
        makePlatform(nextPlatId++, cx - 42, 230, 84, 34, {
          moveAmpX: 110,
          moveSpeed: speed,
          movePhase: 0,
        })
      );
      // Боковые вертикально качающиеся блоки
      const sideX = Math.round(pickRange(rng, 280, 345));
      platforms.push(
        makePlatform(nextPlatId++, cx - sideX - 95, 360, 95, 26, {
          moveAmpY: 85,
          moveSpeed: speed * 1.15,
          movePhase: Math.PI * 0.5,
        })
      );
      platforms.push(
        makePlatform(nextPlatId++, cx + sideX, 360, 95, 26, {
          moveAmpY: 85,
          moveSpeed: speed * 1.15,
          movePhase: Math.PI * 1.5,
        })
      );
      // Две восходящие воздушные струи у краёв
      boostZones.push(makeBoostZone(nextZoneId++, left + 52, 240, 82, 320, 0.22, -1, 2350));
      boostZones.push(makeBoostZone(nextZoneId++, right - 134, 240, 82, 320, -0.22, -1, 2350));
      break;
    }

    case "press": {
      name = "Пресс";
      modifierLabel = "Сужающиеся стены";
      closingWalls.enabled = true;
      closingWalls.startDelay = 2.6;
      closingWalls.speed = 29;
      closingWalls.minGap = 400;
      // Только компактные платформы строго внутри безопасного центрального коридора
      platforms.push(makePlatform(nextPlatId++, cx - 105, 225, 210, 26));
      platforms.push(
        makePlatform(nextPlatId++, cx - 64, 420, 128, 24, {
          moveAmpY: 42,
          moveSpeed: 1.4,
          movePhase: rng() * Math.PI * 2,
        })
      );
      bouncePads.push(makeBouncePad(nextPadId++, cx - 72, bottom - 16, 144, 16, "up", 1090));
      break;
    }

    case "resonance": {
      name = "Резонанс";
      modifierLabel = "Батутная камера";
      // Батуты на полу
      bouncePads.push(makeBouncePad(nextPadId++, left + 130, bottom - 16, 160, 16, "up", 1180));
      bouncePads.push(makeBouncePad(nextPadId++, cx - 80, bottom - 16, 160, 16, "up", 1220));
      bouncePads.push(makeBouncePad(nextPadId++, right - 290, bottom - 16, 160, 16, "up", 1180));
      // Боковые отражатели
      bouncePads.push(makeBouncePad(nextPadId++, left, 220, 16, 165, "right", 1120));
      bouncePads.push(makeBouncePad(nextPadId++, right - 16, 220, 16, 165, "left", 1120));
      // Два высоких якоря-уступа
      platforms.push(makePlatform(nextPlatId++, cx - 250, 200, 120, 26));
      platforms.push(makePlatform(nextPlatId++, cx + 130, 200, 120, 26));
      // Потолочный отбойник по центру
      bouncePads.push(makeBouncePad(nextPadId++, cx - 95, top, 190, 16, "down", 980));
      spawnOffsetY = -110;
      break;
    }

    case "slipstream": {
      name = "Поток";
      modifierLabel = "Зоны ускорения";
      const invert = rng() < 0.5 ? 1 : -1;
      // Центральный вертикальный восходящий канал
      boostZones.push(makeBoostZone(nextZoneId++, cx - 66, 140, 132, 460, 0, -1, 2550));
      // Верхний горизонтальный встречный поток
      boostZones.push(makeBoostZone(nextZoneId++, 240, 118, 800, 86, invert, 0.08, 2250));
      // Нижние встречные потоки к центру
      boostZones.push(makeBoostZone(nextZoneId++, left + 40, 505, 310, 96, 1, -0.25, 2200));
      boostZones.push(makeBoostZone(nextZoneId++, right - 350, 505, 310, 96, -1, -0.25, 2200));
      // Два опорных узла
      platforms.push(makePlatform(nextPlatId++, cx - 320, 325, 110, 30));
      platforms.push(makePlatform(nextPlatId++, cx + 210, 325, 110, 30));
      break;
    }

    case "citadel": {
      name = "Крепость";
      modifierLabel = "Узлы и укрытия";
      // Четыре угловых ступени для стремительных бросков
      platforms.push(makePlatform(nextPlatId++, left + 165, 240, 150, 26));
      platforms.push(makePlatform(nextPlatId++, right - 315, 240, 150, 26));
      platforms.push(makePlatform(nextPlatId++, cx - 235, 445, 140, 26));
      platforms.push(makePlatform(nextPlatId++, cx + 95, 445, 140, 26));
      // Верхняя балка
      platforms.push(makePlatform(nextPlatId++, cx - 90, 145, 180, 22));
      // Центральный ускоритель вверх
      boostZones.push(makeBoostZone(nextZoneId++, cx - 50, 250, 100, 290, 0, -1, 2450));
      break;
    }

    case "vault": {
      name = "Свод";
      modifierLabel = "Пресс и ускорение";
      closingWalls.enabled = true;
      closingWalls.startDelay = 5.0;
      closingWalls.speed = 23;
      closingWalls.minGap = 430;
      // Две компактные подвижные платформы
      platforms.push(
        makePlatform(nextPlatId++, cx - 120, 260, 240, 24, {
          moveAmpY: 36,
          moveSpeed: 1.2,
          movePhase: 0,
        })
      );
      platforms.push(makePlatform(nextPlatId++, cx - 24, 430, 48, 120));
      // Боковые вертикальные ускорители
      boostZones.push(makeBoostZone(nextZoneId++, cx - 185, 340, 82, 230, 0.25, -1, 2450));
      boostZones.push(makeBoostZone(nextZoneId++, cx + 103, 340, 82, 230, -0.25, -1, 2450));
      break;
    }
  }

  // Если не выбран режим с сужающимися стенами, в 16% раундов (после 2-го) включаем позднее сужение
  if (!closingWalls.enabled && roundNumber >= 3 && rng() < 0.16) {
    closingWalls.enabled = true;
    closingWalls.startDelay = 7.5;
    closingWalls.speed = 22;
    closingWalls.minGap = 720;
    modifierLabel = `${modifierLabel} · Сужение`;
  }

  if (gravityLabel !== "1.0G") {
    modifierLabel = `${modifierLabel} · ${gravityLabel}`;
  }

  // Гарантированно безопасные точки появления бойцов
  const spawnY = Math.min(bottom - 72, Math.max(top + 140, 400 + spawnOffsetY));
  const spawnDist = closingWalls.enabled ? 145 : 300;
  const spawns: [{ x: number; y: number }, { x: number; y: number }] = [
    findSafeSpawn(cx - spawnDist, spawnY, platforms, { left, right, top, bottom }),
    findSafeSpawn(cx + spawnDist, spawnY, platforms, { left, right, top, bottom }),
  ];

  return {
    seed,
    themeId,
    name,
    modifierLabel,
    gravity,
    gravityLabel,
    bounds: { left, right, top, bottom },
    closingWalls,
    platforms,
    bouncePads,
    boostZones,
    spawns,
    time: 0,
    crumbleTimer: 0,
  };
}

function findSafeSpawn(
  x: number,
  y: number,
  platforms: Platform[],
  bounds: Arena["bounds"]
): { x: number; y: number } {
  const margin = 38;
  let sx = Math.max(bounds.left + 80, Math.min(bounds.right - 80, x));
  let sy = Math.max(bounds.top + 80, Math.min(bounds.bottom - 65, y));

  for (let attempt = 0; attempt < 12; attempt++) {
    let blocked = false;
    for (const p of platforms) {
      if (
        sx + margin > p.x - Math.abs(p.moveAmpX) &&
        sx - margin < p.x + p.w + Math.abs(p.moveAmpX) &&
        sy + margin > p.y - Math.abs(p.moveAmpY) &&
        sy - margin < p.y + p.h + Math.abs(p.moveAmpY)
      ) {
        blocked = true;
        sy -= 54;
        if (sy < bounds.top + 85) {
          sy = bounds.bottom - 95;
          sx += attempt % 2 === 0 ? 48 : -48;
        }
        break;
      }
    }
    if (!blocked) break;
  }

  return { x: sx, y: sy };
}

export function updateArena(arena: Arena, dt: number): void {
  arena.time += dt;

  // Сужающиеся стены
  if (arena.closingWalls.enabled && arena.time >= arena.closingWalls.startDelay) {
    const maxOffset = Math.max(
      0,
      (WORLD_W - WALL_THICKNESS * 2 - arena.closingWalls.minGap) * 0.5
    );
    if (arena.closingWalls.offset < maxOffset) {
      arena.closingWalls.offset = Math.min(
        maxOffset,
        arena.closingWalls.offset + arena.closingWalls.speed * dt
      );
      arena.crumbleTimer += dt;
    }
  }

  arena.bounds.left = WALL_THICKNESS + arena.closingWalls.offset;
  arena.bounds.right = WORLD_W - WALL_THICKNESS - arena.closingWalls.offset;

  // Боковые батуты синхронно смещаются вместе с сужающимися стенами
  if (arena.closingWalls.enabled) {
    for (const pad of arena.bouncePads) {
      if (pad.orientation === "right") {
        pad.x = arena.bounds.left;
      } else if (pad.orientation === "left") {
        pad.x = arena.bounds.right - pad.w;
      }
    }
  }

  // Подвижные платформы и затухание вспышки зацепа
  for (const p of arena.platforms) {
    const prevX = p.x;
    const prevY = p.y;
    if (p.moveAmpX !== 0 || p.moveAmpY !== 0) {
      const phase = arena.time * p.moveSpeed + p.movePhase;
      p.x = p.baseX + Math.sin(phase) * p.moveAmpX;
      p.y = p.baseY + Math.sin(phase) * p.moveAmpY;
    }
    p.vx = dt > 0 ? (p.x - prevX) / dt : 0;
    p.vy = dt > 0 ? (p.y - prevY) / dt : 0;
    if (p.hookFlash > 0) {
      p.hookFlash = Math.max(0, p.hookFlash - dt * 3.8);
    }
  }

  // Пружинный отскок батутов
  for (const pad of arena.bouncePads) {
    if (pad.compress > 0) {
      pad.compress = Math.max(0, pad.compress - dt * 5.2);
    }
  }
}
