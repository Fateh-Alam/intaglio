//! Keep document navigation in the main Mac webview inside the editor.
//! Finder opens arrive separately through RunEvent::Opened.

use tauri::{plugin, Runtime, Url};

pub(super) fn init<R: Runtime>(dev_url: Option<&Url>) -> plugin::TauriPlugin<R> {
    // The packaged config still includes devUrl. Match Tauri's runtime mode.
    let dev_url = dev_url.filter(|_| tauri::is_dev()).cloned();
    plugin::Builder::new("editor-navigation")
        .on_navigation(move |view, url| allows(view.label(), url, dev_url.as_ref()))
        .build()
}

fn allows(label: &str, url: &Url, dev_url: Option<&Url>) -> bool {
    if label != "main" {
        return true;
    }
    if !url.username().is_empty() || url.password().is_some() {
        return false;
    }
    // Compare the components explicitly. The custom tauri scheme has an opaque
    // URL origin, and WKWebView loads tauri://localhost directly on macOS.
    let local = match dev_url {
        Some(dev) => {
            matches!(dev.scheme(), "http" | "https")
                && url.scheme() == dev.scheme()
                && url.host_str() == dev.host_str()
                && url.port() == dev.port()
        }
        None => {
            url.scheme() == "tauri" && url.host_str() == Some("localhost") && url.port().is_none()
        }
    };
    // Match only the document path. Editor deep links use queries and fragments.
    local
        && matches!(
            url.path(),
            "/editor"
                | "/editor/"
                | "/editor/index.html"
                | "/native-viewport"
                | "/native-viewport/"
                | "/native-viewport/index.html"
        )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn editor_links_and_viewport_round_trip() {
        let editor = Url::parse("tauri://localhost/editor/?sample=1#k=keepsake").unwrap();
        let viewport = editor.join("/native-viewport/").unwrap();
        for url in [
            editor,
            viewport.join("/editor/").unwrap(),
            viewport.join("/editor?etchViewportBench=large").unwrap(),
            viewport.join("/editor/index.html").unwrap(),
            viewport.join("/native-viewport").unwrap(),
            viewport.join("/native-viewport/index.html").unwrap(),
            viewport,
        ] {
            assert!(allows("main", &url, None), "{url}");
        }
    }

    #[test]
    fn packaged_main_rejects_site_documents_and_foreign_origins() {
        for raw in [
            "tauri://localhost/",
            "tauri://localhost/index.html",
            "tauri://localhost/guide/",
            "tauri://localhost/changelog/?next=/editor/",
            "tauri://localhost/editor/../presets/",
            "tauri://localhost/editor/guide/",
            "tauri://localhost/editor%2Fguide/",
            "tauri://localhost/native-viewport-extra",
            "tauri://localhost.example/editor/",
            "tauri://user@localhost/editor/",
            "tauri://localhost:3000/editor/",
            "http://localhost:3000/editor/",
            "https://tauri.localhost/editor/",
            "file:///editor/",
            "about:blank",
        ] {
            let url = Url::parse(raw).unwrap();
            assert!(!allows("main", &url, None), "{url}");
            assert!(allows("other", &url, None), "{url}");
        }
    }

    #[test]
    fn development_uses_the_configured_origin_and_same_paths() {
        let dev = Url::parse("http://localhost:3389").unwrap();
        let allowed = |raw| allows("main", &dev.join(raw).unwrap(), Some(&dev));
        assert!(allowed("/editor/?choose=1"));
        assert!(allowed("/native-viewport/"));
        assert!(!allowed("/changelog/"));
        assert!(!allowed("https://localhost:3389/editor/"));
        assert!(!allowed("http://localhost:3000/editor/"));
        assert!(!allowed("http://127.0.0.1:3389/editor/"));
    }
}
