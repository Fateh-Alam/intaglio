//! The macOS menu bar.
//!
//! Every custom item's id is an editor command id (see `appCommands` in
//! `app/editor/hooks/useEditorState.tsx` and `app/editor/shell/useShellCommands.ts`).
//! Choosing an item emits [`MENU_EVENT`] with that id, and the editor runs the
//! same command the command bar and keyboard shortcuts run.
//!
//! Only ⌘-combinations get accelerators. A bare key like `\` or `J` in a menu
//! would fire while someone types in a text field; those shortcuts stay in the
//! page and are listed under Help → Keyboard Shortcuts.

use tauri::menu::{CheckMenuItem, MenuItemKind, AboutMetadataBuilder, Menu, MenuItemBuilder, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Manager, Runtime};

pub const MENU_EVENT: &str = "etch:menu";

/// Ids the editor handles that aren't commands in the command bar.
pub const UNDO: &str = "undo";
pub const REDO: &str = "redo";
pub const COMMAND_BAR: &str = "command-bar";

/// Developer-only test page for the native viewport (D2 spike). The Help menu
/// shows it only when Silvergrain is launched with `ETCH_DEVELOPER=1`.
pub const NATIVE_VIEWPORT_TEST: &str = "dev-native-viewport";

pub fn open_native_viewport_test<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = app.get_webview_window("main") else { return };
    if let Ok(url) = window.url().and_then(|current| current.join("/native-viewport/").map_err(|error| tauri::Error::Anyhow(error.into()))) {
        let _ = window.navigate(url);
    }
}

fn item<R: Runtime>(app: &AppHandle<R>, id: &str, label: &str, accelerator: Option<&str>) -> tauri::Result<tauri::menu::MenuItem<R>> {
    let builder = MenuItemBuilder::with_id(id, label);
    match accelerator {
        Some(keys) => builder.accelerator(keys).build(app),
        None => builder.build(app),
    }
}

pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let app_name = app.config().product_name.as_deref().unwrap_or("Silvergrain");
    let about = AboutMetadataBuilder::new()
        .name(Some(app_name))
        .version(Some(app.package_info().version.to_string()))
        .comments(Some("A precision-machined digital darkroom."))
        .build();

    let mut app_menu = SubmenuBuilder::new(app, app_name).about(Some(about));
    if crate::updates::enabled(&app.config().identifier) {
        app_menu = app_menu.item(&item(app, crate::updates::MENU_ID, "Check for Updates…", None)?);
    }
    let app_menu = app_menu
        .separator()
        .item(&item(app, "app-settings", "Settings…", Some("CmdOrCtrl+Comma"))?)
        .separator()
        .services()
        .separator()
        .hide()
        .hide_others()
        .show_all()
        .separator()
        .quit()
        .build()?;

    let file = SubmenuBuilder::new(app, "File")
        .item(&item(app, "open-image", "Open Photograph…", Some("CmdOrCtrl+O"))?)
        .item(&item(app, "load-project-session", "Open Project…", Some("CmdOrCtrl+Shift+O"))?)
        .item(&SubmenuBuilder::with_id(app, crate::recent::SUBMENU_ID, "Open Recent").build()?)
        .separator()
        .item(&item(app, "save-project-session", "Save as Project…", Some("CmdOrCtrl+S"))?)
        .item(&item(app, "create-preset", "Save look as .slvr…", None)?)
        .item(&item(app, "apply-look", "Apply .slvr look…", None)?)
        .separator()
        .item(&item(app, "contact-sheet", "Contact Sheet…", None)?)
        .item(&item(app, "export-image", "Export…", Some("CmdOrCtrl+E"))?)
        .item(&item(app, "batch-export", "Batch Export…", None)?)
        .item(&item(app, "export-video", "Export Video…", None)?)
        .separator()
        .close_window()
        .build()?;

    let edit = SubmenuBuilder::new(app, "Edit")
        .item(&item(app, UNDO, "Undo", Some("CmdOrCtrl+Z"))?)
        .item(&item(app, REDO, "Redo", Some("CmdOrCtrl+Shift+Z"))?)
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .separator()
        .item(&item(app, "copy-settings", "Copy Edit Settings", Some("CmdOrCtrl+Shift+C"))?)
        .item(&item(app, "paste-settings", "Paste Edit Settings", Some("CmdOrCtrl+Shift+V"))?)
        .item(&item(app, "create-virtual-copy", "Create Virtual Copy", None)?)
        .build()?;

    let photo = SubmenuBuilder::new(app, "Photo")
        .item(&item(app, "view-crop", "Crop & Straighten", None)?)
        .build()?;

    let appearance = SubmenuBuilder::with_id(app, "appearance", "Interface")
        .item(&CheckMenuItem::with_id(app, "interface-tactile", "Glitch", true, false, None::<&str>)?)
        .item(&CheckMenuItem::with_id(app, "interface-classic", "Deadass", true, true, None::<&str>)?)
        .build()?;
    let view = SubmenuBuilder::with_id(app, "view", "View")
        .item(&appearance)
        .separator()
        .item(&item(app, "view-before", "Before / After", None)?)
        .item(&item(app, "view-split", "Before / After Split", None)?)
        .item(&item(app, "view-clipping", "Show Clipping", None)?)
        .item(&item(app, "view-histogram", "Show Histogram", None)?)
        .separator()
        .item(&item(app, "panel-edit", "Edit Whole Photo", None)?)
        .item(&item(app, "panel-masks", "Masks", None)?)
        .item(&item(app, "panel-text", "Titles & Watermark", None)?)
        .item(&item(app, "panel-grade", "Grade", None)?)
        .item(&item(app, "panel-effects", "Browse Effects", None)?)
        .item(&item(app, "panel-looks", "Browse Looks", None)?)
        .item(&item(app, "panel-history", "History", None)?)
        .separator()
        .item(&item(app, "view-panels", "Hide Panels", None)?)
        .fullscreen()
        .build()?;

    let window = SubmenuBuilder::new(app, "Window").minimize().maximize().build()?;

    let mut help = SubmenuBuilder::new(app, "Help")
        .item(&item(app, "silvergrain-guide", "Silvergrain Guide", None)?)
        .item(&item(app, "surprise-lesson", "Surprise Me", None)?)
        .item(&item(app, "whats-new", "What’s New", None)?)
        .separator()
        .item(&item(app, COMMAND_BAR, "Search Commands…", Some("CmdOrCtrl+K"))?)
        .item(&item(app, "show-shortcuts", "Keyboard Shortcuts", None)?)
        .separator()
        .item(&item(app, "studio-intro", "Replay First Light…", None)?)
        .item(&item(app, "studio-guide", "Creative Studio Tutorials…", None)?);
    if std::env::var_os("ETCH_DEVELOPER").is_some() {
        help = help.separator().item(&item(app, NATIVE_VIEWPORT_TEST, "Developer: Native Viewport Test", None)?);
    }
    let help = help.build()?;

    Menu::with_items(app, &[&app_menu, &file, &edit, &photo, &view, &window, &help])
}

/// Menu checks follow confirmed app state, including a choice made in First Light.
#[tauri::command]
pub fn interface_menu(app: AppHandle, tactile: bool) -> Result<(), String> {
    let Some(menu) = app.menu() else { return Ok(()) };
    let Some(MenuItemKind::Submenu(view)) = menu.get("view") else { return Ok(()) };
    let Some(MenuItemKind::Submenu(options)) = view.get("appearance") else { return Ok(()) };
    for (id, checked) in [("interface-tactile", tactile), ("interface-classic", !tactile)] {
        if let Some(MenuItemKind::Check(item)) = options.get(id) {
            item.set_checked(checked).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Forwards a chosen menu item to the editor.
pub fn forward<R: Runtime>(app: &AppHandle<R>, id: &str) {
    if let Err(error) = app.emit(MENU_EVENT, id) {
        eprintln!("Silvergrain: could not forward menu item {id}: {error}");
    }
}
