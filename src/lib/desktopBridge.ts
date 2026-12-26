export interface DesktopInfo {
  isDesktop: true;
  backend: 'rust-tauri' | 'electron';
  platform: string;
  arch: string;
  appVersion: string;
  logsDir: string;
  robloxInstalled: boolean;
  robloxVersion: string | null;
  robloxExePath: string | null;
}

export interface RepairResult {
  ok: boolean;
  killedCount: number;
  removedBrokenVersions: number;
  clearedMb: number;
  resetGraphics: boolean;
  dnsFlushed: boolean;
  note: string;
}

export interface CrashDetectedPayload {
  fileName: string;
  fullPath: string;
  code: string;
  message: string;
  content: string;
}

export interface DesktopApi {
  isDesktop: true;
  backend: 'rust-tauri' | 'electron';
  getInfo: () => Promise<DesktopInfo>;
  pickLogFolder: () => Promise<{ ok: boolean; dir?: string; name?: string; reason?: string }>;
  openLogFolder: () => Promise<{ ok: boolean; error: string | null; dir: string }>;
  saveErrorLog: (
    fileName: string,
    content: string
  ) => Promise<{ ok: boolean; fileName?: string; fullPath?: string; dir?: string; reason?: string }>;
  listLogs: () => Promise<
    { fileName: string; fullPath: string; mtimeMs: number; content: string }[]
  >;
  deleteLog: (fileName: string) => Promise<{ ok: boolean }>;
  cleanCache: () => Promise<{ clearedMb: number; note: string }>;
  cleanBrokenVersions: () => Promise<{
    ok: boolean;
    removedVersions: number;
    clearedMb: number;
    note: string;
  }>;
  killRoblox: () => Promise<{ ok: boolean; killed?: boolean; processes?: string[]; note: string }>;
  repairCrashAndInstaller: () => Promise<RepairResult>;
  flushDns: () => Promise<{ ok: boolean; note: string }>;
  applyFFlags: (jsonString: string) => Promise<{ ok: boolean; path?: string; reason?: string }>;
  checkWritable: () => Promise<{ ok: boolean; note: string }>;
  checkUpdate: () => Promise<{
    ok: boolean;
    localVersion: string | null;
    latestVersion?: string | null;
    versionLabel?: string | null;
    upToDate?: boolean;
    error?: string;
  }>;
  openRobloxDownload: () => Promise<{ ok: boolean }>;
  launchRoblox: (payload: {
    killHungBeforeLaunch: boolean;
    clearCacheOnLaunch: boolean;
    fflagsJson: string;
  }) => Promise<{
    ok: boolean;
    mode?: 'exe' | 'uri';
    version?: string | null;
    code?: string;
    error?: string;
  }>;
  onCrashDetected?: (handler: (payload: CrashDetectedPayload) => void) => () => void;
}

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  transformCallback?: <T = unknown>(callback: (event: T) => void, once?: boolean) => number;
}

interface LegacyElectronApi {
  isElectron: true;
  getInfo: () => Promise<Omit<DesktopInfo, 'isDesktop' | 'backend'> & { isElectron: true }>;
  pickLogFolder: DesktopApi['pickLogFolder'];
  openLogFolder: DesktopApi['openLogFolder'];
  saveErrorLog: DesktopApi['saveErrorLog'];
  listLogs: DesktopApi['listLogs'];
  deleteLog: DesktopApi['deleteLog'];
  cleanCache: DesktopApi['cleanCache'];
  killRoblox: DesktopApi['killRoblox'];
  flushDns: DesktopApi['flushDns'];
  applyFFlags: DesktopApi['applyFFlags'];
  checkWritable: DesktopApi['checkWritable'];
  checkUpdate: DesktopApi['checkUpdate'];
  openRobloxDownload: DesktopApi['openRobloxDownload'];
  launchRoblox: DesktopApi['launchRoblox'];
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
    rbxDesktop?: LegacyElectronApi;
  }
}

function createTauriApi(internals: TauriInternals): DesktopApi {
  const invoke = internals.invoke.bind(internals);

  return {
    isDesktop: true,
    backend: 'rust-tauri',
    getInfo: () => invoke<DesktopInfo>('rbx_get_info'),
    pickLogFolder: () => invoke('rbx_pick_log_folder'),
    openLogFolder: () => invoke('rbx_open_log_folder'),
    saveErrorLog: (fileName, content) => invoke('rbx_save_error_log', { fileName, content }),
    listLogs: () => invoke('rbx_list_logs'),
    deleteLog: (fileName) => invoke('rbx_delete_log', { fileName }),
    cleanCache: () => invoke('rbx_clean_cache'),
    cleanBrokenVersions: () => invoke('rbx_clean_broken_versions'),
    killRoblox: () => invoke('rbx_kill_roblox'),
    repairCrashAndInstaller: () => invoke('rbx_repair_crash_and_installer'),
    flushDns: () => invoke('rbx_flush_dns'),
    applyFFlags: (jsonString) => invoke('rbx_apply_fflags', { jsonString }),
    checkWritable: () => invoke('rbx_check_writable'),
    checkUpdate: () => invoke('rbx_check_update'),
    openRobloxDownload: () => invoke('rbx_open_roblox_download'),
    launchRoblox: (payload) => invoke('rbx_launch_roblox', { payload }),
    onCrashDetected: (handler) => {
      if (!internals.transformCallback) return () => {};
      let eventId: number | null = null;
      let disposed = false;
      const callbackId = internals.transformCallback<{ payload: CrashDetectedPayload }>((evt) => {
        if (!disposed && evt?.payload) {
          handler(evt.payload);
        }
      });
      void invoke<number>('plugin:event|listen', {
        event: 'rbx-crash-detected',
        target: { kind: 'Any' },
        handler: callbackId,
      })
        .then((id) => {
          if (disposed) {
            void invoke('plugin:event|unlisten', { event: 'rbx-crash-detected', eventId: id });
          } else {
            eventId = id;
          }
        })
        .catch(() => {
          // Ignore if event plugin unavailable
        });
      return () => {
        disposed = true;
        if (eventId !== null) {
          void invoke('plugin:event|unlisten', { event: 'rbx-crash-detected', eventId });
        }
      };
    },
  };
}

function wrapElectronApi(electron: LegacyElectronApi): DesktopApi {
  return {
    isDesktop: true,
    backend: 'electron',
    getInfo: async () => {
      const info = await electron.getInfo();
      return {
        isDesktop: true,
        backend: 'electron',
        platform: info.platform,
        arch: info.arch,
        appVersion: info.appVersion,
        logsDir: info.logsDir,
        robloxInstalled: info.robloxInstalled,
        robloxVersion: info.robloxVersion,
        robloxExePath: info.robloxExePath,
      };
    },
    pickLogFolder: () => electron.pickLogFolder(),
    openLogFolder: () => electron.openLogFolder(),
    saveErrorLog: (f, c) => electron.saveErrorLog(f, c),
    listLogs: () => electron.listLogs(),
    deleteLog: (f) => electron.deleteLog(f),
    cleanCache: () => electron.cleanCache(),
    cleanBrokenVersions: async () => ({
      ok: true,
      removedVersions: 0,
      clearedMb: 0,
      note: 'Доступно в быстрой Rust-версии (.exe)',
    }),
    killRoblox: () => electron.killRoblox(),
    repairCrashAndInstaller: async () => {
      const k = await electron.killRoblox();
      const c = await electron.cleanCache();
      const d = await electron.flushDns();
      return {
        ok: true,
        killedCount: k.killed ? 1 : 0,
        removedBrokenVersions: 0,
        clearedMb: c.clearedMb,
        resetGraphics: false,
        dnsFlushed: d.ok,
        note: `Готово: ${k.note} · ${c.note} · ${d.note}`,
      };
    },
    flushDns: () => electron.flushDns(),
    applyFFlags: (j) => electron.applyFFlags(j),
    checkWritable: () => electron.checkWritable(),
    checkUpdate: () => electron.checkUpdate(),
    openRobloxDownload: () => electron.openRobloxDownload(),
    launchRoblox: (p) => electron.launchRoblox(p),
  };
}

export function getDesktopApi(): DesktopApi | null {
  if (typeof window === 'undefined') return null;
  if (window.__TAURI_INTERNALS__ && typeof window.__TAURI_INTERNALS__.invoke === 'function') {
    return createTauriApi(window.__TAURI_INTERNALS__);
  }
  if (window.rbxDesktop?.isElectron) {
    return wrapElectronApi(window.rbxDesktop);
  }
  return null;
}
