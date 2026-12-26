use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::DialogExt;

const ROBLOX_PROCESSES: &[&str] = &[
    "RobloxPlayerInstaller.exe",
    "RobloxPlayerLauncher.exe",
    "RobloxPlayerBeta.exe",
    "RobloxCrashHandler.exe",
];

const ROBLOX_VERSION_URL: &str =
    "https://clientsettings.roblox.com/v2/client-version/WindowsPlayer";
const ROBLOX_DOWNLOAD_URL: &str = "https://www.roblox.com/download";

#[derive(Debug, Serialize, Deserialize, Default)]
struct AppConfig {
    logs_dir: Option<String>,
}

#[derive(Debug, Clone)]
struct RobloxInstall {
    installed: bool,
    version: Option<String>,
    dir: Option<PathBuf>,
    exe_path: Option<PathBuf>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LaunchPayload {
    kill_hung_before_launch: Option<bool>,
    clear_cache_on_launch: Option<bool>,
    fflags_json: Option<String>,
}

fn silent_command(program: &str) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd
}

fn get_local_app_data() -> PathBuf {
    if let Ok(val) = std::env::var("LOCALAPPDATA") {
        if !val.trim().is_empty() {
            return PathBuf::from(val);
        }
    }
    if let Ok(profile) = std::env::var("USERPROFILE") {
        return PathBuf::from(profile).join("AppData").join("Local");
    }
    PathBuf::from(".")
}

fn config_file_path(app: &AppHandle) -> PathBuf {
    let base = app
        .path()
        .app_config_dir()
        .unwrap_or_else(|_| get_local_app_data().join("RbxLaunch"));
    base.join("config.json")
}

fn default_logs_dir(app: &AppHandle) -> PathBuf {
    let docs = app
        .path()
        .document_dir()
        .unwrap_or_else(|_| get_local_app_data().join("RbxLaunch"));
    docs.join("RbxLaunch").join("Logs")
}

fn read_config(app: &AppHandle) -> AppConfig {
    let path = config_file_path(app);
    match fs::read_to_string(&path) {
        Ok(text) => serde_json::from_str::<AppConfig>(&text).unwrap_or_default(),
        Err(_) => AppConfig::default(),
    }
}

fn write_config(app: &AppHandle, cfg: &AppConfig) {
    let path = config_file_path(app);
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json_text) = serde_json::to_string_pretty(cfg) {
        let _ = fs::write(path, json_text);
    }
}

fn get_safe_logs_dir(app: &AppHandle) -> PathBuf {
    let cfg = read_config(app);
    let dir = match cfg.logs_dir {
        Some(raw) if !raw.trim().is_empty() => PathBuf::from(raw),
        _ => default_logs_dir(app),
    };
    let _ = fs::create_dir_all(&dir);
    dir
}

fn resolve_confined_log_path(base_dir: &Path, raw_name: &str) -> Option<(String, PathBuf)> {
    let file_name_os = Path::new(raw_name).file_name()?;
    let raw_file = file_name_os.to_str()?;
    let clean_name: String = raw_file
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect();
    if !clean_name.to_ascii_lowercase().ends_with(".log") || clean_name.len() <= 4 {
        return None;
    }
    let candidate = base_dir.join(&clean_name);
    if candidate.parent() != Some(base_dir) {
        return None;
    }
    Some((clean_name, candidate))
}

fn find_roblox_installation() -> RobloxInstall {
    let versions_root = get_local_app_data().join("Roblox").join("Versions");
    let entries = match fs::read_dir(&versions_root) {
        Ok(rd) => rd,
        Err(_) => {
            return RobloxInstall {
                installed: false,
                version: None,
                dir: None,
                exe_path: None,
            }
        }
    };

    let mut found: Vec<(SystemTime, String, PathBuf, PathBuf)> = Vec::new();
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.starts_with("version-") {
            continue;
        }
        let dir = entry.path();
        if !dir.is_dir() {
            continue;
        }
        let exe_path = dir.join("RobloxPlayerBeta.exe");
        if exe_path.is_file() {
            let mtime = fs::metadata(&exe_path)
                .and_then(|m| m.modified())
                .unwrap_or(UNIX_EPOCH);
            found.push((mtime, name, dir, exe_path));
        }
    }

    found.sort_by(|a, b| b.0.cmp(&a.0));
    match found.into_iter().next() {
        Some((_, version, dir, exe_path)) => RobloxInstall {
            installed: true,
            version: Some(version),
            dir: Some(dir),
            exe_path: Some(exe_path),
        },
        None => RobloxInstall {
            installed: false,
            version: None,
            dir: None,
            exe_path: None,
        },
    }
}

fn folder_size_bytes(target: &Path) -> u64 {
    if !target.exists() {
        return 0;
    }
    let mut total = 0u64;
    let mut stack = vec![target.to_path_buf()];
    while let Some(dir) = stack.pop() {
        if let Ok(entries) = fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if let Ok(meta) = entry.metadata() {
                    if meta.is_dir() {
                        stack.push(path);
                    } else if meta.is_file() {
                        total = total.saturating_add(meta.len());
                    }
                }
            }
        }
    }
    total
}

fn clear_dir_contents(target: &Path) -> (u64, u32) {
    if !target.exists() {
        return (0, 0);
    }
    let before = folder_size_bytes(target);
    let mut removed = 0u32;
    if let Ok(entries) = fs::read_dir(target) {
        for entry in entries.flatten() {
            let path = entry.path();
            let res = if path.is_dir() {
                fs::remove_dir_all(&path)
            } else {
                fs::remove_file(&path)
            };
            if res.is_ok() {
                removed = removed.saturating_add(1);
            }
        }
    }
    let after = folder_size_bytes(target);
    let freed = before.saturating_sub(after);
    (freed, removed)
}

fn round_mb(bytes: u64) -> f64 {
    ((bytes as f64) / (1024.0 * 1024.0) * 10.0).round() / 10.0
}

fn kill_all_roblox_processes() -> (bool, Vec<String>) {
    #[cfg(not(windows))]
    {
        return (false, Vec::new());
    }
    #[cfg(windows)]
    {
        let mut killed_list = Vec::new();
        for proc_name in ROBLOX_PROCESSES {
            let status = silent_command("taskkill")
                .args(["/F", "/T", "/IM", proc_name])
                .output();
            if let Ok(out) = status {
                if out.status.success() {
                    killed_list.push((*proc_name).to_string());
                }
            }
        }
        let any_killed = !killed_list.is_empty();
        (any_killed, killed_list)
    }
}

fn clean_temp_cache_impl() -> (f64, String) {
    let temp_dir = get_local_app_data().join("Temp").join("Roblox");
    if !temp_dir.exists() {
        return (0.0, "Временный кэш Roblox уже пуст".to_string());
    }
    let (freed, removed) = clear_dir_contents(&temp_dir);
    let mb = round_mb(freed);
    let note = if mb > 0.0 || removed > 0 {
        format!("Удалено {mb} МБ ({removed} поз.)")
    } else {
        "Временный кэш уже чист".to_string()
    };
    (mb, note)
}

fn clean_broken_versions_impl() -> (u32, f64, String) {
    let roblox_root = get_local_app_data().join("Roblox");
    let versions_root = roblox_root.join("Versions");
    let downloads_dir = roblox_root.join("Downloads");

    let mut removed_versions = 0u32;
    let mut freed_bytes = 0u64;

    if let Ok(entries) = fs::read_dir(&versions_root) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if !name.starts_with("version-") {
                continue;
            }
            let dir = entry.path();
            if !dir.is_dir() {
                continue;
            }
            let has_player = dir.join("RobloxPlayerBeta.exe").is_file();
            let has_studio = dir.join("RobloxStudioBeta.exe").is_file();
            if !has_player && !has_studio {
                let sz = folder_size_bytes(&dir);
                if fs::remove_dir_all(&dir).is_ok() {
                    removed_versions = removed_versions.saturating_add(1);
                    freed_bytes = freed_bytes.saturating_add(sz);
                }
            }
        }
    }

    let (dl_freed, dl_removed) = clear_dir_contents(&downloads_dir);
    freed_bytes = freed_bytes.saturating_add(dl_freed);
    let mb = round_mb(freed_bytes);

    let note = if removed_versions > 0 || dl_removed > 0 {
        format!(
            "Удалено битых версий: {removed_versions}, очищено загрузок: {dl_removed} ({mb} МБ)"
        )
    } else {
        "Битых версий и зависших загрузок не найдено".to_string()
    };
    (removed_versions, mb, note)
}

fn write_fflags_impl(json_string: &str) -> Result<String, String> {
    let roblox = find_roblox_installation();
    let dir = roblox
        .dir
        .ok_or_else(|| "Roblox не найден в %LOCALAPPDATA%\\Roblox\\Versions".to_string())?;
    if json_string.len() > 64_000 {
        return Err("Файл настроек превышает допустимый размер".to_string());
    }
    let parsed: Value =
        serde_json::from_str(json_string).map_err(|_| "Некорректный JSON настроек".to_string())?;
    if !parsed.is_object() {
        return Err("Ожидался JSON-объект настроек".to_string());
    }
    let settings_dir = dir.join("ClientSettings");
    fs::create_dir_all(&settings_dir).map_err(|e| e.to_string())?;
    let target = settings_dir.join("ClientAppSettings.json");
    let pretty = serde_json::to_string_pretty(&parsed).map_err(|e| e.to_string())?;
    fs::write(&target, pretty).map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().to_string())
}

fn reset_safe_graphics_impl() -> bool {
    let safe_json = json!({
        "DFIntTaskSchedulerTargetFps": 60,
        "FFlagDebugGraphicsPreferD3D11": true,
        "FFlagDebugGraphicsPreferVulkan": false,
        "FFlagDebugGraphicsPreferOpenGL": false,
        "FIntDebugForceMSAASamples": 0,
        "FFlagDisablePostFx": true
    })
    .to_string();
    write_fflags_impl(&safe_json).is_ok()
}

fn flush_dns_impl() -> (bool, String) {
    #[cfg(not(windows))]
    {
        return (true, "Команда DNS доступна только на Windows".to_string());
    }
    #[cfg(windows)]
    {
        match silent_command("ipconfig").arg("/flushdns").output() {
            Ok(out) if out.status.success() => (true, "Кэш DNS успешно сброшен".to_string()),
            _ => (
                false,
                "Не удалось сбросить DNS (возможно, нужны права администратора)".to_string(),
            ),
        }
    }
}

fn open_url_safe(url: &str) -> bool {
    if url != ROBLOX_DOWNLOAD_URL && url != "roblox-player://" {
        return false;
    }
    #[cfg(windows)]
    {
        silent_command("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .spawn()
            .is_ok()
    }
    #[cfg(not(windows))]
    {
        false
    }
}

fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

#[tauri::command]
fn rbx_get_info(app: AppHandle) -> Value {
    let logs_dir = get_safe_logs_dir(&app);
    let roblox = find_roblox_installation();
    json!({
        "isDesktop": true,
        "backend": "rust-tauri",
        "platform": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "appVersion": "1.0.0",
        "logsDir": logs_dir.to_string_lossy(),
        "robloxInstalled": roblox.installed,
        "robloxVersion": roblox.version,
        "robloxExePath": roblox.exe_path.map(|p| p.to_string_lossy().to_string()),
    })
}

#[tauri::command]
async fn rbx_pick_log_folder(app: AppHandle) -> Value {
    let current = get_safe_logs_dir(&app);
    let app_clone = app.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        app_clone
            .dialog()
            .file()
            .set_title("Выберите папку для сохранения логов ошибок")
            .set_directory(&current)
            .blocking_pick_folder()
    })
    .await;

    match result {
        Ok(Some(file_path)) => match file_path.into_path() {
            Ok(dir) => {
                let _ = fs::create_dir_all(&dir);
                let dir_str = dir.to_string_lossy().to_string();
                let mut cfg = read_config(&app);
                cfg.logs_dir = Some(dir_str.clone());
                write_config(&app, &cfg);
                json!({ "ok": true, "dir": dir_str, "name": dir_str })
            }
            Err(_) => json!({ "ok": false, "reason": "invalid-path" }),
        },
        Ok(None) => json!({ "ok": false, "reason": "cancelled" }),
        Err(_) => json!({ "ok": false, "reason": "dialog-error" }),
    }
}

#[tauri::command]
fn rbx_open_log_folder(app: AppHandle) -> Value {
    let dir = get_safe_logs_dir(&app);
    let dir_str = dir.to_string_lossy().to_string();
    #[cfg(windows)]
    {
        let ok = Command::new("explorer.exe").arg(&dir).spawn().is_ok();
        return json!({ "ok": ok, "error": if ok { Value::Null } else { json!("open-failed") }, "dir": dir_str });
    }
    #[cfg(not(windows))]
    {
        json!({ "ok": false, "error": "windows-only", "dir": dir_str })
    }
}

#[tauri::command]
fn rbx_save_error_log(app: AppHandle, file_name: String, content: String) -> Value {
    let logs_dir = get_safe_logs_dir(&app);
    let Some((clean_name, full_path)) = resolve_confined_log_path(&logs_dir, &file_name) else {
        return json!({ "ok": false, "reason": "invalid-input" });
    };
    match fs::write(&full_path, content.as_bytes()) {
        Ok(_) => json!({
            "ok": true,
            "fileName": clean_name,
            "fullPath": full_path.to_string_lossy(),
            "dir": logs_dir.to_string_lossy()
        }),
        Err(e) => json!({ "ok": false, "reason": e.to_string() }),
    }
}

#[tauri::command]
fn rbx_list_logs(app: AppHandle) -> Value {
    let logs_dir = get_safe_logs_dir(&app);
    let mut items: Vec<(u128, Value)> = Vec::new();
    if let Ok(entries) = fs::read_dir(&logs_dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            let Some((clean_name, full_path)) = resolve_confined_log_path(&logs_dir, &name) else {
                continue;
            };
            let Ok(meta) = fs::metadata(&full_path) else {
                continue;
            };
            if !meta.is_file() {
                continue;
            }
            let mtime_ms = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis())
                .unwrap_or(0);
            let content = fs::read_to_string(&full_path).unwrap_or_default();
            items.push((
                mtime_ms,
                json!({
                    "fileName": clean_name,
                    "fullPath": full_path.to_string_lossy(),
                    "mtimeMs": mtime_ms as f64,
                    "content": content
                }),
            ));
        }
    }
    items.sort_by(|a, b| b.0.cmp(&a.0));
    let out: Vec<Value> = items.into_iter().take(60).map(|(_, v)| v).collect();
    Value::Array(out)
}

#[tauri::command]
fn rbx_delete_log(app: AppHandle, file_name: String) -> Value {
    let logs_dir = get_safe_logs_dir(&app);
    let Some((_, full_path)) = resolve_confined_log_path(&logs_dir, &file_name) else {
        return json!({ "ok": false });
    };
    let ok = if full_path.exists() {
        fs::remove_file(&full_path).is_ok()
    } else {
        true
    };
    json!({ "ok": ok })
}

#[tauri::command]
fn rbx_clean_cache() -> Value {
    let (mb, note) = clean_temp_cache_impl();
    json!({ "clearedMb": mb, "note": note })
}

#[tauri::command]
fn rbx_clean_broken_versions() -> Value {
    let (removed, mb, note) = clean_broken_versions_impl();
    json!({
        "ok": true,
        "removedVersions": removed,
        "clearedMb": mb,
        "note": note
    })
}

#[tauri::command]
fn rbx_kill_roblox() -> Value {
    #[cfg(not(windows))]
    {
        return json!({ "ok": true, "killed": false, "note": "Доступно только на Windows" });
    }
    #[cfg(windows)]
    {
        let (killed, names) = kill_all_roblox_processes();
        let note = if killed {
            format!("Завершены процессы: {}", names.join(", "))
        } else {
            "Зависших процессов Roblox и установщика не найдено".to_string()
        };
        json!({ "ok": true, "killed": killed, "processes": names, "note": note })
    }
}

#[tauri::command]
fn rbx_repair_crash_and_installer() -> Value {
    let (killed, killed_names) = kill_all_roblox_processes();
    let (removed_versions, broken_mb, _) = clean_broken_versions_impl();
    let (temp_mb, _) = clean_temp_cache_impl();
    let reset_ok = reset_safe_graphics_impl();
    let (dns_ok, _) = flush_dns_impl();
    let total_mb = ((broken_mb + temp_mb) * 10.0).round() / 10.0;

    let mut parts: Vec<String> = Vec::new();
    if killed {
        parts.push(format!("сняты процессы ({})", killed_names.join(", ")));
    } else {
        parts.push("зависших процессов не было".to_string());
    }
    if removed_versions > 0 {
        parts.push(format!("удалено битых папок: {removed_versions}"));
    }
    if total_mb > 0.0 {
        parts.push(format!("очищено {total_mb} МБ кэша и загрузок"));
    }
    if reset_ok {
        parts.push("сброшена графика (D3D11 · 60 FPS)".to_string());
    }
    if dns_ok {
        parts.push("сброшен DNS".to_string());
    }

    json!({
        "ok": true,
        "killedCount": killed_names.len(),
        "removedBrokenVersions": removed_versions,
        "clearedMb": total_mb,
        "resetGraphics": reset_ok,
        "dnsFlushed": dns_ok,
        "note": format!("Готово: {}", parts.join(" · "))
    })
}

#[tauri::command]
fn rbx_flush_dns() -> Value {
    let (ok, note) = flush_dns_impl();
    json!({ "ok": ok, "note": note })
}

#[tauri::command]
fn rbx_apply_fflags(json_string: String) -> Value {
    match write_fflags_impl(&json_string) {
        Ok(path) => json!({ "ok": true, "path": path }),
        Err(reason) => json!({ "ok": false, "reason": reason }),
    }
}

#[tauri::command]
fn rbx_check_writable(app: AppHandle) -> Value {
    let logs_dir = get_safe_logs_dir(&app);
    let probe = logs_dir.join(".rbxlaunch-write-test");
    match fs::write(&probe, b"ok") {
        Ok(_) => {
            let _ = fs::remove_file(&probe);
            json!({ "ok": true, "note": format!("Запись в «{}» проверена", logs_dir.to_string_lossy()) })
        }
        Err(_) => {
            json!({ "ok": false, "note": format!("Нет прав записи в «{}»", logs_dir.to_string_lossy()) })
        }
    }
}

#[tauri::command]
async fn rbx_check_update() -> Value {
    let local = find_roblox_installation();
    let local_version = local.version.clone();
    let fetched = tauri::async_runtime::spawn_blocking(move || {
        let agent = ureq::AgentBuilder::new()
            .timeout(Duration::from_secs(8))
            .build();
        agent
            .get(ROBLOX_VERSION_URL)
            .set("User-Agent", "RbxLaunch-Desktop/1.0")
            .call()
            .map_err(|e| e.to_string())
            .and_then(|resp| resp.into_json::<Value>().map_err(|e| e.to_string()))
    })
    .await;

    match fetched {
        Ok(Ok(data)) => {
            let latest_version = data
                .get("clientVersionUpload")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let version_label = data
                .get("version")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .or_else(|| latest_version.clone());
            let up_to_date = match (&local_version, &latest_version) {
                (Some(l), Some(r)) => l == r,
                _ => false,
            };
            json!({
                "ok": true,
                "localVersion": local_version,
                "latestVersion": latest_version,
                "versionLabel": version_label,
                "upToDate": up_to_date
            })
        }
        Ok(Err(e)) => json!({ "ok": false, "localVersion": local_version, "error": e }),
        Err(e) => json!({ "ok": false, "localVersion": local_version, "error": e.to_string() }),
    }
}

#[tauri::command]
fn rbx_open_roblox_download() -> Value {
    let ok = open_url_safe(ROBLOX_DOWNLOAD_URL);
    json!({ "ok": ok })
}

#[tauri::command]
fn rbx_launch_roblox(app: AppHandle, payload: LaunchPayload) -> Value {
    if payload.kill_hung_before_launch.unwrap_or(false) {
        kill_all_roblox_processes();
    }
    if payload.clear_cache_on_launch.unwrap_or(false) {
        let _ = clean_temp_cache_impl();
    }
    if let Some(fflags) = payload.fflags_json.as_deref() {
        let _ = write_fflags_impl(fflags);
    }

    let roblox = find_roblox_installation();
    if roblox.installed {
        if let Some(exe_path) = roblox.exe_path {
            match Command::new(&exe_path).spawn() {
                Ok(mut child) => {
                    let app_watch = app.clone();
                    let logs_dir = get_safe_logs_dir(&app);
                    let ver = roblox.version.clone().unwrap_or_else(|| "unknown".to_string());
                    std::thread::spawn(move || {
                        let started = std::time::Instant::now();
                        while started.elapsed() < Duration::from_secs(4) {
                            std::thread::sleep(Duration::from_millis(250));
                            match child.try_wait() {
                                Ok(Some(exit_status)) => {
                                    let code = exit_status
                                        .code()
                                        .map(|c| c.to_string())
                                        .unwrap_or_else(|| "terminated".to_string());
                                    if !exit_status.success() {
                                        let ts = now_unix_secs();
                                        let file_name =
                                            format!("roblox-crash-{ts}_EXIT.log");
                                        let content = format!(
                                            "=== RbxLaunch Crash Watchdog ===\n\
                                             Код ошибки: CRASH-EXIT-{code}\n\
                                             Причина: Roblox закрылся сразу после запуска\n\
                                             Сборка: {ver}\n\
                                             Папка: {}\n\n\
                                             [Что сделать]\n\
                                             1. Откройте «Диагностика» и нажмите «Починить вылет и установщик».\n\
                                             2. Убедитесь, что нет зависшего RobloxPlayerInstaller.exe.\n\
                                             3. Попробуйте режим Direct3D 11 с лимитом 60 FPS.",
                                            logs_dir.to_string_lossy()
                                        );
                                        if let Some((clean_name, full_path)) =
                                            resolve_confined_log_path(&logs_dir, &file_name)
                                        {
                                            let _ = fs::write(&full_path, content.as_bytes());
                                            let _ = app_watch.emit(
                                                "rbx-crash-detected",
                                                json!({
                                                    "fileName": clean_name,
                                                    "fullPath": full_path.to_string_lossy(),
                                                    "code": format!("CRASH-EXIT-{code}"),
                                                    "message": "Roblox вылетел сразу после запуска — лог сохранён",
                                                    "content": content
                                                }),
                                            );
                                        }
                                    }
                                    break;
                                }
                                Ok(None) => continue,
                                Err(_) => break,
                            }
                        }
                    });
                    return json!({
                        "ok": true,
                        "mode": "exe",
                        "version": roblox.version
                    });
                }
                Err(e) => {
                    return json!({
                        "ok": false,
                        "code": "LAUNCH-SPAWN",
                        "error": format!("Не удалось запустить RobloxPlayerBeta.exe: {e}")
                    });
                }
            }
        }
    }

    if open_url_safe("roblox-player://") {
        json!({ "ok": true, "mode": "uri", "version": Value::Null })
    } else {
        json!({
            "ok": false,
            "code": "ROBLOX-NOT-FOUND",
            "error": "Roblox не найден на этом ПК. Нажмите «Починить вылет и установщик» или «Обновить»."
        })
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            rbx_get_info,
            rbx_pick_log_folder,
            rbx_open_log_folder,
            rbx_save_error_log,
            rbx_list_logs,
            rbx_delete_log,
            rbx_clean_cache,
            rbx_clean_broken_versions,
            rbx_kill_roblox,
            rbx_repair_crash_and_installer,
            rbx_flush_dns,
            rbx_apply_fflags,
            rbx_check_writable,
            rbx_check_update,
            rbx_open_roblox_download,
            rbx_launch_roblox,
        ])
        .run(tauri::generate_context!())
        .expect("error while running RbxLaunch");
}
