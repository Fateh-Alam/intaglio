//! Keeping Silvergrain up to date.
//!
//! By default, release builds check at most once a day, a few seconds after
//! launch, and whenever someone chooses Silvergrain → Check for Updates…. The check
//! downloads a small `latest.json` from the project's GitHub releases; no
//! photos or edits are sent. Updates are signed with Silvergrain's own update key and
//! verified before they are installed, and nothing installs without a yes.

use std::{
    fs, io,
    path::{Path, PathBuf},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use tauri::{AppHandle, Emitter, EventTarget, Manager, Runtime, State};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_updater::UpdaterExt;

mod progress;
pub use progress::{Progress, Tracker};

const PROGRESS_EVENT: &str = "silvergrain:update-progress";

#[tauri::command]
pub fn update_progress(state: State<'_, Tracker>) -> Progress {
    state.snapshot()
}

#[tauri::command]
pub fn cancel_update_download(state: State<'_, Tracker>) -> Result<(), String> {
    state.cancel()
}

pub const MENU_ID: &str = "check-updates";
const CHECK_EVERY: Duration = Duration::from_secs(24 * 60 * 60);
const FIRST_CHECK_DELAY: Duration = Duration::from_secs(8);

/// Preview overlays inherit the release configuration. Only the published
/// bundle may register the updater, show its menu entry or query the feed.
pub fn enabled(identifier: &str) -> bool {
    release_channel(identifier, cfg!(debug_assertions))
}

fn release_channel(identifier: &str, debug: bool) -> bool {
    !debug && identifier == "com.fatehalam.etch"
}

fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|elapsed| elapsed.as_secs()).unwrap_or_default()
}

fn stamp_file<R: Runtime>(app: &AppHandle<R>) -> Option<std::path::PathBuf> {
    app.path().app_data_dir().ok().map(|dir| dir.join("last-update-check"))
}

fn last_attempt<R: Runtime>(app: &AppHandle<R>) -> Option<u64> {
    let value = fs::read_to_string(stamp_file(app)?).ok()?.trim().parse().ok()?;
    Some(value)
}

fn preference_file<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|dir| dir.join("automatic-updates"))
}

fn read_automatic(file: &Path) -> io::Result<bool> {
    match fs::read_to_string(file) {
        Ok(value) => value.trim().parse().map_err(|_| io::ErrorKind::InvalidData.into()),
        // Only absence of a preference implies consent to the default schedule.
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(true),
        Err(error) => Err(error),
    }
}

fn write_automatic(file: &Path, automatic: bool) -> io::Result<()> {
    fs::create_dir_all(file.parent().ok_or(io::ErrorKind::InvalidInput)?)?;
    crate::atomic_save::save(file, if automatic { b"true" } else { b"false" })
}

fn automatic_enabled<R: Runtime>(app: &AppHandle<R>) -> Option<bool> {
    read_automatic(&preference_file(app)?).ok()
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdatePreferences {
    version: String,
    available: bool,
    automatic: Option<bool>,
    last_attempt: Option<u64>,
}

#[tauri::command]
pub fn update_preferences(app: AppHandle) -> UpdatePreferences {
    let available = enabled(&app.config().identifier);
    UpdatePreferences {
        version: app.package_info().version.to_string(),
        available,
        automatic: if available { automatic_enabled(&app) } else { None },
        last_attempt: if available { last_attempt(&app) } else { None },
    }
}

fn require_release(app: &AppHandle) -> Result<(), String> {
    if !enabled(&app.config().identifier) {
        return Err("Updates are unavailable in this build.".into());
    }
    Ok(())
}

#[tauri::command]
pub fn set_automatic_updates(app: AppHandle, automatic: bool) -> Result<bool, String> {
    require_release(&app)?;
    let path = preference_file(&app).ok_or("Could not locate Silvergrain preferences.")?;
    write_automatic(&path, automatic).map_err(|error| error.to_string())?;
    Ok(automatic)
}

#[tauri::command]
pub async fn check_for_updates(app: AppHandle) -> Result<(), String> {
    require_release(&app)?;
    // Reuse the menu action, including its confirmation and signature checks.
    check(app, true).await;
    Ok(())
}

fn is_due(last_check: u64, now: u64) -> bool {
    now.saturating_sub(last_check) >= CHECK_EVERY.as_secs()
}

fn mark_checked<R: Runtime>(app: &AppHandle<R>) {
    if let Some(file) = stamp_file(app) {
        if let Some(dir) = file.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(file, now_secs().to_string());
    }
}

/// Starts the once-a-day background check.
pub fn schedule<R: Runtime>(app: &AppHandle<R>) {
    if !enabled(&app.config().identifier) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        sleep_off_main_thread(FIRST_CHECK_DELAY).await;
        // Read after the delay to honor a change made during launch. If a
        // saved preference cannot be read, wait for a manual check instead.
        if automatic_enabled(&app) == Some(true) && is_due(last_attempt(&app).unwrap_or(0), now_secs()) {
            check(app, false).await;
        }
    });
}

async fn sleep_off_main_thread(duration: Duration) {
    let _ = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(duration)).await;
}

fn tell<R: Runtime>(app: &AppHandle<R>, kind: MessageDialogKind, title: &str, message: String) {
    let mut dialog = app.dialog().message(message).title(title).kind(kind);
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.parent(&window);
    }
    dialog.blocking_show();
}

/// Looks for a newer Silvergrain and offers to install it. `asked` is true when the
/// user chose Check for Updates…, so they also hear "you're up to date" and
/// about failures; the background check stays quiet unless there is news.
pub async fn check<R: Runtime>(app: AppHandle<R>, asked: bool) {
    if !enabled(&app.config().identifier) {
        return;
    }
    let tracker = app.state::<Tracker>();
    let Some(flight) = tracker.begin(asked, |progress| {
        let _ = app.emit_to(EventTarget::webview_window("main"), PROGRESS_EVENT, progress);
    }) else {
        return;
    };
    let result = match app.updater() {
        Ok(updater) => updater.check().await,
        Err(error) => Err(error),
    };
    mark_checked(&app);
    let update = match result {
        Ok(Some(update)) => update,
        Ok(None) => {
            if flight.asked() {
                let version = app.package_info().version.to_string();
                tell(&app, MessageDialogKind::Info, "Silvergrain is up to date", format!("You have the latest version of Silvergrain ({version})."));
            }
            return;
        }
        Err(error) => {
            eprintln!("Silvergrain: update check failed: {error}");
            if flight.asked() {
                tell(&app, MessageDialogKind::Warning, "Couldn't check for updates", "Silvergrain couldn't get update information right now. If you're offline, connect to the internet and try again later. Your current version keeps working.".into());
            }
            return;
        }
    };

    let mut question = app
        .dialog()
        .message(format!(
            "Silvergrain {} is available. You have {}.\n\nSave your project first: installing restarts Silvergrain, and unsaved edits will be lost.",
            update.version, update.current_version
        ))
        .title("A new version of Silvergrain is ready")
        .kind(MessageDialogKind::Info)
        .buttons(MessageDialogButtons::OkCancelCustom("Install and Restart".into(), "Later".into()));
    if let Some(window) = app.get_webview_window("main") {
        question = question.parent(&window);
    }
    if !question.blocking_show() {
        return;
    }

    let result = match flight.download(&update).await {
        None => return, // Cancelled before verification. No installation or error sheet.
        Some(Err(error)) => Err(error.to_string()),
        Some(Ok(bytes)) => {
            if !flight.installing() {
                return;
            }
            // Install on a blocking worker. Tauri checks the signature again
            // before replacing the bundle on disk.
            match tauri::async_runtime::spawn_blocking(move || update.install(bytes)).await {
                Ok(result) => result.map_err(|error| error.to_string()),
                Err(error) => Err(error.to_string()),
            }
        }
    };
    match result {
        Ok(()) => {
            flight.restarting();
            app.restart()
        }
        Err(error) => {
            flight.clear();
            eprintln!("Silvergrain: update install failed: {error}");
            tell(&app, MessageDialogKind::Error, "The update didn't install", format!("Silvergrain couldn't install the update ({error}). Your current version still works. Try again later from Silvergrain → Check for Updates…."));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{enabled, is_due, release_channel};

    #[test]
    fn only_the_release_bundle_can_use_the_production_feed() {
        let release: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let identifier = release["identifier"].as_str().unwrap();
        assert!(release_channel(identifier, false));
        assert_eq!(enabled(identifier), !cfg!(debug_assertions));
        assert!(!release_channel(identifier, true));
        for config in [
            include_str!("../tauri.interfaces.conf.json"),
            include_str!("../tauri.preview.conf.json"),
            include_str!("../tauri.rc.conf.json"),
        ] {
            let preview: serde_json::Value = serde_json::from_str(config).unwrap();
            let preview_id = preview["identifier"].as_str().unwrap();
            assert!(!release_channel(preview_id, false));
            assert!(!enabled(preview_id));
            assert_eq!(preview["bundle"]["createUpdaterArtifacts"], false);
            assert!(preview["bundle"]["fileAssociations"].as_array().unwrap().is_empty());
        }
        let rc: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.rc.conf.json")).unwrap();
        assert_eq!(rc["identifier"], "com.fatehalam.silvergrain.rc");
        assert!(rc["plugins"]["updater"]["endpoints"].as_array().unwrap().is_empty());
        for other in ["", "com.fatehalam.silvergrain.combined", "com.fatehalam.etch.preview"] {
            assert!(!release_channel(other, false));
        }
    }

    #[test]
    fn automatic_checks_default_on_and_respect_saved_choices() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("preferences/automatic-updates");
        assert!(super::read_automatic(&file).unwrap());
        for enabled in [false, true, false] {
            super::write_automatic(&file, enabled).unwrap();
            assert_eq!(super::read_automatic(&file).unwrap(), enabled);
        }
        std::fs::write(&file, "damaged").unwrap();
        assert!(super::read_automatic(&file).is_err());
        super::write_automatic(&file, true).unwrap();
        assert!(super::read_automatic(&file).unwrap());
    }

    #[test]
    fn checks_at_most_once_a_day() {
        let day = 24 * 60 * 60;
        assert!(is_due(0, 1_000_000));
        assert!(!is_due(1_000_000, 1_000_000 + day - 1));
        assert!(is_due(1_000_000, 1_000_000 + day));
        // A clock moved backwards never triggers a check storm.
        assert!(!is_due(2_000_000, 1_000_000));
    }
}

#[cfg(all(test, target_os = "macos"))]
mod qualification;
