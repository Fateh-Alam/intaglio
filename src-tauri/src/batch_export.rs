use std::{
    path::{Path, PathBuf},
    sync::{atomic::AtomicU64, Mutex, MutexGuard},
};
use tauri::{
    ipc::{InvokeBody, Request},
    AppHandle, State, WebviewWindow,
};
use tauri_plugin_dialog::DialogExt;

type Result<T> = std::result::Result<T, String>;

#[derive(Default)]
pub struct BatchExport {
    export: Mutex<Option<(u64, PathBuf)>>,
    export_id: AtomicU64,
}

fn text(error: impl std::fmt::Display) -> String {
    error.to_string()
}
fn lock<T>(mutex: &Mutex<T>) -> Result<MutexGuard<'_, T>> {
    mutex
        .lock()
        .map_err(|_| "Cannot access the batch export folder.".into())
}

#[tauri::command]
pub async fn batch_export_begin(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, BatchExport>,
) -> Result<Option<u64>> {
    let choice = app
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Choose batch export folder")
        .blocking_pick_folder();
    let Some(choice) = choice else {
        return Ok(None);
    };
    let mut export = lock(&state.export)?;
    if export.is_some() {
        return Err("There is already a batch export in progress.".into());
    }
    let id = state
        .export_id
        .fetch_add(1, std::sync::atomic::Ordering::Relaxed)
        + 1;
    *export = Some((
        id,
        choice
            .into_path()
            .map_err(text)?
            .canonicalize()
            .map_err(text)?,
    ));
    Ok(Some(id))
}

fn save_export(folder: &Path, name: &str, bytes: &[u8]) -> Result<String> {
    crate::export_files::save_unique(folder, name, bytes, &["jpg", "png", "webp"])
}

#[tauri::command]
pub async fn batch_export_write(
    state: State<'_, BatchExport>,
    request: Request<'_>,
) -> Result<String> {
    let export_id = request
        .headers()
        .get("x-etch-export")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse::<u64>().ok());
    let name = request
        .headers()
        .get("x-etch-filename")
        .and_then(|v| v.to_str().ok())
        .ok_or("Missing export filename.")?;
    let name = percent_encoding::percent_decode_str(name)
        .decode_utf8()
        .map_err(text)?
        .into_owned();
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Missing exported bytes.".into());
    };
    if bytes.is_empty() {
        return Err("Missing exported bytes.".into());
    }
    let dir = lock(&state.export)?
        .as_ref()
        .filter(|(id, _)| Some(*id) == export_id)
        .map(|(_, dir)| dir.clone())
        .ok_or("This export is no longer active.")?;
    let bytes = bytes.to_vec();
    tauri::async_runtime::spawn_blocking(move || save_export(&dir, &name, &bytes))
        .await
        .map_err(text)?
}

#[tauri::command]
pub fn batch_export_end(state: State<'_, BatchExport>, id: u64) -> Result<()> {
    let mut export = lock(&state.export)?;
    if export.as_ref().is_some_and(|(current, _)| *current == id) {
        *export = None;
    }
    Ok(())
}
