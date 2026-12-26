# RbxLaunch — Быстрый Desktop-клиент для Windows (Rust + Tauri v2)

Компактный помощник для стабильного запуска Roblox на ноутбуках: весит около **5–10 МБ** вместо 100+ МБ, мгновенно открывается (Rust + системный WebView2), без лишнего фона — окно целиком занято клиентом.

## Сборка `.exe` через GitHub Actions

1. Запушьте репозиторий на GitHub в ветку `main` (или `master`).
2. Откройте вкладку **Actions** → **Build Windows EXE**.
3. Дождитесь завершения сборки (первая сборка Rust занимает ~4–6 минут, следующие быстрее благодаря кэшу).
4. Скачайте архив **RbxLaunch-Rust-Windows-EXE** из блока **Artifacts** — внутри будут:
   - `RbxLaunch-1.0.0-portable.exe` — лёгкая версия без установки;
   - `RbxLaunch_1.0.0_x64-setup.exe` — установщик Windows.

## Что реально исправляется на Windows

- **Ошибка `another RobloxPlayerInstaller is running`** — принудительно завершает зависшие `RobloxPlayerInstaller.exe`, `RobloxPlayerLauncher.exe`, `RobloxPlayerBeta.exe` и `RobloxCrashHandler.exe`.
- **Вылеты сразу после запуска** — удаляет битые/недокачанные папки `version-*` (без `RobloxPlayerBeta.exe`), чистит `%LOCALAPPDATA%\Roblox\Downloads` и `%LOCALAPPDATA%\Temp\Roblox`, сбрасывает графику в безопасный `Direct3D 11 · 60 FPS`.
- **Сторож вылетов** — при запуске отслеживает процесс 4 секунды; если Roblox закрылся с ошибкой, автоматически сохраняет `.log` отчёт в вашу папку логов и показывает уведомление.
- **10 функций клиента** — запись в `ClientSettings\ClientAppSettings.json`.
- **Сброс DNS** (`ipconfig /flushdns`) и проверка актуальной версии через `clientsettings.roblox.com`.

В браузере приложение также полностью работает в режиме предпросмотра.
