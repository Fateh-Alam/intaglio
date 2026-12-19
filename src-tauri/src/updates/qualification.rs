//! Tauri updater qualification. The default test uses a temporary key on localhost.
//! Signed release downloads and disposable offline installs are separate opt-in tests.
use serde_json::{json, Value};
use std::{
    fs,
    io::{BufRead, BufReader, Write},
    net::TcpListener,
    os::unix::fs::PermissionsExt,
    path::Path,
    process::Command,
    thread,
    time::Duration,
};
use tauri::test::{mock_builder, mock_context, noop_assets};
use tauri_plugin_updater::{Error, UpdaterExt};

fn fixture(port: u16) -> (Value, Vec<u8>) {
    let temp = tempfile::Builder::new()
        .permissions(fs::Permissions::from_mode(0o700))
        .tempdir()
        .unwrap();
    let script =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../scripts/preview-update-fixture.mjs");
    let dir = temp.path().canonicalize().unwrap();
    let generated = Command::new("node")
        .env_clear()
        .env("PATH", std::env::var_os("PATH").unwrap())
        .env("HOME", &dir)
        .current_dir(&dir)
        .arg(script)
        .arg(port.to_string())
        .output()
        .unwrap();
    assert!(
        generated.status.success(),
        "{}",
        String::from_utf8_lossy(&generated.stderr)
    );
    let metadata = serde_json::from_slice(&generated.stdout).unwrap();
    let archive = fs::read(dir.join("Silvergrain.app.tar.gz")).unwrap();
    temp.close().unwrap();
    (metadata, archive)
}

fn reply(listener: &TcpListener, path: &str, status: &str, body: &[u8]) {
    let (mut stream, remote) = listener.accept().unwrap();
    assert!(remote.ip().is_loopback());
    stream
        .set_read_timeout(Some(Duration::from_secs(5)))
        .unwrap();
    let mut lines = BufReader::new(&stream).lines();
    assert_eq!(
        lines.next().unwrap().unwrap(),
        format!("GET {path} HTTP/1.1")
    );
    for line in lines {
        if line.unwrap().is_empty() {
            break;
        }
    }
    write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    )
    .unwrap();
    stream.write_all(body).unwrap();
}

#[test]
fn signed_feed_accepts_only_intact_bytes_and_matching_version() {
    let server = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = server.local_addr().unwrap();
    let (fixture, payload) = fixture(address.port());
    let mut context = mock_context(noop_assets());
    context.package_info_mut().version = "1.0.0".parse().unwrap();
    context.config_mut().plugins.0.insert(
        "updater".into(),
        json!({
            "pubkey": fixture["pubkey"],
            "endpoints": [format!("http://{address}/latest.json")],
            "dangerousInsecureTransportProtocol": true
        }),
    );
    let app = mock_builder()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .build(context)
        .unwrap();
    let updater = app
        .updater_builder()
        .target("darwin-aarch64")
        .timeout(Duration::from_secs(5))
        .no_proxy()
        .build()
        .unwrap();
    let original = payload.clone();
    let responses = thread::spawn(move || {
        let manifest = &fixture["manifest"];
        let mut current = manifest.clone();
        current["version"] = json!("1.0.0");
        let mut forged = manifest.clone();
        forged["version"] = json!("3.0.0");
        let feed = |status: &str, bytes: &[u8]| reply(&server, "/latest.json", status, bytes);
        let archive = |bytes: &[u8]| reply(&server, "/Silvergrain.app.tar.gz", "200 OK", bytes);
        feed("204 No Content", b"");
        feed("200 OK", current.to_string().as_bytes());
        feed("404 Not Found", b"");
        feed("200 OK", b"not JSON");
        feed("200 OK", manifest.to_string().as_bytes());
        archive(&original);
        archive(b"altered download");
        feed("200 OK", forged.to_string().as_bytes());
        archive(&original);
    });

    tauri::async_runtime::block_on(async {
        assert!(updater.check().await.unwrap().is_none());
        assert!(updater.check().await.unwrap().is_none());
        assert!(matches!(updater.check().await, Err(Error::ReleaseNotFound)));
        assert!(updater.check().await.is_err());

        let mut update = updater.check().await.unwrap().unwrap();
        assert_eq!(update.version, "2.0.0");
        assert_eq!(
            update.download_url.as_str(),
            format!("http://{address}/Silvergrain.app.tar.gz")
        );
        let tracker = super::Tracker::default();
        let received = {
            let flight = tracker.begin(true, |_| {}).unwrap();
            let bytes = flight.download(&update).await.unwrap().unwrap();
            assert_eq!(serde_json::to_value(tracker.snapshot()).unwrap(), json!({
                "phase":"verifying", "version":"2.0.0", "received":payload.len(), "total":payload.len()
            }));
            bytes
        };
        assert_eq!(received, payload);
        {
            let flight = tracker.begin(true, |_| {}).unwrap();
            assert!(matches!(
                flight.download(&update).await,
                Some(Err(Error::Minisign(_)))
            ));
            assert_eq!(tracker.snapshot(), super::Progress::default());
            assert!(!flight.installing());
        }
        update.signature = "invalid!".into();
        assert!(update.verify(&received).is_err());
        let forged = updater.check().await.unwrap().unwrap();
        assert_eq!(forged.version, "3.0.0");
        assert_eq!(forged.download_url, update.download_url);
        assert!(matches!(
            forged.download(|_, _| {}, || {}).await,
            Err(Error::SignedVersionMismatch { .. })
        ));
    });
    responses.join().unwrap();
}

/// Compare the local production archive with the signed bytes an older
/// installation sees. Never invoke the updater's install or restart methods.
#[test]
#[ignore = "requires a signed desktop:build and an explicitly selected feed"]
fn verify_release_download_without_installing() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let config: Value = serde_json::from_str(include_str!("../../tauri.conf.json")).unwrap();
    let mut plugin = config["plugins"]["updater"].clone();
    let bundle = root.join("target/release/bundle");
    let manifest = fs::read(bundle.join("latest.json")).unwrap();
    let mut feed: Value = serde_json::from_slice(&manifest).unwrap();
    let version = feed["version"].as_str().unwrap().to_owned();
    let archive = fs::read(bundle.join("macos/Silvergrain.app.tar.gz")).unwrap();
    let expected = format!(
        "https://github.com/Fateh-Alam/intaglio/releases/download/v{version}/Silvergrain.app.tar.gz"
    );
    assert_eq!(feed["platforms"]["darwin-aarch64"]["url"], expected);
    let local = match std::env::var("ETCH_CHECK_FEED").as_deref() {
        Ok("local") => true,
        Ok("live") => false,
        _ => panic!("set ETCH_CHECK_FEED to local or live"),
    };
    let server = local.then(|| {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let host = server.local_addr().unwrap();
        plugin["endpoints"] = json!([format!("http://{host}/latest.json")]);
        plugin["dangerousInsecureTransportProtocol"] = json!(true);
        feed["platforms"]["darwin-aarch64"]["url"] =
            json!(format!("http://{host}/Silvergrain.app.tar.gz"));
        let bytes = archive.clone();
        thread::spawn(move || {
            reply(
                &server,
                "/latest.json",
                "200 OK",
                feed.to_string().as_bytes(),
            );
            reply(&server, "/Silvergrain.app.tar.gz", "200 OK", &bytes);
        })
    });
    let mut context = mock_context(noop_assets());
    context.package_info_mut().version = "1.0.0-rc.14".parse().unwrap();
    context
        .config_mut()
        .plugins
        .0
        .insert("updater".into(), plugin);
    let app = mock_builder()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .build(context)
        .unwrap();
    let mut builder = app
        .updater_builder()
        .target("darwin-aarch64")
        .timeout(Duration::from_secs(120));
    if local {
        builder = builder.no_proxy();
    }
    let updater = builder.build().unwrap();
    tauri::async_runtime::block_on(async {
        let update = updater
            .check()
            .await
            .unwrap()
            .expect("no new release offered");
        assert_eq!(update.version, version);
        if !local {
            assert_eq!(update.download_url.as_str(), expected);
        }
        let tracker = super::Tracker::default();
        let flight = tracker.begin(true, |_| {}).unwrap();
        let received = flight.download(&update).await.unwrap().unwrap();
        let verified = serde_json::to_value(tracker.snapshot()).unwrap();
        assert_eq!(verified["phase"], "verifying");
        assert_eq!(verified["received"], archive.len());
        assert_eq!(verified["version"], version);
        if !verified["total"].is_null() {
            assert_eq!(verified["total"], archive.len());
        }
        assert!(
            received == archive,
            "installed updater received a different archive"
        );
    });
    if let Some(server) = server {
        server.join().unwrap();
    }
}

/// Use a fresh test process so Tauri's own staging and backup directories
/// also live inside the sandbox, without changing TMPDIR for other tests.
#[test]
#[ignore = "requires ETCH_CHECK_FEED=local and a signed Silvergrain build"]
fn verify_release_install_in_disposable_bundles() {
    assert_eq!(std::env::var("ETCH_CHECK_FEED").as_deref(), Ok("local"));
    const CHILD: &str = "SILVERGRAIN_INSTALL_TEST_ROOT";
    if let Some(root) = std::env::var_os(CHILD) {
        let root = Path::new(&root);
        assert_eq!(root.parent(), Some(Path::new("/private/tmp")));
        assert!(root
            .file_name()
            .unwrap()
            .to_str()
            .unwrap()
            .starts_with("silvergrain-install-"));
        assert_eq!(root.canonicalize().unwrap(), root);
        assert_eq!(std::env::current_dir().unwrap(), root);
        assert_eq!(std::env::temp_dir().canonicalize().unwrap(), root);
        assert_eq!(root.metadata().unwrap().permissions().mode() & 0o777, 0o700);
        let staging = tempfile::tempdir_in(root).unwrap();
        check_disposable_installs(staging.path());
        fs::create_dir(root.join("verified")).unwrap();
        return;
    }

    let temp = tempfile::Builder::new()
        .prefix("silvergrain-install-")
        .permissions(fs::Permissions::from_mode(0o700))
        .tempdir_in("/private/tmp")
        .unwrap();
    let root = temp.path().canonicalize().unwrap();
    // Only re-enter this ignored test in the Cargo test binary, never the app.
    let status = Command::new(std::env::current_exe().unwrap())
        .args([
            "--ignored",
            "--exact",
            "--nocapture",
            "updates::qualification::verify_release_install_in_disposable_bundles",
        ])
        .env_clear()
        .env("PATH", "/usr/bin:/bin:/usr/sbin:/sbin")
        .env("HOME", &root)
        .env("TMPDIR", &root)
        .env(CHILD, &root)
        .env("ETCH_CHECK_FEED", "local")
        .current_dir(&root)
        .status()
        .unwrap();
    assert!(status.success());
    assert!(root.join("verified").is_dir(), "the child test did not run");
    temp.close().unwrap();
}

// Reject links and non-bundle paths before handing any bytes to the installer.
fn check_bundle_archive(path: &Path) {
    for options in ["-tzf", "-tvzf"] {
        let list = Command::new("/usr/bin/tar")
            .arg(options)
            .arg(path)
            .output()
            .unwrap();
        assert!(list.status.success() && !list.stdout.is_empty());
        for entry in std::str::from_utf8(&list.stdout).unwrap().lines() {
            if options == "-tvzf" {
                assert!(entry.starts_with('-') || entry.starts_with('d'));
            } else {
                let name = Path::new(entry);
                assert!(name.starts_with("Silvergrain.app"));
                assert!(name
                    .components()
                    .all(|part| matches!(part, std::path::Component::Normal(_))));
            }
        }
    }
}

fn check_disposable_installs(scratch: &Path) {
    use std::os::unix::fs::MetadataExt;
    let project = Path::new(env!("CARGO_MANIFEST_DIR"));
    let bundle = project.join("target/release/bundle");
    let mut feed: Value =
        serde_json::from_slice(&fs::read(bundle.join("latest.json")).unwrap()).unwrap();
    let package: Value = serde_json::from_str(include_str!("../../../package.json")).unwrap();
    assert_eq!(feed["version"], package["version"]);
    let archive = fs::read(bundle.join("macos/Silvergrain.app.tar.gz")).unwrap();
    let cached = scratch.join("Silvergrain.app.tar.gz");
    fs::write(&cached, &archive).unwrap();

    // restore_update uses local metadata and requires the signature to bind
    // the announced version. No HTTP requests, installer launch or restart.
    let config: Value = serde_json::from_str(include_str!("../../tauri.conf.json")).unwrap();
    let mut plugin = config["plugins"]["updater"].clone();
    plugin["endpoints"] = json!(["https://127.0.0.1:1/latest.json"]);
    feed["platforms"]["darwin-aarch64"]["url"] =
        json!("https://127.0.0.1:1/Silvergrain.app.tar.gz");
    let mut context = mock_context(noop_assets());
    context.package_info_mut().version = "1.0.0-rc.14".parse().unwrap();
    context
        .config_mut()
        .plugins
        .0
        .insert("updater".into(), plugin);
    let app = mock_builder()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .build(context)
        .unwrap();

    let old = scratch.join("Etch.app");
    let new = scratch.join("Silvergrain.app");
    let marker = old.join("Contents/MacOS/etch-desktop");
    fs::create_dir_all(marker.parent().unwrap()).unwrap();
    fs::write(&marker, b"Etch 1.0.0-rc.10").unwrap();
    fs::set_permissions(&marker, fs::Permissions::from_mode(0o755)).unwrap();

    // The first install replaces the old bundle in place. Then put that
    // verified Silvergrain bundle under its new Finder name and simulate a
    // subsequent update with the same signed bytes and mock previous version.
    for (target, binary) in [(&old, "etch-desktop"), (&new, "Silvergrain")] {
        if target == &new {
            fs::rename(&old, &new).unwrap();
        }
        let executable = target.join("Contents/MacOS").join(binary);
        assert_eq!(target.parent(), Some(scratch));
        assert_eq!(executable.canonicalize().unwrap(), executable);
        let destination = tauri_plugin_updater::extract_path_from_executable(&executable).unwrap();
        assert_eq!(destination.as_path(), target.as_path());
        let previous = executable.metadata().unwrap().ino();
        let updater = app
            .updater_builder()
            .target("darwin-aarch64")
            .executable_path(&executable)
            .no_proxy()
            .build()
            .unwrap();
        let update = updater
            .restore_update(feed.clone())
            .unwrap()
            .expect("expected a newer build");
        update.verify(&archive).unwrap();
        if target == &old {
            check_bundle_archive(&cached);
        }
        update.install(&archive).unwrap();

        check_installed_bundle(target, &update.version, project, previous);
    }
}

fn check_installed_bundle(target: &Path, version: &str, project: &Path, previous: u64) {
    use std::os::unix::fs::MetadataExt;
    let contents = target.join("Contents");
    let installed = contents.join("MacOS/Silvergrain");
    assert_eq!(installed.canonicalize().unwrap(), installed);
    let meta = installed.metadata().unwrap();
    assert!(meta.is_file() && meta.permissions().mode() & 0o111 != 0);
    assert_ne!(
        meta.ino(),
        previous,
        "the installer did not replace the binary"
    );
    assert!(!contents.join("MacOS/etch-desktop").exists());
    let plist = Command::new("/usr/bin/plutil")
        .args(["-convert", "json", "-o", "-"])
        .arg(contents.join("Info.plist"))
        .output()
        .unwrap();
    assert!(plist.status.success());
    let info: Value = serde_json::from_slice(&plist.stdout).unwrap();
    for key in ["CFBundleName", "CFBundleExecutable"] {
        assert_eq!(info[key], "Silvergrain", "{key}");
    }
    // The unlocalized key matches the legacy install path. Check both
    // Finder's filename policy and the actual app name via Foundation.
    assert_eq!(info["CFBundleDisplayName"], "Etch");
    let localized = Command::new("/usr/bin/swift")
        .args(["-e", r#"
            import Foundation
            let path = CommandLine.arguments.last!
            precondition(Bundle(path: path)?.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String == "Silvergrain")
            let name = FileManager.default.displayName(atPath: path)
            precondition(name == "Silvergrain" || name == "Silvergrain.app", name)
            print("Verified", name, "on disk at", path)
        "#]).arg(target).status().unwrap();
    assert!(localized.success());
    assert_eq!(info["CFBundleIdentifier"], "com.fatehalam.etch");
    assert_eq!(info["CFBundleShortVersionString"], version);
    assert_eq!(info["CFBundleVersion"], version);
    assert_eq!(info["CFBundleIconFile"], "icon.icns");
    let icon = fs::read(contents.join("Resources/icon.icns")).unwrap();
    assert!(
        icon.starts_with(b"icns") && icon == fs::read(project.join("icons/icon.icns")).unwrap()
    );
    assert!(Command::new("/usr/bin/codesign")
        .args(["--verify", "--deep", "--strict", "--verbose=2"])
        .arg(target)
        .status()
        .unwrap()
        .success());
}
