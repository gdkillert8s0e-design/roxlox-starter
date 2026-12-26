export type AppTab = 'home' | 'diagnostics' | 'features' | 'logs';

export type AppThemeId = 'light' | 'dark' | 'nord' | 'sand';

export type LaptopProfileId = 'gaming' | 'balanced' | 'battery';

export type RendererApi = 'Direct3D 11' | 'Vulkan' | 'OpenGL';

export type CursorStyleId = 'default' | 'dot' | 'cross' | 'ring';

export type ServerRegionId = 'auto' | 'eu' | 'us' | 'asia';

export type ClientFontId = 'default' | 'onest' | 'mono';

export type FeatureCategory = 'Интерфейс' | 'Производительность' | 'Сеть' | 'Звук';

export type LogCategory = 'Графика' | 'Сеть' | 'Память' | 'Запуск';

export type DiagnosticStatus = 'idle' | 'running' | 'ok' | 'warning' | 'fixed';

export type LaunchPhase = 'idle' | 'checking' | 'launching' | 'success' | 'error';

export type UpdatePhase = 'idle' | 'checking' | 'downloading' | 'up-to-date' | 'updated';

export interface LaptopProfile {
  id: LaptopProfileId;
  label: string;
  summary: string;
  gpuMode: string;
  renderer: RendererApi;
  fpsLimit: number;
  clearTemp: boolean;
  killHung: boolean;
  borderless: boolean;
  antiAliasing: boolean;
}

export interface DiagnosticTask {
  id: string;
  title: string;
  description: string;
  category: LogCategory;
  durationMs: number;
  status: DiagnosticStatus;
  resultNote?: string;
}

export interface ErrorLogEntry {
  id: string;
  fileName: string;
  timestamp: string;
  code: string;
  title: string;
  category: LogCategory;
  severity: 'error' | 'warning';
  folderPath: string;
  savedToDisk: boolean;
  summary: string;
  fixTaskId: string;
  fixLabel: string;
  content: string;
}

export interface LaunchStep {
  id: string;
  label: string;
  state: 'pending' | 'active' | 'done' | 'failed';
  detail?: string;
}

export interface ClientFeaturesConfig {
  cursorStyle: CursorStyleId;
  applyCursorPreview: boolean;
  fpsUnlocker: boolean;
  serverRegion: ServerRegionId;
  lowLatencyMode: boolean;
  clientFont: ClientFontId;
  disableShadowsAndBlur: boolean;
  blockTelemetry: boolean;
  fastTextures: boolean;
  autoReconnect: boolean;
  classicOofSound: boolean;
  borderlessFullscreen: boolean;
}

export interface FFlagConfig {
  fpsLimit: number;
  renderer: RendererApi;
  borderless: boolean;
  antiAliasing: boolean;
  preferDiscreteGpu: boolean;
  features?: ClientFeaturesConfig;
}

export interface AppSettings {
  profileId: LaptopProfileId;
  renderer: RendererApi;
  fpsLimit: number;
  autoSaveLogs: boolean;
  killHungBeforeLaunch: boolean;
  clearCacheOnLaunch: boolean;
  preferDiscreteGpu: boolean;
  borderless: boolean;
  antiAliasing: boolean;
  folderLabel: string;
  simulateErrorOnLaunch: boolean;
  clientVersion: string;
  theme: AppThemeId;
  features: ClientFeaturesConfig;
}
