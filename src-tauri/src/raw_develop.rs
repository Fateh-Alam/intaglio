use tauri::ipc::{InvokeBody, Request, Response};

extern "C" {
    fn sg_depth(
        bytes: *const u8,
        length: usize,
        ctx: *mut std::ffi::c_void,
        sink: extern "C" fn(*mut std::ffi::c_void, *const u8, usize),
    ) -> i32;
    fn sg_develop(
        bytes: *const u8,
        length: usize,
        exposure: f32,
        temperature: f32,
        tint: f32,
        options: u8,
        ctx: *mut std::ffi::c_void,
        sink: extern "C" fn(*mut std::ffi::c_void, *const u8, usize),
    ) -> i32;
}
extern "C" fn receive(ctx: *mut std::ffi::c_void, data: *const u8, len: usize) {
    // SAFETY: sg_develop invokes this synchronously, with one exclusive Vec
    // and a live NSData, stack header or scanline for exactly len bytes.
    unsafe {
        (*ctx.cast::<Vec<u8>>()).extend_from_slice(std::slice::from_raw_parts(data, len));
    }
}
fn develop(bytes: &[u8], settings: [f32; 4]) -> Result<Vec<u8>, String> {
    if bytes.is_empty()
        || bytes.len() > 512 * 1024 * 1024
        || !settings.iter().all(|x| x.is_finite())
    {
        return Err("Invalid camera file.".into());
    }
    let mut output = Vec::new();
    // SAFETY: both buffers live through the synchronous call. The callee
    // neither stores their addresses nor invokes receive on another thread.
    let code = unsafe {
        sg_develop(
            bytes.as_ptr(),
            bytes.len(),
            settings[0],
            settings[1],
            settings[2],
            settings[3] as u8,
            std::ptr::from_mut(&mut output).cast(),
            receive,
        )
    };
    if code != 0 {
        return Err(format!("Apple RAW decoder unavailable ({code})."));
    }
    Ok(output)
}

#[tauri::command]
pub async fn raw_develop(request: Request<'_>) -> Result<Response, String> {
    let InvokeBody::Raw(packet) = request.body() else {
        return Err("Expected RAW bytes.".into());
    };
    let (head, data) = packet
        .split_at_checked(16)
        .ok_or("Missing development settings.")?;
    let settings =
        std::array::from_fn(|i| f32::from_le_bytes(head[4 * i..4 * i + 4].try_into().unwrap()));
    let bytes = data.to_vec();
    tauri::async_runtime::spawn_blocking(move || develop(&bytes, settings).map(Response::new))
        .await
        .map_err(|e| e.to_string())?
}

fn extract_depth(bytes: &[u8]) -> Result<Vec<u8>, String> {
    let mut output = Vec::new();
    // SAFETY: the call is synchronous and the output is exclusively borrowed.
    let code = unsafe {
        sg_depth(
            bytes.as_ptr(),
            bytes.len(),
            std::ptr::from_mut(&mut output).cast(),
            receive,
        )
    };
    if code != 0 {
        return Err("No usable camera depth was found. Choose an aligned grayscale map.".into());
    }
    Ok(output)
}

#[tauri::command]
pub async fn camera_depth(request: Request<'_>) -> Result<Response, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected a camera original.".into());
    };
    if bytes.is_empty() || bytes.len() > 128 * 1024 * 1024 {
        return Err("Choose an original up to 128 MB.".into());
    }
    let image = bytes.to_vec();
    tauri::async_runtime::spawn_blocking(move || extract_depth(&image).map(Response::new))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn unsupported_data_recovers() {
        assert!(develop(&[0; 64], [0.0; 4]).is_err());
        assert!(extract_depth(include_bytes!("../../public/parity/native-fixture.png")).is_err());
    }
    #[test]
    #[ignore = "requires a local camera original"]
    fn camera_file() {
        let path = std::env::var("SILVERGRAIN_RAW_FIXTURE").unwrap();
        let bytes = std::fs::read(path).unwrap();
        let image = develop(&bytes, [0.0; 4]).unwrap();
        let n = u32::from_le_bytes(image[..4].try_into().unwrap()) as usize;
        let meta: serde_json::Value = serde_json::from_slice(&image[4..4 + n]).unwrap();
        let w = meta["width"].as_u64().unwrap() as usize;
        let h = meta["height"].as_u64().unwrap() as usize;
        let pixels = &image[4 + n + (n % 2)..];
        assert_eq!(pixels.len(), w * h * 6);
        assert!(pixels.chunks_exact(2).any(|px| px[0] != px[1]));
        assert!(w.max(h)>=512);
        eprintln!("Decoded {w} x {h} linear RGB16 locally, as-shot {} K, tint {}",meta["temperature"],meta["tint"]);
        if std::env::var_os("SILVERGRAIN_TEST_RECOVERY").is_some(){
           let recovered=develop(&bytes,[0.0,4200.0,5.0,2.0]).unwrap();
           let clip=develop(&bytes,[0.0,4200.0,5.0,4.0]).unwrap();
           let tail=|buf:&Vec<u8>|buf.len()-w*h*6;
           assert_ne!(&recovered[tail(&recovered)..]==pixels,true);
           let delta=recovered[tail(&recovered)..].chunks_exact(2).zip(clip[tail(&clip)..].chunks_exact(2)).filter(|(a,b)|a!=b).count();
           eprintln!("Recovery changed {delta} samples");
        }
    }
}
