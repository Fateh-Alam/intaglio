//! Silvergrain desktop shell.
//!
//! Hosts the static export of the web editor (`out/`) in the system webview and
//! gives it native rendering, file saving and dialogs.

#[cfg(target_os = "macos")]
mod export_files;
#[cfg(target_os = "macos")]
mod batch_export;
mod atomic_save;
mod project_io;
mod menu;
#[cfg(target_os = "macos")]
mod navigation;
#[cfg(target_os = "macos")]
mod app_icon;
#[cfg(target_os = "macos")]
mod native_viewport;
#[cfg(target_os = "macos")]
mod metal_export;
#[cfg(target_os = "macos")]
mod wide;
#[cfg(target_os = "macos")]
mod raw_develop;
mod opened_files;
mod recent;
mod updates;

use std::path::Path;

use percent_encoding::percent_decode_str;
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

const FILENAME_HEADER: &str = "x-etch-filename";

/// Keeps only the final path component, so a suggested name can't point the
/// Save sheet at another folder.
fn suggested_file_name(raw: &str) -> String {
    let decoded = percent_decode_str(raw).decode_utf8_lossy();
    Path::new(decoded.as_ref())
        .file_name()
        .and_then(|name| name.to_str())
        .filter(|name| !name.trim().is_empty())
        .unwrap_or("Untitled")
        .to_owned()
}

/// Shows the native Save sheet and writes the request body to the chosen file.
///
/// The page sends only bytes and a suggested name; the path comes from the
/// user's choice in the sheet, so the webview can never write anywhere else.
/// Returns `false` when the user cancels.
#[tauri::command]
async fn save_file(app: AppHandle, window: WebviewWindow, request: Request<'_>) -> Result<bool, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected the file's bytes.".into());
    };
    let name = request
        .headers()
        .get(FILENAME_HEADER)
        .and_then(|value| value.to_str().ok())
        .map(suggested_file_name)
        .unwrap_or_else(|| "Untitled".to_owned());

    let Some(path) = save_destination(&app, &window, &name)? else { return Ok(false) };
    atomic_save::save(&path, bytes).map_err(|error| format!("Could not save {}: {error}", path.display()))?;
    remember_saved_project(&app, &path);
    Ok(true)
}

fn save_destination(app: &AppHandle, window: &WebviewWindow, name: &str) -> Result<Option<std::path::PathBuf>, String> {
    let mut dialog = app.dialog().file().set_parent(window).set_file_name(name);
    if let Some(extension) = Path::new(name).extension().and_then(|ext| ext.to_str()) {
        dialog = dialog.add_filter(extension.to_uppercase(), &[extension]);
    }
    let Some(choice) = dialog.blocking_save_file() else {
        return Ok(None);
    };
    let path = choice.into_path().map_err(|error| error.to_string())?;
    Ok(Some(path))
}

fn remember_saved_project(app: &AppHandle, path: &Path) {
    // Saved projects belong in Open Recent; exported images don't.
    if path.extension().is_some_and(|extension| {
        opened_files::PROJECT_EXTENSIONS.iter().any(|ext| extension.eq_ignore_ascii_case(ext))
    }) {
        recent::remember(app, path);
    }
}

#[cfg(target_os = "macos")]
#[tauri::command]
async fn save_video(
    app: AppHandle,
    window: WebviewWindow,
    request: Request<'_>,
) -> Result<Option<String>, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected the video's bytes.".into());
    };
    let name = request
        .headers()
        .get(FILENAME_HEADER)
        .and_then(|value| value.to_str().ok())
        .map(suggested_file_name)
        .unwrap_or_else(|| "Silvergrain.mp4".to_owned());
    let Some(choice) = app
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Choose MP4 export folder")
        .blocking_pick_folder()
    else {
        return Ok(None);
    };
    let folder = choice.into_path().map_err(|error| error.to_string())?;
    let bytes = bytes.to_vec();
    tauri::async_runtime::spawn_blocking(move || {
        export_files::save_unique(&folder, &name, &bytes, &["mp4"]).map(Some)
    })
    .await
    .map_err(|error| error.to_string())?
}

fn message_kind(kind: Option<&str>) -> MessageDialogKind {
    match kind {
        Some("error") => MessageDialogKind::Error,
        Some("warning") => MessageDialogKind::Warning,
        _ => MessageDialogKind::Info,
    }
}

/// Native replacement for `window.alert`, shown as a sheet on the window.
#[tauri::command]
async fn show_message(app: AppHandle, window: WebviewWindow, title: String, message: String, kind: Option<String>) {
    app.dialog()
        .message(message)
        .title(title)
        .kind(message_kind(kind.as_deref()))
        .parent(&window)
        .blocking_show();
}

/// Native replacement for `window.confirm`. Returns `true` when confirmed.
#[tauri::command]
async fn ask_confirm(app: AppHandle, window: WebviewWindow, title: String, message: String, confirm_label: Option<String>) -> bool {
    app.dialog()
        .message(message)
        .title(title)
        .kind(MessageDialogKind::Warning)
        .parent(&window)
        .buttons(MessageDialogButtons::OkCancelCustom(confirm_label.unwrap_or_else(|| "OK".into()), "Cancel".into()))
        .blocking_show()
}

#[cfg(target_os = "macos")]
fn native_viewport_state() -> native_viewport::NativeViewport {
    native_viewport::NativeViewport::default()
}
#[cfg(not(target_os = "macos"))]
fn native_viewport_state() {}

/// Ask AppKit for one alignment tick. Non-haptic input devices remain silent.
#[cfg(target_os = "macos")]
#[tauri::command]
fn control_detent(app: AppHandle) -> Result<(), String> {
    use objc2_app_kit::{
        NSHapticFeedbackManager, NSHapticFeedbackPattern, NSHapticFeedbackPerformanceTime,
        NSHapticFeedbackPerformer,
    };
    app.run_on_main_thread(|| {
        NSHapticFeedbackManager::defaultPerformer().performFeedbackPattern_performanceTime(
            NSHapticFeedbackPattern::Alignment,
            NSHapticFeedbackPerformanceTime::Now,
        );
    })
    .map_err(|error| error.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();
    let mut builder = tauri::Builder::default().plugin(tauri_plugin_dialog::init());
    #[cfg(target_os = "macos")]
    {
        builder = builder.plugin(navigation::init(context.config().build.dev_url.as_ref()));
    }
    if updates::enabled(&context.config().identifier) {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }
    let app = builder
        .manage(opened_files::OpenedFiles::default())
        .manage(project_io::Transfers::default())
        .manage(native_viewport_state())
        .manage(updates::Tracker::default())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" && window.state::<updates::Tracker>().replacing_app() {
                    api.prevent_close();
                }
            }
            #[cfg(target_os = "macos")]
            if let tauri::WindowEvent::Resized(size) = event {
                native_viewport::on_resize(window, size.width, size.height);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (window, event);
        })
        .menu(menu::build)
        .setup(|app| {
            #[cfg(target_os = "macos")]
            tauri::Manager::manage(app, batch_export::BatchExport::default());
            #[cfg(target_os = "macos")]
            app_icon::restore();
            recent::refresh_menu(app.handle());
            updates::schedule(app.handle());
            Ok(())
        })
        .on_menu_event(|app, event| {
            let id = event.id().as_ref();
            if id == menu::NATIVE_VIEWPORT_TEST {
                menu::open_native_viewport_test(app);
            } else if id == updates::MENU_ID {
                tauri::async_runtime::spawn(updates::check(app.clone(), true));
            } else if !recent::handle_menu(app, id) {
                menu::forward(app, id);
            }
        })
        .invoke_handler(tauri::generate_handler![
            #[cfg(target_os = "macos")]
            control_detent,
            menu::interface_menu,
            updates::update_preferences,
            updates::set_automatic_updates,
            updates::check_for_updates,
            updates::update_progress,
            updates::cancel_update_download,
            #[cfg(target_os = "macos")]
            app_icon::current_app_icon,
            #[cfg(target_os = "macos")]
            app_icon::set_app_icon,
            save_file,
            project_io::save_begin,
            project_io::save_append,
            project_io::save_finish,
            project_io::save_cancel,
            #[cfg(target_os = "macos")]
            save_video,
            show_message,
            ask_confirm,
            opened_files::take_opened_files,
            opened_files::read_opened_file,
            opened_files::read_opened_chunk,
            opened_files::pick_file,
            #[cfg(target_os = "macos")]
            batch_export::batch_export_begin,
            #[cfg(target_os = "macos")]
            batch_export::batch_export_write,
            #[cfg(target_os = "macos")]
            batch_export::batch_export_end,
            #[cfg(target_os = "macos")]
            raw_develop::raw_develop,
            #[cfg(target_os = "macos")]
            raw_develop::camera_depth,
            #[cfg(target_os = "macos")]
            metal_export::metal_append,
            #[cfg(target_os = "macos")]
            metal_export::metal_finish,
            #[cfg(target_os = "macos")]
            metal_export::metal_cancel,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_open,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_load,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_load_linear,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_set_comparison,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_set_exposure,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_update,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_close,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_log,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_set_lut,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_sample,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_scopes,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_capture_snapshot,
            #[cfg(target_os = "macos")]
            native_viewport::viewport_pick_mask_color,
        ])
        .build(context)
        .expect("error while building Silvergrain");

    app.run(|handle, event| {
        if let tauri::RunEvent::ExitRequested { api, code, .. } = &event {
            if *code != Some(tauri::RESTART_EXIT_CODE) && handle.state::<updates::Tracker>().replacing_app() {
                api.prevent_exit();
            }
        }
        // Finder double-click, "Open With" and drops on the Dock icon.
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Opened { urls } = event {
            let paths = urls.into_iter().filter_map(|url| url.to_file_path().ok()).collect();
            opened_files::receive(handle, paths);
        }
        #[cfg(not(target_os = "macos"))]
        let _ = (handle, event);
    });
}

#[cfg(test)]
mod tests {
    use super::suggested_file_name;

    #[test]
    fn keeps_plain_and_unicode_names() {
        assert_eq!(suggested_file_name("photo_custom.jpeg"), "photo_custom.jpeg");
        assert_eq!(suggested_file_name("Caf%C3%A9%20look.etchlook"), "Café look.etchlook");
    }

    #[test]
    fn strips_directories_and_empty_names() {
        assert_eq!(suggested_file_name("..%2F..%2F.ssh%2Fauthorized_keys"), "authorized_keys");
        assert_eq!(suggested_file_name("%2Ftmp%2Fx.zip"), "x.zip");
        assert_eq!(suggested_file_name(""), "Untitled");
        assert_eq!(suggested_file_name(".."), "Untitled");
    }
}
