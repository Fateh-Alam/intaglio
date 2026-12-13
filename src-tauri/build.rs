fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        embed_app_icons();
        println!("cargo:rerun-if-changed=src/raw_develop.m");
        cc::Build::new().file("src/raw_develop.m").flag("-fobjc-arc").flag("-fblocks").compile("silvergrain_raw");
        for framework in ["CoreImage","Metal","ImageIO","CoreGraphics","Foundation"] {
            println!("cargo:rustc-link-lib=framework={framework}");
        }
    }
    tauri_build::build()
}

// The frontend and the native picker share one ordered list. Only artwork
// named in the manifest can enter the binary. No runtime paths come from IPC.
fn embed_app_icons() {
    use std::{collections::HashSet, env, fs, path::PathBuf};

    println!("cargo:rerun-if-changed=app-icons.json");
    let rows: Vec<serde_json::Value> =
        serde_json::from_slice(&fs::read("app-icons.json").expect("read app-icons.json"))
            .expect("expected a list of Silvergrain app icons");
    assert!(!rows.is_empty(), "the first icon must be the bundled default");
    let mut ids = HashSet::new();
    let mut table = String::from("&[\n");
    for row in &rows {
        let id = row["id"].as_str().expect("expected an app icon id");
        assert!(
            !id.is_empty() && id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-'),
            "invalid app icon id: {id}"
        );
        assert!(ids.insert(id), "duplicate app icon id: {id}");
        let path = format!("app-icons/{id}.png");
        println!("cargo:rerun-if-changed={path}");
        assert!(std::path::Path::new(&path).is_file(), "missing {path}");
        table.push_str(&format!(
            r#"    ("{id}", include_bytes!(concat!(env!("CARGO_MANIFEST_DIR"), "/{path}"))),"#
        ));
        table.push('\n');
    }
    table.push(']');
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    fs::write(out.join("app_icons.rs"), table).expect("embed Silvergrain icons");
}
