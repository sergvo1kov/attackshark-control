//! X68HE firmware: lookup and download from the vendor (Rongyuan) update server, or loading a
//! local file. The image is kept here and handed to the HID worker for flashing.

use std::io::{Cursor, Read};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

const API: &str = "https://api2.rongyuan.tech:3816/api/v2";
const DOWNLOAD: &str = "https://api2.rongyuan.tech:3816/download";
/// The first 20 KiB of a firmware file is a header the bootloader does not receive.
pub const FW_OFFSET: usize = 20480;

#[derive(Default)]
pub struct FwStore(pub Mutex<Option<Vec<u8>>>);

#[derive(Serialize)]
pub struct FwInfo {
    version: String,
    file_path: String,
}

#[derive(Serialize)]
pub struct FwLoaded {
    size: usize,
    source: String,
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn kb_fw_check(dev_id: u32) -> Result<Option<FwInfo>, String> {
    let res: serde_json::Value = client()?
        .post(format!("{API}/get_fw_version"))
        .json(&serde_json::json!({ "dev_id": dev_id }))
        .send()
        .await
        .map_err(|e| format!("Сервер обновлений недоступен: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Непонятный ответ сервера: {e}"))?;
    if res["code"].as_i64() != Some(0) {
        return Ok(None);
    }
    let d = &res["data"];
    match (d["version_str"].as_str(), d["file_path"].as_str()) {
        (Some(v), Some(p)) if !v.is_empty() && !p.is_empty() => Ok(Some(FwInfo {
            version: v.to_string(),
            file_path: p.to_string(),
        })),
        _ => Ok(None),
    }
}

fn validate(fw: &[u8]) -> Result<(), String> {
    if fw.len() <= FW_OFFSET + 4096 {
        return Err(format!(
            "Файл прошивки слишком маленький ({} байт)",
            fw.len()
        ));
    }
    if fw.len() > 4 * 1024 * 1024 {
        return Err("Файл прошивки слишком большой".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn kb_fw_download(
    store: State<'_, FwStore>,
    file_path: String,
    version: String,
) -> Result<FwLoaded, String> {
    let bytes = client()?
        .get(format!("{DOWNLOAD}/{file_path}"))
        .send()
        .await
        .map_err(|e| format!("Не удалось скачать прошивку: {e}"))?
        .bytes()
        .await
        .map_err(|e| e.to_string())?;
    // multi-part versions ("v404_rfv…") come as a zip; single ones as raw deflate
    let fw = if version.split('_').filter(|s| !s.is_empty()).count() > 1 {
        let mut zip =
            zip::ZipArchive::new(Cursor::new(bytes.to_vec())).map_err(|e| e.to_string())?;
        let mut f = zip
            .by_name("firmwareFile.bin")
            .map_err(|_| "В архиве нет основной прошивки".to_string())?;
        let mut out = Vec::new();
        f.read_to_end(&mut out).map_err(|e| e.to_string())?;
        out
    } else {
        let mut out = Vec::new();
        flate2::read::DeflateDecoder::new(&bytes[..])
            .read_to_end(&mut out)
            .map_err(|e| format!("Не удалось распаковать прошивку: {e}"))?;
        out
    };
    validate(&fw)?;
    let size = fw.len();
    *store.0.lock().map_err(|_| "store")? = Some(fw);
    Ok(FwLoaded {
        size,
        source: format!("сервер, {version}"),
    })
}

#[tauri::command]
pub async fn kb_fw_pick_file(
    app: AppHandle,
    store: State<'_, FwStore>,
) -> Result<Option<FwLoaded>, String> {
    let path = app
        .dialog()
        .file()
        .set_title("Файл прошивки X68HE")
        .add_filter("Прошивка", &["bin"])
        .blocking_pick_file()
        .and_then(|p| p.into_path().ok());
    let Some(path) = path else { return Ok(None) };
    let fw = std::fs::read(&path).map_err(|e| e.to_string())?;
    validate(&fw)?;
    let size = fw.len();
    *store.0.lock().map_err(|_| "store")? = Some(fw);
    Ok(Some(FwLoaded {
        size,
        source: path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default(),
    }))
}
