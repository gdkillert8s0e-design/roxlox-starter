import type { AppSettings, ErrorLogEntry, FFlagConfig } from './types';

const STORAGE_SETTINGS_KEY = 'rbxlaunch_settings_v1';
const STORAGE_LOGS_KEY = 'rbxlaunch_logs_v1';

interface DirectoryHandleLike {
  name: string;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

type WindowWithDirPicker = Window & {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<DirectoryHandleLike>;
};

let activeDirectoryHandle: DirectoryHandleLike | null = null;

export function supportsDirectoryPicker(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as WindowWithDirPicker).showDirectoryPicker === 'function';
}

export function getActiveFolderName(): string | null {
  return activeDirectoryHandle?.name ?? null;
}

export async function pickLogFolder(): Promise<{
  ok: boolean;
  name?: string;
  reason?: 'unsupported' | 'cancelled' | 'blocked';
}> {
  if (!supportsDirectoryPicker()) {
    return { ok: false, reason: 'unsupported' };
  }
  try {
    const picker = (window as WindowWithDirPicker).showDirectoryPicker!;
    const handle = await picker({ mode: 'readwrite' });
    activeDirectoryHandle = handle;
    return { ok: true, name: handle.name };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'AbortError') {
      return { ok: false, reason: 'cancelled' };
    }
    return { ok: false, reason: 'blocked' };
  }
}

export function downloadTextFile(fileName: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

/**
 * Attempts to save the error log directly into the user-picked local folder via
 * File System Access API. Falls back seamlessly to a browser .log download when
 * no directory handle is attached or inside restricted preview iframes.
 */
export async function saveErrorLogToFolder(
  entry: ErrorLogEntry,
  autoDownloadFallback: boolean
): Promise<'folder' | 'download' | 'memory'> {
  if (activeDirectoryHandle) {
    try {
      const fileHandle = await activeDirectoryHandle.getFileHandle(entry.fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(entry.content);
      await writable.close();
      return 'folder';
    } catch {
      // Fallback to direct download if permission expired or was revoked.
    }
  }
  if (autoDownloadFallback) {
    downloadTextFile(entry.fileName, entry.content);
    return 'download';
  }
  return 'memory';
}

export function loadSavedSettings(fallback: AppSettings): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...fallback,
      ...parsed,
      features: {
        ...fallback.features,
        ...(parsed.features ?? {}),
      },
    };
  } catch {
    return fallback;
  }
}

export function persistSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors.
  }
}

export function loadSavedLogs(fallback: ErrorLogEntry[]): ErrorLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_LOGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as ErrorLogEntry[];
    if (!Array.isArray(parsed)) return fallback;
    return parsed;
  } catch {
    return fallback;
  }
}

export function persistLogs(logs: ErrorLogEntry[]): void {
  try {
    localStorage.setItem(STORAGE_LOGS_KEY, JSON.stringify(logs));
  } catch {
    // Ignore storage quota errors.
  }
}

export function buildFFlagsJson(cfg: FFlagConfig): string {
  const flags: Record<string, string | number | boolean> = {
    DFIntTaskSchedulerTargetFps: cfg.features?.fpsUnlocker ? cfg.fpsLimit : 60,
    FFlagDebugGraphicsPreferD3D11: cfg.renderer === 'Direct3D 11',
    FFlagDebugGraphicsPreferVulkan: cfg.renderer === 'Vulkan',
    FFlagDebugGraphicsPreferOpenGL: cfg.renderer === 'OpenGL',
    FFlagHandleAltEnterFullscreenManually: cfg.borderless || Boolean(cfg.features?.borderlessFullscreen),
    FIntDebugForceMSAASamples: cfg.antiAliasing ? 4 : 0,
    FFlagFastGPULightCulling3: cfg.preferDiscreteGpu,
  };

  if (cfg.features) {
    if (cfg.features.disableShadowsAndBlur) {
      flags.FFlagDisablePostFx = true;
      flags.FIntRenderShadowIntensity = 0;
    }
    if (cfg.features.fastTextures) {
      flags.DFFlagTextureQualityOverrideEnabled = true;
      flags.DFIntTextureQualityOverride = 1;
    }
    if (cfg.features.blockTelemetry) {
      flags.FFlagDebugDisableTelemetryEphemeralCounter = true;
      flags.FFlagDebugDisableTelemetryEventIngest = true;
    }
    if (cfg.features.lowLatencyMode) {
      flags.DFIntConnectionMTUSize = 1392;
    }
    if (cfg.features.autoReconnect) {
      flags.FFlagEnableClientAutoReconnect = true;
    }
    if (cfg.features.classicOofSound) {
      flags.RbxLaunchClassicOofSound = true;
    }
    if (cfg.features.cursorStyle !== 'default') {
      flags.RbxLaunchCursorStyle = cfg.features.cursorStyle;
    }
    if (cfg.features.serverRegion !== 'auto') {
      flags.RbxLaunchPreferredRegion = cfg.features.serverRegion.toUpperCase();
    }
    if (cfg.features.clientFont !== 'default') {
      flags.RbxLaunchFontPreset = cfg.features.clientFont;
    }
  }

  return JSON.stringify(flags, null, 2);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
