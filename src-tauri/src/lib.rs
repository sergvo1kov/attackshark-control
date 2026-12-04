//! AttackShark Control — native side.
//!
//! All HID access lives on one dedicated worker thread that owns the hidapi context and the
//! opened collections. Tauri commands talk to it through a channel, so nothing HID-related
//! ever has to cross threads, and the event collection is polled in the same loop.

mod extras;

use std::ffi::CString;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use hidapi::{HidApi, HidDevice};
use serde::Serialize;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::oneshot;

const VID: u16 = 0x1D57;
const PID_WIRED: u16 = 0xFA55;
const PID_WIRELESS: u16 = 0xFA60;

/// Usage pages of the X11's vendor collections on interface 2.
const USAGE_PAGE_COMMAND: u16 = 0x0B;
const USAGE_PAGE_EVENTS: u16 = 0x0A;

/// Only these feature reports may be written. Report 0x10 reboots the mouse into the Beken
/// bootloader, so anything unknown is refused here as a second line of defence.
const WRITABLE_REPORTS: [u8; 10] = [0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0x0C, 0xA0];

#[derive(Clone, Serialize)]
struct DevInfo {
    pid: u16,
    product: String,
    mode: &'static str,
}

enum Req {
    Scan(oneshot::Sender<Option<DevInfo>>),
    Open(oneshot::Sender<Result<DevInfo, String>>),
    Close(oneshot::Sender<()>),
    SendFeature(Vec<u8>, oneshot::Sender<Result<usize, String>>),
    GetFeature(u8, usize, oneshot::Sender<Result<Vec<u8>, String>>),
}

struct HidWorker {
    tx: Mutex<mpsc::Sender<Req>>,
}

struct CloseToTray(AtomicBool);

struct Found {
    cmd: CString,
    ev: CString,
    info: DevInfo,
}

fn find_device(api: &mut HidApi) -> Option<Found> {
    let _ = api.refresh_devices();
    // Prefer the cable: when the mouse is plugged in, the receiver may still be present.
    for pid in [PID_WIRED, PID_WIRELESS] {
        let devs: Vec<_> = api
            .device_list()
            .filter(|d| d.vendor_id() == VID && d.product_id() == pid)
            .collect();
        let cmd = devs
            .iter()
            .find(|d| d.usage_page() == USAGE_PAGE_COMMAND)
            .or_else(|| devs.iter().find(|d| d.interface_number() == 2));
        let ev = devs
            .iter()
            .find(|d| d.usage_page() == USAGE_PAGE_EVENTS)
            .or(cmd);
        if let (Some(c), Some(e)) = (cmd, ev) {
            let product = c
                .product_string()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "Attack Shark X11".to_string());
            return Some(Found {
                cmd: c.path().to_owned(),
                ev: e.path().to_owned(),
                info: DevInfo {
                    pid,
                    product,
                    mode: if pid == PID_WIRED {
                        "wired"
                    } else {
                        "wireless"
                    },
                },
            });
        }
    }
    None
}

fn spawn_worker(app: AppHandle) -> mpsc::Sender<Req> {
    let (tx, rx) = mpsc::channel::<Req>();
    thread::Builder::new()
        .name("hid-worker".into())
        .spawn(move || {
            let mut api = HidApi::new().ok();
            let mut cmd: Option<HidDevice> = None;
            let mut ev: Option<HidDevice> = None;
            let mut same = false; // command and events are the same handle (non-Windows)

            loop {
                let wait = if ev.is_some() || (same && cmd.is_some()) {
                    Duration::from_millis(3)
                } else {
                    Duration::from_millis(200)
                };
                let first = match rx.recv_timeout(wait) {
                    Ok(r) => Some(r),
                    Err(RecvTimeoutError::Timeout) => None,
                    Err(RecvTimeoutError::Disconnected) => break,
                };
                let mut reqs: Vec<Req> = first.into_iter().collect();
                while let Ok(r) = rx.try_recv() {
                    reqs.push(r);
                }

                for req in reqs {
                    match req {
                        Req::Scan(reply) => {
                            if api.is_none() {
                                api = HidApi::new().ok();
                            }
                            let found = api.as_mut().and_then(find_device).map(|f| f.info);
                            let _ = reply.send(found);
                        }
                        Req::Open(reply) => {
                            cmd = None;
                            ev = None;
                            if api.is_none() {
                                api = HidApi::new().ok();
                            }
                            let res = (|| -> Result<DevInfo, String> {
                                let api = api.as_mut().ok_or("Не удалось инициализировать HID")?;
                                let f = find_device(api).ok_or("Мышь не найдена")?;
                                let c = api
                                    .open_path(&f.cmd)
                                    .map_err(|e| format!("Не удалось открыть мышь: {e}"))?;
                                if f.cmd == f.ev {
                                    same = true;
                                    let _ = c.set_blocking_mode(false);
                                } else {
                                    same = false;
                                    let e = api.open_path(&f.ev).map_err(|e| {
                                        format!("Не удалось открыть канал событий: {e}")
                                    })?;
                                    let _ = e.set_blocking_mode(false);
                                    ev = Some(e);
                                }
                                cmd = Some(c);
                                Ok(f.info)
                            })();
                            if res.is_err() {
                                cmd = None;
                                ev = None;
                            }
                            let _ = reply.send(res);
                        }
                        Req::Close(reply) => {
                            cmd = None;
                            ev = None;
                            same = false;
                            let _ = reply.send(());
                        }
                        Req::SendFeature(data, reply) => {
                            let res = match (&cmd, data.first()) {
                                (None, _) => Err("Мышь не подключена".to_string()),
                                (_, None) => Err("Пустой пакет".to_string()),
                                (Some(_), Some(id)) if !WRITABLE_REPORTS.contains(id) => {
                                    Err(format!("Отчёт 0x{id:02X} заблокирован"))
                                }
                                (Some(d), Some(_)) => d
                                    .send_feature_report(&data)
                                    .map(|_| data.len())
                                    .map_err(|e| e.to_string()),
                            };
                            let _ = reply.send(res);
                        }
                        Req::GetFeature(id, len, reply) => {
                            let res = match &cmd {
                                None => Err("Мышь не подключена".to_string()),
                                Some(d) => {
                                    let mut buf = vec![0u8; len.max(256)];
                                    buf[0] = id;
                                    match d.get_feature_report(&mut buf) {
                                        Ok(_) => {
                                            buf.truncate(len);
                                            Ok(buf)
                                        }
                                        Err(e) => Err(e.to_string()),
                                    }
                                }
                            };
                            let _ = reply.send(res);
                        }
                    }
                }

                // Poll the events collection (battery, acknowledgments, profile changes).
                let reader = if same { cmd.as_ref() } else { ev.as_ref() };
                if let Some(r) = reader {
                    let mut buf = [0u8; 64];
                    let mut lost = false;
                    for _ in 0..8 {
                        match r.read_timeout(&mut buf, 1) {
                            Ok(0) => break,
                            Ok(n) => {
                                let _ = app.emit("hid-data", buf[..n].to_vec());
                            }
                            Err(_) => {
                                lost = true;
                                break;
                            }
                        }
                    }
                    if lost {
                        cmd = None;
                        ev = None;
                        same = false;
                        let _ = app.emit("hid-disconnected", ());
                    }
                }
            }
        })
        .expect("failed to start the HID worker");
    tx
}

async fn ask<T>(
    state: &State<'_, HidWorker>,
    make: impl FnOnce(oneshot::Sender<T>) -> Req,
) -> Result<T, String> {
    let (tx, rx) = oneshot::channel();
    state
        .tx
        .lock()
        .map_err(|_| "HID недоступен".to_string())?
        .send(make(tx))
        .map_err(|_| "HID-поток остановлен".to_string())?;
    rx.await.map_err(|_| "Нет ответа от HID-потока".to_string())
}

#[tauri::command]
async fn hid_scan(state: State<'_, HidWorker>) -> Result<Option<DevInfo>, String> {
    ask(&state, Req::Scan).await
}

#[tauri::command]
async fn hid_open(state: State<'_, HidWorker>) -> Result<DevInfo, String> {
    ask(&state, Req::Open).await?
}

#[tauri::command]
async fn hid_close(state: State<'_, HidWorker>) -> Result<(), String> {
    ask(&state, Req::Close).await
}

#[tauri::command]
async fn hid_send_feature(state: State<'_, HidWorker>, data: Vec<u8>) -> Result<usize, String> {
    ask(&state, |tx| Req::SendFeature(data, tx)).await?
}

#[tauri::command]
async fn hid_get_feature(
    state: State<'_, HidWorker>,
    report_id: u8,
    length: usize,
) -> Result<Vec<u8>, String> {
    ask(&state, |tx| Req::GetFeature(report_id, length, tx)).await?
}

#[tauri::command]
fn set_tray_tooltip(app: AppHandle, text: String) {
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_tooltip(Some(text));
    }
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
            app.manage(HidWorker {
                tx: Mutex::new(spawn_worker(handle.clone())),
            });

            let show = MenuItem::with_id(
                app,
                "show",
                "Открыть AttackShark Control",
                true,
                None::<&str>,
            )?;
            let quit = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            let mut tray = TrayIconBuilder::with_id("main")
                .tooltip("AttackShark Control")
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
            hid_scan,
            hid_open,
            hid_close,
            hid_send_feature,
            hid_get_feature,
            set_tray_tooltip,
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
            extras::notify
        ])
        .run(tauri::generate_context!())
        .expect("error while running AttackShark Control");
}
