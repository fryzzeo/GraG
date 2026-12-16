import { useState } from "react";
import {
  ArrowRight,
  Crown,
  Eye,
  RotateCcw,
  Swords,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { GameMode, HudSnapshot } from "../game/types";
import { getTraitPercent } from "../utils/ai";

interface OverlaysProps {
  snapshot: HudSnapshot;
  onStartMode: (mode: GameMode) => void;
  onNextRound: () => void;
  onResetEvolution: () => void;
  onToggleMute: () => void;
}

function FitnessSparkline({ values }: { values: number[] }) {
  if (values.length < 2) {
    return (
      <div className="flex h-7 items-center justify-center rounded-lg border border-white/8 bg-black/30 px-2 text-[10px] text-neutral-500">
        Сбор первых данных эволюции…
      </div>
    );
  }

  const w = 148;
  const h = 28;
  const pad = 3;
  const min = Math.min(...values);
  const max = Math.max(...values, min + 10);
  const span = max - min || 1;

  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const lastX = pad + (w - pad * 2);
  const lastY = h - pad - ((values[values.length - 1] - min) / span) * (h - pad * 2);
  const areaPts = `${pad},${h - pad} ${pts.join(" ")} ${lastX},${h - pad}`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="h-7 w-full overflow-visible rounded-lg border border-white/8 bg-black/35"
      aria-label="График фитнеса поколений"
    >
      <defs>
        <linearGradient id="gragSparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaPts} fill="url(#gragSparkFill)" />
      <polyline
        fill="none"
        stroke="#f5f5f5"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(" ")}
      />
      <circle cx={lastX} cy={lastY} r="2.4" fill="#ffffff" />
    </svg>
  );
}

function TraitBar({ label, percent, valueText }: { label: string; percent: number; valueText: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-neutral-400">{label}</span>
        <span className="font-mono-tech text-neutral-200">{valueText}</span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-neutral-400 to-white transition-[width] duration-300"
          style={{ width: `${Math.max(8, percent)}%` }}
        />
      </div>
    </div>
  );
}

export function Overlays({
  snapshot,
  onStartMode,
  onNextRound,
  onResetEvolution,
  onToggleMute,
}: OverlaysProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const handleResetClick = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 3200);
      return;
    }
    setConfirmReset(false);
    onResetEvolution();
  };

  return (
    <>
      {/* Стартовое стеклянное меню поверх живой фоновой битвы ботов */}
      {snapshot.menuOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/38 p-4 pt-safe pb-safe">
          <div className="animate-overlay-enter glass-panel-deep relative flex w-full max-w-[432px] flex-col gap-5 rounded-3xl p-5 sm:p-7">
            {/* Верхняя строка статуса эволюции */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 rounded-full border border-white/14 bg-white/[0.04] px-3 py-1">
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-subtle-pulse" />
                <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.14em] text-neutral-200">
                  Эфир · Пок. #{snapshot.generation}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleMute}
                className="glass-btn flex h-8 w-8 items-center justify-center rounded-full"
                title={snapshot.muted ? "Включить звук" : "Выключить звук"}
                aria-label={snapshot.muted ? "Включить звук" : "Выключить звук"}
              >
                {snapshot.muted ? (
                  <VolumeX className="h-3.5 w-3.5 text-neutral-400" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-white" />
                )}
              </button>
            </div>

            {/* Заголовок */}
            <div className="flex flex-col items-center text-center">
              <h1 className="bg-gradient-to-b from-white via-neutral-100 to-neutral-500 bg-clip-text text-5xl font-extrabold tracking-[-0.06em] text-transparent sm:text-6xl">
                GraG
              </h1>
              <p className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.26em] text-neutral-400">
                Захват · Инерция · Эволюция
              </p>
            </div>

            {/* Кнопки выбора режима */}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => onStartMode("pve")}
                className="glass-btn-primary group flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left"
              >
                <span className="flex items-center gap-3">
                  <Swords className="h-4.5 w-4.5 shrink-0" strokeWidth={2.2} />
                  <span>
                    <span className="block text-sm font-bold leading-tight">
                      Вступить в бой
                    </span>
                    <span className="block text-[11px] font-medium text-neutral-600">
                      Против чемпиона (Пок. #{snapshot.generation})
                    </span>
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onStartMode("pvp")}
                  className="glass-btn flex flex-col items-start gap-1 rounded-2xl px-4 py-3 text-left"
                >
                  <Users className="h-4 w-4 text-neutral-200" />
                  <span className="text-xs font-semibold text-white">Вдвоём</span>
                  <span className="text-[10px] text-neutral-400">На одном экране</span>
                </button>

                <button
                  type="button"
                  onClick={() => onStartMode("evo")}
                  className="glass-btn flex flex-col items-start gap-1 rounded-2xl px-4 py-3 text-left"
                >
                  <Eye className="h-4 w-4 text-neutral-200" />
                  <span className="text-xs font-semibold text-white">Эволюция ИИ</span>
                  <span className="text-[10px] text-neutral-400">Наблюдать · x1–x20</span>
                </button>
              </div>
            </div>

            {/* Карточка текущего чемпиона */}
            <div className="flex flex-col gap-3 rounded-2xl border border-white/12 bg-white/[0.025] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Crown className="h-3.5 w-3.5 shrink-0 text-white" strokeWidth={2.2} />
                  <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-white">
                    {snapshot.eraTitle}
                  </span>
                </div>
                <span className="font-mono-tech shrink-0 rounded border border-white/12 bg-white/6 px-1.5 py-0.5 text-[10px] text-neutral-200">
                  {snapshot.championArchetype}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-white/8 bg-black/35 py-1.5">
                  <div className="font-mono-tech text-xs font-bold text-white">
                    {snapshot.bestFitness}
                  </div>
                  <div className="text-[9px] uppercase tracking-wider text-neutral-500">
                    Рекорд
                  </div>
                </div>
                <div className="rounded-xl border border-white/8 bg-black/35 py-1.5">
                  <div className="font-mono-tech text-xs font-bold text-white">
                    {snapshot.championWins}
                  </div>
                  <div className="text-[9px] uppercase tracking-wider text-neutral-500">
                    Побед
                  </div>
                </div>
                <div className="rounded-xl border border-white/8 bg-black/35 py-1.5">
                  <div className="font-mono-tech text-xs font-bold text-white">
                    {snapshot.championNovelty}%
                  </div>
                  <div className="text-[9px] uppercase tracking-wider text-neutral-500">
                    Новизна
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <TraitBar
                  label="Захват"
                  percent={getTraitPercent("grappleRange", snapshot.championTraits.grappleRange)}
                  valueText={`${Math.round(snapshot.championTraits.grappleRange)}`}
                />
                <TraitBar
                  label="Бросок"
                  percent={getTraitPercent("throwPower", snapshot.championTraits.throwPower)}
                  valueText={`×${snapshot.championTraits.throwPower.toFixed(2)}`}
                />
                <TraitBar
                  label="Грави-удар"
                  percent={getTraitPercent("gravitySlam", snapshot.championTraits.gravitySlam)}
                  valueText={`×${snapshot.championTraits.gravitySlam.toFixed(2)}`}
                />
              </div>

              <FitnessSparkline values={snapshot.fitnessHistory} />
            </div>

            {/* Нижняя строка: краткое управление и сброс */}
            <div className="flex items-center justify-between gap-2 text-[10px] text-neutral-400">
              <span className="truncate">Зажмите — захват · Потяните — бросок</span>
              <button
                type="button"
                onClick={handleResetClick}
                className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 transition-colors ${
                  confirmReset
                    ? "bg-white text-black font-semibold"
                    : "text-neutral-500 hover:bg-white/8 hover:text-neutral-200"
                }`}
              >
                <RotateCcw className="h-3 w-3" />
                <span>{confirmReset ? "Подтвердить" : "Сбросить ИИ"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Оверлей результата раунда для режимов PvE / PvP */}
      {!snapshot.menuOpen && snapshot.matchOverlay && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4">
          <div
            key={snapshot.matchOverlay.id}
            className="pointer-events-auto animate-overlay-enter glass-panel-deep flex w-full max-w-[320px] flex-col items-center gap-3.5 rounded-3xl px-6 py-5 text-center"
          >
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-neutral-400">
              {snapshot.matchOverlay.reason === "ko" ? "Нокаут" : "Время вышло"}
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-white">
              {snapshot.matchOverlay.title}
            </h2>
            <p className="text-xs text-neutral-300">{snapshot.matchOverlay.subtitle}</p>

            <div className="mt-1 flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={onNextRound}
                className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs"
              >
                <span>Следующий раунд</span>
                {snapshot.matchCountdown > 0 && (
                  <span className="font-mono-tech text-[11px] opacity-70">
                    ({Math.ceil(snapshot.matchCountdown)})
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onStartMode("evo")}
                className="glass-btn flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>К эволюции ИИ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Компактная подсказка управления внизу (только для режимов игрока) */}
      {!snapshot.menuOpen && snapshot.mode !== "evo" && !snapshot.matchOverlay && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center pb-safe px-safe">
          <div className="glass-pill truncate rounded-full px-3 py-1 text-[10px] text-neutral-300 sm:text-[11px]">
            {snapshot.mode === "pve"
              ? "Клик / тап и удержание — захват · Потяните — бросок · WASD — манёвр · S — грави-удар"
              : "И1: WASD + F/Пробел · И2: Мышь или ↑↓←→ + Enter · Тач: левая / правая зоны"}
          </div>
        </div>
      )}
    </>
  );
}
