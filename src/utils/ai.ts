import {
  type Arena,
  type EvolutionStats,
  type Fighter,
  type FighterInput,
  type FighterTraits,
  type Genome,
  type GrappleMode,
  type RoundMetrics,
  ROUND_DURATION,
  WORLD_H,
  WORLD_W,
} from "../game/types";

const INPUT_SIZE = 20;
const HIDDEN_SIZE = 14;
const OUTPUT_SIZE = 4;
const ELITE_POOL_SIZE = 5;
const HISTORY_LIMIT = 18;
const STORAGE_KEY = "grag_evolution_state_v1";

interface EraDefinition {
  minGen: number;
  minFitness: number;
  title: string;
}

const ERAS: EraDefinition[] = [
  { minGen: 1, minFitness: -Infinity, title: "Эпоха I: Пробуждение" },
  { minGen: 4, minFitness: 260, title: "Эпоха II: Рефлексы" },
  { minGen: 10, minFitness: 420, title: "Эпоха III: Инерция" },
  { minGen: 18, minFitness: 580, title: "Эпоха IV: Маятник" },
  { minGen: 30, minFitness: 740, title: "Эпоха V: Охота" },
  { minGen: 48, minFitness: 900, title: "Эпоха VI: Титаны" },
  { minGen: 75, minFitness: 1080, title: "Эпоха VII: Сингулярность" },
  { minGen: 110, minFitness: 1280, title: "Эпоха VIII: Абсолют" },
];

export const DEFAULT_PLAYER_TRAITS: FighterTraits = {
  grappleRange: 530,
  throwPower: 1.08,
  gravitySlam: 1.08,
  pullStrength: 1.04,
};

const TRAIT_BOUNDS = {
  grappleRange: { min: 390, max: 690, base: 510 },
  throwPower: { min: 0.78, max: 1.56, base: 1.04 },
  gravitySlam: { min: 0.78, max: 1.66, base: 1.04 },
  pullStrength: { min: 0.86, max: 1.34, base: 1.02 },
} as const;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function randn(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function makeId(gen: number): string {
  const suffix = Math.floor(Math.random() * 0xffff)
    .toString(16)
    .padStart(4, "0")
    .toUpperCase();
  return `G${gen}-${suffix}`;
}

export function classifyArchetype(traits: FighterTraits): string {
  const scores: Array<{ key: string; label: string; score: number }> = [
    {
      key: "range",
      label: "Длинный хват",
      score:
        (traits.grappleRange - TRAIT_BOUNDS.grappleRange.min) /
        (TRAIT_BOUNDS.grappleRange.max - TRAIT_BOUNDS.grappleRange.min),
    },
    {
      key: "throw",
      label: "Сила броска",
      score:
        (traits.throwPower - TRAIT_BOUNDS.throwPower.min) /
        (TRAIT_BOUNDS.throwPower.max - TRAIT_BOUNDS.throwPower.min),
    },
    {
      key: "slam",
      label: "Грави-удар",
      score:
        (traits.gravitySlam - TRAIT_BOUNDS.gravitySlam.min) /
        (TRAIT_BOUNDS.gravitySlam.max - TRAIT_BOUNDS.gravitySlam.min),
    },
    {
      key: "pull",
      label: "Быстрая тяга",
      score:
        (traits.pullStrength - TRAIT_BOUNDS.pullStrength.min) /
        (TRAIT_BOUNDS.pullStrength.max - TRAIT_BOUNDS.pullStrength.min),
    },
  ];
  scores.sort((a, b) => b.score - a.score);
  if (scores[0].score < 0.5 || scores[0].score - scores[1].score < 0.055) {
    return "Сбалансирован";
  }
  return scores[0].label;
}

export function getTraitPercent(
  key: keyof FighterTraits,
  value: number
): number {
  const b = TRAIT_BOUNDS[key];
  return Math.round(clamp((value - b.min) / (b.max - b.min), 0, 1) * 100);
}

function normalizeTraits(traits: FighterTraits, generation: number): FighterTraits {
  const keys: Array<keyof FighterTraits> = [
    "grappleRange",
    "throwPower",
    "gravitySlam",
    "pullStrength",
  ];
  const norms = keys.map((k) => {
    const b = TRAIT_BOUNDS[k];
    return clamp((traits[k] - b.min) / (b.max - b.min), 0.04, 0.98);
  });

  // Мягкий генетический бюджет, чтобы бойцы развивали специализации, а не бесконечные статы
  const eraBonus = Math.min(0.45, Math.log2(Math.max(1, generation)) * 0.075);
  const maxSum = 1.95 + eraBonus;
  const minSum = 1.35 + eraBonus * 0.5;
  const sum = norms.reduce((acc, n) => acc + n, 0);

  let factor = 1;
  if (sum > maxSum) factor = maxSum / sum;
  else if (sum < minSum) factor = minSum / sum;

  const out: FighterTraits = { ...traits };
  keys.forEach((k, idx) => {
    const b = TRAIT_BOUNDS[k];
    const n = clamp(norms[idx] * factor, 0.02, 1);
    out[k] = Number((b.min + (b.max - b.min) * n).toFixed(k === "grappleRange" ? 0 : 2));
  });
  return out;
}

function createInitialTraits(generation: number): FighterTraits {
  const raw: FighterTraits = {
    grappleRange: TRAIT_BOUNDS.grappleRange.base + randn() * 58,
    throwPower: TRAIT_BOUNDS.throwPower.base + randn() * 0.14,
    gravitySlam: TRAIT_BOUNDS.gravitySlam.base + randn() * 0.16,
    pullStrength: TRAIT_BOUNDS.pullStrength.base + randn() * 0.09,
  };
  return normalizeTraits(raw, generation);
}

export function createRandomGenome(generation: number): Genome {
  const scaleIH = Math.sqrt(2 / (INPUT_SIZE + HIDDEN_SIZE));
  const scaleHH = 0.55 / Math.sqrt(HIDDEN_SIZE);
  const scaleHO = Math.sqrt(2 / (HIDDEN_SIZE + OUTPUT_SIZE));

  const wIH = new Array<number>(INPUT_SIZE * HIDDEN_SIZE);
  const wHH = new Array<number>(HIDDEN_SIZE * HIDDEN_SIZE);
  const bH = new Array<number>(HIDDEN_SIZE);
  const wHO = new Array<number>(HIDDEN_SIZE * OUTPUT_SIZE);
  const bO = new Array<number>(OUTPUT_SIZE);

  for (let i = 0; i < wIH.length; i++) wIH[i] = randn() * scaleIH;
  for (let i = 0; i < wHH.length; i++) wHH[i] = randn() * scaleHH;
  for (let i = 0; i < bH.length; i++) bH[i] = randn() * 0.25;
  for (let i = 0; i < wHO.length; i++) wHO[i] = randn() * scaleHO;
  for (let i = 0; i < bO.length; i++) bO[i] = randn() * 0.2;

  // Лёгкие эволюционные базовые инстинкты для живой динамики с 1-го поколения
  // (все веса остаются полностью мутируемыми и перестраиваются отбором)
  const setIH = (inp: number, hid: number, val: number) => {
    wIH[inp * HIDDEN_SIZE + hid] += val;
  };
  const setHO = (hid: number, out: number, val: number) => {
    wHO[hid * OUTPUT_SIZE + out] += val;
  };

  // Прицел в сторону врага (индексы входов: 0=dx, 1=dy, 2=dist)
  setIH(0, 0, 0.95);
  setIH(1, 1, 0.95);
  setHO(0, 0, 1.05);
  setHO(1, 1, 1.05);

  // Когда враг схвачен (вход 11 = selfGrapple === 1) — тянуть к полу/стене
  setIH(11, 2, 1.25);
  setIH(7, 2, -0.5);
  setIH(8, 2, 0.5);
  setHO(2, 1, 1.15);
  setHO(2, 0, randn() * 0.9);

  // Рефлекс броска при затянутом удержании (вход 19 = holdProgress)
  setIH(19, 3, 1.4);
  setIH(11, 3, 0.7);
  setHO(3, 2, -1.6);

  // Активный выпуск захвата, когда цель в радиусе или нужна подвижность
  setIH(2, 4, -0.75);
  setIH(14, 5, 0.65);
  setIH(15, 6, 0.65);
  setHO(4, 2, 0.85);
  setHO(5, 0, 0.45);
  setHO(6, 1, 0.45);
  bO[2] += 0.28;

  // Небольшое смещение навстречу врагу
  setIH(0, 7, 0.7);
  setHO(7, 3, 0.65);

  // Ритмический осциллятор в скрытой памяти для маятникового ритма
  wHH[8 * HIDDEN_SIZE + 9] += 0.55;
  wHH[9 * HIDDEN_SIZE + 8] -= 0.55;
  bH[8] += 0.25;
  setHO(8, 2, 0.35);

  const traits = createInitialTraits(generation);
  return {
    id: makeId(generation),
    generationBorn: generation,
    wIH,
    wHH,
    bH,
    wHO,
    bO,
    traits,
    archetype: classifyArchetype(traits),
    bestFitness: 0,
    lastFitness: 0,
    wins: 0,
    matches: 0,
    novelty: 50,
  };
}

export function cloneGenome(g: Genome): Genome {
  return {
    ...g,
    wIH: g.wIH.slice(),
    wHH: g.wHH.slice(),
    bH: g.bH.slice(),
    wHO: g.wHO.slice(),
    bO: g.bO.slice(),
    traits: { ...g.traits },
  };
}

function crossoverArray(a: number[], b: number[]): number[] {
  const out = new Array<number>(a.length);
  const split = Math.floor(Math.random() * a.length);
  const useUniform = Math.random() < 0.6;
  for (let i = 0; i < a.length; i++) {
    if (useUniform) {
      out[i] = Math.random() < 0.55 ? a[i] : b[i];
    } else {
      out[i] = i < split ? a[i] : b[i];
    }
  }
  return out;
}

function mutateArray(arr: number[], rate: number, sigma: number): void {
  for (let i = 0; i < arr.length; i++) {
    const r = Math.random();
    if (r < rate) {
      arr[i] = clamp(arr[i] + randn() * sigma, -4.5, 4.5);
    } else if (r < rate * 1.06) {
      // Редкая резкая мутация для выхода из локального минимума
      arr[i] = clamp(arr[i] * -0.5 + randn() * sigma * 1.8, -4.5, 4.5);
    }
  }
}

export function breedGenome(
  parentA: Genome,
  parentB: Genome,
  generation: number,
  intensity = 1
): Genome {
  const rate = clamp(0.14 * intensity, 0.08, 0.38);
  const sigma = clamp(0.28 * intensity, 0.14, 0.65);

  const wIH = crossoverArray(parentA.wIH, parentB.wIH);
  const wHH = crossoverArray(parentA.wHH, parentB.wHH);
  const bH = crossoverArray(parentA.bH, parentB.bH);
  const wHO = crossoverArray(parentA.wHO, parentB.wHO);
  const bO = crossoverArray(parentA.bO, parentB.bO);

  mutateArray(wIH, rate, sigma);
  mutateArray(wHH, rate * 0.9, sigma * 0.78);
  mutateArray(bH, rate, sigma * 0.85);
  mutateArray(wHO, rate, sigma);
  mutateArray(bO, rate, sigma * 0.85);

  // Мутации способностей (длина захвата, сила броска, гравитационный удар, тяга)
  const rawTraits: FighterTraits = {
    grappleRange:
      (Math.random() < 0.55 ? parentA.traits.grappleRange : parentB.traits.grappleRange) +
      randn() * 38 * intensity,
    throwPower:
      (Math.random() < 0.55 ? parentA.traits.throwPower : parentB.traits.throwPower) +
      randn() * 0.11 * intensity,
    gravitySlam:
      (Math.random() < 0.55 ? parentA.traits.gravitySlam : parentB.traits.gravitySlam) +
      randn() * 0.12 * intensity,
    pullStrength:
      (Math.random() < 0.55 ? parentA.traits.pullStrength : parentB.traits.pullStrength) +
      randn() * 0.07 * intensity,
  };

  // С вероятностью 24% делаем акцентированную мутацию одной случайной способности
  if (Math.random() < 0.24 * intensity) {
    const roll = Math.floor(Math.random() * 4);
    if (roll === 0) rawTraits.grappleRange += randn() * 75;
    else if (roll === 1) rawTraits.throwPower += randn() * 0.22;
    else if (roll === 2) rawTraits.gravitySlam += randn() * 0.24;
    else rawTraits.pullStrength += randn() * 0.14;
  }

  const traits = normalizeTraits(rawTraits, generation);
  return {
    id: makeId(generation),
    generationBorn: generation,
    wIH,
    wHH,
    bH,
    wHO,
    bO,
    traits,
    archetype: classifyArchetype(traits),
    bestFitness: 0,
    lastFitness: 0,
    wins: 0,
    matches: 0,
    novelty: 50,
  };
}

function encodeGrappleMode(mode: GrappleMode): number {
  switch (mode) {
    case "retracting":
      return -1;
    case "idle":
      return 0;
    case "extending":
      return 0.35;
    case "anchored":
      return 0.7;
    case "grabbed":
      return 1;
  }
}

export class NeuralAgent {
  public readonly genome: Genome;
  private hidden: Float32Array;
  private nextHidden: Float32Array;
  private inputs: Float32Array;

  private decisionTimer = 0;
  private actionSampleTimer = 0;
  private holdLockTimer = 0;
  private currentHold = false;
  private smoothAimX = 1;
  private smoothAimY = 0;

  private tokenHistory: string[] = [];
  private uniqueTokenSet = new Set<string>();
  private lastToken = "";
  private consecutiveRepeats = 0;
  private totalSamples = 0;
  private noveltyImpulseX = 0;
  private noveltyImpulseY = 0;
  private noveltyTimer = 0;

  constructor(genome: Genome) {
    this.genome = genome;
    this.hidden = new Float32Array(HIDDEN_SIZE);
    this.nextHidden = new Float32Array(HIDDEN_SIZE);
    this.inputs = new Float32Array(INPUT_SIZE);
  }

  public reset(initialFacingX: number): void {
    this.hidden.fill(0);
    this.nextHidden.fill(0);
    this.decisionTimer = 0;
    this.actionSampleTimer = 0;
    this.holdLockTimer = 0;
    this.currentHold = false;
    this.smoothAimX = initialFacingX >= 0 ? 1 : -1;
    this.smoothAimY = -0.15;
    this.tokenHistory = [];
    this.uniqueTokenSet.clear();
    this.lastToken = "";
    this.consecutiveRepeats = 0;
    this.totalSamples = 0;
    this.noveltyImpulseX = 0;
    this.noveltyImpulseY = 0;
    this.noveltyTimer = 0;
  }

  public decide(
    self: Fighter,
    opp: Fighter,
    arena: Arena,
    timeLeft: number,
    dt: number
  ): FighterInput {
    this.decisionTimer -= dt;
    this.actionSampleTimer -= dt;
    this.holdLockTimer = Math.max(0, this.holdLockTimer - dt);
    this.noveltyTimer = Math.max(0, this.noveltyTimer - dt);

    let outAimX = this.smoothAimX;
    let outAimY = this.smoothAimY;
    let outSteer = 0;
    let wantJump = false;
    let wantSlam = false;

    const shouldTick = this.decisionTimer <= 0;
    if (shouldTick) {
      this.decisionTimer = 0.05; // 20 Гц когнитивный такт
      this.fillInputs(self, opp, arena, timeLeft);
      const outputs = this.forward();

      outAimX = outputs[0];
      outAimY = outputs[1];
      const holdSignal = outputs[2];
      outSteer = outputs[3];

      // Если бот схвачен врагом, добавляем тактический импульс к контр-рывку
      if (self.grabbedBy !== null && this.noveltyTimer <= 0) {
        outAimX += (opp.x - self.x) * 0.002;
        outAimY += (opp.y - self.y) * 0.002;
      }

      // Инъекция новизны при явном зацикливании действий
      if (this.noveltyTimer > 0) {
        outAimX = outAimX * 0.4 + this.noveltyImpulseX * 0.85;
        outAimY = outAimY * 0.4 + this.noveltyImpulseY * 0.85;
      }

      const len = Math.hypot(outAimX, outAimY);
      if (len < 0.12) {
        const dx = opp.x - self.x;
        const dy = opp.y - self.y;
        const d = Math.hypot(dx, dy) || 1;
        outAimX = dx / d;
        outAimY = dy / d;
      } else {
        outAimX /= len;
        outAimY /= len;
      }

      // Плавная инерция прицеливания
      const blend = self.grapple.mode === "grabbed" ? 0.52 : 0.38;
      this.smoothAimX += (outAimX - this.smoothAimX) * blend;
      this.smoothAimY += (outAimY - this.smoothAimY) * blend;
      const sLen = Math.hypot(this.smoothAimX, this.smoothAimY) || 1;
      this.smoothAimX /= sLen;
      this.smoothAimY /= sLen;

      // Гистерезис удержания захвата, чтобы бот делал полноценные дуги и броски
      const selfSpeed = Math.hypot(self.vx, self.vy);
      const stuckAnchored =
        self.grapple.mode === "anchored" &&
        (self.grapple.holdTime > 1.05 || (self.grapple.holdTime > 0.34 && selfSpeed < 130));

      if (stuckAnchored) {
        // Не зависаем на одном блоке — отпускаем и выбираем новую дугу с импульсом вверх/вбок
        this.currentHold = false;
        this.holdLockTimer = 0.18;
        this.noveltyImpulseX = opp.x >= self.x ? 0.68 : -0.68;
        this.noveltyImpulseY = -0.82 + (Math.random() - 0.5) * 0.45;
        this.noveltyTimer = 0.42;
      } else if (this.holdLockTimer <= 0) {
        const threshold = this.currentHold ? -0.18 : 0.1;
        const nextHold = holdSignal > threshold;

        // Если враг схвачен слишком долго — принудительно бросаем в выбранном направлении
        if (self.grapple.mode === "grabbed" && self.grapple.holdTime > 0.64) {
          this.currentHold = false;
          this.holdLockTimer = 0.14;
        } else if (nextHold !== this.currentHold) {
          this.currentHold = nextHold;
          this.holdLockTimer = nextHold ? 0.16 : 0.09;
        }
      }

      wantJump = self.grounded && this.smoothAimY < -0.58 && holdSignal > 0.15;
      wantSlam =
        !self.grounded &&
        self.grapple.mode === "idle" &&
        self.y < arena.bounds.bottom - 140 &&
        this.smoothAimY > 0.74 &&
        Math.abs(opp.x - self.x) < 230 &&
        outSteer < -0.15;
    }

    // Оценка повторяемости действий и наложение штрафа
    if (this.actionSampleTimer <= 0) {
      this.actionSampleTimer = 0.16;
      this.recordActionAndPenalize(self, arena);
    }

    const aimDist = 360;
    return {
      aimWorldX: self.x + this.smoothAimX * aimDist,
      aimWorldY: self.y + this.smoothAimY * aimDist,
      holdGrapple: this.currentHold,
      steerX: clamp(outSteer, -1, 1),
      jump: wantJump,
      slamDive: wantSlam,
      showReticle: false,
    };
  }

  private fillInputs(self: Fighter, opp: Fighter, arena: Arena, timeLeft: number): void {
    const inp = this.inputs;
    const dx = opp.x - self.x;
    const dy = opp.y - self.y;
    const dist = Math.hypot(dx, dy);

    inp[0] = clamp(dx / (WORLD_W * 0.5), -1, 1);
    inp[1] = clamp(dy / (WORLD_H * 0.5), -1, 1);
    inp[2] = clamp((dist / self.traits.grappleRange) * 2 - 1, -1, 1);
    inp[3] = clamp(self.vx / 1100, -1, 1);
    inp[4] = clamp(self.vy / 1100, -1, 1);
    inp[5] = clamp(opp.vx / 1100, -1, 1);
    inp[6] = clamp(opp.vy / 1100, -1, 1);

    const wSpan = Math.max(200, arena.bounds.right - arena.bounds.left);
    const hSpan = Math.max(200, arena.bounds.bottom - arena.bounds.top);
    inp[7] = clamp(((self.x - arena.bounds.left) / wSpan) * 2 - 1, -1, 1);
    inp[8] = clamp(((arena.bounds.right - self.x) / wSpan) * 2 - 1, -1, 1);
    inp[9] = clamp(((self.y - arena.bounds.top) / hSpan) * 2 - 1, -1, 1);
    inp[10] = clamp(((arena.bounds.bottom - self.y) / hSpan) * 2 - 1, -1, 1);

    inp[11] = encodeGrappleMode(self.grapple.mode);
    inp[12] = encodeGrappleMode(opp.grapple.mode);
    inp[13] = self.grabbedBy !== null ? 1 : -1;

    // Ближайшая платформа
    let bestPlatDx = 0;
    let bestPlatDy = 0;
    let bestPlatD2 = Infinity;
    for (const p of arena.platforms) {
      const px = p.x + p.w * 0.5 - self.x;
      const py = p.y + p.h * 0.5 - self.y;
      const d2 = px * px + py * py;
      if (d2 < bestPlatD2) {
        bestPlatD2 = d2;
        bestPlatDx = px;
        bestPlatDy = py;
      }
    }
    inp[14] = bestPlatD2 < Infinity ? clamp(bestPlatDx / 520, -1, 1) : 0;
    inp[15] = bestPlatD2 < Infinity ? clamp(bestPlatDy / 420, -1, 1) : 0;

    // Ближайший батут или зона ускорения
    let bestSpecDx = 0;
    let bestSpecDy = 0;
    let bestSpecD2 = Infinity;
    for (const pad of arena.bouncePads) {
      const px = pad.x + pad.w * 0.5 - self.x;
      const py = pad.y + pad.h * 0.5 - self.y;
      const d2 = px * px + py * py;
      if (d2 < bestSpecD2) {
        bestSpecD2 = d2;
        bestSpecDx = px;
        bestSpecDy = py;
      }
    }
    for (const z of arena.boostZones) {
      const px = z.x + z.w * 0.5 - self.x;
      const py = z.y + z.h * 0.5 - self.y;
      const d2 = px * px + py * py;
      if (d2 < bestSpecD2) {
        bestSpecD2 = d2;
        bestSpecDx = px;
        bestSpecDy = py;
      }
    }
    inp[16] = bestSpecD2 < Infinity ? clamp(bestSpecDx / 520, -1, 1) : 0;
    inp[17] = bestSpecD2 < Infinity ? clamp(bestSpecDy / 420, -1, 1) : 0;

    inp[18] = clamp((timeLeft / ROUND_DURATION) * 2 - 1, -1, 1);
    inp[19] = self.grapple.mode === "grabbed" || self.grapple.mode === "anchored"
      ? clamp(self.grapple.holdTime / 0.85, 0, 1) * 2 - 1
      : self.grounded
        ? 0.5
        : -0.5;
  }

  private forward(): [number, number, number, number] {
    const { wIH, wHH, bH, wHO, bO } = this.genome;
    const inp = this.inputs;
    const hid = this.hidden;
    const next = this.nextHidden;

    for (let h = 0; h < HIDDEN_SIZE; h++) {
      let sum = bH[h];
      for (let i = 0; i < INPUT_SIZE; i++) {
        sum += inp[i] * wIH[i * HIDDEN_SIZE + h];
      }
      for (let ph = 0; ph < HIDDEN_SIZE; ph++) {
        sum += hid[ph] * wHH[ph * HIDDEN_SIZE + h];
      }
      next[h] = Math.tanh(sum);
    }

    // Копируем новое состояние в рекуррентную память
    for (let h = 0; h < HIDDEN_SIZE; h++) {
      hid[h] = next[h];
    }

    const out: [number, number, number, number] = [0, 0, 0, 0];
    for (let o = 0; o < OUTPUT_SIZE; o++) {
      let sum = bO[o];
      for (let h = 0; h < HIDDEN_SIZE; h++) {
        sum += hid[h] * wHO[h * OUTPUT_SIZE + o];
      }
      out[o] = Math.tanh(sum);
    }
    return out;
  }

  private recordActionAndPenalize(self: Fighter, arena: Arena): void {
    const angle = Math.atan2(this.smoothAimY, this.smoothAimX);
    const octant = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 8) & 7;
    const wSpan = Math.max(1, arena.bounds.right - arena.bounds.left);
    const hSpan = Math.max(1, arena.bounds.bottom - arena.bounds.top);
    const col = Math.min(2, Math.max(0, Math.floor(((self.x - arena.bounds.left) / wSpan) * 3)));
    const row = Math.min(1, Math.max(0, Math.floor(((self.y - arena.bounds.top) / hSpan) * 2)));
    const modeTag = self.grapple.mode === "grabbed" ? "G" : self.grapple.mode === "anchored" ? "A" : this.currentHold ? "H" : "I";

    const token = `${octant}:${modeTag}:${col}${row}`;
    this.totalSamples++;
    this.uniqueTokenSet.add(token);

    if (token === this.lastToken) {
      this.consecutiveRepeats++;
    } else {
      this.consecutiveRepeats = 0;
    }
    this.lastToken = token;

    this.tokenHistory.push(token);
    const windowSize = 44;
    if (this.tokenHistory.length > windowSize) {
      this.tokenHistory.shift();
    }

    let penaltyAdd = 0;
    if (this.consecutiveRepeats >= 5) {
      penaltyAdd += Math.min(1.6, 0.35 * (this.consecutiveRepeats - 4));
    }

    // Частота доминирующего действия в скользящем окне
    if (this.tokenHistory.length >= 12) {
      let sameCount = 0;
      let pairCount = 0;
      const lastIdx = this.tokenHistory.length - 1;
      const prevTok = this.tokenHistory[lastIdx - 1];
      for (let i = 0; i <= lastIdx; i++) {
        if (this.tokenHistory[i] === token) sameCount++;
        if (i > 0 && this.tokenHistory[i] === token && this.tokenHistory[i - 1] === prevTok) {
          pairCount++;
        }
      }
      const freq = sameCount / this.tokenHistory.length;
      if (freq > 0.36) {
        penaltyAdd += (freq - 0.36) * 2.6;
      }
      const pairFreq = pairCount / (this.tokenHistory.length - 1);
      if (pairFreq > 0.3) {
        penaltyAdd += (pairFreq - 0.3) * 2.2;
      }

      // При затянутом застое подталкиваем скрытую память, чтобы ИИ пробовал новый манёвр
      if (this.consecutiveRepeats >= 5 && this.noveltyTimer <= 0) {
        const randAngle = Math.random() * Math.PI * 2;
        this.noveltyImpulseX = Math.cos(randAngle);
        this.noveltyImpulseY = Math.sin(randAngle) - 0.35;
        this.noveltyTimer = 0.46;
        this.currentHold = !this.currentHold;
        this.holdLockTimer = 0.14;
        for (let h = 0; h < HIDDEN_SIZE; h++) {
          this.hidden[h] = clamp(this.hidden[h] + randn() * 0.42, -1, 1);
        }
      }
    }

    self.metrics.repetitionPenalty += penaltyAdd;
    self.metrics.uniqueActions = this.uniqueTokenSet.size;
    const expectedVariety = Math.max(8, Math.min(34, this.totalSamples * 0.48));
    const ratio = clamp(this.uniqueTokenSet.size / expectedVariety, 0, 1);
    const penaltyDrag = clamp(self.metrics.repetitionPenalty / 55, 0, 0.5);
    self.metrics.noveltyScore = Math.round(clamp((ratio - penaltyDrag * 0.55) * 100, 12, 100));
  }
}

export function evaluateFitness(
  metrics: RoundMetrics,
  remainingHp: number,
  didWin: boolean,
  wasKo: boolean,
  timeLeft: number
): number {
  let score = 0;
  score += metrics.damageDealt * 3.1;
  score += metrics.slamsLanded * 42;
  score += metrics.gravitySlamHits * 68;
  score += metrics.grabsLanded * 20;
  score += metrics.ramsLanded * 16;
  score += metrics.obstacleUses * 16;
  score += Math.min(5200, metrics.distanceTraveled) * 0.014;
  score += Math.min(36, metrics.uniqueActions) * 4.5;
  score += remainingHp * 0.65;

  if (didWin) {
    score += wasKo ? 175 + timeLeft * 7.5 : 85;
  }

  score -= metrics.damageTaken * 0.95;
  score -= metrics.wallSelfDamage * 1.3;
  score -= Math.min(185, metrics.repetitionPenalty * 4.2);
  score -= Math.min(110, metrics.idleTime * 12);

  return Math.round(Math.max(10, score));
}

export function getEraInfo(generation: number, bestFitness: number): { index: number; title: string } {
  let idx = 0;
  for (let i = 0; i < ERAS.length; i++) {
    const era = ERAS[i];
    if (generation >= era.minGen && bestFitness >= era.minFitness * 0.72) {
      idx = i;
    } else if (generation >= era.minGen * 1.45) {
      idx = i;
    }
  }
  return { index: idx, title: ERAS[idx].title };
}

interface SerializedGenome extends Genome {}

interface PersistedEvolution {
  version: 1;
  generation: number;
  totalRounds: number;
  bestFitness: number;
  champion: SerializedGenome;
  elitePool: SerializedGenome[];
  fitnessHistory: number[];
}

function roundWeights(arr: number[]): number[] {
  return arr.map((v) => Math.round(v * 10000) / 10000);
}

function serializeGenome(g: Genome): SerializedGenome {
  return {
    ...g,
    wIH: roundWeights(g.wIH),
    wHH: roundWeights(g.wHH),
    bH: roundWeights(g.bH),
    wHO: roundWeights(g.wHO),
    bO: roundWeights(g.bO),
    traits: { ...g.traits },
  };
}

function isValidGenome(obj: unknown): obj is Genome {
  if (!obj || typeof obj !== "object") return false;
  const g = obj as Partial<Genome>;
  return (
    typeof g.id === "string" &&
    Array.isArray(g.wIH) &&
    g.wIH.length === INPUT_SIZE * HIDDEN_SIZE &&
    Array.isArray(g.wHH) &&
    g.wHH.length === HIDDEN_SIZE * HIDDEN_SIZE &&
    Array.isArray(g.bH) &&
    g.bH.length === HIDDEN_SIZE &&
    Array.isArray(g.wHO) &&
    g.wHO.length === HIDDEN_SIZE * OUTPUT_SIZE &&
    Array.isArray(g.bO) &&
    g.bO.length === OUTPUT_SIZE &&
    Boolean(g.traits) &&
    typeof g.traits?.grappleRange === "number" &&
    typeof g.traits?.throwPower === "number" &&
    typeof g.traits?.gravitySlam === "number" &&
    typeof g.traits?.pullStrength === "number"
  );
}

export class EvolutionManager {
  public generation = 1;
  public totalRounds = 0;
  public bestFitness = 0;
  public champion: Genome;
  public elitePool: Genome[] = [];
  public fitnessHistory: number[] = [];

  private stagnationCounter = 0;

  constructor() {
    this.champion = createRandomGenome(1);
    this.elitePool = [
      cloneGenome(this.champion),
      createRandomGenome(1),
      createRandomGenome(1),
    ];
    this.load();
  }

  public getStats(): EvolutionStats {
    const era = getEraInfo(this.generation, this.bestFitness);
    return {
      generation: this.generation,
      totalRounds: this.totalRounds,
      bestFitness: this.bestFitness,
      eraIndex: era.index,
      eraTitle: era.title,
      champion: this.champion,
      fitnessHistory: this.fitnessHistory,
    };
  }

  /** Возвращает пару [претендент, чемпион] для следующего эволюционного раунда */
  public createMatchup(): { challenger: Genome; defender: Genome } {
    const defender = cloneGenome(this.champion);

    // Периодически вливаем «свежую кровь» для предотвращения зацикливания эволюции
    const mutationBoost = 1 + Math.min(1.15, this.stagnationCounter * 0.14);
    let challenger: Genome;

    if (this.generation === 1 && this.totalRounds === 0) {
      challenger = createRandomGenome(1);
    } else if (Math.random() < 0.14) {
      challenger = breedGenome(
        this.champion,
        createRandomGenome(this.generation),
        this.generation,
        mutationBoost * 1.25
      );
    } else {
      const partner = this.pickElitePartner();
      challenger = breedGenome(this.champion, partner, this.generation, mutationBoost);
    }

    return { challenger, defender };
  }

  private pickElitePartner(): Genome {
    if (this.elitePool.length === 0) return this.champion;
    const pool = this.elitePool.filter((g) => g.id !== this.champion.id);
    if (pool.length === 0) return this.champion;
    // Турнирный выбор
    const a = pool[Math.floor(Math.random() * pool.length)];
    const b = pool[Math.floor(Math.random() * pool.length)];
    return a.bestFitness >= b.bestFitness ? a : b;
  }

  public recordEvolutionRound(
    challenger: Genome,
    challengerFitness: number,
    challengerNovelty: number,
    challengerWon: boolean,
    defender: Genome,
    defenderFitness: number,
    defenderNovelty: number,
    defenderWon: boolean
  ): { isNewRecord: boolean; crownedNewChampion: boolean; topFitness: number } {
    this.totalRounds++;
    this.generation++;

    challenger.matches++;
    challenger.lastFitness = challengerFitness;
    challenger.bestFitness = Math.max(challenger.bestFitness, challengerFitness);
    challenger.novelty = challengerNovelty;
    if (challengerWon) challenger.wins++;

    this.champion.matches++;
    this.champion.lastFitness = defenderFitness;
    this.champion.bestFitness = Math.max(this.champion.bestFitness, defenderFitness);
    this.champion.novelty = Math.round(this.champion.novelty * 0.4 + defenderNovelty * 0.6);
    if (defenderWon) this.champion.wins++;

    defender.lastFitness = defenderFitness;
    defender.bestFitness = Math.max(defender.bestFitness, defenderFitness);

    const topFitness = Math.max(challengerFitness, defenderFitness);
    this.fitnessHistory.push(topFitness);
    if (this.fitnessHistory.length > HISTORY_LIMIT) {
      this.fitnessHistory.shift();
    }

    let isNewRecord = false;
    if (topFitness > this.bestFitness) {
      this.bestFitness = topFitness;
      isNewRecord = true;
      this.stagnationCounter = 0;
    } else {
      this.stagnationCounter++;
    }

    // Смена чемпиона: если претендент победил И показал сильный фитнес (или явно превзошёл фитнес)
    let crownedNewChampion = false;
    const challengerScore = challengerFitness + (challengerWon ? 42 : 0);
    const defenderScore = defenderFitness + (defenderWon ? 42 : 0);
    if (challengerScore > defenderScore + 6) {
      this.pushToElite(cloneGenome(this.champion));
      this.champion = cloneGenome(challenger);
      crownedNewChampion = true;
    } else {
      this.pushToElite(cloneGenome(challenger));
    }

    this.save();
    return { isNewRecord, crownedNewChampion, topFitness };
  }

  private pushToElite(genome: Genome): void {
    const existingIdx = this.elitePool.findIndex((g) => g.id === genome.id);
    if (existingIdx >= 0) {
      this.elitePool[existingIdx] = genome;
    } else {
      this.elitePool.push(genome);
    }
    this.elitePool.sort((a, b) => b.bestFitness - a.bestFitness);
    if (this.elitePool.length > ELITE_POOL_SIZE) {
      this.elitePool.length = ELITE_POOL_SIZE;
    }
  }

  public reset(): void {
    this.generation = 1;
    this.totalRounds = 0;
    this.bestFitness = 0;
    this.stagnationCounter = 0;
    this.fitnessHistory = [];
    this.champion = createRandomGenome(1);
    this.elitePool = [
      cloneGenome(this.champion),
      createRandomGenome(1),
      createRandomGenome(1),
    ];
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Игнорируем недоступность localStorage
    }
    this.save();
  }

  public save(): void {
    try {
      const payload: PersistedEvolution = {
        version: 1,
        generation: this.generation,
        totalRounds: this.totalRounds,
        bestFitness: this.bestFitness,
        champion: serializeGenome(this.champion),
        elitePool: this.elitePool.slice(0, ELITE_POOL_SIZE).map(serializeGenome),
        fitnessHistory: this.fitnessHistory.slice(-HISTORY_LIMIT),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Игнорируем переполнение или блокировку localStorage
    }
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedEvolution>;
      if (parsed.version !== 1 || !isValidGenome(parsed.champion)) return;

      this.generation = Math.max(1, Number(parsed.generation) || 1);
      this.totalRounds = Math.max(0, Number(parsed.totalRounds) || 0);
      this.bestFitness = Math.max(0, Number(parsed.bestFitness) || 0);
      this.champion = cloneGenome(parsed.champion);
      this.champion.archetype = classifyArchetype(this.champion.traits);

      if (Array.isArray(parsed.elitePool)) {
        this.elitePool = parsed.elitePool
          .filter(isValidGenome)
          .slice(0, ELITE_POOL_SIZE)
          .map((g) => {
            const c = cloneGenome(g);
            c.archetype = classifyArchetype(c.traits);
            return c;
          });
      }
      if (this.elitePool.length === 0) {
        this.elitePool = [cloneGenome(this.champion)];
      }
      if (Array.isArray(parsed.fitnessHistory)) {
        this.fitnessHistory = parsed.fitnessHistory
          .filter((n): n is number => typeof n === "number" && Number.isFinite(n))
          .slice(-HISTORY_LIMIT);
      }
    } catch {
      // Повреждённые данные — начинаем заново
    }
  }
}
