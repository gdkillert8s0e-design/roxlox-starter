import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { FolderOpenIcon } from '@phosphor-icons/react';
import { DiagnosticsView } from './components/DiagnosticsView';
import { FeaturesView, getCursorCss } from './components/FeaturesView';
import { HomeView } from './components/HomeView';
import { GlassButton, MOTION_TRANSITIONS } from './components/LiquidGlass';
import { LogsView } from './components/LogsView';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import {
  INITIAL_DIAGNOSTIC_TASKS,
  INITIAL_ERROR_LOGS,
  INITIAL_SETTINGS,
  LAPTOP_PROFILES,
  THEME_OPTIONS,
  createFailureLogEntry,
} from './lib/data';
import { getDesktopApi } from './lib/desktopBridge';
import {
  buildFFlagsJson,
  downloadTextFile,
  loadSavedLogs,
  loadSavedSettings,
  persistLogs,
  persistSettings,
  pickLogFolder,
  saveErrorLogToFolder,
} from './lib/logStorage';
import type {
  AppSettings,
  AppTab,
  AppThemeId,
  ClientFeaturesConfig,
  DiagnosticTask,
  ErrorLogEntry,
  LaptopProfileId,
  LaunchPhase,
  LaunchStep,
  UpdatePhase,
} from './lib/types';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function formatLogTimestamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseDiskLogEntry(
  item: {
    fileName: string;
    fullPath: string;
    mtimeMs: number;
    content: string;
  },
  fallbackFolder: string
): ErrorLogEntry {
  const codeMatch = item.content.match(/Код ошибки:\s*([^\r\n]+)/i);
  const reasonMatch = item.content.match(/Причина:\s*([^\r\n]+)/i);
  const code = codeMatch?.[1]?.trim() || 'RBX-LOG';
  const title = reasonMatch?.[1]?.trim() || item.fileName.replace(/\.log$/i, '');
  const lower = item.content.toLowerCase();
  let category: ErrorLogEntry['category'] = 'Запуск';
  let fixTaskId = 'integrity';
  let fixLabel = 'Проверить целостность';
  if (lower.includes('direct3d') || lower.includes('vulkan') || lower.includes('gpu') || lower.includes('график')) {
    category = 'Графика';
    fixTaskId = 'gpu';
    fixLabel = 'Переключить рендерер';
  } else if (lower.includes('dns') || lower.includes('сеть') || lower.includes('277') || lower.includes('279')) {
    category = 'Сеть';
    fixTaskId = 'dns';
    fixLabel = 'Сбросить DNS-кэш';
  } else if (lower.includes('памят') || lower.includes('кэш') || lower.includes('temp')) {
    category = 'Память';
    fixTaskId = 'cache';
    fixLabel = 'Очистить кэш';
  }
  const firstLine = item.content.split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
  const folderPath = item.fullPath.replace(/[\\/][^\\/]+$/, '') || fallbackFolder;
  return {
    id: `disk-${item.fileName}`,
    fileName: item.fileName,
    code,
    title,
    category,
    severity: 'error',
    timestamp: formatLogTimestamp(item.mtimeMs),
    summary: firstLine.slice(0, 140) || 'Сохранённый отчёт об ошибке с диска',
    fixLabel,
    fixTaskId,
    folderPath,
    savedToDisk: true,
    content: item.content,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [settings, setSettings] = useState<AppSettings>(() =>
    loadSavedSettings(INITIAL_SETTINGS)
  );
  const [logs, setLogs] = useState<ErrorLogEntry[]>(() => loadSavedLogs(INITIAL_ERROR_LOGS));
  const [selectedLogId, setSelectedLogId] = useState<string | null>(
    () => loadSavedLogs(INITIAL_ERROR_LOGS)[0]?.id ?? null
  );
  const [tasks, setTasks] = useState<DiagnosticTask[]>(INITIAL_DIAGNOSTIC_TASKS);
  const [isRunningAll, setIsRunningAll] = useState(false);
  const [isRepairing, setIsRepairing] = useState(false);

  const [folderConnected, setFolderConnected] = useState(false);
  const [launchPhase, setLaunchPhase] = useState<LaunchPhase>('idle');
  const [launchSteps, setLaunchSteps] = useState<LaunchStep[]>([]);
  const [updatePhase, setUpdatePhase] = useState<UpdatePhase>('idle');
  const [updateProgress, setUpdateProgress] = useState(0);
  const [lastSaveResult, setLastSaveResult] = useState<'folder' | 'download' | 'memory' | null>(
    null
  );
  const [cacheCleanedMb, setCacheCleanedMb] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const activeThemeMeta =
    THEME_OPTIONS.find((t) => t.id === settings.theme) ?? THEME_OPTIONS[0];

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.theme);
    root.classList.toggle('dark', activeThemeMeta.isDark);
  }, [activeThemeMeta.isDark, settings.theme]);

  useEffect(() => {
    persistSettings(settings);
  }, [settings]);

  const desktop = useMemo(() => getDesktopApi(), []);

  useEffect(() => {
    persistLogs(logs);
  }, [logs]);

  useEffect(() => {
    if (!desktop) return;
    let cancelled = false;
    void (async () => {
      try {
        const info = await desktop.getInfo();
        if (cancelled) return;
        setFolderConnected(true);
        setSettings((prev) => ({
          ...prev,
          folderLabel: info.logsDir,
          clientVersion: info.robloxVersion ?? prev.clientVersion,
        }));
        const diskLogs = await desktop.listLogs();
        if (cancelled || diskLogs.length === 0) return;
        const parsed = diskLogs.map((item) => parseDiskLogEntry(item, info.logsDir));
        setLogs(parsed);
        setSelectedLogId(parsed[0]?.id ?? null);
      } catch {
        // Ignore bridge init errors
      }
    })();
    const unsubscribeCrash = desktop.onCrashDetected?.((payload) => {
      const entry = parseDiskLogEntry(
        {
          fileName: payload.fileName,
          fullPath: payload.fullPath,
          mtimeMs: Date.now(),
          content: payload.content,
        },
        payload.fullPath.replace(/[\\/][^\\/]+$/, '')
      );
      setLogs((prev) => [entry, ...prev.filter((item) => item.fileName !== entry.fileName)]);
      setSelectedLogId(entry.id);
      setLaunchPhase('error');
      setLastSaveResult('folder');
      setToast(payload.message);
    });
    return () => {
      cancelled = true;
      unsubscribeCrash?.();
    };
  }, [desktop]);

  const activeFeaturesCount = useMemo(() => {
    const f = settings.features;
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
  }, [settings.features]);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectTheme = useCallback(
    (theme: AppThemeId) => {
      updateSettings({ theme });
      const label = THEME_OPTIONS.find((t) => t.id === theme)?.label ?? theme;
      notify(`Включена тема «${label}»`);
    },
    [notify, updateSettings]
  );

  const updateFeatures = useCallback((patch: Partial<ClientFeaturesConfig>) => {
    setSettings((prev) => ({
      ...prev,
      features: {
        ...prev.features,
        ...patch,
      },
    }));
  }, []);

  const handleSelectProfile = useCallback(
    (profileId: LaptopProfileId) => {
      const profile = LAPTOP_PROFILES.find((p) => p.id === profileId);
      if (!profile) return;
      setSettings((prev) => ({
        ...prev,
        profileId: profile.id,
        renderer: profile.renderer,
        fpsLimit: profile.fpsLimit,
        clearCacheOnLaunch: profile.clearTemp,
        killHungBeforeLaunch: profile.killHung,
        borderless: profile.borderless,
        antiAliasing: profile.antiAliasing,
        preferDiscreteGpu: profile.id !== 'battery',
      }));
      notify(`Применён профиль «${profile.label}»`);
    },
    [notify]
  );

  const handlePickFolder = useCallback(async () => {
    if (desktop) {
      const res = await desktop.pickLogFolder();
      if (res.ok && res.name) {
        setFolderConnected(true);
        updateSettings({ folderLabel: res.name });
        notify(`Папка логов изменена: ${res.name}`);
        const diskLogs = await desktop.listLogs();
        const folderName = res.name;
        const parsed = diskLogs.map((item) => parseDiskLogEntry(item, folderName));
        if (parsed.length > 0) {
          setLogs(parsed);
          setSelectedLogId(parsed[0]?.id ?? null);
        }
      }
      return;
    }
    const res = await pickLogFolder();
    if (res.ok && res.name) {
      setFolderConnected(true);
      updateSettings({ folderLabel: res.name });
      notify(`Папка «${res.name}» подключена для автосохранения`);
    } else if (res.reason === 'unsupported') {
      notify('Прямой выбор папки недоступен — логи сохраняются скачиванием .log');
    } else if (res.reason === 'blocked') {
      notify('Окно выбора папки заблокировано средой — логи будут скачиваться .log');
    }
  }, [desktop, notify, updateSettings]);

  const handleOpenFolder = useCallback(async () => {
    if (!desktop) return;
    const res = await desktop.openLogFolder();
    if (!res.ok) {
      notify('Не удалось открыть папку логов');
    }
  }, [desktop, notify]);

  const handleApplyFFlags = useCallback(
    async (json: string) => {
      if (!desktop) return;
      const res = await desktop.applyFFlags(json);
      if (res.ok) {
        notify('Настройки применены в ClientAppSettings.json');
      } else {
        notify(res.reason || 'Не удалось записать ClientAppSettings.json');
      }
    },
    [desktop, notify]
  );

  const captureFailureLog = useCallback(
    async (overrideReason?: { code?: string; message?: string }) => {
      const baseDraft = createFailureLogEntry(settings, folderConnected, settings.folderLabel);
      const draft: ErrorLogEntry = overrideReason
        ? {
            ...baseDraft,
            code: overrideReason.code ?? baseDraft.code,
            title: overrideReason.message ?? baseDraft.title,
            summary: overrideReason.message ?? baseDraft.summary,
            content: `${baseDraft.content}\n\nДополнительно:\nКод ошибки: ${overrideReason.code ?? baseDraft.code}\nПричина: ${overrideReason.message ?? baseDraft.title}`,
          }
        : baseDraft;
      let saveMode: 'folder' | 'download' | 'memory' = 'memory';
      if (desktop && settings.autoSaveLogs) {
        const res = await desktop.saveErrorLog(draft.fileName, draft.content);
        saveMode = res.ok ? 'folder' : 'memory';
      } else {
        saveMode = await saveErrorLogToFolder(draft, settings.autoSaveLogs);
      }
      const finalEntry: ErrorLogEntry = {
        ...draft,
        savedToDisk: saveMode === 'folder' || saveMode === 'download',
      };
      setLogs((prev) => [finalEntry, ...prev]);
      setSelectedLogId(finalEntry.id);
      setLastSaveResult(saveMode);
      if (saveMode === 'folder') {
        notify(`Лог сохранён в папку «${settings.folderLabel}»`);
      } else if (saveMode === 'download') {
        notify(`Сбой записан · скачан ${finalEntry.fileName}`);
      } else {
        notify('Лог ошибки добавлен в архив');
      }
      return finalEntry;
    },
    [desktop, folderConnected, notify, settings]
  );

  const handleLaunch = useCallback(
    async (forceFailure = false) => {
      const steps: LaunchStep[] = [
        { id: 'gpu', label: `Подготовка графики (${settings.renderer})`, state: 'pending' },
        { id: 'proc', label: 'Проверка фоновых процессов Roblox', state: 'pending' },
        { id: 'cache', label: 'Очистка временного кэша', state: 'pending' },
        { id: 'start', label: 'Применение параметров и запуск клиента', state: 'pending' },
      ];
      setUpdatePhase('idle');
      setLaunchPhase('checking');
      setLastSaveResult(null);
      setLaunchSteps(steps);

      const setStepState = (id: string, state: LaunchStep['state'], detail?: string) => {
        setLaunchSteps((prev) => prev.map((s) => (s.id === id ? { ...s, state, detail } : s)));
      };

      setStepState('gpu', 'active');
      await sleep(desktop ? 180 : 360);
      setStepState('gpu', 'done', settings.preferDiscreteGpu ? 'GPU' : 'Авто');

      setStepState('proc', 'active');
      await sleep(desktop ? 160 : 300);
      setStepState('proc', 'done', settings.killHungBeforeLaunch ? 'чисто' : 'пропуск');

      setStepState('cache', 'active');
      if (desktop && !forceFailure && settings.clearCacheOnLaunch) {
        const cleanRes = await desktop.cleanCache();
        setCacheCleanedMb(cleanRes.clearedMb);
        setStepState('cache', 'done', `${cleanRes.clearedMb} МБ`);
      } else {
        await sleep(desktop ? 160 : 340);
        if (settings.clearCacheOnLaunch) {
          setCacheCleanedMb(38);
          setStepState('cache', 'done', '38 МБ');
        } else {
          setStepState('cache', 'done', 'пропуск');
        }
      }

      setLaunchPhase('launching');
      setStepState('start', 'active');

      if (forceFailure) {
        await sleep(320);
        setStepState('start', 'failed', 'сбой');
        setLaunchPhase('error');
        await captureFailureLog();
        return;
      }

      if (desktop) {
        const fflagsJson = buildFFlagsJson({
          fpsLimit: settings.fpsLimit,
          renderer: settings.renderer,
          borderless: settings.borderless,
          antiAliasing: settings.antiAliasing,
          preferDiscreteGpu: settings.preferDiscreteGpu,
          features: settings.features,
        });
        const launchRes = await desktop.launchRoblox({
          killHungBeforeLaunch: settings.killHungBeforeLaunch,
          clearCacheOnLaunch: false,
          fflagsJson,
        });
        if (!launchRes.ok) {
          setStepState('start', 'failed', launchRes.code || 'сбой');
          setLaunchPhase('error');
          await captureFailureLog({
            code: launchRes.code || 'LAUNCH-FAIL',
            message: launchRes.error || 'Не удалось запустить Roblox',
          });
          return;
        }
        if (launchRes.version) {
          updateSettings({ clientVersion: launchRes.version });
        }
        setStepState('start', 'done', launchRes.mode === 'exe' ? `${settings.fpsLimit} FPS` : 'URI');
        setLaunchPhase('success');
        notify(
          launchRes.mode === 'exe'
            ? 'RobloxPlayerBeta.exe запущен'
            : 'Открыта ссылка запуска roblox-player://'
        );
        return;
      }

      await sleep(480);
      setStepState('start', 'done', `${settings.fpsLimit} FPS`);
      setLaunchPhase('success');
      notify('Roblox запущен с параметрами ноутбука');
    },
    [captureFailureLog, desktop, notify, settings, updateSettings]
  );

  const handleUpdateClient = useCallback(async () => {
    setLaunchPhase('idle');
    setLaunchSteps([]);
    setUpdatePhase('checking');
    setUpdateProgress(15);

    if (desktop) {
      const check = await desktop.checkUpdate();
      setUpdateProgress(100);
      if (!check.ok) {
        setUpdatePhase('up-to-date');
        notify('Не удалось проверить версию (нет доступа к clientsettings.roblox.com)');
        return;
      }
      if (check.upToDate) {
        setUpdatePhase('up-to-date');
        notify(`Установлена актуальная версия ${check.versionLabel ?? ''}`.trim());
      } else {
        setUpdatePhase('updated');
        if (check.latestVersion) {
          updateSettings({ clientVersion: check.latestVersion });
        }
        await desktop.openRobloxDownload();
        notify('Доступна новая версия — открыта официальная страница загрузки Roblox');
      }
      return;
    }

    await sleep(420);
    setUpdatePhase('downloading');
    for (const step of [34, 58, 79, 94, 100]) {
      setUpdateProgress(step);
      await sleep(230);
    }

    const nextVersion =
      settings.clientVersion === '0.654.0.6540472' ? '0.655.0.6550198' : settings.clientVersion;

    if (nextVersion !== settings.clientVersion) {
      updateSettings({ clientVersion: nextVersion });
      setUpdatePhase('updated');
      notify(`Клиент обновлён до ${nextVersion}`);
    } else {
      setUpdatePhase('up-to-date');
      notify('Установлена последняя версия Roblox');
    }
  }, [desktop, notify, settings.clientVersion, updateSettings]);

  const handleResetLaunch = useCallback(() => {
    setLaunchPhase('idle');
    setLaunchSteps([]);
    setLastSaveResult(null);
  }, []);

  const handleQuickCleanCache = useCallback(async () => {
    if (desktop) {
      const res = await desktop.cleanCache();
      setCacheCleanedMb(res.clearedMb);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === 'cache' ? { ...t, status: 'fixed', resultNote: res.note } : t
        )
      );
      notify(res.note);
      return;
    }
    setCacheCleanedMb(38);
    setTasks((prev) =>
      prev.map((t) =>
        t.id === 'cache'
          ? { ...t, status: 'fixed', resultNote: 'Удалено 38 МБ временных файлов' }
          : t
      )
    );
    notify('Временный кэш очищен (38 МБ)');
  }, [desktop, notify]);

  const handleRunTask = useCallback(
    async (taskId: string) => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, status: 'running', resultNote: 'Выполняется проверка...' } : t
        )
      );

      let note = 'Проблем не обнаружено';
      let status: DiagnosticTask['status'] = 'ok';

      if (desktop) {
        if (taskId === 'installer') {
          const res = await desktop.killRoblox();
          note = res.note;
          status = res.killed ? 'fixed' : 'ok';
        } else if (taskId === 'broken-versions') {
          const res = await desktop.cleanBrokenVersions();
          if (res.clearedMb > 0) setCacheCleanedMb((prev) => prev + res.clearedMb);
          note = res.note;
          status = res.removedVersions > 0 || res.clearedMb > 0 ? 'fixed' : 'ok';
        } else if (taskId === 'cache') {
          const res = await desktop.cleanCache();
          setCacheCleanedMb(res.clearedMb);
          note = res.note;
          status = 'fixed';
        } else if (taskId === 'hung') {
          const res = await desktop.killRoblox();
          note = res.note;
          status = res.killed ? 'fixed' : 'ok';
        } else if (taskId === 'gpu') {
          const json = buildFFlagsJson({
            fpsLimit: settings.fpsLimit,
            renderer: settings.renderer,
            borderless: settings.borderless,
            antiAliasing: settings.antiAliasing,
            preferDiscreteGpu: settings.preferDiscreteGpu,
            features: settings.features,
          });
          const res = await desktop.applyFFlags(json);
          note = res.ok
            ? `Применён ${settings.renderer} в ClientAppSettings.json`
            : res.reason || 'Roblox не найден на диске';
          status = res.ok ? 'fixed' : 'ok';
        } else if (taskId === 'graphics-reset') {
          const safeSettings = {
            fpsLimit: 60,
            antiAliasing: false,
            renderer: 'Direct3D 11' as const,
          };
          updateSettings(safeSettings);
          const json = buildFFlagsJson({
            fpsLimit: 60,
            renderer: 'Direct3D 11',
            borderless: settings.borderless,
            antiAliasing: false,
            preferDiscreteGpu: settings.preferDiscreteGpu,
            features: settings.features,
          });
          const res = await desktop.applyFFlags(json);
          note = res.ok
            ? 'Direct3D 11 · 60 FPS записано в Roblox'
            : 'Параметры сброшены в клиенте';
          status = 'fixed';
        } else if (taskId === 'dns') {
          const res = await desktop.flushDns();
          note = res.note;
          status = res.ok ? 'fixed' : 'ok';
        } else if (taskId === 'integrity') {
          const res = await desktop.checkWritable();
          note = res.note;
          status = res.ok ? 'ok' : 'fixed';
        }
      } else {
        await sleep(target.durationMs);
        if (taskId === 'installer') {
          note = 'Проверены RobloxPlayerInstaller / Launcher / Beta / CrashHandler';
          status = 'fixed';
        } else if (taskId === 'broken-versions') {
          note = 'Битые папки версий и Downloads очищены';
          status = 'fixed';
        } else if (taskId === 'cache') {
          setCacheCleanedMb(38);
          note = 'Удалено 38 МБ повреждённого кэша';
          status = 'fixed';
        } else if (taskId === 'hung') {
          note = 'Фоновых зависших процессов не найдено';
        } else if (taskId === 'gpu') {
          note = `Выбран стабильный ${settings.renderer}`;
          status = 'fixed';
        } else if (taskId === 'graphics-reset') {
          updateSettings({ fpsLimit: 60, antiAliasing: false, renderer: 'Direct3D 11' });
          note = 'Установлено: Direct3D 11 · 60 FPS · MSAA выкл.';
          status = 'fixed';
        } else if (taskId === 'dns') {
          note = 'DNS-кэш обновлён, маршрут доступен';
          status = 'fixed';
        } else if (taskId === 'integrity') {
          note = folderConnected
            ? `Прямая запись в «${settings.folderLabel}» активна`
            : 'Готово: автоскачивание .log при ошибке';
        }
      }

      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status, resultNote: note } : t))
      );
    },
    [
      desktop,
      folderConnected,
      settings.antiAliasing,
      settings.borderless,
      settings.features,
      settings.folderLabel,
      settings.fpsLimit,
      settings.preferDiscreteGpu,
      settings.renderer,
      tasks,
      updateSettings,
    ]
  );

  const handleRunAllTasks = useCallback(async () => {
    setIsRunningAll(true);
    for (const task of tasks) {
      await handleRunTask(task.id);
    }
    setIsRunningAll(false);
    notify('Полная диагностика завершена');
  }, [handleRunTask, notify, tasks]);

  const handleRepairCrashAndInstaller = useCallback(async () => {
    setIsRepairing(true);
    if (desktop) {
      const res = await desktop.repairCrashAndInstaller();
      if (res.clearedMb > 0) {
        setCacheCleanedMb(res.clearedMb);
      }
      if (res.resetGraphics) {
        updateSettings({ fpsLimit: 60, antiAliasing: false, renderer: 'Direct3D 11' });
      }
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id === 'installer' || t.id === 'hung') {
            return {
              ...t,
              status: res.killedCount > 0 ? 'fixed' : 'ok',
              resultNote:
                res.killedCount > 0
                  ? `Снято процессов: ${res.killedCount}`
                  : 'Зависших процессов не обнаружено',
            };
          }
          if (t.id === 'broken-versions') {
            return {
              ...t,
              status: res.removedBrokenVersions > 0 ? 'fixed' : 'ok',
              resultNote:
                res.removedBrokenVersions > 0
                  ? `Удалено битых версий: ${res.removedBrokenVersions}`
                  : 'Битых версий не найдено',
            };
          }
          if (t.id === 'cache') {
            return {
              ...t,
              status: 'fixed',
              resultNote: res.clearedMb > 0 ? `Очищено ${res.clearedMb} МБ` : 'Кэш уже чист',
            };
          }
          if (t.id === 'graphics-reset' && res.resetGraphics) {
            return { ...t, status: 'fixed', resultNote: 'Сброшено: Direct3D 11 · 60 FPS' };
          }
          if (t.id === 'dns') {
            return {
              ...t,
              status: res.dnsFlushed ? 'fixed' : 'ok',
              resultNote: res.dnsFlushed ? 'Кэш DNS сброшен' : 'DNS пропущен',
            };
          }
          return t;
        })
      );
      setIsRepairing(false);
      notify(res.note);
      return;
    }

    await sleep(650);
    setCacheCleanedMb(38);
    updateSettings({ fpsLimit: 60, antiAliasing: false, renderer: 'Direct3D 11' });
    setTasks((prev) =>
      prev.map((t) =>
        t.id === 'installer' ||
        t.id === 'broken-versions' ||
        t.id === 'cache' ||
        t.id === 'hung' ||
        t.id === 'graphics-reset' ||
        t.id === 'dns'
          ? { ...t, status: 'fixed', resultNote: 'Исправлено в режиме комплексного фикса' }
          : t
      )
    );
    setIsRepairing(false);
    notify('Готово: процессы установщика сняты, кэш и битые версии очищены');
  }, [desktop, notify, updateSettings]);

  const handleResetTasks = useCallback(() => {
    setTasks(INITIAL_DIAGNOSTIC_TASKS);
  }, []);

  const handleOpenLogs = useCallback((logId?: string) => {
    if (logId) setSelectedLogId(logId);
    setActiveTab('logs');
  }, []);

  const handleDownloadLog = useCallback(
    (entry: ErrorLogEntry) => {
      downloadTextFile(entry.fileName, entry.content);
      notify(`Скачан файл ${entry.fileName}`);
    },
    [notify]
  );

  const handleExportAllLogs = useCallback(() => {
    if (logs.length === 0) return;
    const bundle = logs.map((l) => l.content).join('\n\n' + '—'.repeat(42) + '\n\n');
    downloadTextFile('rbxlaunch-all-logs.log', bundle);
    notify(`Экспортировано логов: ${logs.length}`);
  }, [logs, notify]);

  const handleDeleteLog = useCallback(
    (id: string) => {
      const target = logs.find((l) => l.id === id);
      if (desktop && target?.savedToDisk) {
        void desktop.deleteLog(target.fileName);
      }
      setLogs((prev) => {
        const next = prev.filter((l) => l.id !== id);
        if (selectedLogId === id) {
          setSelectedLogId(next[0]?.id ?? null);
        }
        return next;
      });
      notify('Лог удалён');
    },
    [desktop, logs, notify, selectedLogId]
  );

  const handleClearAllLogs = useCallback(() => {
    setLogs([]);
    setSelectedLogId(null);
    notify('Архив логов очищен');
  }, [notify]);

  const handleApplyFixFromLog = useCallback(
    (taskId: string) => {
      setActiveTab('diagnostics');
      window.setTimeout(() => {
        void handleRunTask(taskId);
      }, 180);
    },
    [handleRunTask]
  );

  const customCursorStyle =
    settings.features.applyCursorPreview && settings.features.cursorStyle !== 'default'
      ? { cursor: getCursorCss(settings.features.cursorStyle, activeThemeMeta.isDark) }
      : undefined;

  const navItems: { id: AppTab; label: string; count?: number }[] = [
    { id: 'home', label: 'Главная' },
    { id: 'diagnostics', label: 'Диагностика' },
    { id: 'features', label: 'Функции', count: activeFeaturesCount },
    { id: 'logs', label: 'Логи', count: logs.length },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div
        style={customCursorStyle}
        className="ui-canvas flex min-h-screen w-full flex-col overflow-x-clip text-[var(--c-text)]"
      >
        {/* Edge-to-Edge Full Window Desktop Client */}
        <div className="ui-window flex min-h-screen w-full flex-1 flex-col">
          {/* Flush Top Bar with Simple Icons Roblox mark + Liquid Glass Menu & Buttons */}
          <header className="flex flex-col border-b border-[var(--c-divider)] sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-2.5">
            <div className="flex items-center justify-between gap-4 px-4 py-2.5 sm:justify-start sm:gap-5 sm:px-0 sm:py-0">
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className="ui-press inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-focus)] rounded-md"
              >
                <span
                  aria-hidden="true"
                  className="ui-primary inline-flex h-[24px] w-[24px] items-center justify-center rounded-[7px]"
                >
                  {/* Official Simple Icons Roblox logo path */}
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.926 23.998 0 18.892 5.075.002 24 5.108ZM15.348 10.09l-5.282-1.453-1.414 5.273 5.282 1.453z" />
                  </svg>
                </span>
                <span className="font-display text-[15.5px] font-semibold tracking-[-0.02em] text-[var(--c-text)]">
                  RbxLaunch
                </span>
              </button>

              {/* Desktop Liquid Glass Top-Left Menu */}
              <nav
                aria-label="Разделы клиента"
                className="lg-menu hidden sm:inline-flex items-center gap-0.5 rounded-[11px] p-[3px]"
              >
                {navItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`ui-press relative inline-flex h-[32px] items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-focus)] ${
                        active
                          ? 'text-[var(--c-text)]'
                          : 'text-[var(--c-text-secondary)] hover:text-[var(--c-text)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="lg-window-nav-lens"
                          transition={MOTION_TRANSITIONS.lens}
                          className="lg-lens absolute inset-0 rounded-[8px]"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span
                          className={`relative z-10 font-mono text-[11px] tabular-nums ${
                            active ? 'text-[var(--c-text-secondary)]' : 'text-[var(--c-text-muted)]'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Mobile theme control inside top row */}
              <div className="flex sm:hidden items-center gap-2 shrink-0">
                <ThemeSwitcher value={settings.theme} onChange={handleSelectTheme} />
              </div>
            </div>

            {/* Mobile Liquid Glass menu row */}
            <div className="sm:hidden border-t border-[var(--c-divider)] px-3 py-2">
              <nav
                aria-label="Разделы клиента"
                className="lg-menu flex items-center gap-0.5 overflow-x-auto rounded-[10px] p-[3px]"
              >
                {navItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`relative flex-1 inline-flex h-[32px] items-center justify-center gap-1 rounded-[7px] px-2.5 text-[12.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                        active ? 'text-[var(--c-text)]' : 'text-[var(--c-text-secondary)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="lg-mobile-nav-lens"
                          transition={MOTION_TRANSITIONS.lens}
                          className="lg-lens absolute inset-0 rounded-[7px]"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Desktop right controls */}
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <ThemeSwitcher value={settings.theme} onChange={handleSelectTheme} />
              <GlassButton size="sm" onClick={handlePickFolder}>
                <FolderOpenIcon
                  size={14}
                  weight="duotone"
                  className="text-[var(--c-text-secondary)]"
                />
                <span>Папка логов</span>
              </GlassButton>
            </div>
          </header>

          {/* Main Flush Viewport */}
          <main className="flex flex-1 flex-col">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3, transition: MOTION_TRANSITIONS.panelExit }}
                transition={MOTION_TRANSITIONS.panelEnter}
                className="flex flex-1 flex-col"
              >
                {activeTab === 'home' && (
                  <HomeView
                    settings={settings}
                    launchPhase={launchPhase}
                    launchSteps={launchSteps}
                    updatePhase={updatePhase}
                    updateProgress={updateProgress}
                    lastSaveResult={lastSaveResult}
                    lastErrorLog={logs[0] ?? null}
                    activeFeaturesCount={activeFeaturesCount}
                    onLaunch={handleLaunch}
                    onUpdateClient={handleUpdateClient}
                    onRepairCrash={() => void handleRepairCrashAndInstaller()}
                    isRepairing={isRepairing}
                    onResetLaunch={handleResetLaunch}
                    onOpenDiagnostics={() => setActiveTab('diagnostics')}
                    onOpenFeatures={() => setActiveTab('features')}
                    onOpenLogs={handleOpenLogs}
                  />
                )}

                {activeTab === 'diagnostics' && (
                  <DiagnosticsView
                    tasks={tasks}
                    isRunningAll={isRunningAll}
                    onRunTask={handleRunTask}
                    onRunAll={handleRunAllTasks}
                    onRepairCrash={() => void handleRepairCrashAndInstaller()}
                    isRepairing={isRepairing}
                    onResetTasks={handleResetTasks}
                    settings={settings}
                    onUpdateSettings={updateSettings}
                    onSelectProfile={handleSelectProfile}
                    onQuickCleanCache={handleQuickCleanCache}
                    cacheCleanedMb={cacheCleanedMb}
                    onNotify={notify}
                  />
                )}

                {activeTab === 'features' && (
                  <FeaturesView
                    settings={settings}
                    isDarkTheme={activeThemeMeta.isDark}
                    isDesktop={Boolean(desktop)}
                    onApplyFFlags={handleApplyFFlags}
                    onUpdateSettings={updateSettings}
                    onUpdateFeatures={updateFeatures}
                    onNotify={notify}
                  />
                )}

                {activeTab === 'logs' && (
                  <LogsView
                    logs={logs}
                    selectedLogId={selectedLogId}
                    onSelectLog={setSelectedLogId}
                    folderLabel={settings.folderLabel}
                    folderConnected={folderConnected}
                    isDesktop={Boolean(desktop)}
                    onPickFolder={handlePickFolder}
                    onOpenFolder={handleOpenFolder}
                    onDownloadLog={handleDownloadLog}
                    onExportAll={handleExportAllLogs}
                    onDeleteLog={handleDeleteLog}
                    onClearAll={handleClearAllLogs}
                    onApplyFix={handleApplyFixFromLog}
                    onSimulateError={() => void captureFailureLog()}
                    onNotify={notify}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>

          {/* Flush Bottom Window Status & Log Folder Bar */}
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--c-divider)] bg-[var(--c-surface-muted)] px-5 py-2.5 text-[12px] text-[var(--c-text-muted)]">
            <div className="flex items-center gap-2 min-w-0">
              <FolderOpenIcon size={14} weight="duotone" className="shrink-0" />
              <span className="font-mono text-[var(--c-text-secondary)] truncate">
                {settings.folderLabel}
              </span>
              <span className="text-[var(--c-divider-strong)]" aria-hidden="true">
                ·
              </span>
              <span className="tabular-nums whitespace-nowrap">
                {logs.length} {logs.length === 1 ? 'лог' : logs.length >= 2 && logs.length <= 4 ? 'лога' : 'логов'}
              </span>
              {folderConnected && (
                <>
                  <span className="text-[var(--c-divider-strong)]" aria-hidden="true">
                    ·
                  </span>
                  <span className="whitespace-nowrap" style={{ color: 'var(--c-success)' }}>
                    прямая запись
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {desktop && (
                <button
                  type="button"
                  onClick={handleOpenFolder}
                  className="ui-press font-medium text-[var(--c-text-secondary)] hover:text-[var(--c-text)] cursor-pointer whitespace-nowrap"
                >
                  Открыть папку
                </button>
              )}
              <button
                type="button"
                onClick={handlePickFolder}
                className="ui-press font-medium text-[var(--c-text-secondary)] hover:text-[var(--c-text)] cursor-pointer whitespace-nowrap"
              >
                Выбрать папку
              </button>
            </div>
          </footer>
        </div>

        {/* Sonner-style toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: '100%', scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: '60%', scale: 0.96 }}
              transition={MOTION_TRANSITIONS.toast}
              className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 max-w-[calc(100vw-2rem)]"
            >
              <div className="ui-popover rounded-[10px] px-4 py-2 text-[13px] font-medium text-[var(--c-text)] whitespace-nowrap truncate">
                {toast}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
