'use strict';

const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const https = require('node:https');

const CONFIG_FILE = () => path.join(app.getPath('userData'), 'config.json');
const DEFAULT_LOGS_DIR = () => path.join(app.getPath('documents'), 'RbxLaunch', 'Logs');

const ALLOWED_HTTPS_HOSTS = new Set([
  'clientsettings.roblox.com',
  'www.roblox.com',
  'setup.rbxcdn.com',
]);

let mainWindow = null;

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readConfig() {
  try {
    const file = CONFIG_FILE();
    if (!fs.existsSync(file)) {
      return { logsDir: DEFAULT_LOGS_DIR() };
    }
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    const logsDir =
      typeof parsed.logsDir === 'string' && parsed.logsDir.trim()
        ? path.resolve(parsed.logsDir)
        : DEFAULT_LOGS_DIR();
    return { logsDir };
  } catch {
    return { logsDir: DEFAULT_LOGS_DIR() };
  }
}

function writeConfig(patch) {
  const next = { ...readConfig(), ...patch };
  ensureDir(path.dirname(CONFIG_FILE()));
  fs.writeFileSync(CONFIG_FILE(), JSON.stringify(next, null, 2), 'utf8');
  return next;
}

function getSafeLogsDir() {
  const dir = path.resolve(readConfig().logsDir || DEFAULT_LOGS_DIR());
  ensureDir(dir);
  return dir;
}

function resolveConfinedLogPath(baseDir, rawFileName) {
  if (typeof rawFileName !== 'string') return null;
  const cleanName = path.basename(rawFileName).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!cleanName.toLowerCase().endsWith('.log')) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, cleanName);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) return null;
  return { fileName: cleanName, fullPath: resolvedTarget };
}

function getLocalAppData() {
  return process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
}

function findRobloxInstallation() {
  const versionsRoot = path.join(getLocalAppData(), 'Roblox', 'Versions');
  if (!fs.existsSync(versionsRoot)) {
    return { installed: false, version: null, dir: null, exePath: null };
  }
  try {
    const entries = fs
      .readdirSync(versionsRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.startsWith('version-'))
      .map((d) => {
        const dir = path.join(versionsRoot, d.name);
        const exePath = path.join(dir, 'RobloxPlayerBeta.exe');
        const mtime = fs.existsSync(exePath) ? fs.statSync(exePath).mtimeMs : 0;
        return { version: d.name, dir, exePath, mtime };
      })
      .filter((item) => item.mtime > 0)
      .sort((a, b) => b.mtime - a.mtime);

    if (entries.length === 0) {
      return { installed: false, version: null, dir: null, exePath: null };
    }
    const latest = entries[0];
    return {
      installed: true,
      version: latest.version,
      dir: latest.dir,
      exePath: latest.exePath,
    };
  } catch {
    return { installed: false, version: null, dir: null, exePath: null };
  }
}

function runExecFile(command, args) {
  return new Promise((resolve) => {
    execFile(command, args, { windowsHide: true, timeout: 12000 }, (error, stdout, stderr) => {
      resolve({
        ok: !error,
        code: error ? error.code : 0,
        stdout: (stdout || '').toString().trim(),
        stderr: (stderr || '').toString().trim(),
      });
    });
  });
}

function getFolderSizeBytes(targetDir) {
  let total = 0;
  if (!fs.existsSync(targetDir)) return 0;
  const stack = [targetDir];
  while (stack.length > 0) {
    const current = stack.pop();
    try {
      const items = fs.readdirSync(current, { withFileTypes: true });
      for (const item of items) {
        const full = path.join(current, item.name);
        if (item.isDirectory()) {
          stack.push(full);
        } else if (item.isFile()) {
          total += fs.statSync(full).size;
        }
      }
    } catch {
      // Skip locked files
    }
  }
  return total;
}

function clearRobloxTempCache() {
  const tempDir = path.resolve(getLocalAppData(), 'Temp', 'Roblox');
  if (!fs.existsSync(tempDir)) {
    return { clearedMb: 0, note: 'Временный кэш Roblox уже пуст' };
  }
  const beforeBytes = getFolderSizeBytes(tempDir);
  let removed = 0;
  try {
    const items = fs.readdirSync(tempDir, { withFileTypes: true });
    for (const item of items) {
      const full = path.resolve(tempDir, item.name);
      if (!full.startsWith(tempDir + path.sep)) continue;
      try {
        fs.rmSync(full, { recursive: true, force: true });
        removed += 1;
      } catch {
        // File might be locked by another process
      }
    }
  } catch {
    return { clearedMb: 0, note: 'Часть файлов занята системой' };
  }
  const afterBytes = getFolderSizeBytes(tempDir);
  const freedMb = Math.max(0, Math.round(((beforeBytes - afterBytes) / (1024 * 1024)) * 10) / 10);
  return {
    clearedMb: freedMb,
    note: freedMb > 0 ? `Удалено ${freedMb} МБ (${removed} поз.)` : 'Кэш уже очищен',
  };
}

function writeClientFFlags(fflagsJsonString) {
  const roblox = findRobloxInstallation();
  if (!roblox.installed || !roblox.dir) {
    return { ok: false, reason: 'Roblox не найден в %LOCALAPPDATA%\\Roblox\\Versions' };
  }
  if (typeof fflagsJsonString !== 'string' || fflagsJsonString.length > 64000) {
    return { ok: false, reason: 'Некорректный JSON настроек' };
  }
  try {
    const parsed = JSON.parse(fflagsJsonString);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, reason: 'Ожидался объект FFlags JSON' };
    }
    const settingsDir = path.join(roblox.dir, 'ClientSettings');
    ensureDir(settingsDir);
    const targetFile = path.join(settingsDir, 'ClientAppSettings.json');
    fs.writeFileSync(targetFile, JSON.stringify(parsed, null, 2), 'utf8');
    return { ok: true, path: targetFile };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'Ошибка записи JSON' };
  }
}

function fetchHttpsJson(urlString) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(urlString);
    } catch {
      return reject(new Error('Invalid URL'));
    }
    if (parsedUrl.protocol !== 'https:' || !ALLOWED_HTTPS_HOSTS.has(parsedUrl.hostname)) {
      return reject(new Error('Blocked host'));
    }
    const req = https.get(
      parsedUrl,
      { timeout: 8000, headers: { 'User-Agent': 'RbxLaunch-Desktop/1.0' } },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 128000) req.destroy();
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Timeout')));
    req.on('error', reject);
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1020,
    height: 700,
    minWidth: 820,
    minHeight: 580,
    show: false,
    title: 'RbxLaunch',
    backgroundColor: '#0b0c0e',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'roblox-player:') {
        shell.openExternal(url);
      }
    } catch {
      // Ignore malformed URLs
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://') && !url.startsWith('http://localhost:3000')) {
      event.preventDefault();
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

function registerIpc() {
  ipcMain.handle('rbx:get-info', () => {
    const logsDir = getSafeLogsDir();
    const roblox = findRobloxInstallation();
    return {
      isElectron: true,
      platform: process.platform,
      arch: process.arch,
      appVersion: app.getVersion(),
      logsDir,
      robloxInstalled: roblox.installed,
      robloxVersion: roblox.version,
      robloxExePath: roblox.exePath,
    };
  });

  ipcMain.handle('rbx:pick-log-folder', async () => {
    if (!mainWindow) return { ok: false, reason: 'no-window' };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Выберите папку для сохранения логов ошибок',
      defaultPath: getSafeLogsDir(),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, reason: 'cancelled' };
    }
    const chosen = path.resolve(result.filePaths[0]);
    ensureDir(chosen);
    writeConfig({ logsDir: chosen });
    return { ok: true, dir: chosen, name: chosen };
  });

  ipcMain.handle('rbx:open-log-folder', async () => {
    const dir = getSafeLogsDir();
    const err = await shell.openPath(dir);
    return { ok: !err, error: err || null, dir };
  });

  ipcMain.handle('rbx:save-error-log', (_event, payload) => {
    const logsDir = getSafeLogsDir();
    const safe = resolveConfinedLogPath(logsDir, payload?.fileName);
    if (!safe || typeof payload?.content !== 'string') {
      return { ok: false, reason: 'invalid-input' };
    }
    try {
      fs.writeFileSync(safe.fullPath, payload.content, 'utf8');
      return { ok: true, fileName: safe.fileName, fullPath: safe.fullPath, dir: logsDir };
    } catch (err) {
      return { ok: false, reason: err instanceof Error ? err.message : 'write-error' };
    }
  });

  ipcMain.handle('rbx:list-logs', () => {
    const logsDir = getSafeLogsDir();
    try {
      return fs
        .readdirSync(logsDir)
        .filter((name) => name.toLowerCase().endsWith('.log'))
        .map((name) => {
          const safe = resolveConfinedLogPath(logsDir, name);
          if (!safe) return null;
          const stat = fs.statSync(safe.fullPath);
          const content = fs.readFileSync(safe.fullPath, 'utf8');
          return {
            fileName: safe.fileName,
            fullPath: safe.fullPath,
            mtimeMs: stat.mtimeMs,
            content,
          };
        })
        .filter(Boolean)
        .sort((a, b) => b.mtimeMs - a.mtimeMs)
        .slice(0, 60);
    } catch {
      return [];
    }
  });

  ipcMain.handle('rbx:delete-log', (_event, rawFileName) => {
    const logsDir = getSafeLogsDir();
    const safe = resolveConfinedLogPath(logsDir, rawFileName);
    if (!safe) return { ok: false };
    try {
      if (fs.existsSync(safe.fullPath)) {
        fs.unlinkSync(safe.fullPath);
      }
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });

  ipcMain.handle('rbx:clean-cache', () => {
    return clearRobloxTempCache();
  });

  ipcMain.handle('rbx:kill-roblox', async () => {
    if (process.platform !== 'win32') {
      return { ok: true, note: 'Доступно только на Windows' };
    }
    const res = await runExecFile('taskkill', ['/F', '/IM', 'RobloxPlayerBeta.exe']);
    return {
      ok: true,
      killed: res.ok,
      note: res.ok
        ? 'Фоновый процесс RobloxPlayerBeta.exe завершён'
        : 'Зависших процессов Roblox не найдено',
    };
  });

  ipcMain.handle('rbx:flush-dns', async () => {
    if (process.platform !== 'win32') {
      return { ok: true, note: 'Команда DNS доступна на Windows' };
    }
    const res = await runExecFile('ipconfig', ['/flushdns']);
    return {
      ok: res.ok,
      note: res.ok ? 'Кэш DNS успешно сброшен' : 'Не удалось сбросить DNS (нужны права)',
    };
  });

  ipcMain.handle('rbx:apply-fflags', (_event, jsonString) => {
    return writeClientFFlags(jsonString);
  });

  ipcMain.handle('rbx:check-writable', () => {
    const logsDir = getSafeLogsDir();
    const probe = path.join(logsDir, '.rbxlaunch-write-test');
    try {
      fs.writeFileSync(probe, 'ok', 'utf8');
      fs.unlinkSync(probe);
      return { ok: true, note: `Запись в «${logsDir}» проверена` };
    } catch {
      return { ok: false, note: `Нет прав записи в «${logsDir}»` };
    }
  });

  ipcMain.handle('rbx:check-update', async () => {
    const local = findRobloxInstallation();
    try {
      const data = await fetchHttpsJson(
        'https://clientsettings.roblox.com/v2/client-version/WindowsPlayer'
      );
      const latestVersion =
        typeof data?.clientVersionUpload === 'string' ? data.clientVersionUpload : null;
      const versionLabel = typeof data?.version === 'string' ? data.version : latestVersion;
      const upToDate = Boolean(local.version && latestVersion && local.version === latestVersion);
      return {
        ok: true,
        localVersion: local.version,
        latestVersion,
        versionLabel,
        upToDate,
      };
    } catch (err) {
      return {
        ok: false,
        localVersion: local.version,
        error: err instanceof Error ? err.message : 'network-error',
      };
    }
  });

  ipcMain.handle('rbx:open-roblox-download', async () => {
    await shell.openExternal('https://www.roblox.com/download');
    return { ok: true };
  });

  ipcMain.handle('rbx:launch-roblox', async (_event, payload) => {
    const options = payload && typeof payload === 'object' ? payload : {};
    if (options.killHungBeforeLaunch && process.platform === 'win32') {
      await runExecFile('taskkill', ['/F', '/IM', 'RobloxPlayerBeta.exe']);
    }
    if (options.clearCacheOnLaunch) {
      clearRobloxTempCache();
    }
    if (typeof options.fflagsJson === 'string') {
      writeClientFFlags(options.fflagsJson);
    }

    const roblox = findRobloxInstallation();
    if (roblox.installed && roblox.exePath) {
      try {
        const child = spawn(roblox.exePath, [], {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
        });
        child.unref();
        return { ok: true, mode: 'exe', version: roblox.version };
      } catch (err) {
        return {
          ok: false,
          code: 'LAUNCH-SPAWN',
          error: err instanceof Error ? err.message : 'Не удалось запустить RobloxPlayerBeta.exe',
        };
      }
    }

    try {
      await shell.openExternal('roblox-player://');
      return { ok: true, mode: 'uri', version: null };
    } catch {
      return {
        ok: false,
        code: 'ROBLOX-NOT-FOUND',
        error: 'Roblox не обнаружен на этом ПК. Нажмите «Обновить», чтобы открыть загрузчик.',
      };
    }
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
