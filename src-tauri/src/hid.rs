//! HID access for both devices.
//!
//! One dedicated worker thread owns the hidapi context and every opened collection. Tauri
//! commands talk to it through a channel, so nothing HID-related crosses threads, and the
//! event collections of the mouse and the keyboard are polled in the same loop.

use std::ffi::CString;
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use hidapi::{HidApi, HidDevice};
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::oneshot;

/* ---------------------------- device tables ---------------------------- */

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Mouse,
    Keyboard,
}

// Attack Shark X11 (Beken BK3633): vendor collections on interface 2.
const MOUSE_VID: u16 = 0x1D57;
const MOUSE_PID_WIRED: u16 = 0xFA55;
const MOUSE_PID_WIRELESS: u16 = 0xFA60;
const MOUSE_PAGE_COMMAND: u16 = 0x0B;
const MOUSE_PAGE_EVENTS: u16 = 0x0A;

// Attack Shark X68HE (Rongyuan RY5088): vendor page 0xFFFF, usage 2 = 64-byte feature
// reports (report ID 0), usage 1 = input events (report ID 5, e.g. live key travel).
const KB_VID: u16 = 0x3151;
const KB_PIDS: [u16; 1] = [0x502D];
const KB_PAGE: u16 = 0xFFFF;
const KB_USAGE_COMMAND: u16 = 2;
const KB_USAGE_EVENTS: u16 = 1;

/// Mouse: only known reports may be written. Report 0x10 reboots the X11 into its bootloader.
const MOUSE_WRITABLE: [u8; 10] = [0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0x0C, 0xA0];

/// Keyboard: allow-list of opcodes. Everything else is refused, in particular factory reset
/// (0x01), bootloader entry (0x7F, 0x30), flash/display erase (0xAC, 0x2C), calibration
/// (0x1C, 0x1E), the SKU (0x50) and the firmware transfer opcodes.
const KB_ALLOWED: [u8; 26] = [
    0x03, 0x04, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0x0C, 0x10, 0x1B, 0x65, // SET
    0x80, 0x83, 0x84, 0x86, 0x87, 0x88, 0x89, 0x8A, 0x8B, 0x8C, 0x8F, 0x90, 0x91, 0xE5, // GET
];

#[derive(Clone, Serialize)]
pub struct DevInfo {
    pid: u16,
    product: String,
    mode: &'static str,
}

struct Found {
    cmd: CString,
    ev: CString,
    info: DevInfo,
}

fn find_mouse(api: &HidApi) -> Option<Found> {
    // Prefer the cable: when the mouse is plugged in, the receiver may still be present.
    for pid in [MOUSE_PID_WIRED, MOUSE_PID_WIRELESS] {
        let devs: Vec<_> = api
            .device_list()
            .filter(|d| d.vendor_id() == MOUSE_VID && d.product_id() == pid)
            .collect();
        let cmd = devs
            .iter()
            .find(|d| d.usage_page() == MOUSE_PAGE_COMMAND)
            .or_else(|| devs.iter().find(|d| d.interface_number() == 2));
        let ev = devs
            .iter()
            .find(|d| d.usage_page() == MOUSE_PAGE_EVENTS)
            .or(cmd);
        if let (Some(c), Some(e)) = (cmd, ev) {
            return Some(Found {
                cmd: c.path().to_owned(),
                ev: e.path().to_owned(),
                info: DevInfo {
                    pid,
                    product: product_name(c.product_string(), "Attack Shark X11"),
                    mode: if pid == MOUSE_PID_WIRED {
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

fn find_keyboard(api: &HidApi) -> Option<Found> {
    for pid in KB_PIDS {
        let devs: Vec<_> = api
            .device_list()
            .filter(|d| d.vendor_id() == KB_VID && d.product_id() == pid)
            .collect();
        let cmd = devs
            .iter()
            .find(|d| d.usage_page() == KB_PAGE && d.usage() == KB_USAGE_COMMAND);
        let ev = devs
            .iter()
            .find(|d| d.usage_page() == KB_PAGE && d.usage() == KB_USAGE_EVENTS)
            .or(cmd);
        if let (Some(c), Some(e)) = (cmd, ev) {
            return Some(Found {
                cmd: c.path().to_owned(),
                ev: e.path().to_owned(),
                info: DevInfo {
                    pid,
                    product: product_name(c.product_string(), "Attack Shark X68HE"),
                    mode: "wired",
                },
            });
        }
    }
    None
}

fn product_name(s: Option<&str>, fallback: &str) -> String {
    s.map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| fallback.to_string())
}

/* ------------------------------- worker ------------------------------- */

pub enum Req {
    Scan(Kind, oneshot::Sender<Option<DevInfo>>),
    Open(Kind, oneshot::Sender<Result<DevInfo, String>>),
    Close(Kind, oneshot::Sender<()>),
    SendFeature(Kind, Vec<u8>, oneshot::Sender<Result<usize, String>>),
    GetFeature(Kind, u8, usize, oneshot::Sender<Result<Vec<u8>, String>>),
}

pub struct HidWorker {
    tx: Mutex<mpsc::Sender<Req>>,
}

#[derive(Default)]
struct Slot {
    cmd: Option<HidDevice>,
    ev: Option<HidDevice>,
    same: bool,
}

impl Slot {
    fn clear(&mut self) {
        self.cmd = None;
        self.ev = None;
        self.same = false;
    }
    fn reader(&self) -> Option<&HidDevice> {
        if self.same {
            self.cmd.as_ref()
        } else {
            self.ev.as_ref()
        }
    }
}

fn open_slot(api: &mut HidApi, kind: Kind, slot: &mut Slot) -> Result<DevInfo, String> {
    slot.clear();
    let _ = api.refresh_devices();
    let found = match kind {
        Kind::Mouse => find_mouse(api),
        Kind::Keyboard => find_keyboard(api),
    }
    .ok_or(match kind {
        Kind::Mouse => "Мышь не найдена",
        Kind::Keyboard => "Клавиатура не найдена",
    })?;
    let c = api
        .open_path(&found.cmd)
        .map_err(|e| format!("Не удалось открыть устройство: {e}"))?;
    if found.cmd == found.ev {
        let _ = c.set_blocking_mode(false);
        slot.same = true;
    } else {
        let e = api
            .open_path(&found.ev)
            .map_err(|e| format!("Не удалось открыть канал событий: {e}"))?;
        let _ = e.set_blocking_mode(false);
        slot.ev = Some(e);
    }
    slot.cmd = Some(c);
    Ok(found.info)
}

fn send_feature(kind: Kind, slot: &Slot, data: &[u8]) -> Result<usize, String> {
    let dev = slot.cmd.as_ref().ok_or("Устройство не подключено")?;
    let id = *data.first().ok_or("Пустой пакет")?;
    match kind {
        Kind::Mouse => {
            if !MOUSE_WRITABLE.contains(&id) {
                return Err(format!("Отчёт 0x{id:02X} заблокирован"));
            }
            dev.send_feature_report(data).map_err(|e| e.to_string())?;
            Ok(data.len())
        }
        Kind::Keyboard => {
            if !KB_ALLOWED.contains(&id) {
                return Err(format!("Команда 0x{id:02X} заблокирована"));
            }
            // unnumbered 64-byte feature report: report ID 0 + payload
            let mut buf = vec![0u8; 65];
            for (i, b) in data.iter().take(64).enumerate() {
                buf[i + 1] = *b;
            }
            dev.send_feature_report(&buf).map_err(|e| e.to_string())?;
            Ok(64)
        }
    }
}

fn get_feature(kind: Kind, slot: &Slot, id: u8, len: usize) -> Result<Vec<u8>, String> {
    let dev = slot.cmd.as_ref().ok_or("Устройство не подключено")?;
    match kind {
        Kind::Mouse => {
            let mut buf = vec![0u8; len.max(256)];
            buf[0] = id;
            dev.get_feature_report(&mut buf)
                .map_err(|e| e.to_string())?;
            buf.truncate(len);
            Ok(buf)
        }
        Kind::Keyboard => {
            let mut buf = vec![0u8; 65];
            buf[0] = 0;
            dev.get_feature_report(&mut buf)
                .map_err(|e| e.to_string())?;
            Ok(buf[1..65].to_vec())
        }
    }
}

pub fn spawn_worker(app: AppHandle) -> HidWorker {
    let (tx, rx) = mpsc::channel::<Req>();
    thread::Builder::new()
        .name("hid-worker".into())
        .spawn(move || {
            let mut api = HidApi::new().ok();
            let mut mouse = Slot::default();
            let mut kb = Slot::default();

            loop {
                let busy = mouse.reader().is_some() || kb.reader().is_some();
                let wait = Duration::from_millis(if busy { 2 } else { 200 });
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
                    if api.is_none() {
                        api = HidApi::new().ok();
                    }
                    match req {
                        Req::Scan(kind, reply) => {
                            let found = api.as_mut().and_then(|a| {
                                let _ = a.refresh_devices();
                                match kind {
                                    Kind::Mouse => find_mouse(a),
                                    Kind::Keyboard => find_keyboard(a),
                                }
                            });
                            let _ = reply.send(found.map(|f| f.info));
                        }
                        Req::Open(kind, reply) => {
                            let slot = if kind == Kind::Mouse {
                                &mut mouse
                            } else {
                                &mut kb
                            };
                            let res = match api.as_mut() {
                                Some(a) => open_slot(a, kind, slot),
                                None => Err("Не удалось инициализировать HID".to_string()),
                            };
                            if res.is_err() {
                                slot.clear();
                            }
                            let _ = reply.send(res);
                        }
                        Req::Close(kind, reply) => {
                            if kind == Kind::Mouse {
                                mouse.clear()
                            } else {
                                kb.clear()
                            }
                            let _ = reply.send(());
                        }
                        Req::SendFeature(kind, data, reply) => {
                            let slot = if kind == Kind::Mouse { &mouse } else { &kb };
                            let _ = reply.send(send_feature(kind, slot, &data));
                        }
                        Req::GetFeature(kind, id, len, reply) => {
                            let slot = if kind == Kind::Mouse { &mouse } else { &kb };
                            let _ = reply.send(get_feature(kind, slot, id, len));
                        }
                    }
                }

                // Poll event collections.
                for (slot, data_ev, lost_ev) in [
                    (&mut mouse, "hid-data", "hid-disconnected"),
                    (&mut kb, "kb-data", "kb-disconnected"),
                ] {
                    let mut lost = false;
                    if let Some(r) = slot.reader() {
                        let mut buf = [0u8; 64];
                        for _ in 0..16 {
                            match r.read_timeout(&mut buf, 0) {
                                Ok(0) => break,
                                Ok(n) => {
                                    let _ = app.emit(data_ev, buf[..n].to_vec());
                                }
                                Err(_) => {
                                    lost = true;
                                    break;
                                }
                            }
                        }
                    }
                    if lost {
                        slot.clear();
                        let _ = app.emit(lost_ev, ());
                    }
                }
            }
        })
        .expect("failed to start the HID worker");
    HidWorker { tx: Mutex::new(tx) }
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

/* ------------------------------ commands ------------------------------ */

#[tauri::command]
pub async fn hid_scan(state: State<'_, HidWorker>) -> Result<Option<DevInfo>, String> {
    ask(&state, |tx| Req::Scan(Kind::Mouse, tx)).await
}

#[tauri::command]
pub async fn hid_open(state: State<'_, HidWorker>) -> Result<DevInfo, String> {
    ask(&state, |tx| Req::Open(Kind::Mouse, tx)).await?
}

#[tauri::command]
pub async fn hid_close(state: State<'_, HidWorker>) -> Result<(), String> {
    ask(&state, |tx| Req::Close(Kind::Mouse, tx)).await
}

#[tauri::command]
pub async fn hid_send_feature(state: State<'_, HidWorker>, data: Vec<u8>) -> Result<usize, String> {
    ask(&state, |tx| Req::SendFeature(Kind::Mouse, data, tx)).await?
}

#[tauri::command]
pub async fn hid_get_feature(
    state: State<'_, HidWorker>,
    report_id: u8,
    length: usize,
) -> Result<Vec<u8>, String> {
    ask(&state, |tx| {
        Req::GetFeature(Kind::Mouse, report_id, length, tx)
    })
    .await?
}

#[tauri::command]
pub async fn kb_scan(state: State<'_, HidWorker>) -> Result<Option<DevInfo>, String> {
    ask(&state, |tx| Req::Scan(Kind::Keyboard, tx)).await
}

#[tauri::command]
pub async fn kb_open(state: State<'_, HidWorker>) -> Result<DevInfo, String> {
    ask(&state, |tx| Req::Open(Kind::Keyboard, tx)).await?
}

#[tauri::command]
pub async fn kb_close(state: State<'_, HidWorker>) -> Result<(), String> {
    ask(&state, |tx| Req::Close(Kind::Keyboard, tx)).await
}

#[tauri::command]
pub async fn kb_send(state: State<'_, HidWorker>, data: Vec<u8>) -> Result<usize, String> {
    ask(&state, |tx| Req::SendFeature(Kind::Keyboard, data, tx)).await?
}

#[tauri::command]
pub async fn kb_get(state: State<'_, HidWorker>) -> Result<Vec<u8>, String> {
    ask(&state, |tx| Req::GetFeature(Kind::Keyboard, 0, 64, tx)).await?
}
