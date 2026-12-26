import { useMemo, useState } from 'react';
import {
  CheckIcon,
  CopyIcon,
  CursorClickIcon,
  DownloadSimpleIcon,
} from '@phosphor-icons/react';
import { CURSOR_OPTIONS, FPS_PRESETS, REGION_OPTIONS } from '../lib/data';
import { buildFFlagsJson, copyToClipboard, downloadTextFile } from '../lib/logStorage';
import type {
  AppSettings,
  ClientFeaturesConfig,
  ClientFontId,
  CursorStyleId,
  FeatureCategory,
  ServerRegionId,
} from '../lib/types';
import { GlassButton, GlassLensTabs, GlassSurface, GlassSwitch } from './LiquidGlass';

type FeatureFilter = 'Все' | FeatureCategory;

const CURSOR_SVG_DARK: Record<CursorStyleId, string> = {
  default: 'default',
  dot: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24'><circle cx='12' cy='12' r='4.5' fill='%23181b22' stroke='%23ffffff' stroke-width='2'/></svg>") 12 12, crosshair`,
  cross: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28'><path d='M14 4v7M14 17v7M4 14h7M17 14h7' stroke='%23181b22' stroke-width='2' stroke-linecap='round'/><circle cx='14' cy='14' r='1.8' fill='%23181b22'/></svg>") 14 14, crosshair`,
  ring: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28'><circle cx='14' cy='14' r='8' fill='none' stroke='%23181b22' stroke-width='1.8'/><circle cx='14' cy='14' r='1.8' fill='%23181b22'/></svg>") 14 14, crosshair`,
};

const CURSOR_SVG_LIGHT: Record<CursorStyleId, string> = {
  default: 'default',
  dot: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24'><circle cx='12' cy='12' r='4.5' fill='%23f1f3f7' stroke='%23101114' stroke-width='2'/></svg>") 12 12, crosshair`,
  cross: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28'><path d='M14 4v7M14 17v7M4 14h7M17 14h7' stroke='%23f1f3f7' stroke-width='2' stroke-linecap='round'/><circle cx='14' cy='14' r='1.8' fill='%23f1f3f7'/></svg>") 14 14, crosshair`,
  ring: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28'><circle cx='14' cy='14' r='8' fill='none' stroke='%23f1f3f7' stroke-width='1.8'/><circle cx='14' cy='14' r='1.8' fill='%23f1f3f7'/></svg>") 14 14, crosshair`,
};

export function getCursorCss(style: CursorStyleId, isDark = false): string {
  const map = isDark ? CURSOR_SVG_LIGHT : CURSOR_SVG_DARK;
  return map[style] ?? 'default';
}

interface FeaturesViewProps {
  settings: AppSettings;
  isDarkTheme: boolean;
  isDesktop?: boolean;
  onApplyFFlags?: (json: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateFeatures: (patch: Partial<ClientFeaturesConfig>) => void;
  onNotify: (message: string) => void;
}

export function FeaturesView({
  settings,
  isDarkTheme,
  isDesktop = false,
  onApplyFFlags,
  onUpdateSettings,
  onUpdateFeatures,
  onNotify,
}: FeaturesViewProps) {
  const [filter, setFilter] = useState<FeatureFilter>('Все');
  const [copied, setCopied] = useState(false);

  const f = settings.features;

  const activeCount = useMemo(() => {
    return [
      f.cursorStyle !== 'default',
      f.fpsUnlocker,
      f.serverRegion !== 'auto',
      f.lowLatencyMode,
      f.clientFont !== 'default',
      f.disableShadowsAndBlur,
      f.blockTelemetry,
      f.fastTextures,
      f.autoReconnect,
      f.classicOofSound,
    ].filter(Boolean).length;
  }, [f]);

  const exportJson = () =>
    buildFFlagsJson({
      fpsLimit: settings.fpsLimit,
      renderer: settings.renderer,
      borderless: settings.borderless,
      antiAliasing: settings.antiAliasing,
      preferDiscreteGpu: settings.preferDiscreteGpu,
      features: f,
    });

  const handleCopy = async () => {
    const ok = await copyToClipboard(exportJson());
    if (ok) {
      setCopied(true);
      onNotify('Набор из 10 функций скопирован как JSON');
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    downloadTextFile('ClientAppSettings.json', exportJson(), 'application/json;charset=utf-8');
    onNotify('Пресет функций сохранён в ClientAppSettings.json');
  };

  const handleApplyDirect = () => {
    if (onApplyFFlags) {
      onApplyFFlags(exportJson());
    }
  };

  const showCategory = (cat: FeatureCategory) => filter === 'Все' || filter === cat;

  return (
    <GlassSurface className="p-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[var(--c-text)]">
            Дополнительные функции
          </h1>
          <p className="text-[12.5px] text-[var(--c-text-secondary)] tabular-nums">
            10 инструментов клиента · активно {activeCount} из 10
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <GlassButton size="sm" variant="ghost" onClick={handleCopy}>
            {copied ? (
              <CheckIcon size={14} weight="bold" style={{ color: 'var(--c-success)' }} />
            ) : (
              <CopyIcon size={14} weight="duotone" />
            )}
            <span>{copied ? 'Скопировано' : 'Копия JSON'}</span>
          </GlassButton>
          {isDesktop && onApplyFFlags ? (
            <>
              <GlassButton size="sm" onClick={handleDownload}>
                <DownloadSimpleIcon size={14} weight="duotone" />
                <span>Экспорт</span>
              </GlassButton>
              <GlassButton size="sm" variant="primary" onClick={handleApplyDirect}>
                <CheckIcon size={14} weight="bold" />
                <span>Применить в Roblox</span>
              </GlassButton>
            </>
          ) : (
            <GlassButton size="sm" variant="primary" onClick={handleDownload}>
              <DownloadSimpleIcon size={14} weight="duotone" />
              <span>Экспорт</span>
            </GlassButton>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <GlassLensTabs<FeatureFilter>
          layoutId="features-filter-lens"
          ariaLabel="Категория функций"
          compact
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'Все', label: 'Все', count: 10 },
            { value: 'Интерфейс', label: 'Интерфейс' },
            { value: 'Производительность', label: 'Производительность' },
            { value: 'Сеть', label: 'Сеть' },
            { value: 'Звук', label: 'Звук' },
          ]}
        />
      </div>

      <div className="divide-y divide-[var(--c-divider)] border-t border-[var(--c-divider)]">
        {/* 1. Custom Cursor */}
        {showCategory('Интерфейс') && (
          <div className="py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-[var(--c-text)]">
                  01. Кастомный курсор
                </div>
                <div className="mt-0.5 text-[12px] text-[var(--c-text-secondary)]">
                  Заменяет стандартную стрелку на аккуратный прицел, точку или кольцо
                </div>
              </div>
              <GlassLensTabs<CursorStyleId>
                layoutId="cursor-style-lens"
                ariaLabel="Стиль курсора"
                compact
                value={f.cursorStyle}
                onChange={(cursorStyle) => onUpdateFeatures({ cursorStyle })}
                options={CURSOR_OPTIONS.map((c) => ({ value: c.id, label: c.label }))}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div
                style={{ cursor: getCursorCss(f.cursorStyle, isDarkTheme) }}
                className="ui-code flex h-[42px] flex-1 min-w-[200px] items-center justify-center gap-2 rounded-[9px] px-4 text-[12.5px] select-none"
              >
                <CursorClickIcon size={15} weight="duotone" className="text-[var(--c-text-muted)]" />
                <span>Наведите сюда, чтобы проверить курсор</span>
              </div>
              <div className="w-full sm:w-auto sm:min-w-[210px]">
                <GlassSwitch
                  checked={f.applyCursorPreview}
                  onChange={(applyCursorPreview) => onUpdateFeatures({ applyCursorPreview })}
                  label="Применять в окне"
                />
              </div>
            </div>
          </div>
        )}

        {/* 2. FPS Unlocker */}
        {showCategory('Производительность') && (
          <div className="py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium text-[var(--c-text)]">
                02. Разблокировка FPS
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--c-text-secondary)]">
                Снимает встроенный лимит 60 кадров для экранов 120 / 144 / 240 Гц
              </div>
            </div>
            <div className="ui-track flex flex-wrap items-center gap-1 shrink-0 rounded-[9px] p-[3px]">
              {FPS_PRESETS.map((fps) => {
                const active = f.fpsUnlocker && settings.fpsLimit === fps;
                return (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => {
                      onUpdateFeatures({ fpsUnlocker: true });
                      onUpdateSettings({ fpsLimit: fps });
                    }}
                    className={`ui-press min-h-[30px] rounded-[7px] px-2.5 font-mono text-[12px] tabular-nums cursor-pointer whitespace-nowrap ${
                      active
                        ? 'lg-lens text-[var(--c-text)] font-medium'
                        : 'text-[var(--c-text-secondary)] hover:text-[var(--c-text)]'
                    }`}
                  >
                    {fps}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Server Region */}
        {showCategory('Сеть') && (
          <div className="py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium text-[var(--c-text)]">
                03. Предпочтительный регион серверов
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--c-text-secondary)]">
                Помогает подбирать ближайшие серверы с минимальной задержкой
              </div>
            </div>
            <GlassLensTabs<ServerRegionId>
              layoutId="region-lens"
              ariaLabel="Регион серверов"
              compact
              value={f.serverRegion}
              onChange={(serverRegion) => onUpdateFeatures({ serverRegion })}
              options={REGION_OPTIONS.map((r) => ({ value: r.id, label: r.label }))}
            />
          </div>
        )}

        {/* 4. Client Font */}
        {showCategory('Интерфейс') && (
          <div className="py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium text-[var(--c-text)]">
                04. Шрифт интерфейса клиента
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--c-text-secondary)]">
                Выбор читаемого шрифта для меню, чата и подсказок на экране ноутбука
              </div>
            </div>
            <GlassLensTabs<ClientFontId>
              layoutId="font-lens"
              ariaLabel="Шрифт клиента"
              compact
              value={f.clientFont}
              onChange={(clientFont) => onUpdateFeatures({ clientFont })}
              options={[
                { value: 'default', label: 'Стандарт' },
                { value: 'onest', label: 'Onest' },
                { value: 'mono', label: 'Моно' },
              ]}
            />
          </div>
        )}

        {/* 5. Disable Shadows & Blur */}
        {showCategory('Производительность') && (
          <GlassSwitch
            checked={f.disableShadowsAndBlur}
            onChange={(disableShadowsAndBlur) => onUpdateFeatures({ disableShadowsAndBlur })}
            label="05. Отключить тени и размытие (PostFX)"
            description="Заметно повышает FPS и снижает нагрев на встроенной графике ноутбука"
          />
        )}

        {/* 6. Low Latency Network */}
        {showCategory('Сеть') && (
          <GlassSwitch
            checked={f.lowLatencyMode}
            onChange={(lowLatencyMode) => onUpdateFeatures({ lowLatencyMode })}
            label="06. Режим низкого пинга (MTU 1392)"
            description="Оптимизирует размер пакетов для Wi-Fi и мобильного интернета"
          />
        )}

        {/* 7. Fast Textures */}
        {showCategory('Производительность') && (
          <GlassSwitch
            checked={f.fastTextures}
            onChange={(fastTextures) => onUpdateFeatures({ fastTextures })}
            label="07. Облегчённые текстуры"
            description="Уменьшает расход видеопамяти и ускоряет загрузку тяжёлых режимов"
          />
        )}

        {/* 8. Block Telemetry */}
        {showCategory('Производительность') && (
          <GlassSwitch
            checked={f.blockTelemetry}
            onChange={(blockTelemetry) => onUpdateFeatures({ blockTelemetry })}
            label="08. Отключить лишнюю телеметрию"
            description="Выключает фоновые отчёты и освобождает оперативную память"
          />
        )}

        {/* 9. Auto Reconnect */}
        {showCategory('Сеть') && (
          <GlassSwitch
            checked={f.autoReconnect}
            onChange={(autoReconnect) => onUpdateFeatures({ autoReconnect })}
            label="09. Авто-переподключение при обрыве"
            description="Автоматически возвращает на сервер после ошибок 277 и 279"
          />
        )}

        {/* 10. Classic Oof Sound */}
        {showCategory('Звук') && (
          <GlassSwitch
            checked={f.classicOofSound}
            onChange={(classicOofSound) => onUpdateFeatures({ classicOofSound })}
            label="10. Классический звук «Oof»"
            description="Возвращает старый знакомый звук вместо стандартного"
          />
        )}
      </div>
    </GlassSurface>
  );
}
