import { Crown, Eye, Menu, RotateCcw, Swords, Volume2, VolumeX } from "lucide-react";
import type { HudSnapshot, SimSpeed } from "../game/types";

interface HudProps {
  snapshot: HudSnapshot;
  onSetSpeed: (speed: SimSpeed) => void;
  onJoinFight: () => void;
  onReturnToEvo: () => void;
  onRestartRound: () => void;
  onOpenMenu: () => void;
  onToggleMute: () => void;
}

const SPEEDS: SimSpeed[] = [1, 5, 20];

export function Hud({
  snapshot,
  onSetSpeed,
  onJoinFight,
  onReturnToEvo,
  onRestartRound,
  onOpenMenu,
  onToggleMute,
}: HudProps) {
  if (snapshot.menuOpen) return null;

  const [f0, f1] = snapshot.fighters;
  const f0Pct = Math.max(0, Math.min(100, (f0.hp / f0.maxHp) * 100));
  const f0Trail = Math.max(f0Pct, Math.min(100, (f0.displayHp / f0.maxHp) * 100));
  const f1Pct = Math.max(0, Math.min(100, (f1.hp / f1.maxHp) * 100));
  const f1Trail = Math.max(f1Pct, Math.min(100, (f1.displayHp / f1.maxHp) * 100));
  const timeUrgent = snapshot.timeLeft <= 4 && snapshot.mode !== "evo";

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col items-center gap-1.5 pt-safe px-safe">
      {/* Основная стеклянная полоса: HP бойцов + Поколение / Эпоха */}
      <div className="pointer-events-auto glass-panel flex w-full max-w-[1280px] items-center gap-2 rounded-2xl px-2.5 py-1.5 sm:gap-4 sm:px-4 sm:py-2">
        {/* Левый боец (Белый / Претендент / Игрок 1) */}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-baseline justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/80 bg-white shadow-[0_0_8px_rgba(255,255,255,0.55)]" />
              <span className="truncate text-[11px] font-semibold tracking-wide text-white sm:text-xs">
                {f0.label}
              </span>
              {!f0.isPlayer && (
                <span className="hidden truncate rounded border border-white/12 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-neutral-300 md:inline">
                  {f0.archetype}
                </span>
              )}
              {snapshot.mode === "pve" && (
                <span className="font-mono-tech text-[10px] text-neutral-400">
                  [{snapshot.pveScore.player}]
                </span>
              )}
              {snapshot.mode === "pvp" && (
                <span className="font-mono-tech text-[10px] text-neutral-400">
                  [{snapshot.pvpScore.p1}]
                </span>
              )}
            </div>
            <span className="font-mono-tech shrink-0 text-[11px] font-semibold text-neutral-100 sm:text-xs">
              {Math.ceil(f0.hp)}
            </span>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full border border-white/15 bg-black/75 sm:h-2.5">
            <div
              className="absolute inset-y-0 left-0 bg-white/35 transition-[width] duration-75"
              style={{ width: `${f0Trail}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-neutral-300 via-white to-white transition-[width] duration-75"
              style={{ width: `${f0Pct}%` }}
            />
          </div>
        </div>

        {/* Центральный блок: Поколение, Эпоха, Таймер, Арена */}
        <div className="flex shrink-0 flex-col items-center justify-center border-x border-white/10 px-2.5 text-center sm:min-w-[230px] sm:px-4">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="font-mono-tech rounded-md border border-white/15 bg-white/8 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-white sm:text-[11px]">
              ПОК. #{snapshot.generation}
            </span>
            <span
              className={`font-mono-tech text-xs font-bold tracking-tight sm:text-sm ${
                timeUrgent ? "text-white animate-pulse" : "text-neutral-200"
              }`}
            >
              {snapshot.timeLeft.toFixed(1)}с
            </span>
          </div>
          <div className="mt-0.5 max-w-[140px] truncate text-[9px] font-medium uppercase tracking-[0.14em] text-neutral-300 sm:max-w-[230px] sm:text-[10px]">
            {snapshot.eraTitle}
          </div>
          <div className="hidden max-w-[230px] truncate text-[9px] text-neutral-500 sm:block">
            {snapshot.arenaName} · {snapshot.arenaModifier}
          </div>
        </div>

        {/* Правый боец (Чёрный / Чемпион / Игрок 2) */}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-baseline justify-between gap-1.5">
            <span className="font-mono-tech shrink-0 text-[11px] font-semibold text-neutral-200 sm:text-xs">
              {Math.ceil(f1.hp)}
            </span>
            <div className="flex min-w-0 items-center gap-1.5">
              {snapshot.mode === "pve" && (
                <span className="font-mono-tech text-[10px] text-neutral-400">
                  [{snapshot.pveScore.ai}]
                </span>
              )}
              {snapshot.mode === "pvp" && (
                <span className="font-mono-tech text-[10px] text-neutral-400">
                  [{snapshot.pvpScore.p2}]
                </span>
              )}
              {!f1.isPlayer && (
                <span className="hidden truncate rounded border border-white/12 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-neutral-300 md:inline">
                  {f1.archetype}
                </span>
              )}
              <span className="truncate text-[11px] font-semibold tracking-wide text-neutral-100 sm:text-xs">
                {f1.label}
              </span>
              {f1.isChampion && (
                <Crown className="h-3 w-3 shrink-0 text-white" strokeWidth={2.2} />
              )}
              <span className="h-2.5 w-2.5 shrink-0 rounded-full border-[1.5px] border-neutral-200 bg-neutral-900" />
            </div>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full border border-white/15 bg-black/75 sm:h-2.5">
            <div
              className="absolute inset-y-0 right-0 bg-white/28 transition-[width] duration-75"
              style={{ width: `${f1Trail}%` }}
            />
            <div
              className="absolute inset-y-0 right-0 rounded-full bg-gradient-to-l from-neutral-500 via-neutral-300 to-white transition-[width] duration-75"
              style={{ width: `${f1Pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Компактная строка управления: скорость, вступление в бой, звук, меню */}
      <div className="pointer-events-none flex w-full max-w-[1280px] items-center justify-between gap-1.5 px-0.5">
        {/* Левая группа: скорость симуляции или индикатор арены на мобильном */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {snapshot.mode === "evo" ? (
            <div
              className="glass-pill flex items-center rounded-xl p-0.5"
              role="group"
              aria-label="Скорость симуляции"
            >
              {SPEEDS.map((s) => {
                const active = snapshot.speed === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onSetSpeed(s)}
                    className={`font-mono-tech cursor-pointer rounded-lg px-2 py-1 text-[11px] transition-all sm:px-2.5 ${
                      active
                        ? "glass-btn-active"
                        : "text-neutral-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    x{s}
                  </button>
                );
              })}
            </div>
          ) : (
            <button
              type="button"
              onClick={onReturnToEvo}
              className="glass-btn flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium sm:px-3 sm:text-xs"
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Вернуться к эволюции</span>
              <span className="sm:hidden">Эволюция</span>
            </button>
          )}

          {snapshot.mode !== "evo" && (
            <button
              type="button"
              onClick={onRestartRound}
              className="glass-btn flex h-7 w-7 items-center justify-center rounded-xl sm:h-8 sm:w-8"
              title="Новый раунд"
              aria-label="Новый раунд"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Центр: главная кнопка вступления в бой (в режиме эволюции) */}
        {snapshot.mode === "evo" ? (
          <button
            type="button"
            onClick={onJoinFight}
            className="pointer-events-auto glass-btn-primary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] tracking-wide sm:px-4 sm:text-xs"
          >
            <Swords className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
            <span className="hidden sm:inline">Вступить в бой против чемпиона</span>
            <span className="sm:hidden">Вступить в бой</span>
          </button>
        ) : (
          <div className="glass-pill hidden items-center gap-2 rounded-xl px-3 py-1 text-[11px] text-neutral-300 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-white animate-subtle-pulse" />
            <span>{snapshot.mode === "pve" ? "Дуэль против чемпиона" : "Локальный бой вдвоём"}</span>
          </div>
        )}

        {/* Правая группа: звук и меню */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            className="glass-btn flex h-7 w-7 items-center justify-center rounded-xl sm:h-8 sm:w-8"
            title={snapshot.muted ? "Включить звук" : "Выключить звук"}
            aria-label={snapshot.muted ? "Включить звук" : "Выключить звук"}
          >
            {snapshot.muted ? (
              <VolumeX className="h-3.5 w-3.5 text-neutral-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenMenu}
            className="glass-btn flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium sm:px-3 sm:text-xs"
          >
            <Menu className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Меню</span>
          </button>
        </div>
      </div>

      {/* Ненавязчивая стеклянная лента смены поколения в режиме эволюции */}
      {snapshot.banner && snapshot.mode === "evo" && (
        <div
          key={snapshot.banner.id}
          className="animate-banner-enter glass-pill fixed left-1/2 top-[118px] z-10 flex items-center gap-2 rounded-full px-3.5 py-1 text-[10px] tracking-wider text-neutral-200 sm:top-[118px] sm:text-[11px]"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
          <span className="font-semibold text-white">{snapshot.banner.title}</span>
          <span className="text-neutral-500">·</span>
          <span className="text-neutral-300">{snapshot.banner.subtitle}</span>
        </div>
      )}
    </header>
  );
}
