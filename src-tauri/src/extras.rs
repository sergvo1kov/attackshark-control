//! Desktop extras: on-screen display, launching programs from mouse buttons, profile files,
//! notifications and the foreground-application watcher used for automatic profiles.

use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager, PhysicalPosition};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

/* ------------------------------ OSD ------------------------------ */

#[tauri::command]
pub fn osd_show(app: AppHandle, payload: serde_json::Value) -> Result<(), String> {
    let w = app.get_webview_window("osd").ok_or("OSD window missing")?;
    if let Ok(Some(mon)) = w.primary_monitor() {
        let scale = mon.scale_factor();
        let (mw, mh) = (mon.size().width as f64, mon.size().height as f64);
        let (mx, my) = (mon.position().x as f64, mon.position().y as f64);
        let (ww, wh) = (340.0 * scale, 110.0 * scale);
        let x = mx + (mw - ww) / 2.0;
        let y = my + mh - wh - 110.0 * scale;
        let _ = w.set_position(PhysicalPosition::new(x as i32, y as i32));
    }
    let _ = w.set_ignore_cursor_events(true);
    show_no_activate(&w);
    w.emit_to("osd", "osd", payload).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn osd_hide(app: AppHandle) {
    if let Some(w) = app.get_webview_window("osd") {
        let _ = w.hide();
    }
}

/// Show a window without stealing focus from the game.
#[cfg(windows)]
fn show_no_activate(w: &tauri::WebviewWindow) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWL_EXSTYLE, HWND_TOPMOST,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_SHOWNOACTIVATE,
        WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };
    match w.hwnd() {
        Ok(h) => unsafe {
            let hwnd = h.0 as _;
            let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            SetWindowLongPtrW(
                hwnd,
                GWL_EXSTYLE,
                ex | (WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW) as isize,
            );
            ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        },
        Err(_) => {
            let _ = w.show();
        }
    }
}

#[cfg(not(windows))]
fn show_no_activate(w: &tauri::WebviewWindow) {
    let _ = w.show();
}

/* ------------------------- programs & files ------------------------- */

#[tauri::command]
pub fn launch(app: AppHandle, target: String) -> Result<(), String> {
    let t = target.trim().to_string();
    if t.is_empty() {
        return Err("Пустой путь".into());
    }
    if t.starts_with("http://") || t.starts_with("https://") {
        app.opener()
            .open_url(t, None::<&str>)
            .map_err(|e| e.to_string())
    } else {
        app.opener()
            .open_path(t, None::<&str>)
            .map_err(|e| e.to_string())
    }
}

#[tauri::command]
pub async fn pick_program(app: AppHandle) -> Option<String> {
    app.dialog()
        .file()
        .set_title("Выберите программу или файл")
        .add_filter("Программы и ярлыки", &["exe", "lnk", "bat", "cmd", "url"])
        .add_filter("Все файлы", &["*"])
        .blocking_pick_file()
        .and_then(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn export_file(app: AppHandle, name: String, content: String) -> Result<bool, String> {
    let path = app
        .dialog()
        .file()
        .set_title("Сохранить профиль")
        .set_file_name(&name)
        .add_filter("Профиль AttackShark Control Center", &["json"])
        .blocking_save_file()
        .and_then(|p| p.into_path().ok());
    match path {
        Some(p) => std::fs::write(p, content)
            .map(|_| true)
            .map_err(|e| e.to_string()),
        None => Ok(false),
    }
}

#[tauri::command]
pub async fn import_file(app: AppHandle) -> Result<Option<String>, String> {
    let path = app
        .dialog()
        .file()
        .set_title("Загрузить профиль")
        .add_filter("Профиль AttackShark Control Center", &["json"])
        .blocking_pick_file()
        .and_then(|p| p.into_path().ok());
    match path {
        Some(p) => std::fs::read_to_string(p)
            .map(Some)
            .map_err(|e| e.to_string()),
        None => Ok(None),
    }
}

#[tauri::command]
pub fn notify(app: AppHandle, title: String, body: String) {
    let _ = app.notification().builder().title(title).body(body).show();
}

/* ------------------------ foreground watcher ------------------------ */

#[cfg(windows)]
fn foreground_exe() -> Option<String> {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetWindowThreadProcessId,
    };
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return None;
        }
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 {
            return None;
        }
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return None;
        }
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(process, 0, buf.as_mut_ptr(), &mut len);
        CloseHandle(process);
        if ok == 0 {
            return None;
        }
        let path = String::from_utf16_lossy(&buf[..len as usize]);
        Some(path.rsplit('\\').next().unwrap_or(&path).to_string())
    }
}

#[cfg(not(windows))]
fn foreground_exe() -> Option<String> {
    None
}

/// Emits `foreground-app` with the executable name whenever the focused application changes.
pub fn start_foreground_watcher(app: AppHandle) {
    thread::Builder::new()
        .name("foreground-watcher".into())
        .spawn(move || {
            let mut last = String::new();
            loop {
                if let Some(exe) = foreground_exe() {
                    if exe != last {
                        last = exe.clone();
                        let _ = app.emit("foreground-app", exe);
                    }
                }
                thread::sleep(Duration::from_millis(800));
            }
        })
        .ok();
}

/* ------------------------------ self-update ------------------------------ */

/// Download the new installer from this project's GitHub releases and run it in update mode
/// (passive, in place over the installed version, relaunching the app), then quit.
#[tauri::command]
pub async fn update_install(app: AppHandle, url: String) -> Result<(), String> {
    const ALLOWED: &str = "https://github.com/sergvo1kov/attackshark-control/releases/download/";
    if !url.starts_with(ALLOWED) || !url.to_ascii_lowercase().ends_with(".exe") {
        return Err("Недопустимый адрес обновления".into());
    }
    let bytes = reqwest::Client::builder()
        .user_agent("AttackShark-Control")
        .timeout(std::time::Duration::from_secs(300))
        .build()
        .map_err(|e| e.to_string())?
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Не удалось скачать обновление: {e}"))?
        .error_for_status()
        .map_err(|e| format!("Не удалось скачать обновление: {e}"))?
        .bytes()
        .await
        .map_err(|e| e.to_string())?;
    if bytes.len() < 200_000 || &bytes[..2] != b"MZ" {
        return Err("Скачанный файл не похож на установщик".into());
    }
    let path = std::env::temp_dir().join("AttackShark-Control-update.exe");
    std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;
    std::process::Command::new(&path)
        .args(["/P", "/UPDATE", "/R"])
        .spawn()
        .map_err(|e| format!("Не удалось запустить установщик: {e}"))?;
    app.exit(0);
    Ok(())
}
