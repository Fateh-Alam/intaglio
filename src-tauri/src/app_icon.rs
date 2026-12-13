//! AppKit overrides the running application's Dock icon. Finder continues to
//! use the signed bundle icon, and updates never need to alter a bundle file.

use objc2::{AllocAnyThread, MainThreadMarker};
use objc2_app_kit::{NSApplication, NSImage};
use objc2_foundation::{NSData, NSString, NSUserDefaults};

type Icon = (&'static str, &'static [u8]);
static ICONS: &[Icon] = include!(concat!(env!("OUT_DIR"), "/app_icons.rs"));
const PREFERENCE: &str = "SilvergrainDockIcon";

fn lookup(id: &str) -> Option<Icon> {
    ICONS.iter().copied().find(|(name, _)| *name == id)
}

fn selected(saved: Option<&str>) -> Icon {
    saved.and_then(lookup).unwrap_or(ICONS[0])
}

fn preference() -> Icon {
    // The standard domain follows the bundle identifier, keeping each preview
    // separate from the production editor and from the other previews.
    let saved = NSUserDefaults::standardUserDefaults()
        .stringForKey(&NSString::from_str(PREFERENCE))
        .map(|value| value.to_string());
    selected(saved.as_deref())
}

fn apply((id, png): Icon) -> Result<(), String> {
    let main = MainThreadMarker::new().ok_or("The Dock icon needs the main thread.")?;
    let image = if id == ICONS[0].0 {
        None
    } else {
        let data = NSData::with_bytes(png);
        let image = NSImage::initWithData(NSImage::alloc(), &data)
            .filter(|image| image.isValid())
            .ok_or("Silvergrain could not read that Dock icon.")?;
        Some(image)
    };
    let app = NSApplication::sharedApplication(main);
    // SAFETY: AppKit declares applicationIconImage null_resettable. Passing
    // nil restores the bundle image. Otherwise AppKit retains the NSImage.
    unsafe { app.setApplicationIconImage(image.as_deref()) };
    Ok(())
}

pub fn restore() {
    let icon = preference();
    if icon.0 != ICONS[0].0 {
        if let Err(error) = apply(icon) {
            eprintln!("Silvergrain could not restore the Dock icon. {error}");
        }
    }
}

#[tauri::command]
pub fn current_app_icon() -> String {
    preference().0.to_owned()
}

#[tauri::command]
pub fn set_app_icon(id: String) -> Result<String, String> {
    let icon = lookup(&id).ok_or("That Dock icon is unavailable.")?;
    apply(icon)?;
    let defaults = NSUserDefaults::standardUserDefaults();
    let key = NSString::from_str(PREFERENCE);
    if icon.0 == ICONS[0].0 {
        defaults.removeObjectForKey(&key);
    } else {
        let value = NSString::from_str(icon.0);
        // SAFETY: NSString is a property-list value accepted by NSUserDefaults.
        unsafe { defaults.setObject_forKey(Some(&value), &key) };
    }
    Ok(id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_registered_ids_can_override_the_default() {
        assert_eq!(selected(None).0, "edgeprint");
        for id in ["", "removed", "../iris", "iris.png", "IRIS", "iris\0"] {
            assert!(lookup(id).is_none());
            assert_eq!(selected(Some(id)).0, ICONS[0].0);
        }
        for &(id, png) in ICONS {
            assert_eq!(selected(Some(id)).0, id);
            let image = image::load_from_memory_with_format(png, image::ImageFormat::Png)
                .unwrap_or_else(|err| panic!("invalid icon {id}: {err}"));
            assert_eq!(image.width(), image.height(), "non-square icon {id}");
        }
    }

    // libtest runs each test on a worker. Use a standalone main-thread
    // AppKit process for this probe. It has no Silvergrain bundle identifier
    // and never calls either preference method or launches the editor.
    #[test]
    #[ignore = "requires a local Mac desktop session and the Swift interpreter"]
    fn dock_icon_smoke() {
        use std::{fs, process::Command};

        let tmp = tempfile::tempdir().unwrap();
        let script = tmp.path().join("check.swift");
        fs::write(
            &script,
            r#"
import AppKit
precondition(Thread.isMainThread)
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
for path in CommandLine.arguments.dropFirst() {
    let image = NSImage(data: try Data(contentsOf: URL(fileURLWithPath: path)))!
    precondition(image.isValid)
    app.applicationIconImage = image
    precondition(app.applicationIconImage?.isValid == true)
    app.applicationIconImage = nil
}
"#,
        )
        .unwrap();
        let mut swift = Command::new("/usr/bin/swift");
        swift
            .arg(script)
            .env("HOME", tmp.path())
            .env("CFFIXED_USER_HOME", tmp.path());
        for &(id, png) in &ICONS[1..] {
            let path = tmp.path().join(format!("{id}.png"));
            fs::write(&path, png).unwrap();
            swift.arg(path);
        }
        assert!(swift.status().unwrap().success());
    }
}
