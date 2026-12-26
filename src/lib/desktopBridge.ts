export interface DesktopInfo {
  isElectron: true;
  platform: string;
  arch: string;
  appVersion: string;
  logsDir: string;
  robloxInstalled: boolean;
  robloxVersion: string | null;
  robloxExePath: string | null;
}

export interface DesktopApi {
  isElectron: true;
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
  killRoblox: () => Promise<{ ok: boolean; killed?: boolean; note: string }>;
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
  }) => Promise<{ ok: boolean; mode?: 'exe' | 'uri'; version?: string | null; code?: string; error?: string }>;
}

declare global {
  interface Window {
    rbxDesktop?: DesktopApi;
  }
}

export function getDesktopApi(): DesktopApi | null {
  if (typeof window === 'undefined') return null;
  return window.rbxDesktop?.isElectron ? window.rbxDesktop : null;
}
