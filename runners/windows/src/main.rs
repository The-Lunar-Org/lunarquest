#![cfg_attr(windows, windows_subsystem = "windows")]

//! Windows-only runner entry point.
//!
//! The implementation lives in `win_main` and is compiled only for Windows targets, so a
//! developer on macOS/Linux can still run `cargo check --all-targets` for the workspace.

#[cfg(windows)]
mod overlay;
#[cfg(windows)]
mod win_main;

#[cfg(windows)]
fn main() {
    win_main::run();
}

#[cfg(not(windows))]
fn main() {
    eprintln!("LunarQuest Windows runner must be built for a Windows target.");
    std::process::exit(2);
}
