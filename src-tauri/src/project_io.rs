//! Large Save sheet transfers. The UI sends one acknowledged range at a time.
//! Only the native dialog chooses the destination, kept private behind an ID.
use crate::atomic_save::StagedSave;
use std::{
    collections::HashMap,
    io::Write,
    path::PathBuf,
    sync::{
        atomic::{AtomicU32, Ordering},
        Mutex,
    },
};
use tauri::{
    ipc::{InvokeBody, Request},
    AppHandle, State, WebviewWindow,
};

pub(super) const CHUNK_BYTES: usize = 4 * 1024 * 1024;

struct Pending {
    path: PathBuf,
    staged: StagedSave,
    written: u64,
    total: u64,
}

#[derive(Default)]
pub struct Transfers {
    next: AtomicU32,
    pending: Mutex<HashMap<u32, Pending>>,
}

impl Transfers {
    fn begin(&self, path: PathBuf, total: u64) -> Result<u32, String> {
        if total == 0 {
            return Err("There is nothing to save.".into());
        }
        let staged = StagedSave::begin(&path).map_err(|e| e.to_string())?;
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        self.pending.lock().unwrap().insert(
            id,
            Pending {
                path,
                staged,
                written: 0,
                total,
            },
        );
        Ok(id)
    }

    fn append(&self, id: u32, offset: u64, bytes: &[u8]) -> Result<(), String> {
        let mut pending = self.pending.lock().unwrap();
        // Remove before writing so an error irrevocably discards a partial file.
        let mut save = pending.remove(&id).ok_or("The save is no longer active.")?;
        if offset != save.written
            || bytes.is_empty()
            || bytes.len() > CHUNK_BYTES
            || bytes.len() as u64 > save.total - save.written
        {
            return Err("The save arrived out of order or had the wrong size.".into());
        }
        save.staged
            .file()
            .write_all(bytes)
            .map_err(|e| e.to_string())?;
        save.written += bytes.len() as u64;
        pending.insert(id, save);
        Ok(())
    }

    fn finish(&self, id: u32) -> Result<PathBuf, String> {
        let save = self
            .pending
            .lock()
            .unwrap()
            .remove(&id)
            .ok_or("The save is no longer active.")?;
        if save.written != save.total {
            return Err("The save was interrupted. The previous file is unchanged.".into());
        }
        save.staged.commit().map_err(|e| e.to_string())?;
        Ok(save.path)
    }

    fn cancel(&self, id: u32) {
        self.pending.lock().unwrap().remove(&id);
    }
}

#[tauri::command]
pub async fn save_begin(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, Transfers>,
    filename: String,
    total: u64,
) -> Result<Option<u32>, String> {
    let name = crate::suggested_file_name(&filename);
    let Some(path) = crate::save_destination(&app, &window, &name)? else {
        return Ok(None);
    };
    state.begin(path, total).map(Some)
}

#[tauri::command]
pub async fn save_append(state: State<'_, Transfers>, request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected file bytes.".into());
    };
    let header = |key: &'static str| {
        request
            .headers()
            .get(key)
            .and_then(|v| v.to_str().ok())
            .ok_or("Missing file range.")
    };
    let id = header("x-save-id")?
        .parse()
        .map_err(|_| "Invalid save ID.")?;
    let offset = header("x-save-offset")?
        .parse()
        .map_err(|_| "Invalid save offset.")?;
    state.append(id, offset, bytes)
}

#[tauri::command]
pub async fn save_finish(
    app: AppHandle,
    state: State<'_, Transfers>,
    id: u32,
) -> Result<(), String> {
    let path = state.finish(id)?;
    crate::remember_saved_project(&app, &path);
    Ok(())
}

#[tauri::command]
pub fn save_cancel(state: State<'_, Transfers>, id: u32) {
    state.cancel(id);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn incomplete_duplicated_and_cancelled_transfers_never_replace_a_project() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Cafe.silvergrain");
        std::fs::write(&path, "original").unwrap();
        let transfers = Transfers::default();
        for mode in ["short", "duplicate", "oversized", "cancel"] {
            let id = transfers.begin(path.clone(), 4).unwrap();
            transfers.append(id, 0, b"ab").unwrap();
            match mode {
                "duplicate" => assert!(transfers.append(id, 0, b"ab").is_err()),
                "oversized" => assert!(transfers.append(id, 2, b"cde").is_err()),
                "cancel" => transfers.cancel(id),
                _ => {}
            }
            assert!(transfers.finish(id).is_err());
            assert_eq!(std::fs::read(&path).unwrap(), b"original");
            assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
        }
    }

    #[test]
    fn publishes_only_complete_transfers_and_preserves_concurrent_changes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Shared.etch");
        let transfers = Transfers::default();
        let ticket = transfers.begin(path.clone(), 4).unwrap();
        transfers.append(ticket, 0, b"ab").unwrap();
        assert!(!path.exists());
        transfers.append(ticket, 2, b"cd").unwrap();
        assert_eq!(transfers.finish(ticket).unwrap(), path);
        assert_eq!(std::fs::read(&path).unwrap(), b"abcd");
        let ticket = transfers.begin(path.clone(), 4).unwrap();
        transfers.append(ticket, 0, b"efgh").unwrap();
        std::fs::write(&path, "external edit").unwrap();
        assert!(transfers.finish(ticket).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"external edit");
    }
}
