//! Windows PE metadata for the standalone runner.
//!
//! A tiny unsigned GUI executable with no `VERSIONINFO` and no manifest is a classic machine
//! learning false-positive shape. This build script embeds:
//!   * a complete `VERSIONINFO` resource (product, company, description, copyright, versions),
//!   * an `asInvoker` application manifest (no elevation, no uiAccess), and
//!   * standard DPI/long-path compatibility declarations.
//!
//! Native MSVC builds use `tauri-winres` (the maintained fork already in the desktop graph).
//! GNU cross builds fall back to `windres` with a plain `.rc` file, and non-Windows hosts skip
//! the resource entirely so `cargo check --all-targets` still works everywhere.

use std::path::PathBuf;
use std::process::Command;

const COMPANY: &str = "The Lunar Org";
const PRODUCT: &str = "LunarQuest";
const DESCRIPTION: &str = "LunarQuest Game Runner";
const INTERNAL_NAME: &str = "lunarquest-runner";
const ORIGINAL_FILENAME: &str = "lunarquest-runner-windows.exe";
const COPYRIGHT: &str = "Copyright (C) 2026 The Lunar Org";

fn manifest_path() -> PathBuf {
    PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap_or_default())
        .join("runner-manifest.xml")
}

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=runner-manifest.xml");

    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }

    let version = std::env::var("CARGO_PKG_VERSION").unwrap_or_else(|_| "0.0.0".to_string());
    let mut parts = version.split('.').map(|part| part.parse::<u32>().unwrap_or(0));
    let major = parts.next().unwrap_or(0);
    let minor = parts.next().unwrap_or(0);
    let patch = parts.next().unwrap_or(0);
    let packed = ((major as u64) << 48) | ((minor as u64) << 32) | ((patch as u64) << 16);
    // Only the native MSVC branch consumes the packed integer.
    #[cfg(not(windows))]
    let _ = packed;

    let target_env = std::env::var("CARGO_CFG_TARGET_ENV").unwrap_or_default();
    if target_env == "msvc" {
        #[cfg(windows)]
        {
            match compile_msvc_resource(&version, packed) {
                Ok(()) => return,
                Err(error) => {
                    // Never fail the build on metadata: a missing resource compiler is a
                    // packaging problem, but shipping with a warning is safer than no binary.
                    println!("cargo:warning=Windows VERSIONINFO could not be embedded: {error}");
                    return;
                }
            }
        }
    }

    compile_gnu_resource(&version, major, minor, patch);
}

/// Native Windows host + MSVC target: let `tauri-winres` locate `rc.exe` in the Windows SDK.
#[cfg(windows)]
fn compile_msvc_resource(version: &str, packed: u64) -> Result<(), String> {
    use tauri_winres::{VersionInfo, WindowsResource};

    let mut resource = WindowsResource::new();
    resource
        .set("CompanyName", COMPANY)
        .set("FileDescription", DESCRIPTION)
        .set("FileVersion", version)
        .set("InternalName", INTERNAL_NAME)
        .set("LegalCopyright", COPYRIGHT)
        .set("OriginalFilename", ORIGINAL_FILENAME)
        .set("ProductName", PRODUCT)
        .set("ProductVersion", version)
        .set_manifest_file(manifest_path().to_string_lossy().as_ref())
        .set_version_info(VersionInfo::FILEVERSION, packed)
        .set_version_info(VersionInfo::PRODUCTVERSION, packed);

    resource
        .compile()
        .map_err(|error| format!("tauri-winres failed: {error}"))
}

/// GNU target (including a macOS cross build): generate a complete `.rc` and call `windres`.
fn compile_gnu_resource(version: &str, major: u32, minor: u32, patch: u32) {
    let out_dir = match std::env::var("OUT_DIR") {
        Ok(dir) => PathBuf::from(dir),
        Err(_) => return,
    };
    let manifest = manifest_path().to_string_lossy().replace('\\', "/");
    let rc_path = out_dir.join("runner_version.rc");
    let obj_path = out_dir.join("runner_version.o");

    let rc = format!(
        r#"#include <winver.h>
1 VERSIONINFO
 FILEVERSION {major},{minor},{patch},0
 PRODUCTVERSION {major},{minor},{patch},0
 FILEFLAGSMASK 0x3fL
 FILEFLAGS 0x0L
 FILEOS 0x40004L
 FILETYPE 0x1L
 FILESUBTYPE 0x0L
BEGIN
  BLOCK "StringFileInfo"
  BEGIN
    BLOCK "040904b0"
    BEGIN
      VALUE "CompanyName", "{COMPANY}\0"
      VALUE "FileDescription", "{DESCRIPTION}\0"
      VALUE "FileVersion", "{version}\0"
      VALUE "InternalName", "{INTERNAL_NAME}\0"
      VALUE "LegalCopyright", "{COPYRIGHT}\0"
      VALUE "OriginalFilename", "{ORIGINAL_FILENAME}\0"
      VALUE "ProductName", "{PRODUCT}\0"
      VALUE "ProductVersion", "{version}\0"
    END
  END
  BLOCK "VarFileInfo"
  BEGIN
    VALUE "Translation", 0x409, 1200
  END
END
1 24 "{manifest}"
"#
    );

    if std::fs::write(&rc_path, rc).is_err() {
        println!("cargo:warning=could not write the runner VERSIONINFO source");
        return;
    }

    let windres = std::env::var("WINDRES").unwrap_or_else(|_| "x86_64-w64-mingw32-windres".to_string());
    let compiled = Command::new(&windres)
        .args(["-O", "coff", "-i"])
        .arg(&rc_path)
        .arg("-o")
        .arg(&obj_path)
        .status();

    match compiled {
        Ok(status) if status.success() => {
            println!("cargo:rustc-link-arg={}", obj_path.display());
        }
        _ => {
            println!(
                "cargo:warning={windres} unavailable; runner will ship without PE VERSIONINFO"
            );
        }
    }
}
