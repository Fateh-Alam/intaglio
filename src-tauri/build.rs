fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=src/raw_develop.m");
        cc::Build::new().file("src/raw_develop.m").flag("-fobjc-arc").flag("-fblocks").compile("silvergrain_raw");
        for framework in ["CoreImage","Metal","ImageIO","CoreGraphics","Foundation"] {
            println!("cargo:rustc-link-lib=framework={framework}");
        }
    }
    tauri_build::build()
}
