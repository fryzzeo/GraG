import { getThrowPreviewVector, MAX_GRAB_HOLD } from "./physics";
import {
  type Arena,
  type BoostZone,
  type BouncePad,
  type Fighter,
  type FloatingText,
  type GameMode,
  type GlassShard,
  type ImpactDecal,
  type Particle,
  type Platform,
  type Shockwave,
  type SimEvent,
  type SimSpeed,
  type Vec2,
  type ViewportTransform,
  WALL_THICKNESS,
  WORLD_H,
  WORLD_W,
} from "./types";

const MAX_PARTICLES = 110;
const MAX_SHARDS = 42;
const MAX_SHOCKWAVES = 16;
const MAX_DECALS = 20;
const MAX_TEXTS = 14;

export interface VfxState {
  particles: Particle[];
  shards: GlassShard[];
  shockwaves: Shockwave[];
  decals: ImpactDecal[];
  texts: FloatingText[];
  shake: number;
  shakeX: number;
  shakeY: number;
  shakeAngle: number;
  zoom: number;
  targetZoom: number;
  flashAlpha: number;
  invertFlash: number;
  transitionAlpha: number;
  roundIntroTimer: number;
}

export function createVfxState(): VfxState {
  return {
    particles: [],
    shards: [],
    shockwaves: [],
    decals: [],
    texts: [],
    shake: 0,
    shakeX: 0,
    shakeY: 0,
    shakeAngle: 0,
    zoom: 1,
    targetZoom: 1,
    flashAlpha: 0,
    invertFlash: 0,
    transitionAlpha: 0,
    roundIntroTimer: 3.4,
  };
}

export function resetVfxForRound(vfx: VfxState, showTransition: boolean): void {
  vfx.decals.length = 0;
  vfx.particles.length = 0;
  vfx.shards.length = 0;
  vfx.shockwaves.length = 0;
  vfx.texts.length = 0;
  vfx.shake = 0;
  vfx.flashAlpha = 0;
  vfx.invertFlash = 0;
  vfx.zoom = showTransition ? 1.035 : 1;
  vfx.targetZoom = 1;
  vfx.transitionAlpha = showTransition ? 0.85 : 0;
  vfx.roundIntroTimer = 3.2;
}

function pushCapped<T>(arr: T[], item: T, limit: number): void {
  if (arr.length >= limit) arr.shift();
  arr.push(item);
}

export function spawnVfxFromEvent(vfx: VfxState, ev: SimEvent): void {
  switch (ev.type) {
    case "dust": {
      pushCapped(
        vfx.particles,
        {
          x: ev.x,
          y: ev.y,
          vx: ev.vx,
          vy: ev.vy,
          size: 2.2 + Math.random() * 3.8,
          alpha: 0.42 + Math.random() * 0.25,
          life: 0,
          maxLife: 0.28 + Math.random() * 0.22,
          kind: "dust",
          shade: 185 + Math.floor(Math.random() * 60),
          gravity: -20,
          drag: 0.92,
        },
        MAX_PARTICLES
      );
      break;
    }

    case "grapple_anchor": {
      pushCapped(
        vfx.shockwaves,
        {
          x: ev.x,
          y: ev.y,
          radius: 4,
          maxRadius: 34,
          lineWidth: 1.8,
          life: 0,
          maxLife: 0.22,
          alpha: 0.72,
          doubleRing: false,
        },
        MAX_SHOCKWAVES
      );
      const baseAngle = Math.atan2(ev.ny, ev.nx);
      for (let i = 0; i < 8; i++) {
        const a = baseAngle + (Math.random() - 0.5) * 1.9;
        const spd = 140 + Math.random() * 310;
        pushCapped(
          vfx.particles,
          {
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            size: 1.6 + Math.random() * 1.8,
            alpha: 0.95,
            life: 0,
            maxLife: 0.2 + Math.random() * 0.16,
            kind: "spark",
            shade: 245,
            gravity: 480,
            drag: 0.95,
          },
          MAX_PARTICLES
        );
      }
      vfx.shake = Math.max(vfx.shake, 2.2);
      break;
    }

    case "grapple_grab": {
      pushCapped(
        vfx.shockwaves,
        {
          x: ev.x,
          y: ev.y,
          radius: 8,
          maxRadius: 56,
          lineWidth: 2.4,
          life: 0,
          maxLife: 0.26,
          alpha: 0.88,
          doubleRing: true,
        },
        MAX_SHOCKWAVES
      );
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
        const spd = 160 + Math.random() * 240;
        pushCapped(
          vfx.particles,
          {
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            size: 1.8,
            alpha: 0.9,
            life: 0,
            maxLife: 0.22 + Math.random() * 0.12,
            kind: "streak",
            shade: 255,
            gravity: 120,
            drag: 0.91,
          },
          MAX_PARTICLES
        );
      }
      vfx.shake = Math.max(vfx.shake, 4.2);
      break;
    }

    case "grapple_clash": {
      pushCapped(
        vfx.shockwaves,
        {
          x: ev.x,
          y: ev.y,
          radius: 6,
          maxRadius: 88,
          lineWidth: 2.8,
          life: 0,
          maxLife: 0.34,
          alpha: 0.95,
          doubleRing: true,
        },
        MAX_SHOCKWAVES
      );
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 220 + Math.random() * 440;
        pushCapped(
          vfx.particles,
          {
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            size: 2.2,
            alpha: 1,
            life: 0,
            maxLife: 0.28 + Math.random() * 0.18,
            kind: "streak",
            shade: 255,
            gravity: 220,
            drag: 0.93,
          },
          MAX_PARTICLES
        );
      }
      pushCapped(
        vfx.texts,
        {
          x: ev.x,
          y: ev.y - 26,
          vy: -55,
          text: "ПАРИРОВАНИЕ",
          scale: 0.92,
          life: 0,
          maxLife: 0.72,
          bright: true,
        },
        MAX_TEXTS
      );
      vfx.shake = Math.max(vfx.shake, 8);
      vfx.flashAlpha = Math.max(vfx.flashAlpha, 0.12);
      break;
    }

    case "throw": {
      pushCapped(
        vfx.shockwaves,
        {
          x: ev.x,
          y: ev.y,
          radius: 12,
          maxRadius: 72 * ev.power,
          lineWidth: 2,
          life: 0,
          maxLife: 0.25,
          alpha: 0.65,
          doubleRing: false,
        },
        MAX_SHOCKWAVES
      );
      vfx.shake = Math.max(vfx.shake, 4.5 * ev.power);
      break;
    }

    case "slam": {
      const k = ev.intensity;
      const baseAngle = Math.atan2(ev.ny, ev.nx);

      // Трещина на поверхности удара
      if (ev.damage >= 5 || ev.isGravity) {
        const branchCount = Math.min(7, 3 + Math.floor(k * 3.5));
        const branches = Array.from({ length: branchCount }, (_, idx) => ({
          angle:
            baseAngle +
            Math.PI +
            ((idx - (branchCount - 1) / 2) * 0.42) +
            (Math.random() - 0.5) * 0.25,
          len: (18 + Math.random() * 34) * (0.75 + k * 0.6),
          midOffset: (Math.random() - 0.5) * 14,
        }));
        pushCapped(
          vfx.decals,
          {
            x: ev.x,
            y: ev.y,
            nx: ev.nx,
            ny: ev.ny,
            size: 26 * (0.8 + k * 0.5),
            life: 0,
            maxLife: 9.5,
            branches,
          },
          MAX_DECALS
        );
      }

      // Ударная волна
      pushCapped(
        vfx.shockwaves,
        {
          x: ev.x,
          y: ev.y,
          radius: 10,
          maxRadius: (ev.isGravity ? 150 : 95) * (0.7 + k * 0.6),
          lineWidth: ev.isGravity ? 3.8 : 2.6,
          life: 0,
          maxLife: ev.isGravity ? 0.44 : 0.34,
          alpha: Math.min(1, 0.72 + k * 0.28),
          doubleRing: k > 0.62 || ev.isGravity,
        },
        MAX_SHOCKWAVES
      );

      // Белые искры
      const sparkCount = Math.min(22, Math.floor(8 + k * 12));
      for (let i = 0; i < sparkCount; i++) {
        const a = baseAngle + (Math.random() - 0.5) * 2.25;
        const spd = (180 + Math.random() * 520) * (0.65 + k * 0.45);
        pushCapped(
          vfx.particles,
          {
            x: ev.x + ev.nx * 3,
            y: ev.y + ev.ny * 3,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            size: 1.8 + Math.random() * 2.4,
            alpha: 1,
            life: 0,
            maxLife: 0.24 + Math.random() * 0.28,
            kind: i % 2 === 0 ? "streak" : "spark",
            shade: 235 + Math.floor(Math.random() * 20),
            gravity: 560,
            drag: 0.94,
          },
          MAX_PARTICLES
        );
      }

      // Клубы пыли
      for (let i = 0; i < 6; i++) {
        const a = baseAngle + (Math.random() - 0.5) * 2.6;
        const spd = 70 + Math.random() * 190 * k;
        pushCapped(
          vfx.particles,
          {
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            size: 5 + Math.random() * 7 * k,
            alpha: 0.35,
            life: 0,
            maxLife: 0.38 + Math.random() * 0.28,
            kind: "dust",
            shade: 195,
            gravity: -30,
            drag: 0.9,
          },
          MAX_PARTICLES
        );
      }

      // Стеклянные осколки при сильных столкновениях
      if (k > 0.45 || ev.isGravity) {
        const shardCount = Math.min(14, Math.floor(5 + k * 8));
        for (let i = 0; i < shardCount; i++) {
          const a = baseAngle + (Math.random() - 0.5) * 2.2;
          const spd = (200 + Math.random() * 540) * (0.7 + k * 0.45);
          pushCapped(
            vfx.shards,
            {
              x: ev.x + ev.nx * 4,
              y: ev.y + ev.ny * 4,
              vx: Math.cos(a) * spd,
              vy: Math.sin(a) * spd - 60,
              angle: Math.random() * Math.PI * 2,
              vAngle: (Math.random() - 0.5) * 18,
              size: 4 + Math.random() * 7.5 * (0.7 + k * 0.35),
              ratio: 0.32 + Math.random() * 0.45,
              life: 0,
              maxLife: 0.55 + Math.random() * 0.45,
              shade: 210 + Math.floor(Math.random() * 45),
            },
            MAX_SHARDS
          );
        }
      }

      // Тряска камеры, микро-зум и вспышка
      vfx.shake = Math.max(vfx.shake, (ev.isGravity ? 15 : 11.5) * k);
      if (k > 0.68 || ev.isGravity) {
        vfx.zoom = Math.max(vfx.zoom, 1 + Math.min(0.036, k * 0.026));
        vfx.flashAlpha = Math.max(vfx.flashAlpha, Math.min(0.18, k * 0.13));
      }

      // Всплывающий урон
      if (ev.damage > 0) {
        const label = ev.isGravity
          ? "ГРАВИ-УДАР"
          : ev.damage >= 26
            ? "СОКРУШЕНИЕ"
            : ev.damage >= 18
              ? "УДАР"
              : undefined;
        pushCapped(
          vfx.texts,
          {
            x: ev.x + ev.nx * 24,
            y: ev.y + ev.ny * 24 - 10,
            vy: -72,
            text: `-${ev.damage}`,
            subtext: label,
            scale: Math.min(1.42, 0.88 + ev.damage * 0.017),
            life: 0,
            maxLife: 0.78,
            bright: ev.attackerId !== null,
          },
          MAX_TEXTS
        );
      }
      break;
    }

    case "gravity_wave": {
      pushCapped(
        vfx.shockwaves,
        {
          x: ev.x,
          y: ev.y,
          radius: 14,
          maxRadius: ev.radius,
          lineWidth: 3.4,
          life: 0,
          maxLife: 0.48,
          alpha: 0.9,
          doubleRing: true,
        },
        MAX_SHOCKWAVES
      );
      break;
    }

    case "ram": {
      pushCapped(
        vfx.shockwaves,
        {
          x: ev.x,
          y: ev.y,
          radius: 8,
          maxRadius: 68 * ev.intensity,
          lineWidth: 2.2,
          life: 0,
          maxLife: 0.28,
          alpha: 0.82,
          doubleRing: false,
        },
        MAX_SHOCKWAVES
      );
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 180 + Math.random() * 340 * ev.intensity;
        pushCapped(
          vfx.particles,
          {
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            size: 2,
            alpha: 0.95,
            life: 0,
            maxLife: 0.24 + Math.random() * 0.14,
            kind: "streak",
            shade: 250,
            gravity: 260,
            drag: 0.93,
          },
          MAX_PARTICLES
        );
      }
      pushCapped(
        vfx.texts,
        {
          x: ev.x,
          y: ev.y - 22,
          vy: -64,
          text: `-${ev.damage}`,
          subtext: "ТАРАН",
          scale: 0.96,
          life: 0,
          maxLife: 0.66,
          bright: true,
        },
        MAX_TEXTS
      );
      vfx.shake = Math.max(vfx.shake, 7.5 * ev.intensity);
      break;
    }

    case "bounce": {
      pushCapped(
        vfx.shockwaves,
        {
          x: ev.x,
          y: ev.y,
          radius: 6,
          maxRadius: 64,
          lineWidth: 2,
          life: 0,
          maxLife: 0.26,
          alpha: 0.78,
          doubleRing: false,
        },
        MAX_SHOCKWAVES
      );
      const baseAngle = Math.atan2(ev.ny, ev.nx);
      for (let i = 0; i < 7; i++) {
        const a = baseAngle + (Math.random() - 0.5) * 1.4;
        const spd = 150 + Math.random() * 260;
        pushCapped(
          vfx.particles,
          {
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            size: 2,
            alpha: 0.85,
            life: 0,
            maxLife: 0.25,
            kind: "spark",
            shade: 255,
            gravity: 240,
            drag: 0.94,
          },
          MAX_PARTICLES
        );
      }
      vfx.shake = Math.max(vfx.shake, 3.5);
      break;
    }

    case "boost": {
      for (let i = 0; i < 6; i++) {
        pushCapped(
          vfx.particles,
          {
            x: ev.x + (Math.random() - 0.5) * 26,
            y: ev.y + (Math.random() - 0.5) * 26,
            vx: ev.dx * (280 + Math.random() * 240),
            vy: ev.dy * (280 + Math.random() * 240),
            size: 2,
            alpha: 0.65,
            life: 0,
            maxLife: 0.22 + Math.random() * 0.14,
            kind: "streak",
            shade: 235,
            gravity: 0,
            drag: 0.94,
          },
          MAX_PARTICLES
        );
      }
      break;
    }

    case "ko": {
      pushCapped(
        vfx.shockwaves,
        {
          x: ev.x,
          y: ev.y,
          radius: 12,
          maxRadius: 290,
          lineWidth: 4.5,
          life: 0,
          maxLife: 0.72,
          alpha: 1,
          doubleRing: true,
        },
        MAX_SHOCKWAVES
      );
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 220 + Math.random() * 680;
        pushCapped(
          vfx.shards,
          {
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd - 80,
            angle: Math.random() * Math.PI * 2,
            vAngle: (Math.random() - 0.5) * 20,
            size: 5 + Math.random() * 9,
            ratio: 0.35 + Math.random() * 0.45,
            life: 0,
            maxLife: 0.8 + Math.random() * 0.5,
            shade: 235 + Math.floor(Math.random() * 20),
          },
          MAX_SHARDS
        );
      }
      vfx.shake = 22;
      vfx.zoom = 1.05;
      vfx.flashAlpha = 0.28;
      vfx.invertFlash = 0.065;
      break;
    }

    case "grapple_fire":
      break;
  }
}

export function updateVfx(vfx: VfxState, dt: number): void {
  // Тряска камеры
  if (vfx.shake > 0.05) {
    vfx.shakeX = (Math.random() - 0.5) * 2 * vfx.shake;
    vfx.shakeY = (Math.random() - 0.5) * 2 * vfx.shake;
    vfx.shakeAngle = (Math.random() - 0.5) * 0.0012 * vfx.shake;
    vfx.shake *= Math.pow(0.84, dt * 60);
  } else {
    vfx.shake = 0;
    vfx.shakeX = 0;
    vfx.shakeY = 0;
    vfx.shakeAngle = 0;
  }

  vfx.zoom += (vfx.targetZoom - vfx.zoom) * Math.min(1, dt * 7.5);
  vfx.flashAlpha = Math.max(0, vfx.flashAlpha - dt * 1.45);
  vfx.invertFlash = Math.max(0, vfx.invertFlash - dt);
  vfx.transitionAlpha = Math.max(0, vfx.transitionAlpha - dt * 2.2);
  vfx.roundIntroTimer = Math.max(0, vfx.roundIntroTimer - dt);

  for (let i = vfx.particles.length - 1; i >= 0; i--) {
    const p = vfx.particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      vfx.particles.splice(i, 1);
      continue;
    }
    const drag = Math.pow(p.drag, dt * 60);
    p.vx *= drag;
    p.vy = p.vy * drag + p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  for (let i = vfx.shards.length - 1; i >= 0; i--) {
    const s = vfx.shards[i];
    s.life += dt;
    if (s.life >= s.maxLife) {
      vfx.shards.splice(i, 1);
      continue;
    }
    s.vy += 880 * dt;
    s.vx *= Math.pow(0.985, dt * 60);
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.vAngle * dt;
  }

  for (let i = vfx.shockwaves.length - 1; i >= 0; i--) {
    const w = vfx.shockwaves[i];
    w.life += dt;
    if (w.life >= w.maxLife) {
      vfx.shockwaves.splice(i, 1);
      continue;
    }
    const t = w.life / w.maxLife;
    const eased = 1 - Math.pow(1 - t, 3);
    w.radius = w.maxRadius * eased;
  }

  for (let i = vfx.decals.length - 1; i >= 0; i--) {
    const d = vfx.decals[i];
    d.life += dt;
    if (d.life >= d.maxLife) {
      vfx.decals.splice(i, 1);
    }
  }

  for (let i = vfx.texts.length - 1; i >= 0; i--) {
    const t = vfx.texts[i];
    t.life += dt;
    if (t.life >= t.maxLife) {
      vfx.texts.splice(i, 1);
      continue;
    }
    t.y += t.vy * dt;
    t.vy *= Math.pow(0.92, dt * 60);
  }
}

export function computeViewportTransform(
  width: number,
  height: number,
  menuOpen: boolean,
  mode: GameMode
): ViewportTransform {
  const isCompact = width < 720;
  const topInset = menuOpen ? (isCompact ? 14 : 24) : isCompact ? 112 : 108;
  const bottomInset = menuOpen ? (isCompact ? 14 : 24) : mode === "evo" ? 16 : 44;
  const sideInset = isCompact ? 8 : 24;

  const availW = Math.max(120, width - sideInset * 2);
  const availH = Math.max(120, height - topInset - bottomInset);
  const scale = Math.min(availW / WORLD_W, availH / WORLD_H);

  const offsetX = (width - WORLD_W * scale) * 0.5;
  const offsetY = topInset + (availH - WORLD_H * scale) * 0.5;

  return { scale, offsetX, offsetY, width, height };
}

export function screenToWorld(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  vt: ViewportTransform
): Vec2 {
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  return {
    x: (sx - vt.offsetX) / vt.scale,
    y: (sy - vt.offsetY) / vt.scale,
  };
}

export interface RenderContextData {
  arena: Arena;
  fighters: [Fighter, Fighter];
  vfx: VfxState;
  generation: number;
  mode: GameMode;
  speed: SimSpeed;
  menuOpen: boolean;
  clock: number;
  vt: ViewportTransform;
}

export class ArenaRenderer {
  private grainPattern: CanvasPattern | null = null;
  private hatchPattern: CanvasPattern | null = null;
  private patternsReady = false;

  private ensurePatterns(ctx: CanvasRenderingContext2D): void {
    if (this.patternsReady) return;
    this.patternsReady = true;

    // Тонкая процедурная зернистость обсидиана
    const grainCanvas = document.createElement("canvas");
    grainCanvas.width = 128;
    grainCanvas.height = 128;
    const gctx = grainCanvas.getContext("2d");
    if (gctx) {
      const img = gctx.createImageData(128, 128);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() > 0.5 ? 255 : 0;
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = Math.floor(Math.random() * 11);
      }
      gctx.putImageData(img, 0, 0);
      this.grainPattern = ctx.createPattern(grainCanvas, "repeat");
    }

    // Архитектурная диагональная штриховка для бетонных/графитовых стен
    const hatchCanvas = document.createElement("canvas");
    hatchCanvas.width = 16;
    hatchCanvas.height = 16;
    const hctx = hatchCanvas.getContext("2d");
    if (hctx) {
      hctx.fillStyle = "#0b0b0b";
      hctx.fillRect(0, 0, 16, 16);
      hctx.strokeStyle = "rgba(255,255,255,0.065)";
      hctx.lineWidth = 1.2;
      hctx.beginPath();
      hctx.moveTo(-4, 16);
      hctx.lineTo(16, -4);
      hctx.moveTo(4, 20);
      hctx.lineTo(20, 4);
      hctx.stroke();
      this.hatchPattern = ctx.createPattern(hatchCanvas, "repeat");
    }
  }

  public render(ctx: CanvasRenderingContext2D, data: RenderContextData): void {
    this.ensurePatterns(ctx);
    const { arena, fighters, vfx, generation, mode, speed, clock, vt } = data;

    ctx.save();
    // 1. Обсидиановый внешний фон всего экрана
    ctx.fillStyle = "#050505";
    ctx.fillRect(0, 0, vt.width, vt.height);

    // Мягкий радиальный верхний свет вокруг арены
    const outerGlow = ctx.createRadialGradient(
      vt.width * 0.5,
      vt.offsetY + WORLD_H * vt.scale * 0.32,
      20,
      vt.width * 0.5,
      vt.offsetY + WORLD_H * vt.scale * 0.5,
      Math.max(vt.width, vt.height) * 0.72
    );
    outerGlow.addColorStop(0, "rgba(255,255,255,0.045)");
    outerGlow.addColorStop(0.55, "rgba(255,255,255,0.01)");
    outerGlow.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = outerGlow;
    ctx.fillRect(0, 0, vt.width, vt.height);

    // 2. Трансформация мира с учётом масштаба, тряски и микро-зума
    const cx = WORLD_W * 0.5;
    const cy = WORLD_H * 0.5;
    ctx.translate(vt.offsetX + cx * vt.scale + vfx.shakeX * vt.scale, vt.offsetY + cy * vt.scale + vfx.shakeY * vt.scale);
    if (vfx.shakeAngle !== 0) ctx.rotate(vfx.shakeAngle);
    ctx.scale(vt.scale * vfx.zoom, vt.scale * vfx.zoom);
    ctx.translate(-cx, -cy);

    // 3. Внутренняя камера арены
    this.drawChamberBackdrop(ctx, arena, fighters, generation, speed);

    // 4. Внутристенный слой (обрезанный по текущим сужающимся стенам)
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      arena.bounds.left,
      arena.bounds.top,
      arena.bounds.right - arena.bounds.left,
      arena.bounds.bottom - arena.bounds.top
    );
    ctx.clip();

    // Зоны ускорения
    for (const z of arena.boostZones) {
      this.drawBoostZone(ctx, z, clock);
    }

    // Декали трещин на полу/стенах/платформах
    this.drawDecals(ctx, vfx.decals);

    // Контактные тени под бойцами
    this.drawContactShadow(ctx, fighters[0], arena);
    this.drawContactShadow(ctx, fighters[1], arena);

    // Платформы для зацепа
    for (const p of arena.platforms) {
      this.drawPlatform(ctx, p);
    }

    // Батуты
    for (const pad of arena.bouncePads) {
      this.drawBouncePad(ctx, pad);
    }

    // Подсказка разделения экрана в режиме «Вдвоём» в первые секунды
    if (mode === "pvp" && !data.menuOpen && vfx.roundIntroTimer > 0) {
      this.drawPvpDivider(ctx, arena, Math.min(1, vfx.roundIntroTimer / 1.2));
    }

    // Прицельные линии и подсказка направления броска
    this.drawAimGuides(ctx, fighters[0], fighters[1]);
    this.drawAimGuides(ctx, fighters[1], fighters[0]);

    // Линии захватов (тросы)
    this.drawGrapple(ctx, fighters[0], fighters[1]);
    this.drawGrapple(ctx, fighters[1], fighters[0]);

    // Призрачные силуэты и ленты
    this.drawFighterAfterimages(ctx, fighters[0]);
    this.drawFighterAfterimages(ctx, fighters[1]);
    this.drawRibbon(ctx, fighters[0]);
    this.drawRibbon(ctx, fighters[1]);

    // Сами бойцы
    this.drawFighter(ctx, fighters[0], clock, vfx.roundIntroTimer, data.menuOpen);
    this.drawFighter(ctx, fighters[1], clock, vfx.roundIntroTimer, data.menuOpen);

    // Эффекты: ударные волны, частицы, стеклянные осколки
    this.drawShockwaves(ctx, vfx.shockwaves);
    this.drawParticles(ctx, vfx.particles);
    this.drawShards(ctx, vfx.shards);

    ctx.restore();

    // 5. Твёрдые внешние стены и сужающиеся прессы поверх обрезанной камеры
    this.drawOuterFrameAndPressWalls(ctx, arena, clock);

    // 6. Всплывающие цифры урона и статусы
    this.drawFloatingTexts(ctx, vfx.texts);

    // 7. Завеса перестройки арены при смене раунда
    if (vfx.transitionAlpha > 0.01) {
      ctx.fillStyle = `rgba(5, 5, 5, ${vfx.transitionAlpha * 0.72})`;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      const scanY = (1 - vfx.transitionAlpha) * WORLD_H;
      ctx.strokeStyle = `rgba(255, 255, 255, ${vfx.transitionAlpha * 0.55})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(WALL_THICKNESS, scanY);
      ctx.lineTo(WORLD_W - WALL_THICKNESS, scanY);
      ctx.stroke();
    }

    ctx.restore();

    // 8. Полноэкранная монохромная вспышка и виньетка
    if (vfx.invertFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "difference";
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, vfx.invertFlash * 14)})`;
      ctx.fillRect(0, 0, vt.width, vt.height);
      ctx.restore();
    } else if (vfx.flashAlpha > 0.005) {
      ctx.fillStyle = `rgba(255,255,255,${vfx.flashAlpha})`;
      ctx.fillRect(0, 0, vt.width, vt.height);
    }

    // Ненавязчивая виньетка по краям экрана
    const vig = ctx.createRadialGradient(
      vt.width * 0.5,
      vt.height * 0.5,
      Math.min(vt.width, vt.height) * 0.34,
      vt.width * 0.5,
      vt.height * 0.5,
      Math.max(vt.width, vt.height) * 0.78
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, vt.width, vt.height);
  }

  private drawChamberBackdrop(
    ctx: CanvasRenderingContext2D,
    arena: Arena,
    fighters: [Fighter, Fighter],
    generation: number,
    speed: SimSpeed
  ): void {
    const { left, right, top, bottom } = arena.bounds;
    const w = right - left;
    const h = bottom - top;

    // Глубокий вертикальный градиент закрытой галерейной камеры
    const bg = ctx.createLinearGradient(0, top, 0, bottom);
    bg.addColorStop(0, "#101010");
    bg.addColorStop(0.35, "#080808");
    bg.addColorStop(0.88, "#060606");
    bg.addColorStop(1, "#0d0d0d");
    ctx.fillStyle = bg;
    ctx.fillRect(WALL_THICKNESS, WALL_THICKNESS, WORLD_W - WALL_THICKNESS * 2, WORLD_H - WALL_THICKNESS * 2);

    // Верхний рассеянный световой фонарь (skylight)
    const midX = ((fighters[0].x + fighters[1].x) * 0.5 - WORLD_W * 0.5) * 0.06;
    const skylight = ctx.createRadialGradient(
      WORLD_W * 0.5 + midX,
      top + 10,
      30,
      WORLD_W * 0.5 + midX,
      top + 260,
      620
    );
    skylight.addColorStop(0, "rgba(255,255,255,0.065)");
    skylight.addColorStop(0.5, "rgba(255,255,255,0.018)");
    skylight.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = skylight;
    ctx.fillRect(left, top, w, h);

    // Далёкие архитектурные монолитные колонны (параллакс)
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.016)";
    const parallax = -midX * 0.55;
    const pillars = [190, 410, 640, 870, 1090];
    for (let i = 0; i < pillars.length; i++) {
      const pw = i === 2 ? 120 : 62;
      ctx.fillRect(pillars[i] - pw * 0.5 + parallax, top, pw, h);
    }
    ctx.restore();

    // Архитектурная координатная сетка
    const minor = 64;
    ctx.beginPath();
    for (let x = WALL_THICKNESS + minor; x < WORLD_W - WALL_THICKNESS; x += minor) {
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
    }
    for (let y = WALL_THICKNESS + minor; y < WORLD_H - WALL_THICKNESS; y += minor) {
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.026)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Крупные осевые линии центра
    ctx.beginPath();
    ctx.moveTo(WORLD_W * 0.5, top);
    ctx.lineTo(WORLD_W * 0.5, bottom);
    ctx.moveTo(left, WORLD_H * 0.5);
    ctx.lineTo(right, WORLD_H * 0.5);
    ctx.strokeStyle = "rgba(255,255,255,0.055)";
    ctx.stroke();

    // Выгравированный водяной знак номера поколения на задней стене
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,0.032)";
    ctx.font = '800 180px "Inter", sans-serif';
    ctx.fillText(String(generation).padStart(2, "0"), WORLD_W * 0.5, WORLD_H * 0.49);
    ctx.fillStyle = "rgba(255,255,255,0.055)";
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(
      `GRAG // ${arena.name.toUpperCase()}${speed > 1 ? ` // ×${speed}` : ""}`,
      WORLD_W * 0.5,
      WORLD_H * 0.49 + 96
    );
    ctx.restore();

    // Лёгкая зернистость материала
    if (this.grainPattern) {
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(left, top, w, h);
    }

    // Делители-насечки вдоль пола и потолка
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = WALL_THICKNESS + 32; x < WORLD_W - WALL_THICKNESS; x += 32) {
      const len = x % 128 === 0 ? 10 : 5;
      ctx.moveTo(x, bottom);
      ctx.lineTo(x, bottom - len);
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + len);
    }
    ctx.stroke();
  }

  private drawBoostZone(ctx: CanvasRenderingContext2D, z: BoostZone, clock: number): void {
    ctx.save();
    // Полупрозрачная матовая полоса потока
    const grad = ctx.createLinearGradient(
      z.x,
      z.y,
      z.x + z.dirX * z.w,
      z.y + z.dirY * z.h
    );
    grad.addColorStop(0, "rgba(255,255,255,0.02)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.075)");
    grad.addColorStop(1, "rgba(255,255,255,0.02)");
    ctx.fillStyle = grad;
    ctx.fillRect(z.x, z.y, z.w, z.h);

    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(z.x + 0.5, z.y + 0.5, z.w - 1, z.h - 1);
    ctx.setLineDash([]);

    // Движущиеся шевроны направления
    ctx.beginPath();
    ctx.rect(z.x, z.y, z.w, z.h);
    ctx.clip();

    const angle = Math.atan2(z.dirY, z.dirX);
    const cx = z.x + z.w * 0.5;
    const cy = z.y + z.h * 0.5;
    const span = Math.hypot(z.w, z.h);
    const step = 44;
    const offset = (clock * 145) % step;
    const chevSize = Math.min(18, Math.min(z.w, z.h) * 0.28);

    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = "rgba(255,255,255,0.34)";
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let x = -span * 0.6 + offset; x < span * 0.6; x += step) {
      ctx.moveTo(x - chevSize * 0.65, -chevSize);
      ctx.lineTo(x + chevSize * 0.35, 0);
      ctx.lineTo(x - chevSize * 0.65, chevSize);
    }
    ctx.stroke();

    ctx.restore();
  }

  private drawPlatform(ctx: CanvasRenderingContext2D, p: Platform): void {
    ctx.save();
    // Мягкая падающая тень
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(p.x + 4, p.y + 8, p.w, p.h);

    // Траектория подвижной платформы
    if (p.moveAmpX !== 0 || p.moveAmpY !== 0) {
      ctx.strokeStyle = "rgba(255,255,255,0.09)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(p.baseX + p.w * 0.5 - p.moveAmpX, p.baseY + p.h * 0.5 - p.moveAmpY);
      ctx.lineTo(p.baseX + p.w * 0.5 + p.moveAmpX, p.baseY + p.h * 0.5 + p.moveAmpY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Срезанный (chamfered) монолитный блок из дымчатого стекла
    const c = 6;
    ctx.beginPath();
    ctx.moveTo(p.x + c, p.y);
    ctx.lineTo(p.x + p.w - c, p.y);
    ctx.lineTo(p.x + p.w, p.y + c);
    ctx.lineTo(p.x + p.w, p.y + p.h - c);
    ctx.lineTo(p.x + p.w - c, p.y + p.h);
    ctx.lineTo(p.x + c, p.y + p.h);
    ctx.lineTo(p.x, p.y + p.h - c);
    ctx.lineTo(p.x, p.y + c);
    ctx.closePath();

    const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
    grad.addColorStop(0, p.hookFlash > 0 ? "#4a4a4a" : "#242424");
    grad.addColorStop(1, "#111111");
    ctx.fillStyle = grad;
    ctx.fill();

    // Внутренняя штриховка захвата
    if (this.hatchPattern) {
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = this.hatchPattern;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.restore();
    }

    // Внешний стеклянный контур
    const borderAlpha = 0.34 + p.hookFlash * 0.6;
    ctx.strokeStyle = `rgba(255,255,255,${borderAlpha})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Верхний блик
    ctx.strokeStyle = `rgba(255,255,255,${0.55 + p.hookFlash * 0.45})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(p.x + c + 2, p.y + 1);
    ctx.lineTo(p.x + p.w - c - 2, p.y + 1);
    ctx.stroke();

    // Угловые якорные точки для зацепа
    ctx.fillStyle = `rgba(255,255,255,${0.4 + p.hookFlash * 0.55})`;
    if (p.w >= 72) {
      ctx.beginPath();
      ctx.arc(p.x + 14, p.y + p.h * 0.5, 2.2, 0, Math.PI * 2);
      ctx.arc(p.x + p.w - 14, p.y + p.h * 0.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.h >= 72) {
      ctx.beginPath();
      ctx.arc(p.x + p.w * 0.5, p.y + 14, 2.2, 0, Math.PI * 2);
      ctx.arc(p.x + p.w * 0.5, p.y + p.h - 14, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawBouncePad(ctx: CanvasRenderingContext2D, pad: BouncePad): void {
    ctx.save();
    const push = pad.compress * 6;
    let bx = pad.x;
    let by = pad.y;
    let bw = pad.w;
    let bh = pad.h;

    if (pad.orientation === "up") {
      by += push;
      bh = Math.max(6, pad.h - push);
    } else if (pad.orientation === "down") {
      bh = Math.max(6, pad.h - push);
    } else if (pad.orientation === "right") {
      bw = Math.max(6, pad.w - push);
    } else {
      bx += push;
      bw = Math.max(6, pad.w - push);
    }

    // Подложка пружинного блока
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(pad.x, pad.y, pad.w, pad.h);

    // Пружинная полоса-отбойник (яркая белая)
    ctx.fillStyle = "#f2f2f2";
    const plate = 5;
    if (pad.orientation === "up") {
      ctx.fillRect(bx, by, bw, plate);
    } else if (pad.orientation === "down") {
      ctx.fillRect(bx, by + bh - plate, bw, plate);
    } else if (pad.orientation === "right") {
      ctx.fillRect(bx + bw - plate, by, plate, bh);
    } else {
      ctx.fillRect(bx, by, plate, bh);
    }

    // Зигзаг пружины
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (pad.orientation === "up" || pad.orientation === "down") {
      const teeth = Math.max(4, Math.floor(pad.w / 18));
      const step = pad.w / teeth;
      for (let i = 0; i <= teeth; i++) {
        const px = pad.x + i * step;
        const py = i % 2 === 0 ? by + plate : pad.y + (pad.orientation === "up" ? pad.h : 0);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    } else {
      const teeth = Math.max(4, Math.floor(pad.h / 18));
      const step = pad.h / teeth;
      for (let i = 0; i <= teeth; i++) {
        const py = pad.y + i * step;
        const px = i % 2 === 0 ? bx + (pad.orientation === "right" ? bw - plate : plate) : pad.x + (pad.orientation === "right" ? 0 : pad.w);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    }
    ctx.stroke();

    // Вспышка при срабатывании
    if (pad.compress > 0.05) {
      ctx.strokeStyle = `rgba(255,255,255,${pad.compress * 0.7})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx - 2, by - 2, bw + 4, bh + 4);
    }

    ctx.restore();
  }

  private drawDecals(ctx: CanvasRenderingContext2D, decals: ImpactDecal[]): void {
    for (const d of decals) {
      const alpha = Math.max(0, 1 - d.life / d.maxLife) * 0.55;
      ctx.save();
      ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const br of d.branches) {
        const mx = d.x + Math.cos(br.angle) * br.len * 0.5 - Math.sin(br.angle) * br.midOffset;
        const my = d.y + Math.sin(br.angle) * br.len * 0.5 + Math.cos(br.angle) * br.midOffset;
        const ex = d.x + Math.cos(br.angle) * br.len;
        const ey = d.y + Math.sin(br.angle) * br.len;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(mx, my);
        ctx.lineTo(ex, ey);
      }
      ctx.stroke();

      // Точка удара
      ctx.fillStyle = `rgba(255,255,255,${alpha * 0.7})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawContactShadow(ctx: CanvasRenderingContext2D, f: Fighter, arena: Arena): void {
    let groundY = arena.bounds.bottom;
    for (const p of arena.platforms) {
      if (f.x >= p.x - 10 && f.x <= p.x + p.w + 10 && p.y >= f.y + f.radius - 4 && p.y < groundY) {
        groundY = p.y;
      }
    }
    const height = Math.max(0, groundY - (f.y + f.radius));
    if (height > 320) return;
    const t = 1 - height / 320;
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${0.55 * t})`;
    ctx.beginPath();
    ctx.ellipse(f.x, groundY - 1, f.radius * (0.45 + 0.68 * t), 4.5 * t, 0, 0, Math.PI * 2);
    ctx.fill();
    // Едва заметное светлое отражение белого бойца на отполированном полу
    if (f.id === 0 && t > 0.35) {
      ctx.fillStyle = `rgba(255,255,255,${0.09 * (t - 0.35)})`;
      ctx.beginPath();
      ctx.ellipse(f.x, groundY - 0.5, f.radius * 0.65 * t, 2.5 * t, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPvpDivider(ctx: CanvasRenderingContext2D, arena: Arena, alpha: number): void {
    const cx = WORLD_W * 0.5;
    ctx.save();
    ctx.globalAlpha = alpha * 0.45;
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 1;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(cx, arena.bounds.top + 18);
    ctx.lineTo(cx, arena.bounds.bottom - 18);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "right";
    ctx.fillText("ЗОНА И1 ←", cx - 18, arena.bounds.top + 38);
    ctx.textAlign = "left";
    ctx.fillText("→ ЗОНА И2", cx + 18, arena.bounds.top + 38);
    ctx.restore();
  }

  private drawAimGuides(ctx: CanvasRenderingContext2D, f: Fighter, opp: Fighter): void {
    if (!f.showReticle) return;

    // Когда враг схвачен — показываем вектор хлёсткого броска!
    if (f.grapple.mode === "grabbed") {
      const dir = getThrowPreviewVector(f, opp);
      const len = 140 * f.traits.throwPower;
      const ex = opp.x + dir.x * len;
      const ey = opp.y + dir.y * len;

      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.72)";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(opp.x, opp.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);

      // Наконечник стрелы броска
      const ang = Math.atan2(dir.y, dir.x);
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-10, -7);
      ctx.lineTo(2, 0);
      ctx.lineTo(-10, 7);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (f.grapple.mode !== "idle") return;

    const dx = f.aimX - f.x;
    const dy = f.aimY - f.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) return;

    const nx = dx / dist;
    const ny = dy / dist;
    const drawLen = Math.min(dist, f.traits.grappleRange);
    const tx = f.x + nx * drawLen;
    const ty = f.y + ny * drawLen;

    // Проверяем, попадает ли прицел в коридор врага
    const toOppX = opp.x - f.x;
    const toOppY = opp.y - f.y;
    const proj = toOppX * nx + toOppY * ny;
    let lockedOn = false;
    if (proj > 0 && proj <= f.traits.grappleRange + opp.radius) {
      const perp = Math.abs(toOppX * -ny + toOppY * nx);
      if (perp <= opp.radius + 14) lockedOn = true;
    }

    ctx.save();
    ctx.strokeStyle = lockedOn ? "rgba(255,255,255,0.52)" : "rgba(255,255,255,0.18)";
    ctx.lineWidth = lockedOn ? 1.5 : 1;
    ctx.setLineDash([5, 8]);
    ctx.beginPath();
    ctx.moveTo(f.x + nx * (f.radius + 8), f.y + ny * (f.radius + 8));
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    // Минималистичный прицел-ромб
    ctx.translate(tx, ty);
    ctx.rotate(Math.PI / 4);
    const r = lockedOn ? 7 : 5;
    ctx.strokeStyle = lockedOn ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.45)";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.restore();

    if (lockedOn) {
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.58)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(opp.x, opp.y, opp.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawGrapple(ctx: CanvasRenderingContext2D, f: Fighter, opp: Fighter): void {
    const g = f.grapple;
    if (g.mode === "idle") return;

    const sx = f.x + f.facingX * (f.radius * 0.72);
    const sy = f.y + f.facingY * (f.radius * 0.72);
    const ex = g.mode === "grabbed" ? opp.x : g.tipX;
    const ey = g.mode === "grabbed" ? opp.y : g.tipY;
    const dx = ex - sx;
    const dy = ey - sy;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return;

    const nx = -dy / dist;
    const ny = dx / dist;
    const isLight = f.id === 0;
    const isStrong = g.mode === "grabbed" || g.mode === "anchored";

    ctx.save();
    // Построение слегка вибрирующего троса
    const segments = g.waveAmp > 0.5 ? 16 : 2;
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const env = Math.sin(t * Math.PI);
      const wave = Math.sin(t * Math.PI * 5 + g.wavePhase) * g.waveAmp * env;
      const px = sx + dx * t + nx * wave;
      const py = sy + dy * t + ny * wave;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }

    // Внешнее мягкое свечение (чисто белое/серебристое, без неона)
    ctx.strokeStyle = isLight ? "rgba(255,255,255,0.22)" : "rgba(200,200,200,0.2)";
    ctx.lineWidth = isStrong ? 7 : 5;
    ctx.lineCap = "round";
    ctx.stroke();

    // Основной напряжённый луч троса
    if (g.mode === "retracting") {
      ctx.setLineDash([6, 6]);
    }
    ctx.strokeStyle = isLight
      ? isStrong
        ? "#ffffff"
        : "rgba(255,255,255,0.82)"
      : isStrong
        ? "#d4d4d4"
        : "rgba(190,190,190,0.78)";
    ctx.lineWidth = g.mode === "grabbed" ? 3 : isStrong ? 2.4 : 1.9;
    ctx.stroke();
    ctx.setLineDash([]);

    // Захватный коготь / кольцо фиксации на конце троса
    if (g.mode === "grabbed") {
      const progress = Math.min(1, g.holdTime / MAX_GRAB_HOLD);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(ex, ey, opp.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - progress));
      ctx.stroke();

      // 4 зажимных клыка вокруг врага
      for (let i = 0; i < 4; i++) {
        const a = g.wavePhase * 0.08 + (i * Math.PI) / 2;
        const r1 = opp.radius + 6;
        const r2 = opp.radius + 14;
        ctx.beginPath();
        ctx.moveTo(ex + Math.cos(a) * r1, ey + Math.sin(a) * r1);
        ctx.lineTo(ex + Math.cos(a) * r2, ey + Math.sin(a) * r2);
        ctx.stroke();
      }
    } else {
      const ang = Math.atan2(dy, dx);
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.strokeStyle = isLight ? "#ffffff" : "#e5e5e5";
      ctx.fillStyle = isLight ? "#ffffff" : "#1a1a1a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-6, -7);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawFighterAfterimages(ctx: CanvasRenderingContext2D, f: Fighter): void {
    const isLight = f.id === 0;
    for (const img of f.afterimages) {
      ctx.save();
      ctx.translate(img.x, img.y);
      ctx.rotate(img.angle);
      ctx.scale(img.scaleX * 1.08, img.scaleY * 0.92);
      ctx.globalAlpha = img.alpha;
      ctx.fillStyle = isLight ? "#ffffff" : "#737373";
      ctx.beginPath();
      ctx.arc(0, 0, f.radius * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawRibbon(ctx: CanvasRenderingContext2D, f: Fighter): void {
    if (f.ribbon.length < 2) return;
    const isLight = f.id === 0;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i < f.ribbon.length; i++) {
      const t = 1 - i / f.ribbon.length;
      ctx.strokeStyle = isLight
        ? `rgba(245,245,245,${0.72 * t})`
        : `rgba(195,195,195,${0.62 * t})`;
      ctx.lineWidth = Math.max(1.2, 6.2 * t);
      ctx.beginPath();
      ctx.moveTo(f.ribbon[i - 1].x, f.ribbon[i - 1].y);
      ctx.lineTo(f.ribbon[i].x, f.ribbon[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFighter(
    ctx: CanvasRenderingContext2D,
    f: Fighter,
    clock: number,
    introTimer: number,
    menuOpen: boolean
  ): void {
    const isLight = f.id === 0;
    const r = f.radius;
    const speed = Math.hypot(f.vx, f.vy);

    ctx.save();
    ctx.translate(f.x, f.y);

    // Конус гравитационного удара
    if (f.gravitySlamActive) {
      ctx.save();
      const pulse = 0.65 + Math.sin(clock * 28) * 0.25;
      ctx.strokeStyle = `rgba(255,255,255,${pulse})`;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 2; i++) {
        const yOff = 14 + i * 12;
        ctx.beginPath();
        ctx.moveTo(-r * 1.1, yOff - 10);
        ctx.lineTo(0, yOff + 10);
        ctx.lineTo(r * 1.1, yOff - 10);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Мягкий контровой ореол (гарантирует идеальный контраст обсидианового бойца на чёрном фоне)
    const halo = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 2.05);
    if (isLight) {
      halo.addColorStop(0, "rgba(255,255,255,0.2)");
      halo.addColorStop(1, "rgba(255,255,255,0)");
    } else {
      halo.addColorStop(0, "rgba(255,255,255,0.17)");
      halo.addColorStop(1, "rgba(255,255,255,0)");
    }
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.05, 0, Math.PI * 2);
    ctx.fill();

    // Минималистичная корона над действующим чемпионом
    if (f.isChampion && f.hp > 0) {
      const bob = Math.sin(clock * 4) * 2.5;
      ctx.save();
      ctx.translate(0, -r - 17 + bob);
      ctx.strokeStyle = "rgba(255,255,255,0.88)";
      ctx.fillStyle = isLight ? "#ffffff" : "#e5e5e5";
      ctx.lineWidth = 1.6;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(-8, 4);
      ctx.lineTo(-10, -4);
      ctx.lineTo(-3.5, 0);
      ctx.lineTo(0, -6);
      ctx.lineTo(3.5, 0);
      ctx.lineTo(10, -4);
      ctx.lineTo(8, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Краткий маркер игрока («ВЫ» / «И1» / «И2») в начале раунда
    if (f.isPlayer && !menuOpen && introTimer > 0 && f.hp > 0) {
      const a = Math.min(1, introTimer / 1.1);
      ctx.save();
      ctx.globalAlpha = a * 0.9;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(f.label.toUpperCase(), 0, -r - (f.isChampion ? 32 : 16));
      ctx.restore();
    }

    // Плавающие кинетические кисти (гаунтлеты)
    const faceAngle = Math.atan2(f.facingY, f.facingX);
    const reach = f.grapple.mode !== "idle" ? r + 10 : r + 5;
    const hand1X = Math.cos(faceAngle) * reach;
    const hand1Y = Math.sin(faceAngle) * reach;
    const hand2X = Math.cos(faceAngle + 2.35) * (r + 3);
    const hand2Y = Math.sin(faceAngle + 2.35) * (r + 3);
    const gauntletSize = 5.4 + (f.traits.throwPower - 0.8) * 3.1;

    const drawGauntlet = (gx: number, gy: number, primary: boolean) => {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(faceAngle);
      ctx.fillStyle = f.hitFlash > 0.25 ? "#ffffff" : isLight ? "#f5f5f5" : "#171717";
      ctx.strokeStyle = isLight ? "#121212" : "#f0f0f0";
      ctx.lineWidth = primary ? 2 : 1.5;
      ctx.beginPath();
      ctx.roundRect(-gauntletSize, -gauntletSize * 0.72, gauntletSize * 1.9, gauntletSize * 1.44, 3);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    drawGauntlet(hand2X, hand2Y, false);

    // Squash & stretch и вращение основного корпуса
    ctx.save();
    if (Math.abs(f.squashX - 1) > 0.01 || Math.abs(f.squashY - 1) > 0.01) {
      ctx.rotate(f.squashAngle);
      ctx.scale(f.squashX, f.squashY);
      ctx.rotate(-f.squashAngle);
    } else if (speed > 420 && f.stunTimer <= 0.05) {
      const stretch = Math.min(0.18, (speed - 420) / 4200);
      const va = Math.atan2(f.vy, f.vx);
      ctx.rotate(va);
      ctx.scale(1 + stretch, 1 - stretch * 0.75);
      ctx.rotate(-va);
    }

    if (Math.abs(f.spinAngle) > 0.01) {
      ctx.rotate(f.spinAngle);
    }

    // Внешнее кольцо мутации грави-удара (тонкая гравированная дуга)
    if (f.traits.gravitySlam > 1.24) {
      ctx.strokeStyle = isLight ? "rgba(255,255,255,0.45)" : "rgba(215,215,215,0.45)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }

    // Кольцо мутации длины захвата
    if (f.traits.grappleRange > 580) {
      ctx.strokeStyle = isLight ? "rgba(255,255,255,0.45)" : "rgba(215,215,215,0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5, faceAngle - 0.55, faceAngle + 0.55);
      ctx.stroke();
    }

    // Скульптурный корпус (фарфор / обсидиан)
    const bodyGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.12, 0, 0, r);
    if (f.hitFlash > 0.25) {
      bodyGrad.addColorStop(0, "#ffffff");
      bodyGrad.addColorStop(1, isLight ? "#262626" : "#ffffff");
    } else if (isLight) {
      bodyGrad.addColorStop(0, "#ffffff");
      bodyGrad.addColorStop(0.65, "#dedede");
      bodyGrad.addColorStop(1, "#9a9a9a");
    } else {
      bodyGrad.addColorStop(0, "#3a3a3a");
      bodyGrad.addColorStop(0.55, "#151515");
      bodyGrad.addColorStop(1, "#060606");
    }

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Чёткий двойной контур
    ctx.strokeStyle = isLight ? "#101010" : "#f0f0f0";
    ctx.lineWidth = isLight ? 2.4 : 2.5;
    ctx.stroke();

    ctx.strokeStyle = isLight ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r - 3.2, 0, Math.PI * 2);
    ctx.stroke();

    // Экспрессивный визор, следящий за целью
    const vx = f.facingX * 7.5;
    const vy = f.facingY * 5.5 - 2;
    ctx.save();
    ctx.translate(vx, vy);
    ctx.rotate(Math.atan2(f.facingY, f.facingX) * 0.28);
    ctx.fillStyle = f.hitFlash > 0.25 ? (isLight ? "#ffffff" : "#000000") : isLight ? "#0b0b0b" : "#ffffff";
    ctx.beginPath();
    if (f.stunTimer > 0.12) {
      // При оглушении визор сужается в напряжённую черту
      ctx.roundRect(-7.5, -1.3, 15, 2.6, 1.3);
    } else {
      ctx.roundRect(-8.5, -3.2, 17, 6.4, 3);
    }
    ctx.fill();

    // Маленький блик внутри визора
    if (f.stunTimer <= 0.12 && f.hitFlash <= 0.25) {
      ctx.fillStyle = isLight ? "rgba(255,255,255,0.75)" : "rgba(0,0,0,0.65)";
      ctx.fillRect(f.facingX >= 0 ? 1.5 : -5.5, -1.6, 4, 2);
    }
    ctx.restore();

    ctx.restore();

    // Передний гаунтлет поверх корпуса
    drawGauntlet(hand1X, hand1Y, true);

    ctx.restore();
  }

  private drawOuterFrameAndPressWalls(
    ctx: CanvasRenderingContext2D,
    arena: Arena,
    clock: number
  ): void {
    const t = WALL_THICKNESS;

    // Внешняя архитектурная рама камеры
    ctx.save();
    ctx.fillStyle = this.hatchPattern ?? "#0d0d0d";
    ctx.fillRect(0, 0, WORLD_W, t); // потолок
    ctx.fillRect(0, WORLD_H - t, WORLD_W, t); // пол
    ctx.fillRect(0, t, t, WORLD_H - t * 2); // левая стена
    ctx.fillRect(WORLD_W - t, t, t, WORLD_H - t * 2); // правая стена

    // Сужающиеся гидравлические прессы
    const off = arena.closingWalls.offset;
    if (arena.closingWalls.enabled && (off > 0.5 || arena.time >= arena.closingWalls.startDelay - 1.5)) {
      const active = arena.time >= arena.closingWalls.startDelay;
      const pulse = active ? 0.55 + Math.sin(clock * 8) * 0.2 : 0.25 + Math.sin(clock * 12) * 0.2;

      if (off > 0.5) {
        ctx.fillStyle = this.hatchPattern ?? "#121212";
        ctx.fillRect(t, t, off, WORLD_H - t * 2);
        ctx.fillRect(WORLD_W - t - off, t, off, WORLD_H - t * 2);

        // Тёмное затемнение на поршнях
        ctx.fillStyle = "rgba(0,0,0,0.48)";
        ctx.fillRect(t, t, off, WORLD_H - t * 2);
        ctx.fillRect(WORLD_W - t - off, t, off, WORLD_H - t * 2);
      }

      // Ударные кромки пресса с чёрно-белой маркировкой
      const stripW = 8;
      const drawEdge = (x: number, isLeft: boolean) => {
        ctx.fillStyle = `rgba(255,255,255,${pulse * 0.85})`;
        ctx.fillRect(isLeft ? x - stripW : x, t, stripW, WORLD_H - t * 2);
        ctx.fillStyle = "#0a0a0a";
        for (let y = t; y < WORLD_H - t; y += 26) {
          ctx.fillRect(isLeft ? x - stripW : x, y, stripW, 11);
        }
      };
      drawEdge(arena.bounds.left, true);
      drawEdge(arena.bounds.right, false);
    }

    // Чёткая тонкая стеклянная внутренняя рамка
    ctx.strokeStyle = "rgba(255,255,255,0.3)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      arena.bounds.left + 0.5,
      arena.bounds.top + 0.5,
      arena.bounds.right - arena.bounds.left - 1,
      arena.bounds.bottom - arena.bounds.top - 1
    );

    // Внешняя тонкая граница всего монолита
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, WORLD_W - 1, WORLD_H - 1);

    // Угловые архитектурные скобы
    const cLen = 18;
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.lineWidth = 2;
    const { left, right, top, bottom } = arena.bounds;
    const corners: Array<[number, number, number, number]> = [
      [left, top, 1, 1],
      [right, top, -1, 1],
      [left, bottom, 1, -1],
      [right, bottom, -1, -1],
    ];
    ctx.beginPath();
    for (const [cx, cy, sx, sy] of corners) {
      ctx.moveTo(cx + sx * cLen, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * cLen);
    }
    ctx.stroke();

    ctx.restore();
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, waves: Shockwave[]): void {
    for (const w of waves) {
      const t = w.life / w.maxLife;
      const alpha = w.alpha * (1 - t);
      if (alpha <= 0.01) continue;
      ctx.save();
      ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      ctx.lineWidth = Math.max(0.8, w.lineWidth * (1 - t * 0.65));
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.stroke();

      if (w.doubleRing && w.radius > 10) {
        ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.5})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.radius * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
    for (const p of particles) {
      const t = p.life / p.maxLife;
      const alpha = p.alpha * (1 - t);
      if (alpha <= 0.01) continue;
      ctx.save();
      if (p.kind === "streak") {
        ctx.strokeStyle = `rgba(${p.shade},${p.shade},${p.shade},${alpha})`;
        ctx.lineWidth = p.size;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
        ctx.stroke();
      } else if (p.kind === "dust") {
        ctx.fillStyle = `rgba(${p.shade},${p.shade},${p.shade},${alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.85 + t * 0.9), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(${p.shade},${p.shade},${p.shade},${alpha})`;
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      }
      ctx.restore();
    }
  }

  private drawShards(ctx: CanvasRenderingContext2D, shards: GlassShard[]): void {
    for (const s of shards) {
      const t = s.life / s.maxLife;
      const alpha = Math.max(0, 1 - Math.pow(t, 1.6));
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      const w = s.size;
      const h = s.size * s.ratio;
      ctx.beginPath();
      ctx.moveTo(-w, -h * 0.3);
      ctx.lineTo(w * 0.2, -h);
      ctx.lineTo(w, h * 0.45);
      ctx.lineTo(-w * 0.35, h);
      ctx.closePath();
      ctx.fillStyle = `rgba(${s.shade},${s.shade},${s.shade},${alpha * 0.35})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.9})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]): void {
    for (const ft of texts) {
      const t = ft.life / ft.maxLife;
      const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      const pop = t < 0.14 ? 0.8 + (t / 0.14) * 0.32 : 1.12 - (t - 0.14) * 0.14;
      ctx.save();
      ctx.translate(ft.x, ft.y);
      ctx.scale(ft.scale * pop, ft.scale * pop);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = '800 22px "JetBrains Mono", monospace';
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(5,5,5,0.88)";
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.bright ? "#ffffff" : "#a3a3a3";
      ctx.fillText(ft.text, 0, 0);

      if (ft.subtext) {
        ctx.font = '700 10px "Inter", sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeText(ft.subtext, 0, -18);
        ctx.fillStyle = "#e5e5e5";
        ctx.fillText(ft.subtext, 0, -18);
      }
      ctx.restore();
    }
  }
}
