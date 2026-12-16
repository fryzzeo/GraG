export const WORLD_W = 1280;
export const WORLD_H = 720;
export const WALL_THICKNESS = 28;
export const FIGHTER_RADIUS = 22;
export const MAX_HP = 100;
export const ROUND_DURATION = 18;
export const FIXED_DT = 1 / 60;

export type GameMode = "evo" | "pve" | "pvp";
export type SimSpeed = 1 | 5 | 20;
export type FighterSide = 0 | 1;
export type GrappleMode = "idle" | "extending" | "anchored" | "grabbed" | "retracting";

export interface Vec2 {
  x: number;
  y: number;
}

export interface FighterTraits {
  /** Максимальная длина захвата в логических пикселях (390..690) */
  grappleRange: number;
  /** Множитель силы броска врага (0.78..1.58) */
  throwPower: number;
  /** Множитель гравитационного удара и ударной волны (0.78..1.68) */
  gravitySlam: number;
  /** Множитель силы притягивания себя/врага (0.85..1.35) */
  pullStrength: number;
}

export interface Platform {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  moveAmpX: number;
  moveAmpY: number;
  moveSpeed: number;
  movePhase: number;
  vx: number;
  vy: number;
  hookFlash: number;
}

export type BounceOrientation = "up" | "down" | "left" | "right";

export interface BouncePad {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: BounceOrientation;
  strength: number;
  compress: number;
}

export interface BoostZone {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Нормализованное направление ускорения */
  dirX: number;
  dirY: number;
  force: number;
}

export interface ClosingWallsConfig {
  enabled: boolean;
  startDelay: number;
  speed: number;
  minGap: number;
  offset: number;
}

export type ArenaThemeId =
  | "monolith"
  | "cascade"
  | "pendulum"
  | "press"
  | "resonance"
  | "slipstream"
  | "citadel"
  | "vault";

export interface Arena {
  seed: number;
  themeId: ArenaThemeId;
  name: string;
  modifierLabel: string;
  gravity: number;
  gravityLabel: string;
  bounds: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  };
  closingWalls: ClosingWallsConfig;
  platforms: Platform[];
  bouncePads: BouncePad[];
  boostZones: BoostZone[];
  spawns: [Vec2, Vec2];
  time: number;
  crumbleTimer: number;
}

export interface GrappleState {
  mode: GrappleMode;
  tipX: number;
  tipY: number;
  prevTipX: number;
  prevTipY: number;
  dirX: number;
  dirY: number;
  ropeLength: number;
  anchorPlatformId: number | null;
  anchorOffsetX: number;
  anchorOffsetY: number;
  anchorSideWall: "left" | "right" | null;
  holdTime: number;
  cooldown: number;
  wavePhase: number;
  waveAmp: number;
  lastAimX: number;
  lastAimY: number;
  aimVelX: number;
  aimVelY: number;
  didDragAim: boolean;
  startAimX: number;
  startAimY: number;
}

export interface Afterimage {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  angle: number;
  alpha: number;
}

export interface RibbonNode {
  x: number;
  y: number;
}

export interface RoundMetrics {
  damageDealt: number;
  damageTaken: number;
  wallSelfDamage: number;
  slamsLanded: number;
  gravitySlamHits: number;
  grabsLanded: number;
  ramsLanded: number;
  obstacleUses: number;
  distanceTraveled: number;
  idleTime: number;
  repetitionPenalty: number;
  uniqueActions: number;
  noveltyScore: number;
}

export interface Fighter {
  id: FighterSide;
  label: string;
  isPlayer: boolean;
  isChampion: boolean;
  archetype: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  displayHp: number;
  traits: FighterTraits;
  grapple: GrappleState;
  grounded: boolean;
  onWall: -1 | 0 | 1;
  facingX: number;
  facingY: number;
  aimX: number;
  aimY: number;
  showReticle: boolean;
  stunTimer: number;
  grabbedBy: FighterSide | null;
  slamCooldown: number;
  thrownTimer: number;
  thrownBy: FighterSide | null;
  gravitySlamActive: boolean;
  hitFlash: number;
  invulnTimer: number;
  squashX: number;
  squashY: number;
  squashAngle: number;
  spinAngle: number;
  dustTimer: number;
  ghostTimer: number;
  boostSfxCooldown: number;
  prevHolding: boolean;
  ribbon: RibbonNode[];
  afterimages: Afterimage[];
  metrics: RoundMetrics;
}

export interface FighterInput {
  aimWorldX: number;
  aimWorldY: number;
  holdGrapple: boolean;
  /** Лёгкое горизонтальное смещение (-1..1) */
  steerX: number;
  /** Запрос небольшого прыжка с земли */
  jump: boolean;
  /** Запрос гравитационного рывка вниз */
  slamDive: boolean;
  /** Показывать прицел направления (например, для клавиатуры/курсора) */
  showReticle: boolean;
}

export interface Genome {
  id: string;
  generationBorn: number;
  /** Входной -> скрытый + рекуррентный скрытый -> скрытый + смещения */
  wIH: number[];
  wHH: number[];
  bH: number[];
  /** Скрытый -> выходной + смещения */
  wHO: number[];
  bO: number[];
  traits: FighterTraits;
  archetype: string;
  bestFitness: number;
  lastFitness: number;
  wins: number;
  matches: number;
  novelty: number;
}

export interface EvolutionStats {
  generation: number;
  totalRounds: number;
  bestFitness: number;
  eraIndex: number;
  eraTitle: string;
  champion: Genome;
  fitnessHistory: number[];
}

export type SimEvent =
  | { type: "grapple_fire"; fighterId: FighterSide; x: number; y: number }
  | { type: "grapple_anchor"; fighterId: FighterSide; x: number; y: number; nx: number; ny: number }
  | { type: "grapple_grab"; fighterId: FighterSide; targetId: FighterSide; x: number; y: number }
  | { type: "grapple_clash"; x: number; y: number }
  | { type: "throw"; fighterId: FighterSide; targetId: FighterSide; x: number; y: number; power: number }
  | {
      type: "slam";
      victimId: FighterSide;
      attackerId: FighterSide | null;
      x: number;
      y: number;
      nx: number;
      ny: number;
      damage: number;
      intensity: number;
      isGravity: boolean;
      surface: "floor" | "wall" | "ceiling" | "platform";
    }
  | {
      type: "ram";
      victimId: FighterSide;
      attackerId: FighterSide;
      x: number;
      y: number;
      damage: number;
      intensity: number;
    }
  | { type: "bounce"; fighterId: FighterSide; x: number; y: number; nx: number; ny: number }
  | { type: "boost"; fighterId: FighterSide; x: number; y: number; dx: number; dy: number }
  | { type: "gravity_wave"; attackerId: FighterSide; x: number; y: number; radius: number }
  | { type: "dust"; x: number; y: number; vx: number; vy: number }
  | { type: "ko"; winnerId: FighterSide | null; loserId: FighterSide | null; x: number; y: number };

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: "spark" | "dust" | "streak";
  shade: number;
  gravity: number;
  drag: number;
}

export interface GlassShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  size: number;
  ratio: number;
  life: number;
  maxLife: number;
  shade: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  lineWidth: number;
  life: number;
  maxLife: number;
  alpha: number;
  doubleRing: boolean;
}

export interface ImpactDecal {
  x: number;
  y: number;
  nx: number;
  ny: number;
  size: number;
  life: number;
  maxLife: number;
  branches: Array<{ angle: number; len: number; midOffset: number }>;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  scale: number;
  life: number;
  maxLife: number;
  bright: boolean;
}

export interface RoundBanner {
  id: number;
  title: string;
  subtitle: string;
  isNewRecord?: boolean;
  winnerId?: FighterSide | null;
  reason?: "ko" | "time";
}

export interface FighterHudState {
  id: FighterSide;
  label: string;
  hp: number;
  displayHp: number;
  maxHp: number;
  isChampion: boolean;
  isPlayer: boolean;
  archetype: string;
  wins: number;
  traits: FighterTraits;
}

export interface HudSnapshot {
  mode: GameMode;
  speed: SimSpeed;
  menuOpen: boolean;
  muted: boolean;
  generation: number;
  totalRounds: number;
  eraTitle: string;
  bestFitness: number;
  championWins: number;
  championArchetype: string;
  championNovelty: number;
  championTraits: FighterTraits;
  fitnessHistory: number[];
  timeLeft: number;
  roundDuration: number;
  arenaName: string;
  arenaModifier: string;
  gravityLabel: string;
  fighters: [FighterHudState, FighterHudState];
  pveScore: { player: number; ai: number };
  pvpScore: { p1: number; p2: number };
  banner: RoundBanner | null;
  matchOverlay: RoundBanner | null;
  matchCountdown: number;
}

export interface ViewportTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
}
