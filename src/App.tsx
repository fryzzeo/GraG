import { useCallback, useEffect, useRef, useState } from "react";
import { Hud } from "./components/Hud";
import { Overlays } from "./components/Overlays";
import { generateArena, updateArena } from "./game/arenaGenerator";
import { createFighter, stepPhysics } from "./game/physics";
import {
  ArenaRenderer,
  computeViewportTransform,
  createVfxState,
  resetVfxForRound,
  screenToWorld,
  spawnVfxFromEvent,
  updateVfx,
  type VfxState,
} from "./game/renderer";
import { SoundEngine } from "./game/sound";
import {
  type Arena,
  type Fighter,
  type FighterInput,
  type FighterSide,
  FIXED_DT,
  type GameMode,
  type Genome,
  type HudSnapshot,
  ROUND_DURATION,
  type RoundBanner,
  type SimEvent,
  type SimSpeed,
  type ViewportTransform,
  WORLD_H,
  WORLD_W,
} from "./game/types";
import {
  cloneGenome,
  DEFAULT_PLAYER_TRAITS,
  evaluateFitness,
  EvolutionManager,
  NeuralAgent,
} from "./utils/ai";

interface PointerEntry {
  side: FighterSide;
  worldX: number;
  worldY: number;
  pointerType: string;
}

interface EngineState {
  mode: GameMode;
  speed: SimSpeed;
  menuOpen: boolean;
  roundCounter: number;
  bannerSeq: number;
  arena: Arena;
  fighters: [Fighter, Fighter];
  agents: [NeuralAgent | null, NeuralAgent | null];
  matchGenomes: [Genome | null, Genome | null];
  evolution: EvolutionManager;
  sound: SoundEngine;
  renderer: ArenaRenderer;
  vfx: VfxState;
  vt: ViewportTransform;
  timeLeft: number;
  accumulator: number;
  clock: number;
  hitstop: number;
  slowMoTimer: number;
  slowMoScale: number;
  roundEnding: boolean;
  roundEndDelay: number;
  pendingOutcome: { winnerId: FighterSide | null; reason: "ko" | "time" } | null;
  banner: RoundBanner | null;
  bannerTimer: number;
  matchOverlay: RoundBanner | null;
  matchCountdown: number;
  pveScore: { player: number; ai: number };
  pvpScore: { p1: number; p2: number };
  // Состояние ввода
  keys: Set<string>;
  pressedJump: [boolean, boolean];
  pressedSlam: [boolean, boolean];
  pointers: Map<number, PointerEntry>;
  hoverMouse: { active: boolean; worldX: number; worldY: number; lastMoveClock: number };
  keyAim: [{ x: number; y: number }, { x: number; y: number }];
  eventsBuffer: SimEvent[];
}

function buildSnapshot(eng: EngineState): HudSnapshot {
  const stats = eng.evolution.getStats();
  const [f0, f1] = eng.fighters;
  return {
    mode: eng.mode,
    speed: eng.speed,
    menuOpen: eng.menuOpen,
    muted: eng.sound.isMuted(),
    generation: stats.generation,
    totalRounds: stats.totalRounds,
    eraTitle: stats.eraTitle,
    bestFitness: stats.bestFitness,
    championWins: stats.champion.wins,
    championArchetype: stats.champion.archetype,
    championNovelty: stats.champion.novelty,
    championTraits: { ...stats.champion.traits },
    fitnessHistory: stats.fitnessHistory.slice(),
    timeLeft: Math.max(0, eng.timeLeft),
    roundDuration: ROUND_DURATION,
    arenaName: eng.arena.name,
    arenaModifier: eng.arena.modifierLabel,
    gravityLabel: eng.arena.gravityLabel,
    fighters: [
      {
        id: 0,
        label: f0.label,
        hp: f0.hp,
        displayHp: f0.displayHp,
        maxHp: f0.maxHp,
        isChampion: f0.isChampion,
        isPlayer: f0.isPlayer,
        archetype: f0.archetype,
        wins: eng.matchGenomes[0]?.wins ?? 0,
        traits: { ...f0.traits },
      },
      {
        id: 1,
        label: f1.label,
        hp: f1.hp,
        displayHp: f1.displayHp,
        maxHp: f1.maxHp,
        isChampion: f1.isChampion,
        isPlayer: f1.isPlayer,
        archetype: f1.archetype,
        wins: eng.matchGenomes[1]?.wins ?? stats.champion.wins,
        traits: { ...f1.traits },
      },
    ],
    pveScore: { ...eng.pveScore },
    pvpScore: { ...eng.pvpScore },
    banner: eng.banner,
    matchOverlay: eng.matchOverlay,
    matchCountdown: Math.max(0, eng.matchCountdown),
  };
}

function setupRound(eng: EngineState, showTransition: boolean): void {
  eng.roundCounter++;
  eng.arena = generateArena(eng.roundCounter, eng.arena?.themeId);
  eng.timeLeft = ROUND_DURATION;
  eng.roundEnding = false;
  eng.roundEndDelay = 0;
  eng.pendingOutcome = null;
  eng.matchOverlay = null;
  eng.matchCountdown = 0;
  eng.hitstop = 0;
  eng.slowMoTimer = 0;
  eng.slowMoScale = 1;
  eng.pressedJump = [false, false];
  eng.pressedSlam = [false, false];
  eng.keyAim = [
    { x: 1, y: -0.1 },
    { x: -1, y: -0.1 },
  ];

  const [s0, s1] = eng.arena.spawns;

  if (eng.mode === "evo") {
    const { challenger, defender } = eng.evolution.createMatchup();
    const f0 = createFighter({
      id: 0,
      x: s0.x,
      y: s0.y,
      label: "Претендент",
      isPlayer: false,
      isChampion: false,
      archetype: challenger.archetype,
      traits: challenger.traits,
    });
    const f1 = createFighter({
      id: 1,
      x: s1.x,
      y: s1.y,
      label: "Чемпион",
      isPlayer: false,
      isChampion: true,
      archetype: defender.archetype,
      traits: defender.traits,
    });
    const a0 = new NeuralAgent(challenger);
    const a1 = new NeuralAgent(defender);
    a0.reset(1);
    a1.reset(-1);
    eng.fighters = [f0, f1];
    eng.agents = [a0, a1];
    eng.matchGenomes = [challenger, defender];
  } else if (eng.mode === "pve") {
    const champ = cloneGenome(eng.evolution.champion);
    const f0 = createFighter({
      id: 0,
      x: s0.x,
      y: s0.y,
      label: "Вы",
      isPlayer: true,
      isChampion: false,
      archetype: "Игрок",
      traits: DEFAULT_PLAYER_TRAITS,
    });
    const f1 = createFighter({
      id: 1,
      x: s1.x,
      y: s1.y,
      label: `Чемпион #${eng.evolution.generation}`,
      isPlayer: false,
      isChampion: true,
      archetype: champ.archetype,
      traits: champ.traits,
    });
    const a1 = new NeuralAgent(champ);
    a1.reset(-1);
    eng.fighters = [f0, f1];
    eng.agents = [null, a1];
    eng.matchGenomes = [null, champ];
  } else {
    const f0 = createFighter({
      id: 0,
      x: s0.x,
      y: s0.y,
      label: "Игрок 1",
      isPlayer: true,
      isChampion: false,
      archetype: "Игрок",
      traits: DEFAULT_PLAYER_TRAITS,
    });
    const f1 = createFighter({
      id: 1,
      x: s1.x,
      y: s1.y,
      label: "Игрок 2",
      isPlayer: true,
      isChampion: false,
      archetype: "Игрок",
      traits: DEFAULT_PLAYER_TRAITS,
    });
    eng.fighters = [f0, f1];
    eng.agents = [null, null];
    eng.matchGenomes = [null, null];
  }

  resetVfxForRound(eng.vfx, showTransition && eng.speed === 1);
}

function createInitialEngine(): EngineState {
  const evolution = new EvolutionManager();
  const arena = generateArena(1);
  const sound = new SoundEngine();
  const renderer = new ArenaRenderer();
  const vfx = createVfxState();
  const width = typeof window !== "undefined" ? window.innerWidth : WORLD_W;
  const height = typeof window !== "undefined" ? window.innerHeight : WORLD_H;

  const dummyF0 = createFighter({
    id: 0,
    x: arena.spawns[0].x,
    y: arena.spawns[0].y,
    label: "Претендент",
    isPlayer: false,
    isChampion: false,
    archetype: "Сбалансирован",
    traits: DEFAULT_PLAYER_TRAITS,
  });
  const dummyF1 = createFighter({
    id: 1,
    x: arena.spawns[1].x,
    y: arena.spawns[1].y,
    label: "Чемпион",
    isPlayer: false,
    isChampion: true,
    archetype: evolution.champion.archetype,
    traits: evolution.champion.traits,
  });

  const eng: EngineState = {
    mode: "evo",
    speed: 1,
    menuOpen: true,
    roundCounter: 0,
    bannerSeq: 0,
    arena,
    fighters: [dummyF0, dummyF1],
    agents: [null, null],
    matchGenomes: [null, null],
    evolution,
    sound,
    renderer,
    vfx,
    vt: computeViewportTransform(width, height, true, "evo"),
    timeLeft: ROUND_DURATION,
    accumulator: 0,
    clock: 0,
    hitstop: 0,
    slowMoTimer: 0,
    slowMoScale: 1,
    roundEnding: false,
    roundEndDelay: 0,
    pendingOutcome: null,
    banner: null,
    bannerTimer: 0,
    matchOverlay: null,
    matchCountdown: 0,
    pveScore: { player: 0, ai: 0 },
    pvpScore: { p1: 0, p2: 0 },
    keys: new Set(),
    pressedJump: [false, false],
    pressedSlam: [false, false],
    pointers: new Map(),
    hoverMouse: { active: false, worldX: WORLD_W * 0.5, worldY: WORLD_H * 0.5, lastMoveClock: -10 },
    keyAim: [
      { x: 1, y: -0.1 },
      { x: -1, y: -0.1 },
    ],
    eventsBuffer: [],
  };

  setupRound(eng, false);
  return eng;
}

function idleInputFor(f: Fighter): FighterInput {
  return {
    aimWorldX: f.x + f.facingX * 220,
    aimWorldY: f.y + f.facingY * 220,
    holdGrapple: false,
    steerX: 0,
    jump: false,
    slamDive: false,
    showReticle: false,
  };
}

function findPointerForSide(eng: EngineState, side: FighterSide): PointerEntry | null {
  for (const p of eng.pointers.values()) {
    if (p.side === side) return p;
  }
  return null;
}

function readHumanInput(eng: EngineState, side: FighterSide): FighterInput {
  const f = eng.fighters[side];
  const opp = eng.fighters[side === 0 ? 1 : 0];
  const keys = eng.keys;
  const ptr = findPointerForSide(eng, side);

  const jump = eng.pressedJump[side];
  const slamDive = eng.pressedSlam[side];
  eng.pressedJump[side] = false;
  eng.pressedSlam[side] = false;

  if (eng.mode === "pve" && side === 0) {
    const left = keys.has("KeyA") || keys.has("ArrowLeft");
    const right = keys.has("KeyD") || keys.has("ArrowRight");
    const steerX = (right ? 1 : 0) - (left ? 1 : 0);
    const keyHold = keys.has("Space") || keys.has("KeyF");

    let aimX = opp.x;
    let aimY = opp.y;
    let showReticle = false;

    if (ptr) {
      aimX = ptr.worldX;
      aimY = ptr.worldY;
      showReticle = true;
    } else if (eng.hoverMouse.active) {
      aimX = eng.hoverMouse.worldX;
      aimY = eng.hoverMouse.worldY;
      showReticle = true;
    } else {
      const up = keys.has("KeyW") || keys.has("ArrowUp");
      const down = keys.has("KeyS") || keys.has("ArrowDown");
      if (steerX !== 0 || up || down) {
        eng.keyAim[0].x = steerX;
        eng.keyAim[0].y = (down ? 1 : 0) - (up ? 1 : 0);
      }
      aimX = f.x + eng.keyAim[0].x * 320;
      aimY = f.y + eng.keyAim[0].y * 320;
      showReticle = true;
    }

    return {
      aimWorldX: aimX,
      aimWorldY: aimY,
      holdGrapple: Boolean(ptr) || keyHold,
      steerX,
      jump,
      slamDive,
      showReticle,
    };
  }

  // Режим PvP (Игрок 1: WASD + F/Space/ShiftLeft или левый тач; Игрок 2: мышь или стрелки + Enter/Slash/ShiftRight или правый тач)
  const isP1 = side === 0;
  const left = isP1 ? keys.has("KeyA") : keys.has("ArrowLeft");
  const right = isP1 ? keys.has("KeyD") : keys.has("ArrowRight");
  const up = isP1 ? keys.has("KeyW") : keys.has("ArrowUp");
  const down = isP1 ? keys.has("KeyS") : keys.has("ArrowDown");
  const kx = (right ? 1 : 0) - (left ? 1 : 0);
  const ky = (down ? 1 : 0) - (up ? 1 : 0);

  if (kx !== 0 || ky !== 0) {
    const len = Math.hypot(kx, ky) || 1;
    eng.keyAim[side].x = kx / len;
    eng.keyAim[side].y = ky / len;
  }

  const keyHold = isP1
    ? keys.has("Space") || keys.has("KeyF") || keys.has("ShiftLeft")
    : keys.has("Enter") || keys.has("Slash") || keys.has("ShiftRight") || keys.has("Numpad0");

  let aimX = f.x + eng.keyAim[side].x * 290;
  let aimY = f.y + eng.keyAim[side].y * 290;
  let showReticle = true;

  if (ptr) {
    aimX = ptr.worldX;
    aimY = ptr.worldY;
  } else if (!isP1 && eng.hoverMouse.active && eng.clock - eng.hoverMouse.lastMoveClock < 4) {
    // На ПК второй игрок может удобно целиться и хватать мышью
    aimX = eng.hoverMouse.worldX;
    aimY = eng.hoverMouse.worldY;
  } else if (kx === 0 && ky === 0 && !keyHold && f.grapple.mode === "idle") {
    showReticle = true;
  }

  return {
    aimWorldX: aimX,
    aimWorldY: aimY,
    holdGrapple: Boolean(ptr) || keyHold,
    steerX: kx,
    jump,
    slamDive,
    showReticle,
  };
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<EngineState | null>(null);

  if (!engineRef.current) {
    engineRef.current = createInitialEngine();
  }

  const [snapshot, setSnapshot] = useState<HudSnapshot>(() => buildSnapshot(engineRef.current!));

  const syncHud = useCallback(() => {
    const eng = engineRef.current;
    if (eng) setSnapshot(buildSnapshot(eng));
  }, []);

  const updateCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    const eng = engineRef.current;
    if (!canvas || !eng) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.floor(width * dpr);
    const targetH = Math.floor(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    eng.vt = computeViewportTransform(width, height, eng.menuOpen, eng.mode);
  }, []);

  const handleSetSpeed = useCallback(
    (speed: SimSpeed) => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.sound.unlock();
      eng.sound.playClick();
      eng.speed = speed;
      if (speed > 1) {
        eng.hitstop = 0;
        eng.slowMoTimer = 0;
        eng.slowMoScale = 1;
      }
      syncHud();
    },
    [syncHud]
  );

  const handleStartMode = useCallback(
    (mode: GameMode) => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.sound.unlock();
      eng.sound.playClick();
      const modeChanged = eng.mode !== mode;
      eng.mode = mode;
      eng.menuOpen = false;
      eng.pointers.clear();
      if (mode !== "evo") {
        eng.speed = 1;
        eng.banner = null;
      }
      if (mode === "pve") {
        eng.pveScore = { player: 0, ai: 0 };
      } else if (mode === "pvp") {
        eng.pvpScore = { p1: 0, p2: 0 };
      }
      if (modeChanged || eng.matchOverlay || eng.roundEnding) {
        setupRound(eng, true);
      }
      updateCanvasSize();
      syncHud();
    },
    [syncHud, updateCanvasSize]
  );

  const handleJoinFight = useCallback(() => {
    handleStartMode("pve");
  }, [handleStartMode]);

  const handleReturnToEvo = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.sound.unlock();
    eng.sound.playClick();
    eng.mode = "evo";
    eng.menuOpen = false;
    eng.speed = 1;
    eng.pointers.clear();
    setupRound(eng, true);
    updateCanvasSize();
    syncHud();
  }, [syncHud, updateCanvasSize]);

  const handleNextRound = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.sound.unlock();
    eng.sound.playClick();
    eng.pointers.clear();
    setupRound(eng, true);
    syncHud();
  }, [syncHud]);

  const handleOpenMenu = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.sound.unlock();
    eng.sound.playClick();
    eng.menuOpen = true;
    eng.pointers.clear();
    eng.matchOverlay = null;
    // За стеклом стартового меню всегда идёт живая фоновая эволюция ботов
    if (eng.mode !== "evo") {
      eng.mode = "evo";
      eng.speed = 1;
      setupRound(eng, false);
    } else if (eng.speed > 5) {
      eng.speed = 1;
    }
    updateCanvasSize();
    syncHud();
  }, [syncHud, updateCanvasSize]);

  const handleResetEvolution = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.sound.unlock();
    eng.sound.playClick();
    eng.evolution.reset();
    eng.pveScore = { player: 0, ai: 0 };
    eng.banner = null;
    setupRound(eng, false);
    syncHud();
  }, [syncHud]);

  const handleToggleMute = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.sound.toggleMute();
    syncHud();
  }, [syncHud]);

  // Главный цикл симуляции и рендеринга (60 FPS, фиксированный шаг)
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    updateCanvasSize();

    const finishRound = (winnerId: FighterSide | null, reason: "ko" | "time") => {
      if (eng.mode === "evo") {
        const g0 = eng.matchGenomes[0];
        const g1 = eng.matchGenomes[1];
        const [f0, f1] = eng.fighters;
        let subtitle = "";
        let isNewRecord = false;

        if (g0 && g1) {
          const fit0 = evaluateFitness(f0.metrics, f0.hp, winnerId === 0, reason === "ko", eng.timeLeft);
          const fit1 = evaluateFitness(f1.metrics, f1.hp, winnerId === 1, reason === "ko", eng.timeLeft);
          const res = eng.evolution.recordEvolutionRound(
            g0,
            fit0,
            f0.metrics.noveltyScore,
            winnerId === 0,
            g1,
            fit1,
            f1.metrics.noveltyScore,
            winnerId === 1
          );
          isNewRecord = res.isNewRecord;
          if (res.crownedNewChampion) {
            subtitle = `Новый чемпион · ${eng.evolution.champion.archetype}`;
          } else if (res.isNewRecord) {
            subtitle = `Рекорд ${res.topFitness} · Чемпион устоял`;
          } else {
            subtitle = `Фитнес ${res.topFitness} · Мутация`;
          }
        }

        setupRound(eng, true);
        eng.bannerSeq++;
        eng.banner = {
          id: eng.bannerSeq,
          title: `ПОКОЛЕНИЕ #${eng.evolution.generation}`,
          subtitle: subtitle ? `${subtitle} · ${eng.arena.name}` : eng.arena.name,
          isNewRecord,
        };
        eng.bannerTimer = eng.speed === 1 ? 2.8 : 1.1;
        syncHud();
        return;
      }

      // PvE / PvP: обновляем счёт и показываем компактный оверлей исхода раунда
      let title = "Ничья";
      let subtitle = `${eng.arena.name}`;

      if (eng.mode === "pve") {
        if (winnerId === 0) {
          eng.pveScore.player++;
          title = "Победа";
          subtitle = `Чемпион пок. #${eng.evolution.generation} повержен · Счёт ${eng.pveScore.player}:${eng.pveScore.ai}`;
        } else if (winnerId === 1) {
          eng.pveScore.ai++;
          title = "Поражение";
          subtitle = `Чемпион сильнее · Счёт ${eng.pveScore.player}:${eng.pveScore.ai}`;
        } else {
          subtitle = `Равный бой · Счёт ${eng.pveScore.player}:${eng.pveScore.ai}`;
        }
      } else {
        if (winnerId === 0) {
          eng.pvpScore.p1++;
          title = "Игрок 1 победил";
        } else if (winnerId === 1) {
          eng.pvpScore.p2++;
          title = "Игрок 2 победил";
        }
        subtitle = `Счёт ${eng.pvpScore.p1} : ${eng.pvpScore.p2} · ${eng.arena.name}`;
      }

      eng.bannerSeq++;
      eng.matchOverlay = {
        id: eng.bannerSeq,
        title,
        subtitle,
        winnerId,
        reason,
      };
      eng.matchCountdown = 2.8;
      syncHud();
    };

    const triggerRoundEnd = (winnerId: FighterSide | null, reason: "ko" | "time") => {
      if (eng.roundEnding || eng.matchOverlay) return;
      if (eng.mode === "evo" && eng.speed > 1) {
        finishRound(winnerId, reason);
        return;
      }
      eng.roundEnding = true;
      eng.pendingOutcome = { winnerId, reason };
      eng.roundEndDelay = reason === "ko" ? 0.85 : 0.35;
      if (reason === "ko") {
        eng.hitstop = 0.055;
        eng.slowMoTimer = 0.8;
        eng.slowMoScale = 0.28;
      }
      if (!eng.menuOpen) {
        eng.sound.playRoundEnd(reason === "ko");
      }
    };

    const processEvents = (playAudio: boolean, allowSlowMo: boolean, spawnVisuals: boolean) => {
      const evs = eng.eventsBuffer;
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        if (spawnVisuals) {
          spawnVfxFromEvent(eng.vfx, ev);
        }
        switch (ev.type) {
          case "grapple_fire":
            if (playAudio) eng.sound.playGrappleFire();
            break;
          case "grapple_anchor":
            if (playAudio) eng.sound.playAnchor();
            break;
          case "grapple_grab":
            if (playAudio) eng.sound.playGrab();
            if (allowSlowMo) eng.hitstop = Math.max(eng.hitstop, 0.02);
            break;
          case "grapple_clash":
            if (playAudio) eng.sound.playClash();
            if (allowSlowMo) eng.hitstop = Math.max(eng.hitstop, 0.032);
            break;
          case "throw":
            if (playAudio) eng.sound.playThrow(ev.power);
            break;
          case "slam":
            if (playAudio) eng.sound.playSlam(ev.intensity, ev.isGravity);
            if (allowSlowMo && ev.damage > 0 && (ev.intensity > 0.72 || ev.isGravity)) {
              eng.hitstop = Math.max(
                eng.hitstop,
                ev.isGravity || ev.intensity > 0.96 ? 0.038 : 0.022
              );
              eng.slowMoTimer = Math.max(eng.slowMoTimer, ev.isGravity ? 0.19 : 0.14);
              eng.slowMoScale = Math.min(eng.slowMoScale, 0.38);
            }
            break;
          case "ram":
            if (playAudio) eng.sound.playSlam(ev.intensity * 0.75, false);
            if (allowSlowMo && ev.intensity > 0.65) {
              eng.hitstop = Math.max(eng.hitstop, 0.02);
            }
            break;
          case "bounce":
            if (playAudio) eng.sound.playBounce();
            break;
          case "boost":
            if (playAudio) eng.sound.playBoost();
            break;
          case "ko":
            triggerRoundEnd(ev.winnerId, "ko");
            break;
          default:
            break;
        }
      }
      evs.length = 0;
    };

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const isFastEvo = eng.mode === "evo" && eng.speed > 1;
      eng.clock += rawDt * (isFastEvo ? Math.min(4, eng.speed * 0.5) : 1);

      // Таймер баннера эволюции
      if (eng.banner && eng.bannerTimer > 0) {
        eng.bannerTimer -= rawDt;
        if (eng.bannerTimer <= 0) {
          eng.banner = null;
          syncHud();
        }
      }

      // Автопереход после оверлея исхода PvE/PvP
      if (eng.matchOverlay && !eng.menuOpen) {
        eng.matchCountdown -= rawDt;
        if (eng.matchCountdown <= 0) {
          setupRound(eng, true);
          syncHud();
        }
      }

      // Ожидание короткого slow-mo хвоста после KO
      if (eng.roundEnding && !eng.matchOverlay) {
        eng.roundEndDelay -= rawDt;
        if (eng.roundEndDelay <= 0 && eng.pendingOutcome) {
          const out = eng.pendingOutcome;
          eng.pendingOutcome = null;
          finishRound(out.winnerId, out.reason);
        }
      }

      // Хитстоп и микро-замедление времени (только на скорости x1)
      let simScale: number = isFastEvo ? eng.speed : 1;
      if (!isFastEvo) {
        if (eng.hitstop > 0) {
          eng.hitstop = Math.max(0, eng.hitstop - rawDt);
          simScale = 0;
        } else if (eng.slowMoTimer > 0) {
          eng.slowMoTimer = Math.max(0, eng.slowMoTimer - rawDt);
          simScale = eng.slowMoScale;
          if (eng.slowMoTimer <= 0) eng.slowMoScale = 1;
        }
      }

      if (!eng.matchOverlay && simScale > 0) {
        eng.accumulator += rawDt * simScale;
        const maxSteps = isFastEvo ? eng.speed * 3 : 4;
        let steps = Math.floor(eng.accumulator / FIXED_DT);
        if (steps > maxSteps) {
          steps = maxSteps;
          eng.accumulator = 0;
        } else {
          eng.accumulator -= steps * FIXED_DT;
        }

        for (let s = 0; s < steps; s++) {
          if (eng.matchOverlay) break;
          const isFinalSubstep = s === steps - 1;
          const emitCosmetics = !isFastEvo || isFinalSubstep;

          updateArena(eng.arena, FIXED_DT);

          let inp0: FighterInput;
          let inp1: FighterInput;

          if (eng.roundEnding) {
            inp0 = idleInputFor(eng.fighters[0]);
            inp1 = idleInputFor(eng.fighters[1]);
          } else {
            inp0 = eng.agents[0]
              ? eng.agents[0].decide(eng.fighters[0], eng.fighters[1], eng.arena, eng.timeLeft, FIXED_DT)
              : readHumanInput(eng, 0);
            inp1 = eng.agents[1]
              ? eng.agents[1].decide(eng.fighters[1], eng.fighters[0], eng.arena, eng.timeLeft, FIXED_DT)
              : readHumanInput(eng, 1);
          }

          eng.eventsBuffer.length = 0;
          stepPhysics(
            eng.fighters,
            [inp0, inp1],
            eng.arena,
            FIXED_DT,
            eng.eventsBuffer,
            { emitCosmetics }
          );

          // Звук активен на скорости x1 вне стартового меню, а slow-mo — всегда на x1
          processEvents(!isFastEvo && !eng.menuOpen, !isFastEvo, emitCosmetics);

          // Пыль от движущихся гидравлических стен
          if (emitCosmetics && eng.arena.crumbleTimer >= 0.14) {
            eng.arena.crumbleTimer = 0;
            const y = eng.arena.bounds.top + Math.random() * (eng.arena.bounds.bottom - eng.arena.bounds.top);
            spawnVfxFromEvent(eng.vfx, {
              type: "dust",
              x: eng.arena.bounds.left + 4,
              y,
              vx: 40 + Math.random() * 50,
              vy: -20 + Math.random() * 40,
            });
            spawnVfxFromEvent(eng.vfx, {
              type: "dust",
              x: eng.arena.bounds.right - 4,
              y: eng.arena.bounds.top + Math.random() * (eng.arena.bounds.bottom - eng.arena.bounds.top),
              vx: -40 - Math.random() * 50,
              vy: -20 + Math.random() * 40,
            });
          }

          // Таймер раунда
          if (!eng.roundEnding) {
            eng.timeLeft -= FIXED_DT;
            if (eng.timeLeft <= 0) {
              eng.timeLeft = 0;
              const hp0 = eng.fighters[0].hp;
              const hp1 = eng.fighters[1].hp;
              const winner: FighterSide | null = hp0 > hp1 + 0.5 ? 0 : hp1 > hp0 + 0.5 ? 1 : null;
              triggerRoundEnd(winner, "time");
            }
          }
        }
      }

      // Обновляем визуальные эффекты (тряска, осколки, волны)
      updateVfx(eng.vfx, rawDt * (eng.slowMoTimer > 0 && !isFastEvo ? 0.5 : 1));

      // Рендеринг кадра
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d", { alpha: false });
        if (ctx) {
          const dpr = canvas.width / Math.max(1, eng.vt.width);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          eng.renderer.render(ctx, {
            arena: eng.arena,
            fighters: eng.fighters,
            vfx: eng.vfx,
            generation: eng.evolution.generation,
            mode: eng.mode,
            speed: eng.speed,
            menuOpen: eng.menuOpen,
            clock: eng.clock,
            vt: eng.vt,
          });
        }
      }

      // Обновляем React HUD с частотой ~20 Гц (без лишних перерисовок DOM)
      hudTimer += rawDt;
      if (hudTimer >= 0.05) {
        hudTimer = 0;
        syncHud();
      }
    };

    rafId = requestAnimationFrame(frame);

    const onResize = () => updateCanvasSize();
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Space" ||
        e.code === "ArrowUp" ||
        e.code === "ArrowDown" ||
        e.code === "ArrowLeft" ||
        e.code === "ArrowRight"
      ) {
        e.preventDefault();
      }
      eng.sound.unlock();
      if (e.code === "Escape") {
        if (!eng.menuOpen) handleOpenMenu();
        else handleStartMode("evo");
        return;
      }
      if (!eng.keys.has(e.code)) {
        if (e.code === "KeyW") eng.pressedJump[0] = true;
        if (e.code === "KeyS") eng.pressedSlam[0] = true;
        if (e.code === "ArrowUp") {
          eng.pressedJump[eng.mode === "pvp" ? 1 : 0] = true;
        }
        if (e.code === "ArrowDown") {
          eng.pressedSlam[eng.mode === "pvp" ? 1 : 0] = true;
        }
      }
      eng.keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      eng.keys.delete(e.code);
    };
    const onBlur = () => {
      eng.keys.clear();
      eng.pointers.clear();
    };

    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize, { passive: true });
    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [handleOpenMenu, handleStartMode, syncHud, updateCanvasSize]);

  // Единые Pointer Events для мыши и мультитача (PvE и PvP)
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const eng = engineRef.current;
    const canvas = canvasRef.current;
    if (!eng || !canvas) return;
    eng.sound.unlock();
    if (eng.menuOpen || eng.mode === "evo" || eng.matchOverlay) return;

    const rect = canvas.getBoundingClientRect();
    const world = screenToWorld(e.clientX, e.clientY, rect, eng.vt);

    let side: FighterSide = 0;
    if (eng.mode === "pvp") {
      if (e.pointerType === "mouse") {
        side = 1; // В PvP на ПК мышь управляет Игроком 2 (И1 — WASD + F/Space)
      } else {
        // На сенсорном экране левая половина закрепляется за И1, правая за И2
        side = e.clientX - rect.left < rect.width * 0.5 ? 0 : 1;
      }
      // Не перезаписываем уже активный палец того же игрока
      if (findPointerForSide(eng, side)) return;
    }

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Игнорируем неподдерживаемый захват указателя
    }

    eng.pointers.set(e.pointerId, {
      side,
      worldX: world.x,
      worldY: world.y,
      pointerType: e.pointerType,
    });

    if (e.pointerType === "mouse") {
      eng.hoverMouse.active = true;
      eng.hoverMouse.worldX = world.x;
      eng.hoverMouse.worldY = world.y;
      eng.hoverMouse.lastMoveClock = eng.clock;
    }
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const eng = engineRef.current;
    const canvas = canvasRef.current;
    if (!eng || !canvas) return;

    const rect = canvas.getBoundingClientRect();
    const world = screenToWorld(e.clientX, e.clientY, rect, eng.vt);

    const existing = eng.pointers.get(e.pointerId);
    if (existing) {
      existing.worldX = world.x;
      existing.worldY = world.y;
    }

    if (e.pointerType === "mouse") {
      eng.hoverMouse.active = true;
      eng.hoverMouse.worldX = world.x;
      eng.hoverMouse.worldY = world.y;
      eng.hoverMouse.lastMoveClock = eng.clock;
    }
  }, []);

  const handlePointerUpOrCancel = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.pointers.delete(e.pointerId);
  }, []);

  const cursorClass =
    !snapshot.menuOpen && snapshot.mode !== "evo" && !snapshot.matchOverlay
      ? "cursor-crosshair"
      : "cursor-default";

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#050505]">
      <canvas
        ref={canvasRef}
        className={`game-canvas ${cursorClass}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onContextMenu={(e) => e.preventDefault()}
      />

      <Hud
        snapshot={snapshot}
        onSetSpeed={handleSetSpeed}
        onJoinFight={handleJoinFight}
        onReturnToEvo={handleReturnToEvo}
        onRestartRound={handleNextRound}
        onOpenMenu={handleOpenMenu}
        onToggleMute={handleToggleMute}
      />

      <Overlays
        snapshot={snapshot}
        onStartMode={handleStartMode}
        onNextRound={handleNextRound}
        onResetEvolution={handleResetEvolution}
        onToggleMute={handleToggleMute}
      />
    </main>
  );
}

export default App;
