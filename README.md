# RbxLaunch — Desktop-клиент для Windows

Компактный помощник для стабильного запуска Roblox на ноутбуках: диагностика сбоев, 10 полезных функций (`ClientAppSettings.json`), выбор папки и автоматическое сохранение логов ошибок.

## Сборка `.exe` через GitHub Actions

1. Запушьте этот репозиторий на GitHub в ветку `main` (или `master`).
2. Откройте вкладку **Actions** → **Build Windows EXE**.
3. Дождитесь завершения сборки (примерно 2–4 минуты).
4. Скачайте архив **RbxLaunch-Windows-EXE** из блока **Artifacts** — внутри будут два файла:
   - `RbxLaunch-1.0.0-x64-setup.exe` — установщик Windows;
   - `RbxLaunch-1.0.0-x64-portable.exe` — портативная версия без установки.

Чтобы автоматически создать **GitHub Release** с прикреплёнными `.exe`, отправьте тег версии:

```bash
git tag v1.0.0
git push origin v1.0.0
```

## Что работает на Windows в `.exe`

- Поиск установленного `RobloxPlayerBeta.exe` в `%LOCALAPPDATA%\Roblox\Versions`.
- Прямая запись настроек и 10 функций в `ClientSettings\ClientAppSettings.json`.
- Очистка временного кэша `%LOCALAPPDATA%\Temp\Roblox`.
- Завершение зависшего процесса `RobloxPlayerBeta.exe` и сброс DNS (`ipconfig /flushdns`).
- Проверка последней версии через `clientsettings.roblox.com` и переход на официальную загрузку Roblox.
- Нативный выбор папки логов, автоматическая запись `.log` при сбое и кнопка **«Открыть папку»** для Проводника Windows.

В браузере приложение также полностью работает в режиме предпросмотра с локальным сохранением настроек и скачиванием `.log` файлов.

## Локальная сборка на Windows

```bash
npm install --legacy-peer-deps
npm run build
node electron/generate-icon.mjs
npm install --no-save --legacy-peer-deps electron electron-builder
npx electron-builder --win --x64 --publish never
```

Готовые файлы появятся в папке `release/`.
