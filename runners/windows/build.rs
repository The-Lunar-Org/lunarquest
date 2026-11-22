//! Embeds a complete Win32 `VERSIONINFO` resource into the Windows runner so unsigned
//! `.exe` heuristics (Chrome Safe Browsing / SmartScreen) see a legitimate publisher,
//! product, and copyright instead of a nameless binary.
//!
//! The version is pulled from `CARGO_PKG_VERSION`, so bumping the crate keeps the PE
//! metadata in lock-step. Compilation is skipped off-Windows, and skipped with a warning
//! when `windres` is unavailable, so cross builds never break.

use std::path::PathBuf;
use std::process::Command;

fn main() {
    println!("cargo:rerun-if-changed=build.rs");

    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }

    let version = std::env::var("CARGO_PKG_VERSION").unwrap_or_else(|_| "0.0.0".to_string());
    let mut parts = version.split('.').map(|part| part.parse::<u32>().unwrap_or(0));
    let major = parts.next().unwrap_or(0);
    let minor = parts.next().unwrap_or(0);
    let patch = parts.next().unwrap_or(0);

    let out_dir = PathBuf::from(std::env::var("OUT_DIR").expect("OUT_DIR is set"));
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
      VALUE "CompanyName", "The Lunar Org\0"
      VALUE "FileDescription", "LunarQuest Game Runner\0"
      VALUE "FileVersion", "{version}\0"
      VALUE "InternalName", "lunarquest-runner\0"
      VALUE "LegalCopyright", "Copyright (C) 2026 The Lunar Org (https://github.com/The-Lunar-Org)\0"
      VALUE "OriginalFilename", "lunarquest-runner.exe\0"
      VALUE "ProductName", "LunarQuest\0"
      VALUE "ProductVersion", "{version}\0"
    END
  END
  BLOCK "VarFileInfo"
  BEGIN
    VALUE "Translation", 0x409, 1200
  END
END
"#
    );

    if std::fs::write(&rc_path, rc).is_err() {
        println!("cargo:warning=could not write runner VERSIONINFO resource");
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
            println!("cargo:warning=windres unavailable; embedding no Windows VERSIONINFO");
        }
    }
}
