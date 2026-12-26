import { useState } from 'react';
import {
  ArrowCounterClockwiseIcon,
  CheckIcon,
  CircleNotchIcon,
  CopyIcon,
  DownloadSimpleIcon,
  PlayIcon,
} from '@phosphor-icons/react';
import { LAPTOP_PROFILES, RENDERER_OPTIONS } from '../lib/data';
import { buildFFlagsJson, copyToClipboard, downloadTextFile } from '../lib/logStorage';
import type {
  AppSettings,
  DiagnosticTask,
  LaptopProfileId,
  RendererApi,
} from '../lib/types';
import {
  GlassButton,
  GlassLensTabs,
  GlassSlider,
  GlassSwitch,
} from './LiquidGlass';

interface DiagnosticsViewProps {
  tasks: DiagnosticTask[];
  isRunningAll: boolean;
  onRunTask: (taskId: string) => void;
  onRunAll: () => void;
  onRepairCrash: () => void;
  isRepairing?: boolean;
  onResetTasks: () => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSelectProfile: (profileId: LaptopProfileId) => void;
  onQuickCleanCache: () => void;
  cacheCleanedMb: number;
  onNotify: (message: string) => void;
}

export function DiagnosticsView({
  tasks,
  isRunningAll,
  onRunTask,
  onRunAll,
  onRepairCrash,
  isRepairing = false,
  onResetTasks,
  settings,
  onUpdateSettings,
  onSelectProfile,
  onQuickCleanCache,
  cacheCleanedMb,
  onNotify,
}: DiagnosticsViewProps) {
  const [copiedJson, setCopiedJson] = useState(false);

  const completedCount = tasks.filter((t) => t.status === 'ok' || t.status === 'fixed').length;
  const jsonSnippet = buildFFlagsJson({
    fpsLimit: settings.fpsLimit,
    renderer: settings.renderer,
    borderless: settings.borderless,
    antiAliasing: settings.antiAliasing,
    preferDiscreteGpu: settings.preferDiscreteGpu,
    features: settings.features,
  });

  const handleCopyJson = async () => {
    const ok = await copyToClipboard(jsonSnippet);
    if (ok) {
      setCopiedJson(true);
      onNotify('Конфиг ClientAppSettings.json скопирован');
      window.setTimeout(() => setCopiedJson(false), 1800);
    } else {
      onNotify('Не удалось скопировать — попробуйте скачать файл');
    }
  };

  const handleDownloadJson = () => {
    downloadTextFile('ClientAppSettings.json', jsonSnippet, 'application/json;charset=utf-8');
    onNotify('Файл ClientAppSettings.json сохранён');
  };

  return (
    <div className="grid flex-1 grid-cols-1 lg:grid-cols-[1.18fr_0.82fr]">
      {/* Left: Flush Repair Checklist */}
      <div className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div className="space-y-0.5">
            <h1 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--c-text)]">
              Диагностика и подготовка
            </h1>
            <p className="font-mono text-[12px] text-[var(--c-text-muted)] tabular-nums">
              Выполнено {completedCount} / {tasks.length} проверок
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {completedCount > 0 && !isRunningAll && (
              <GlassButton size="sm" variant="ghost" onClick={onResetTasks}>
                <ArrowCounterClockwiseIcon size={14} weight="duotone" />
                <span>Сброс</span>
              </GlassButton>
            )}
            <GlassButton
              size="sm"
              onClick={onRepairCrash}
              disabled={isRunningAll || isRepairing}
            >
              {isRepairing ? (
                <>
                  <CircleNotchIcon size={14} weight="bold" className="animate-spin" />
                  <span>Фикс...</span>
                </>
              ) : (
                <span>Починить вылет</span>
              )}
            </GlassButton>
            <GlassButton
              variant="primary"
              size="sm"
              onClick={onRunAll}
              disabled={isRunningAll || isRepairing}
            >
              {isRunningAll ? (
                <>
                  <CircleNotchIcon size={14} weight="bold" className="animate-spin" />
                  <span>Проверка...</span>
                </>
              ) : (
                <>
                  <PlayIcon size={13} weight="fill" />
                  <span>Проверить всё</span>
                </>
              )}
            </GlassButton>
          </div>
        </div>

        <div className="divide-y divide-[var(--c-divider)] border-t border-[var(--c-divider)]">
          {tasks.map((task) => {
            const done = task.status === 'ok' || task.status === 'fixed';
            const running = task.status === 'running';
            return (
              <div
                key={task.id}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-[13.5px] font-medium text-[var(--c-text)]">
                      {task.title}
                    </span>
                    <span className="text-[11.5px] text-[var(--c-divider-strong)]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[11.5px] text-[var(--c-text-muted)]">{task.category}</span>
                  </div>
                  <p className="mt-0.5 text-[12px] leading-snug text-[var(--c-text-secondary)]">
                    {task.status === 'idle' ? task.description : (task.resultNote ?? task.description)}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {done && (
                    <span
                      className="inline-flex items-center gap-1 text-[12px] font-medium whitespace-nowrap"
                      style={{ color: 'var(--c-success)' }}
                    >
                      <CheckIcon size={14} weight="bold" />
                      <span>{task.status === 'fixed' ? 'Исправлено' : 'Норма'}</span>
                    </span>
                  )}
                  {running ? (
                    <span className="inline-flex min-h-[34px] items-center gap-1.5 px-2.5 text-[12px] text-[var(--c-text-secondary)] whitespace-nowrap">
                      <CircleNotchIcon size={14} weight="bold" className="animate-spin" />
                      <span>В работе</span>
                    </span>
                  ) : (
                    <GlassButton
                      size="sm"
                      variant={done ? 'ghost' : 'glass'}
                      disabled={isRunningAll}
                      onClick={() => onRunTask(task.id)}
                    >
                      <span>{done ? 'Повторить' : 'Выполнить'}</span>
                    </GlassButton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Flush Laptop Setup Column */}
      <div className="border-t border-[var(--c-divider)] bg-[var(--c-surface-muted)] p-6 space-y-4 lg:border-l lg:border-t-0">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-[11.5px] font-medium text-[var(--c-text-muted)]">
              Профиль ноутбука
            </h2>
            <span className="font-mono text-[12px] text-[var(--c-text)] tabular-nums">
              {settings.fpsLimit} FPS
            </span>
          </div>
          <GlassLensTabs<LaptopProfileId>
            layoutId="diag-profile-lens"
            ariaLabel="Режим ноутбука"
            compact
            fullWidth
            value={settings.profileId}
            onChange={onSelectProfile}
            options={LAPTOP_PROFILES.map((p) => ({
              value: p.id,
              label: p.label,
            }))}
          />
        </div>

        <div className="border-t border-[var(--c-divider)] pt-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[13px]">
            <span className="font-medium text-[var(--c-text)]">Рендерер графики</span>
            <span className="font-mono text-[11.5px] text-[var(--c-text-muted)]">
              {settings.renderer}
            </span>
          </div>
          <GlassLensTabs<RendererApi>
            layoutId="diag-renderer-lens"
            ariaLabel="Рендерер графики"
            compact
            fullWidth
            value={settings.renderer}
            onChange={(renderer) => onUpdateSettings({ renderer })}
            options={RENDERER_OPTIONS.map((r) => ({
              value: r.value,
              label: r.value === 'Direct3D 11' ? 'D3D11' : r.value,
            }))}
          />
        </div>

        <div className="border-t border-[var(--c-divider)] pt-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-[var(--c-text)]">Кэш клиента</div>
            <div className="text-[12px] text-[var(--c-text-secondary)] tabular-nums">
              {cacheCleanedMb > 0 ? `Очищено ${cacheCleanedMb} МБ` : '38 МБ готово к очистке'}
            </div>
          </div>
          <GlassButton size="sm" onClick={onQuickCleanCache} disabled={cacheCleanedMb > 0}>
            {cacheCleanedMb > 0 ? (
              <>
                <CheckIcon size={14} weight="bold" style={{ color: 'var(--c-success)' }} />
                <span>Чисто</span>
              </>
            ) : (
              <span>Очистить</span>
            )}
          </GlassButton>
        </div>

        <div className="border-t border-[var(--c-divider)] pt-3.5">
          <GlassSlider
            label="Лимит кадров"
            unit="FPS"
            min={30}
            max={240}
            step={15}
            value={settings.fpsLimit}
            onChange={(fpsLimit) => onUpdateSettings({ fpsLimit })}
          />
        </div>

        <div className="divide-y divide-[var(--c-divider)] border-t border-[var(--c-divider)]">
          <GlassSwitch
            checked={settings.autoSaveLogs}
            onChange={(autoSaveLogs) => onUpdateSettings({ autoSaveLogs })}
            label="Автосохранение логов"
            description="Записывать .log при любой ошибке запуска"
          />
          <GlassSwitch
            checked={settings.preferDiscreteGpu}
            onChange={(preferDiscreteGpu) => onUpdateSettings({ preferDiscreteGpu })}
            label="Дискретная видеокарта"
            description="Приоритет быстрой GPU при зарядке"
          />
          <GlassSwitch
            checked={settings.killHungBeforeLaunch}
            onChange={(killHungBeforeLaunch) => onUpdateSettings({ killHungBeforeLaunch })}
            label="Закрывать зависший клиент"
            description="Снимать фоновый процесс перед стартом"
          />
        </div>

        <div className="border-t border-[var(--c-divider)] pt-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11.5px] text-[var(--c-text-muted)]">
              ClientAppSettings.json
            </span>
            <div className="flex items-center gap-1.5">
              <GlassButton size="sm" variant="ghost" onClick={handleCopyJson}>
                {copiedJson ? (
                  <CheckIcon size={14} weight="bold" style={{ color: 'var(--c-success)' }} />
                ) : (
                  <CopyIcon size={14} weight="duotone" />
                )}
                <span>{copiedJson ? 'Готово' : 'Копия'}</span>
              </GlassButton>
              <GlassButton size="sm" onClick={handleDownloadJson}>
                <DownloadSimpleIcon size={14} weight="duotone" />
                <span>Скачать</span>
              </GlassButton>
            </div>
          </div>
          <pre className="ui-code glass-scroll max-h-[116px] overflow-auto rounded-[8px] p-3 font-mono text-[11px] leading-[1.55]">
            {jsonSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
}
