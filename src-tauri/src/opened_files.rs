//! Files macOS hands to Silvergrain: double-clicked in Finder, "Open With", or
//! dropped on the Dock icon.
//!
//! macOS can deliver them before the editor has loaded, so they wait in a
//! queue that the page drains when it is ready. The page can read only files
//! that arrived this way; it can't ask for any other path.

use std::collections::HashSet;
use std::fs::{File, Metadata};
use std::io::{self, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

pub const OPEN_FILES_EVENT: &str = "etch:open-files";

#[derive(Default)]
pub struct OpenedFiles {
    pending: Mutex<Vec<PathBuf>>,
    readable: Mutex<HashSet<PathBuf>>,
}

#[derive(Serialize)]
pub struct OpenedFile {
    path: String,
    name: String,
    size: Option<u64>,
    identity: Option<String>,
}

/// Queues files from the OS and tells the editor they are waiting.
pub fn receive<R: Runtime>(app: &AppHandle<R>, paths: Vec<PathBuf>) {
    let paths: Vec<PathBuf> = paths.into_iter().filter(|path| path.is_file()).collect();
    if paths.is_empty() {
        return;
    }
    for path in &paths {
        crate::recent::remember(app, path);
    }
    let state = app.state::<OpenedFiles>();
    state.readable.lock().unwrap().extend(paths.iter().cloned());
    state.pending.lock().unwrap().extend(paths);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    let _ = app.emit(OPEN_FILES_EVENT, ());
}

// Pass one opaque string across IPC so JavaScript never rounds native
// inode numbers or nanosecond timestamps. Ignore access time (our own reads).
#[cfg(unix)]
fn file_identity(meta: &Metadata) -> String {
    use std::os::unix::fs::MetadataExt;
    format!(
        "{}:{}:{}:{}:{}:{}:{}",
        meta.dev(), meta.ino(), meta.len(), meta.mtime(), meta.mtime_nsec(),
        meta.ctime(), meta.ctime_nsec()
    )
}

#[cfg(not(unix))]
fn file_identity(meta: &Metadata) -> String {
    format!("{}:{:?}:{:?}", meta.len(), meta.created().ok(), meta.modified().ok())
}

/// Hands the editor every file waiting to be opened, oldest first.
#[tauri::command]
pub fn take_opened_files(state: State<'_, OpenedFiles>) -> Vec<OpenedFile> {
    state
        .pending
        .lock()
        .unwrap()
        .drain(..)
        .map(|path| {
            let metadata = path.metadata().ok().filter(|meta| meta.is_file());
            OpenedFile {
                size: metadata.as_ref().map(Metadata::len),
                identity: metadata.as_ref().map(file_identity),
                name: path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default(),
                path: path.to_string_lossy().into_owned(),
            }
        })
        .collect()
}

fn granted_path(state: &OpenedFiles, path: String) -> Result<PathBuf, String> {
    let path = PathBuf::from(path);
    if !state.readable.lock().unwrap().contains(&path) {
        return Err("Silvergrain can only read files you opened with it.".into());
    }
    Ok(path)
}

fn verify_identity(meta: &Metadata, identity: &str, total: u64) -> io::Result<()> {
    if !meta.is_file() || meta.len() != total || file_identity(meta) != identity {
        return Err(io::Error::other("The file changed while opening. Open it again."));
    }
    Ok(())
}

fn read_range(path: &Path, identity: &str, total: u64, offset: u64, length: usize) -> io::Result<Vec<u8>> {
    if length > crate::project_io::CHUNK_BYTES || offset > total ||
        length as u64 > total - offset || (length == 0 && total != 0) {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "Invalid file range."));
    }
    let mut file = File::open(path)?;
    verify_identity(&file.metadata()?, identity, total)?;
    file.seek(SeekFrom::Start(offset))?;
    let mut bytes = vec![0; length];
    file.read_exact(&mut bytes)?;
    // Check both the open descriptor and the current directory entry. An
    // atomic replacement can leave the old descriptor readable to the end.
    verify_identity(&file.metadata()?, identity, total)?;
    verify_identity(&path.metadata()?, identity, total)?;
    Ok(bytes)
}

/// Only grant-checked paths can be read. Every range must still belong to
/// the version selected when the editor drained the Finder queue.
#[tauri::command]
pub async fn read_opened_chunk(
    state: State<'_, OpenedFiles>,
    path: String,
    identity: String,
    offset: u64,
    length: usize,
    total: u64,
) -> Result<tauri::ipc::Response, String> {
    let path = granted_path(&state, path)?;
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        read_range(&path, &identity, total, offset, length)
    }).await.map_err(|e| e.to_string())?.map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Small Finder files use the same checks, in one bounded request.
#[tauri::command]
pub async fn read_opened_file(
    state: State<'_, OpenedFiles>,
    path: String,
    identity: String,
    total: u64,
) -> Result<tauri::ipc::Response, String> {
    let length = usize::try_from(total).map_err(|_| "Invalid file size.")?;
    read_opened_chunk(state, path, identity, 0, length, total).await
}

pub const PROJECT_EXTENSIONS: &[&str] = &["silvergrain", "etch", "intaglio"];
const RECIPE_EXTENSIONS: &[&str] = &["slvr", "etchlook", "int"];
const PHOTO_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "webp", "dng", "cr2", "cr3", "nef", "arw", "raf", "orf", "rw2"];

/// Shows the native Open panel. The chosen file takes the same path as a
/// Finder double-click, so it lands in Open Recent and the editor opens it.
/// Returns `false` if the user cancels.
#[tauri::command]
pub async fn pick_file(app: AppHandle, window: WebviewWindow, kind: String) -> Result<bool, String> {
    let (filter, extensions): (&str, &[&str]) = match kind.as_str() {
        "photo" => ("Photographs", PHOTO_EXTENSIONS),
        "project" => ("Silvergrain Projects", PROJECT_EXTENSIONS),
        "look" => ("Silvergrain Recipes", RECIPE_EXTENSIONS),
        other => return Err(format!("Unknown file kind: {other}")),
    };
    let choice = app.dialog().file().set_parent(&window).add_filter(filter, extensions).blocking_pick_file();
    let Some(choice) = choice else { return Ok(false) };
    let path = choice.into_path().map_err(|error| error.to_string())?;
    receive(&app, vec![path]);
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs, time::{Duration, UNIX_EPOCH}};

    #[test]
    fn finder_rejects_same_size_replacement_even_with_the_same_modification_time() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("original.dng");
        let replacement = dir.path().join("replacement.dng");
        fs::write(&path, b"original").unwrap();
        fs::write(&replacement, b"new-data").unwrap();
        let stamp = UNIX_EPOCH + Duration::from_secs(1_600_000_000);
        for file in [&path, &replacement] {
            File::options().write(true).open(file).unwrap().set_modified(stamp).unwrap();
        }
        let identity = file_identity(&path.metadata().unwrap());
        assert_eq!(read_range(&path, &identity, 8, 0, 4).unwrap(), b"orig");
        fs::rename(replacement, &path).unwrap();
        assert!(read_range(&path, &identity, 8, 4, 4).is_err());
        let fresh = file_identity(&path.metadata().unwrap());
        assert_eq!(read_range(&path, &fresh, 8, 0, 8).unwrap(), b"new-data");
    }

    #[test]
    fn finder_rejects_same_size_in_place_edits() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("source.silvergrain");
        fs::write(&path, b"original").unwrap();
        let identity = file_identity(&path.metadata().unwrap());
        assert_eq!(read_range(&path, &identity, 8, 4, 4).unwrap(), b"inal");
        fs::write(&path, b"modified").unwrap();
        File::options().write(true).open(&path).unwrap()
            .set_modified(UNIX_EPOCH + Duration::from_secs(1_600_000_000)).unwrap();
        assert!(read_range(&path, &identity, 8, 0, 8).is_err());
    }
}
