//! AttackShark Control Center — native side: window, tray, autostart and command registration.
//! HID lives in `hid.rs`, desktop extras (OSD, launching, files) in `extras.rs`.

mod extras;
mod firmware;
mod hid;

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, State, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_opener::OpenerExt;

struct CloseToTray(AtomicBool);

#[tauri::command]
fn set_tray_tooltip(app: AppHandle, text: String) {
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_tooltip(Some(text));
    }
}

/// Recolour the window and tray icon (PNG bytes drawn by the UI in the accent colour).
#[tauri::command]
fn set_app_icon(app: AppHandle, png: Vec<u8>) -> Result<(), String> {
    let img = tauri::image::Image::from_bytes(&png).map_err(|e| e.to_string())?;
    if let Some(w) = app.get_webview_window("main") {
        w.set_icon(img.clone()).map_err(|e| e.to_string())?;
    }
    if let Some(tray) = app.tray_by_id("main") {
        tray.set_icon(Some(img)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Rebuild the tray menu with translated labels.
#[tauri::command]
fn set_tray_menu(app: AppHandle, open: String, quit: String) -> Result<(), String> {
    let show =
        MenuItem::with_id(&app, "show", open, true, None::<&str>).map_err(|e| e.to_string())?;
    let exit =
        MenuItem::with_id(&app, "quit", quit, true, None::<&str>).map_err(|e| e.to_string())?;
    let menu = Menu::with_items(&app, &[&show, &exit]).map_err(|e| e.to_string())?;
    if let Some(tray) = app.tray_by_id("main") {
        tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn autostart_get(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command]
fn autostart_set(app: AppHandle, enabled: bool) -> Result<bool, String> {
    let al = app.autolaunch();
    let res = if enabled { al.enable() } else { al.disable() };
    res.map_err(|e| e.to_string())?;
    Ok(al.is_enabled().unwrap_or(enabled))
}

#[tauri::command]
fn set_close_to_tray(state: State<'_, CloseToTray>, enabled: bool) {
    state.0.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn open_url(app: AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Разрешены только https-ссылки".into());
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn app_quit(app: AppHandle) {
    app.exit(0);
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main(app)
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .manage(CloseToTray(AtomicBool::new(true)))
        .setup(|app| {
            let handle = app.handle().clone();
            app.manage(hid::spawn_worker(handle.clone()));
            app.manage(firmware::FwStore::default());

            let show = MenuItem::with_id(
                app,
                "show",
                "Открыть AttackShark Control Center",
                true,
                None::<&str>,
            )?;
            let quit = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            let mut tray = TrayIconBuilder::with_id("main")
                .tooltip("AttackShark Control Center")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            extras::start_foreground_watcher(handle.clone());

            let minimized = std::env::args().any(|a| a == "--minimized");
            if !minimized {
                show_main(&handle);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                let to_tray = window
                    .app_handle()
                    .state::<CloseToTray>()
                    .0
                    .load(Ordering::Relaxed);
                if to_tray {
                    api.prevent_close();
                    let _ = window.hide();
                } else {
                    window.app_handle().exit(0);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            hid::hid_scan,
            hid::hid_open,
            hid::hid_close,
            hid::hid_send_feature,
            hid::hid_get_feature,
            hid::kb_scan,
            hid::kb_open,
            hid::kb_close,
            hid::kb_send,
            hid::kb_get,
            hid::kb_boot_scan,
            hid::kb_fw_flash,
            firmware::kb_fw_check,
            firmware::kb_fw_download,
            firmware::kb_fw_pick_file,
            set_tray_tooltip,
            set_tray_menu,
            set_app_icon,
            autostart_get,
            autostart_set,
            set_close_to_tray,
            open_url,
            app_quit,
            extras::osd_show,
            extras::osd_hide,
            extras::launch,
            extras::pick_program,
            extras::export_file,
            extras::import_file,
            extras::notify,
            extras::update_install
        ])
        .run(tauri::generate_context!())
        .expect("error while running AttackShark Control Center");
}
