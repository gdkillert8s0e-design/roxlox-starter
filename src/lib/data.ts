import type {
  AppSettings,
  AppThemeId,
  ClientFeaturesConfig,
  CursorStyleId,
  DiagnosticTask,
  ErrorLogEntry,
  LaptopProfile,
  LogCategory,
  RendererApi,
  ServerRegionId,
} from './types';

export const THEME_OPTIONS: {
  id: AppThemeId;
  label: string;
  note: string;
  canvas: string;
  accent: string;
  isDark: boolean;
}[] = [
  {
    id: 'dark',
    label: 'Графит',
    note: 'Обсидиан и оранжевый акцент',
    canvas: '#141619',
    accent: '#E85D2A',
    isDark: true,
  },
  {
    id: 'light',
    label: 'Бумага',
    note: 'Светлый чертёжный стиль',
    canvas: '#FAF8F4',
    accent: '#D9481F',
    isDark: false,
  },
  {
    id: 'nord',
    label: 'Сталь',
    note: 'Холодный синий сланец',
    canvas: '#141D28',
    accent: '#3B9EFF',
    isDark: true,
  },
  {
    id: 'sand',
    label: 'Мох',
    note: 'Тёмно-зелёный матовый',
    canvas: '#151C18',
    accent: '#4FB37A',
    isDark: true,
  },
];

export const CURSOR_OPTIONS: { id: CursorStyleId; label: string }[] = [
  { id: 'default', label: 'Стандарт' },
  { id: 'dot', label: 'Точка' },
  { id: 'cross', label: 'Прицел' },
  { id: 'ring', label: 'Кольцо' },
];

export const REGION_OPTIONS: { id: ServerRegionId; label: string }[] = [
  { id: 'auto', label: 'Авто' },
  { id: 'eu', label: 'Европа' },
  { id: 'us', label: 'США' },
  { id: 'asia', label: 'Азия' },
];

export const FPS_PRESETS = [30, 60, 120, 144, 240] as const;

export const INITIAL_FEATURES: ClientFeaturesConfig = {
  cursorStyle: 'cross',
  applyCursorPreview: false,
  fpsUnlocker: true,
  serverRegion: 'eu',
  lowLatencyMode: true,
  clientFont: 'onest',
  disableShadowsAndBlur: false,
  blockTelemetry: true,
  fastTextures: false,
  autoReconnect: true,
  classicOofSound: false,
  borderlessFullscreen: true,
};

export const DEFAULT_FOLDER_LABEL = 'RbxLaunch/Logs';

export const LAPTOP_PROFILES: LaptopProfile[] = [
  {
    id: 'gaming',
    label: 'Игровой',
    summary: 'Дискретная видеокарта и высокий FPS при работе от сети',
    gpuMode: 'Дискретная GPU',
    renderer: 'Direct3D 11',
    fpsLimit: 120,
    clearTemp: true,
    killHung: true,
    borderless: true,
    antiAliasing: false,
  },
  {
    id: 'balanced',
    label: 'Обычный',
    summary: 'Стабильный баланс нагрева, тишины кулера и плавности',
    gpuMode: 'Авто · дискретная при зарядке',
    renderer: 'Direct3D 11',
    fpsLimit: 60,
    clearTemp: true,
    killHung: true,
    borderless: false,
    antiAliasing: false,
  },
  {
    id: 'battery',
    label: 'От батареи',
    summary: 'Экономия заряда и защита от перегрева на встроенной графике',
    gpuMode: 'Встроенная GPU (экономия)',
    renderer: 'OpenGL',
    fpsLimit: 30,
    clearTemp: false,
    killHung: true,
    borderless: false,
    antiAliasing: false,
  },
];

export const RENDERER_OPTIONS: { value: RendererApi; label: string; note: string }[] = [
  {
    value: 'Direct3D 11',
    label: 'Direct3D 11',
    note: 'Лучшая совместимость для ноутбуков на Windows',
  },
  {
    value: 'Vulkan',
    label: 'Vulkan',
    note: 'Меньше нагрузка на процессор, подходит для свежих драйверов',
  },
  {
    value: 'OpenGL',
    label: 'OpenGL',
    note: 'Резервный режим для старых встроенных видеокарт',
  },
];

export const INITIAL_SETTINGS: AppSettings = {
  profileId: 'balanced',
  renderer: 'Direct3D 11',
  fpsLimit: 60,
  autoSaveLogs: true,
  killHungBeforeLaunch: true,
  clearCacheOnLaunch: true,
  preferDiscreteGpu: true,
  borderless: false,
  antiAliasing: false,
  folderLabel: DEFAULT_FOLDER_LABEL,
  simulateErrorOnLaunch: false,
  clientVersion: '0.654.0.6540472',
  theme: 'dark',
  features: INITIAL_FEATURES,
};

export const INITIAL_DIAGNOSTIC_TASKS: DiagnosticTask[] = [
  {
    id: 'installer',
    title: 'Снять зависший RobloxPlayerInstaller',
    description: 'Исправляет окно «another RobloxPlayerInstaller is running» и закрывает фоновый установщик',
    category: 'Запуск',
    durationMs: 420,
    status: 'idle',
    resultNote: 'Снимает Installer / Launcher / Beta / CrashHandler',
  },
  {
    id: 'broken-versions',
    title: 'Удалить битые папки версий и Downloads',
    description: 'Очищает недокачанные version-* без RobloxPlayerBeta.exe, вызывающие вылет при старте',
    category: 'Память',
    durationMs: 560,
    status: 'idle',
    resultNote: 'Безопасно для рабочих файлов',
  },
  {
    id: 'cache',
    title: 'Очистить временный кэш',
    description: 'Удаляет повреждённые текстуры и кэш HTTP из папки LocalAppData',
    category: 'Память',
    durationMs: 650,
    status: 'idle',
    resultNote: 'Временные файлы Temp\\Roblox',
  },
  {
    id: 'hung',
    title: 'Завершить зависший клиент',
    description: 'Проверяет и закрывает фоновые процессы RobloxPlayerBeta',
    category: 'Запуск',
    durationMs: 520,
    status: 'idle',
    resultNote: 'Иногда мешает повторному старту',
  },
  {
    id: 'gpu',
    title: 'Проверить переключение GPU',
    description: 'Сверяет профиль видеокарты для ноутбука и исключает сбой D3D11',
    category: 'Графика',
    durationMs: 740,
    status: 'idle',
    resultNote: 'Рекомендуется Direct3D 11',
  },
  {
    id: 'graphics-reset',
    title: 'Сбросить графику в безопасный режим',
    description: 'Выставляет 60 FPS и отключает сглаживание перед запуском',
    category: 'Графика',
    durationMs: 480,
    status: 'idle',
    resultNote: 'Снижает риск чёрного экрана',
  },
  {
    id: 'dns',
    title: 'Сбросить DNS и проверить сеть',
    description: 'Помогает при ошибках подключения 279, 529 и таймауте TLS',
    category: 'Сеть',
    durationMs: 680,
    status: 'idle',
    resultNote: 'Проверка задержки и маршрута',
  },
  {
    id: 'integrity',
    title: 'Проверить права на папку логов',
    description: 'Убеждается, что ошибки можно автоматически записывать на диск',
    category: 'Запуск',
    durationMs: 440,
    status: 'idle',
    resultNote: 'Готовность к автосохранению',
  },
];

export const INITIAL_ERROR_LOGS: ErrorLogEntry[] = [
  {
    id: 'log-d3d11-01',
    fileName: 'roblox-error-2026-12-25_21-14-08_D3D11.log',
    timestamp: '25.12.2026 · 21:14',
    code: 'D3D11-0x887A',
    title: 'Потеря устройства Direct3D при старте',
    category: 'Графика',
    severity: 'error',
    folderPath: DEFAULT_FOLDER_LABEL,
    savedToDisk: true,
    summary: 'Видеодрайвер не переключился между встроенной и дискретной картой ноутбука.',
    fixTaskId: 'gpu',
    fixLabel: 'Проверить GPU',
    content: [
      '=== RbxLaunch Error Report ===',
      'Время: 2026-12-25 21:14:08',
      'Код: D3D11-0x887A0005 (DXGI_ERROR_DEVICE_REMOVED)',
      'Категория: Графика',
      'Профиль: Игровой · Direct3D 11 · 120 FPS',
      'Питание: От сети',
      '',
      '[Диагностика]',
      '01. Обнаружен конфликт адаптеров: Intel Iris Xe / NVIDIA GeForce RTX 4050 Laptop',
      '02. ClientAppSettings.json: FFlagDebugGraphicsPreferD3D11 = true',
      '03. Сбой инициализации swapchain после 1.84 с',
      '',
      '[Рекомендация]',
      'Выполните проверку GPU и временно ограничьте лимит до 60 FPS или переключитесь на OpenGL.',
    ].join('\n'),
  },
  {
    id: 'log-net-279',
    fileName: 'roblox-error-2026-12-24_18-42-31_NET279.log',
    timestamp: '24.12.2026 · 18:42',
    code: 'Ошибка 279',
    title: 'Таймаут подключения к игровому серверу',
    category: 'Сеть',
    severity: 'warning',
    folderPath: DEFAULT_FOLDER_LABEL,
    savedToDisk: true,
    summary: 'Истекло время ожидания ответа DNS или брандмауэр заблокировал UDP-пакеты.',
    fixTaskId: 'dns',
    fixLabel: 'Сбросить DNS',
    content: [
      '=== RbxLaunch Error Report ===',
      'Время: 2026-12-24 18:42:31',
      'Код: ERROR_CONNECTION_279',
      'Категория: Сеть',
      'Профиль: Обычный · Direct3D 11 · 60 FPS',
      '',
      '[Диагностика]',
      '01. Попытка подключения к rbxcdn.com: OK (42 мс)',
      '02. UDP-рукопожатие с сервером: TIMEOUT после 10 000 мс',
      '03. В кэше DNS найдена устаревшая запись маршрута',
      '',
      '[Рекомендация]',
      'Сбросьте DNS-кэш в разделе «Диагностика» и повторите запуск.',
    ].join('\n'),
  },
  {
    id: 'log-mem-01',
    fileName: 'roblox-error-2026-12-22_14-05-19_CACHE.log',
    timestamp: '22.12.2026 · 14:05',
    code: 'CACHE-0x03',
    title: 'Повреждённый кэш текстур после обновления',
    category: 'Память',
    severity: 'error',
    folderPath: DEFAULT_FOLDER_LABEL,
    savedToDisk: true,
    summary: 'Старые временные файлы клиента вызвали зависание на экране загрузки.',
    fixTaskId: 'cache',
    fixLabel: 'Очистить кэш',
    content: [
      '=== RbxLaunch Error Report ===',
      'Время: 2026-12-22 14:05:19',
      'Код: CACHE_CORRUPT_0x03',
      'Категория: Память',
      'Профиль: От батареи · OpenGL · 30 FPS',
      '',
      '[Диагностика]',
      '01. Проверка %LocalAppData%\\Temp\\Roblox: обнаружено 142 МБ',
      '02. Несовпадение контрольной суммы для textures_index.db',
      '03. Клиент остановлен для предотвращения цикла перезапуска',
      '',
      '[Рекомендация]',
      'Очистите временный кэш и запустите клиент заново.',
    ].join('\n'),
  },
];

interface FailureTemplate {
  code: string;
  title: string;
  category: LogCategory;
  summary: string;
  fixTaskId: string;
  fixLabel: string;
  details: string[];
}

const FAILURE_TEMPLATES: FailureTemplate[] = [
  {
    code: 'D3D11-0x887A',
    title: 'Сбой инициализации графического драйвера',
    category: 'Графика',
    summary: 'Видеокарта ноутбука не ответила при создании окна клиента.',
    fixTaskId: 'gpu',
    fixLabel: 'Проверить GPU',
    details: [
      'Обнаружена задержка переключения энергосбережения GPU (> 2.4 с)',
      'Попробуйте режим Direct3D 11 с лимитом 60 FPS или резервный OpenGL',
      'Рекомендуется закрыть оверлеи и повторить запуск',
    ],
  },
  {
    code: 'INST-LOCK',
    title: 'Конфликт: другой RobloxPlayerInstaller уже запущен',
    category: 'Запуск',
    summary: 'В фоне остался зависший установщик или недокачанная версия Roblox.',
    fixTaskId: 'installer',
    fixLabel: 'Снять установщик',
    details: [
      'Critical Error: Cannot continue installation because another RobloxPlayerInstaller is running',
      'Завершите RobloxPlayerInstaller.exe, RobloxPlayerLauncher.exe и RobloxCrashHandler.exe',
      'Удалите битые папки в %LocalAppData%\\Roblox\\Versions и очистите Downloads',
    ],
  },
  {
    code: 'PROC-LOCK',
    title: 'Конфликт с фоновым процессом Roblox',
    category: 'Запуск',
    summary: 'Предыдущий экземпляр клиента остался в памяти и блокирует старт.',
    fixTaskId: 'hung',
    fixLabel: 'Завершить клиент',
    details: [
      'Обнаружен активный дескриптор RobloxPlayerBeta.exe (без окна)',
      'Блокировка файла журнала client.lock не снята',
      'Завершите фоновый процесс перед повторным запуском',
    ],
  },
  {
    code: 'Ошибка 279',
    title: 'Не удалось установить соединение с сервером',
    category: 'Сеть',
    summary: 'Нестабильный ответ DNS при проверке маршрута ноутбука.',
    fixTaskId: 'dns',
    fixLabel: 'Сбросить DNS',
    details: [
      'Таймаут UDP-соединения после 3 попыток',
      'Кэш DNS содержит устаревший адрес шлюза',
      'Сброс DNS-кэша обычно устраняет эту ошибку за 1 запуск',
    ],
  },
];

export function formatRuTimestamp(date = new Date()): { display: string; filePart: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return {
    display: `${d}.${m}.${y} · ${hh}:${mm}`,
    filePart: `${y}-${m}-${d}_${hh}-${mm}-${ss}`,
  };
}

export function createFailureLogEntry(
  settings: AppSettings,
  savedToDisk: boolean,
  folderPath: string
): ErrorLogEntry {
  const tpl = FAILURE_TEMPLATES[Math.floor(Math.random() * FAILURE_TEMPLATES.length)];
  const now = formatRuTimestamp();
  const shortCode = tpl.code.replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'ERR';
  const fileName = `roblox-error-${now.filePart}_${shortCode}.log`;

  const content = [
    '=== RbxLaunch Error Report ===',
    `Время: ${now.display.replace(' · ', ' ')}`,
    `Код: ${tpl.code}`,
    `Категория: ${tpl.category}`,
    `Рендерер: ${settings.renderer} · Лимит FPS: ${settings.fpsLimit}`,
    `Приоритет GPU: ${settings.preferDiscreteGpu ? 'Дискретная' : 'Авто / встроенная'}`,
    `Очистка кэша при старте: ${settings.clearCacheOnLaunch ? 'Да' : 'Нет'}`,
    `Папка сохранения: ${folderPath}`,
    '',
    '[Описание проблемы]',
    tpl.summary,
    '',
    '[Технические детали]',
    ...tpl.details.map((line, i) => `0${i + 1}. ${line}`),
    '',
    '[Рекомендуемое действие]',
    `Откройте «Диагностика» и выполните: ${tpl.fixLabel}.`,
  ].join('\n');

  return {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fileName,
    timestamp: now.display,
    code: tpl.code,
    title: tpl.title,
    category: tpl.category,
    severity: 'error',
    folderPath,
    savedToDisk,
    summary: tpl.summary,
    fixTaskId: tpl.fixTaskId,
    fixLabel: tpl.fixLabel,
    content,
  };
}
