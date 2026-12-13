//! Exercise Tauri's actual feed parser and signature verifier against localhost.
//! No installation step. No application credentials or remote release endpoints.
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
    let archive = fs::read(dir.join("Etch.app.tar.gz")).unwrap();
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
        let archive = |bytes: &[u8]| reply(&server, "/Etch.app.tar.gz", "200 OK", bytes);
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
            format!("http://{address}/Etch.app.tar.gz")
        );
        let received = update.download(|_, _| {}, || {}).await.unwrap();
        assert_eq!(received, payload);
        assert!(matches!(
            update.download(|_, _| {}, || {}).await,
            Err(Error::Minisign(_))
        ));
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
    let archive = fs::read(bundle.join("macos/Etch.app.tar.gz")).unwrap();
    let expected = format!(
        "https://github.com/Fateh-Alam/intaglio/releases/download/v{version}/Etch.app.tar.gz"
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
            json!(format!("http://{host}/Etch.app.tar.gz"));
        let bytes = archive.clone();
        thread::spawn(move || {
            reply(
                &server,
                "/latest.json",
                "200 OK",
                feed.to_string().as_bytes(),
            );
            reply(&server, "/Etch.app.tar.gz", "200 OK", &bytes);
        })
    });
    let mut context = mock_context(noop_assets());
    context.package_info_mut().version = "1.0.0-rc.2".parse().unwrap();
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
        let received = update.download(|_, _| {}, || {}).await.unwrap();
        assert!(
            received == archive,
            "installed updater received a different archive"
        );
    });
    if let Some(server) = server {
        server.join().unwrap();
    }
}
