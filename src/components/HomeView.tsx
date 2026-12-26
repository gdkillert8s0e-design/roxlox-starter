import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  ArrowsClockwiseIcon,
  CheckIcon,
  CircleNotchIcon,
  ClockCounterClockwiseIcon,
  PlayIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { LAPTOP_PROFILES } from '../lib/data';
import type {
  AppSettings,
  ErrorLogEntry,
  LaunchPhase,
  LaunchStep,
  UpdatePhase,
} from '../lib/types';
import { GlassButton, MOTION_TRANSITIONS } from './LiquidGlass';

interface HomeViewProps {
  settings: AppSettings;
  launchPhase: LaunchPhase;
  launchSteps: LaunchStep[];
  updatePhase: UpdatePhase;
  updateProgress: number;
  lastSaveResult: 'folder' | 'download' | 'memory' | null;
  lastErrorLog: ErrorLogEntry | null;
  activeFeaturesCount: number;
  onLaunch: (forceFailure?: boolean) => void;
  onUpdateClient: () => void;
  onRepairCrash: () => void;
  isRepairing?: boolean;
  onResetLaunch: () => void;
  onOpenDiagnostics: () => void;
  onOpenFeatures: () => void;
  onOpenLogs: (logId?: string) => void;
}

export function HomeView({
  settings,
  launchPhase,
  launchSteps,
  updatePhase,
  updateProgress,
  lastSaveResult,
  lastErrorLog,
  activeFeaturesCount,
  onLaunch,
  onUpdateClient,
  onRepairCrash,
  isRepairing = false,
  onResetLaunch,
  onOpenDiagnostics,
  onOpenFeatures,
  onOpenLogs,
}: HomeViewProps) {
  const activeProfile =
    LAPTOP_PROFILES.find((p) => p.id === settings.profileId) ?? LAPTOP_PROFILES[1];
  const isLaunching = launchPhase === 'checking' || launchPhase === 'launching';
  const isUpdating = updatePhase === 'checking' || updatePhase === 'downloading';
  const isBusy = isLaunching || isUpdating;

  const summaryRows = [
    { label: 'Режим ноутбука', value: activeProfile.label },
    { label: 'Рендерер', value: settings.renderer },
    { label: 'Лимит FPS', value: `${settings.fpsLimit}` },
    { label: 'Активные функции', value: `${activeFeaturesCount} / 10` },
  ];

  return (
    <div className="grid flex-1 grid-cols-1 md:grid-cols-[1.28fr_0.72fr] min-h-[380px]">
      {/* Left Main Launch Stage */}
      <div className="flex flex-col justify-between p-6 sm:p-9">
        <div className="space-y-5">
          <div className="font-mono text-[12px] text-[var(--c-text-muted)] tabular-nums">
            Сборка {settings.clientVersion} · {settings.autoSaveLogs ? 'автолог включён' : 'автолог выключен'}
          </div>

          <div className="space-y-2.5">
            <h1 className="font-display text-[clamp(1.8rem,3vw,2.3rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-[var(--c-text)]">
              Roblox для ноутбука
            </h1>
            <p className="max-w-[40ch] text-[14.5px] leading-[1.58] text-[var(--c-text-secondary)]">
              Запуск и обновление клиента в один клик. При любой ошибке отчёт автоматически
              записывается в вашу папку логов.
            </p>
          </div>

          {/* Liquid Glass Primary & Update Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <GlassButton
              variant="primary"
              size="lg"
              onClick={() => onLaunch(false)}
              disabled={isBusy}
              className="min-w-[208px]"
            >
              <AnimatePresence mode="wait" initial={false}>
                {isLaunching ? (
                  <motion.span
                    key="busy"
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={MOTION_TRANSITIONS.morph}
                    className="inline-flex items-center gap-2"
                  >
                    <CircleNotchIcon size={17} weight="bold" className="animate-spin" />
                    <span>{launchPhase === 'checking' ? 'Подготовка...' : 'Запуск...'}</span>
                  </motion.span>
                ) : launchPhase === 'success' ? (
                  <motion.span
                    key="ok"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={MOTION_TRANSITIONS.morph}
                    className="inline-flex items-center gap-2"
                  >
                    <CheckIcon size={17} weight="bold" />
                    <span>Запустить снова</span>
                  </motion.span>
                ) : (
                  <motion.span
                    key="idle"
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={MOTION_TRANSITIONS.morph}
                    className="inline-flex items-center gap-2"
                  >
                    <PlayIcon size={16} weight="fill" />
                    <span>Запустить Roblox</span>
                  </motion.span>
                )}
              </AnimatePresence>
            </GlassButton>

            <GlassButton
              variant="glass"
              size="lg"
              onClick={onUpdateClient}
              disabled={isBusy}
              className="min-w-[148px]"
            >
              {isUpdating ? (
                <>
                  <CircleNotchIcon size={16} weight="bold" className="animate-spin" />
                  <span className="tabular-nums">
                    {updatePhase === 'checking' ? 'Проверка...' : `${updateProgress}%`}
                  </span>
                </>
              ) : updatePhase === 'updated' || updatePhase === 'up-to-date' ? (
                <>
                  <CheckIcon size={16} weight="bold" style={{ color: 'var(--c-success)' }} />
                  <span>Актуально</span>
                </>
              ) : (
                <>
                  <ArrowsClockwiseIcon size={16} weight="duotone" />
                  <span>Обновить</span>
                </>
              )}
            </GlassButton>
          </div>
        </div>

        {/* Live Update / Launch Rail */}
        <div className="mt-8">
          <AnimatePresence initial={false}>
            {isUpdating && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={MOTION_TRANSITIONS.panelEnter}
                className="border-t border-[var(--c-divider)] pt-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[var(--c-text)]">
                    {updatePhase === 'checking'
                      ? 'Поиск свежей сборки клиента...'
                      : 'Обновление файлов и проверка совместимости...'}
                  </span>
                  <span className="font-mono text-[var(--c-text-secondary)] tabular-nums">
                    {updateProgress}%
                  </span>
                </div>
                <div className="ui-track h-[5px] w-full overflow-hidden rounded-full">
                  <motion.div
                    className="h-full w-full origin-left rounded-full"
                    style={{ backgroundColor: 'var(--c-accent)' }}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: updateProgress / 100 }}
                    transition={MOTION_TRANSITIONS.panelEnter}
                  />
                </div>
              </motion.div>
            )}

            {launchSteps.length > 0 && !isUpdating && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={MOTION_TRANSITIONS.panelEnter}
                className="border-t border-[var(--c-divider)] pt-4 space-y-2"
              >
                {launchSteps.map((step) => (
                  <div
                    key={step.id}
                    className="flex items-center justify-between gap-3 text-[13px]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {step.state === 'done' ? (
                        <CheckIcon
                          size={15}
                          weight="bold"
                          className="shrink-0"
                          style={{ color: 'var(--c-success)' }}
                        />
                      ) : step.state === 'failed' ? (
                        <WarningIcon
                          size={15}
                          weight="duotone"
                          className="shrink-0"
                          style={{ color: 'var(--c-danger)' }}
                        />
                      ) : step.state === 'active' ? (
                        <CircleNotchIcon
                          size={15}
                          weight="bold"
                          className="shrink-0 animate-spin text-[var(--c-text)]"
                        />
                      ) : (
                        <span className="mx-[4px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--c-divider-strong)]" />
                      )}
                      <span
                        className="truncate"
                        style={{
                          color:
                            step.state === 'failed'
                              ? 'var(--c-danger)'
                              : step.state === 'pending'
                                ? 'var(--c-text-muted)'
                                : 'var(--c-text)',
                        }}
                      >
                        {step.label}
                      </span>
                    </div>
                    {step.detail && (
                      <span className="shrink-0 font-mono text-[11.5px] text-[var(--c-text-muted)] tabular-nums">
                        {step.detail}
                      </span>
                    )}
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-[12.5px]">
                  {launchPhase === 'success' && (
                    <span style={{ color: 'var(--c-success)' }}>
                      Клиент запущен с настройками ноутбука.
                    </span>
                  )}
                  {launchPhase === 'error' && lastErrorLog && (
                    <span style={{ color: 'var(--c-danger)' }}>
                      Ошибка ·{' '}
                      {lastSaveResult === 'folder'
                        ? `лог в «${settings.folderLabel}»`
                        : lastSaveResult === 'download'
                          ? 'скачан .log'
                          : 'в архиве'}
                    </span>
                  )}
                  {!isLaunching && (
                    <div className="flex items-center gap-4 ml-auto">
                      {launchPhase === 'error' && lastErrorLog && (
                        <button
                          type="button"
                          onClick={() => onOpenLogs(lastErrorLog.id)}
                          className="ui-press inline-flex items-center gap-1 font-medium text-[var(--c-text)] underline underline-offset-4 decoration-[var(--c-divider-strong)] cursor-pointer whitespace-nowrap"
                        >
                          <span>Открыть лог</span>
                          <ArrowUpRightIcon size={14} weight="bold" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onResetLaunch}
                        className="ui-press inline-flex items-center gap-1 text-[var(--c-text-secondary)] hover:text-[var(--c-text)] cursor-pointer whitespace-nowrap"
                      >
                        <ClockCounterClockwiseIcon size={14} weight="duotone" />
                        <span>Скрыть</span>
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Right Architectural Summary Rail */}
      <aside className="flex flex-col justify-between border-t border-[var(--c-divider)] bg-[var(--c-surface-muted)] p-6 sm:p-8 md:border-l md:border-t-0">
        <div>
          <h2 className="font-mono text-[11.5px] font-medium text-[var(--c-text-muted)] pb-3">
            Текущая конфигурация
          </h2>
          <dl className="divide-y divide-[var(--c-divider)] border-y border-[var(--c-divider)]">
            {summaryRows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-3 py-2.5 text-[13px]"
              >
                <dt className="text-[var(--c-text-secondary)]">{row.label}</dt>
                <dd className="font-mono font-medium text-[var(--c-text)] tabular-nums">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-6 flex flex-col gap-2 text-[13px]">
          <button
            type="button"
            disabled={isBusy || isRepairing}
            onClick={onRepairCrash}
            className="ui-button flex items-center justify-between rounded-[10px] px-3 py-2 text-left disabled:opacity-40 cursor-pointer"
          >
            <span>{isRepairing ? 'Исправление...' : 'Починить вылет и установщик'}</span>
            {isRepairing ? (
              <CircleNotchIcon size={15} weight="bold" className="shrink-0 animate-spin" />
            ) : (
              <ArrowsClockwiseIcon
                size={15}
                weight="duotone"
                className="shrink-0"
                style={{ color: 'var(--c-accent)' }}
              />
            )}
          </button>
          <button
            type="button"
            disabled={isBusy || isRepairing}
            onClick={() => onLaunch(true)}
            className="ui-press flex items-center justify-between rounded-[9px] px-3 py-2 text-left text-[var(--c-text-secondary)] hover:bg-[var(--c-surface-hover)] hover:text-[var(--c-text)] disabled:opacity-40 cursor-pointer"
          >
            <span>Тест сбоя (сохранить лог)</span>
            <WarningIcon
              size={15}
              weight="duotone"
              className="shrink-0"
              style={{ color: 'var(--c-warning)' }}
            />
          </button>
          <button
            type="button"
            onClick={onOpenDiagnostics}
            className="ui-press flex items-center justify-between rounded-[9px] px-3 py-2 text-left text-[var(--c-text-secondary)] hover:bg-[var(--c-surface-hover)] hover:text-[var(--c-text)] cursor-pointer"
          >
            <span>Открыть диагностику</span>
            <ArrowRightIcon size={15} weight="bold" className="shrink-0" />
          </button>
          <button
            type="button"
            onClick={onOpenFeatures}
            className="ui-press flex items-center justify-between rounded-[9px] px-3 py-2 text-left text-[var(--c-text-secondary)] hover:bg-[var(--c-surface-hover)] hover:text-[var(--c-text)] cursor-pointer"
          >
            <span>Настроить 10 функций</span>
            <ArrowRightIcon size={15} weight="bold" className="shrink-0" />
          </button>
        </div>
      </aside>
    </div>
  );
}
