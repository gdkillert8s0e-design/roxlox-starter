import { useMemo, useState } from 'react';
import {
  CheckIcon,
  CopyIcon,
  DownloadSimpleIcon,
  FolderOpenIcon,
  MagnifyingGlassIcon,
  TrashIcon,
  WrenchIcon,
} from '@phosphor-icons/react';
import { copyToClipboard, supportsDirectoryPicker } from '../lib/logStorage';
import type { ErrorLogEntry, LogCategory } from '../lib/types';
import { GlassButton, GlassLensTabs } from './LiquidGlass';

type LogFilter = 'Все' | LogCategory;

interface LogsViewProps {
  logs: ErrorLogEntry[];
  selectedLogId: string | null;
  onSelectLog: (id: string) => void;
  folderLabel: string;
  folderConnected: boolean;
  isDesktop?: boolean;
  onPickFolder: () => void;
  onOpenFolder?: () => void;
  onDownloadLog: (entry: ErrorLogEntry) => void;
  onExportAll: () => void;
  onDeleteLog: (id: string) => void;
  onClearAll: () => void;
  onApplyFix: (taskId: string) => void;
  onSimulateError: () => void;
  onNotify: (message: string) => void;
}

export function LogsView({
  logs,
  selectedLogId,
  onSelectLog,
  folderLabel,
  folderConnected,
  isDesktop = false,
  onPickFolder,
  onOpenFolder,
  onDownloadLog,
  onExportAll,
  onDeleteLog,
  onClearAll,
  onApplyFix,
  onSimulateError,
  onNotify,
}: LogsViewProps) {
  const [filter, setFilter] = useState<LogFilter>('Все');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((entry) => {
      const catMatch = filter === 'Все' || entry.category === filter;
      const textMatch =
        !q ||
        entry.title.toLowerCase().includes(q) ||
        entry.code.toLowerCase().includes(q) ||
        entry.fileName.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [logs, filter, query]);

  const activeLog =
    filteredLogs.find((l) => l.id === selectedLogId) ?? filteredLogs[0] ?? null;

  const pickerAvailable = supportsDirectoryPicker();

  const handleCopy = async (entry: ErrorLogEntry) => {
    const ok = await copyToClipboard(entry.content);
    if (ok) {
      setCopiedId(entry.id);
      onNotify('Текст лога скопирован в буфер');
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  return (
    <div>
      {/* Flush Folder Strip */}
      <div className="border-b border-[var(--c-divider)] bg-[var(--c-surface-muted)] px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <FolderOpenIcon
            size={18}
            weight="duotone"
            className="shrink-0 text-[var(--c-text-muted)] mt-0.5 sm:mt-0"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]">
              <span className="font-medium text-[var(--c-text)]">Папка логов</span>
              <span className="text-[var(--c-divider-strong)]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-[12.5px] text-[var(--c-text-secondary)]">
                {folderLabel}
              </span>
            </div>
            <p className="mt-0.5 text-[12px] text-[var(--c-text-muted)]">
              {folderConnected
                ? 'Прямая запись активна — новые ошибки сохраняются файлом .log прямо в папку.'
                : pickerAvailable
                  ? 'Выберите папку на ноутбуке или используйте автоскачивание .log при сбое.'
                  : 'Включено автоскачивание файла .log и локальный архив.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isDesktop && onOpenFolder && (
            <GlassButton size="sm" onClick={onOpenFolder}>
              <FolderOpenIcon size={14} weight="duotone" />
              <span>Открыть папку</span>
            </GlassButton>
          )}
          <GlassButton size="sm" onClick={onPickFolder}>
            <FolderOpenIcon size={14} weight="duotone" />
            <span>{folderConnected ? 'Сменить папку' : 'Выбрать папку'}</span>
          </GlassButton>
          <GlassButton size="sm" variant="ghost" onClick={onExportAll} disabled={logs.length === 0}>
            <DownloadSimpleIcon size={14} weight="duotone" />
            <span>Скачать все</span>
          </GlassButton>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 px-6 py-4 md:flex-row md:items-center md:justify-between border-b border-[var(--c-divider)]">
        <div className="overflow-x-auto">
          <GlassLensTabs<LogFilter>
            layoutId="log-filter-lens"
            ariaLabel="Фильтр логов"
            compact
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'Все', label: 'Все', count: logs.length },
              { value: 'Графика', label: 'Графика' },
              { value: 'Сеть', label: 'Сеть' },
              { value: 'Память', label: 'Память' },
              { value: 'Запуск', label: 'Запуск' },
            ]}
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="relative flex-1 md:w-[220px]">
            <MagnifyingGlassIcon
              size={14}
              weight="duotone"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск кода или текста..."
              className="ui-input min-h-[34px] w-full rounded-[9px] pl-8 pr-3 text-[13px]"
            />
          </label>
          {logs.length > 0 && (
            <GlassButton size="sm" variant="ghost" onClick={onClearAll} title="Очистить архив логов">
              <TrashIcon size={14} weight="duotone" />
              <span className="hidden sm:inline">Очистить</span>
            </GlassButton>
          )}
        </div>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="py-14 px-6 text-center space-y-3">
          <p className="text-[14.5px] font-medium text-[var(--c-text)]">
            {logs.length === 0 ? 'Ошибок пока не зафиксировано' : 'По фильтру ничего не найдено'}
          </p>
          <p className="mx-auto max-w-[40ch] text-[13px] text-[var(--c-text-secondary)]">
            {logs.length === 0
              ? 'При неудачном запуске Roblox программа автоматически сохранит подробный отчёт сюда и в вашу папку.'
              : 'Попробуйте сбросить поиск или выбрать категорию «Все».'}
          </p>
          <div className="pt-1">
            {logs.length === 0 ? (
              <GlassButton size="sm" onClick={onSimulateError}>
                <span>Создать тестовый лог</span>
              </GlassButton>
            ) : (
              <GlassButton
                size="sm"
                onClick={() => {
                  setFilter('Все');
                  setQuery('');
                }}
              >
                <span>Сбросить фильтры</span>
              </GlassButton>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[0.86fr_1.14fr]">
          <div className="divide-y divide-[var(--c-divider)] glass-scroll max-h-[400px] overflow-y-auto p-3">
            {filteredLogs.map((entry) => {
              const selected = activeLog?.id === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectLog(entry.id)}
                  className={`w-full rounded-[8px] px-3 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-focus)] ${
                    selected
                      ? 'bg-[var(--c-surface-hover)]'
                      : 'hover:bg-[var(--c-surface-muted)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span
                      className="font-mono font-medium tabular-nums"
                      style={{
                        color: entry.severity === 'error' ? 'var(--c-danger)' : 'var(--c-warning)',
                      }}
                    >
                      {entry.code}
                    </span>
                    <span className="font-mono text-[var(--c-text-muted)] tabular-nums">
                      {entry.timestamp}
                    </span>
                  </div>
                  <div className="mt-1 text-[13.5px] font-medium text-[var(--c-text)] truncate">
                    {entry.title}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[var(--c-text-secondary)] truncate">
                    {entry.category} · {entry.fileName}
                  </div>
                </button>
              );
            })}
          </div>

          {activeLog && (
            <div className="flex flex-col justify-between space-y-4 min-w-0 border-t border-[var(--c-divider)] p-6 lg:border-l lg:border-t-0">
              <div className="space-y-3 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11.5px] text-[var(--c-text-muted)]">
                      <span className="text-[var(--c-text)]">{activeLog.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeLog.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{activeLog.timestamp}</span>
                    </div>
                    <h3 className="mt-1 font-display text-[17px] font-semibold text-[var(--c-text)]">
                      {activeLog.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteLog(activeLog.id)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--c-text-muted)] hover:bg-[var(--c-surface-hover)] hover:text-[var(--c-danger)] transition-colors cursor-pointer shrink-0"
                    title="Удалить этот лог"
                    aria-label="Удалить этот лог"
                  >
                    <TrashIcon size={16} weight="duotone" />
                  </button>
                </div>

                <p className="text-[13.5px] leading-relaxed text-[var(--c-text-secondary)]">
                  {activeLog.summary}
                </p>

                <pre className="ui-code glass-scroll max-h-[210px] overflow-auto rounded-[8px] p-4 font-mono text-[12px] leading-[1.65] whitespace-pre-wrap break-words">
                  {activeLog.content}
                </pre>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <GlassButton
                  variant="primary"
                  size="sm"
                  onClick={() => onApplyFix(activeLog.fixTaskId)}
                >
                  <WrenchIcon size={14} weight="duotone" />
                  <span>{activeLog.fixLabel}</span>
                </GlassButton>

                <div className="flex items-center gap-2">
                  <GlassButton size="sm" variant="ghost" onClick={() => handleCopy(activeLog)}>
                    {copiedId === activeLog.id ? (
                      <CheckIcon size={14} weight="bold" style={{ color: 'var(--c-success)' }} />
                    ) : (
                      <CopyIcon size={14} weight="duotone" />
                    )}
                    <span>{copiedId === activeLog.id ? 'Скопировано' : 'Копировать'}</span>
                  </GlassButton>
                  <GlassButton size="sm" onClick={() => onDownloadLog(activeLog)}>
                    <DownloadSimpleIcon size={14} weight="duotone" />
                    <span>Скачать .log</span>
                  </GlassButton>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
