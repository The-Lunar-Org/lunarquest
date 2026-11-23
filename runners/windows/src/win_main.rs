#![allow(clippy::too_many_arguments)]

//! Windows runner HUD.
//!
//! Rendering modes:
//!   * `minimal`  — the original GDI card (unchanged, hard fallback).
//!   * `themed`   — the same card over the game art passed by the parent app.
//!   * `animated` — themed plus a 30 fps render loop (pulse, shimmer).
//!   * `card`     — frameless per-pixel-alpha rounded card pushed with `UpdateLayeredWindow`.
//!
//! `auto` resolves at startup from core count, AC power, remote-session state and a measured
//! frame-time budget, so a low-power machine degrades to `themed` (or `minimal`) by itself.

use std::ffi::OsStr;
use std::iter::once;
use std::os::windows::ffi::OsStrExt;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU32, AtomicU8, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM};
use windows_sys::Win32::Graphics::Dwm::DwmSetWindowAttribute;
use windows_sys::Win32::Graphics::Gdi::{
    BeginPaint, BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, CreateDIBSection, CreateFontW,
    CreateSolidBrush, DeleteDC, DeleteObject, EndPaint, FillRect, InvalidateRect, ScreenToClient,
    SelectObject,
    SetBkMode, SetTextAlign, SetTextColor, TextOutW, BITMAPINFO, BITMAPINFOHEADER, BI_RGB,
    BLENDFUNCTION, DIB_RGB_COLORS, HDC, HFONT, PAINTSTRUCT, SRCCOPY, AC_SRC_ALPHA, AC_SRC_OVER,
};
use windows_sys::Win32::System::LibraryLoader::{
    GetModuleHandleW, SetDefaultDllDirectories, LOAD_LIBRARY_SEARCH_SYSTEM32,
};
use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use windows_sys::Win32::System::SystemInformation::{GetSystemInfo, SYSTEM_INFO};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetClientRect,
    GetMessageW, GetSystemMetrics, MessageBoxW, PostMessageW, PostQuitMessage, RegisterClassExW,
    SetTimer, ShowWindow, SystemParametersInfoW, TranslateMessage,
    UpdateLayeredWindow, HTCAPTION, HTCLIENT, MSG, SM_REMOTESESSION, SW_MINIMIZE,
    SW_SHOWNOACTIVATE, ULW_ALPHA, WM_APP, WM_CLOSE, WM_DESTROY, WM_ERASEBKGND, WM_LBUTTONUP,
    WM_NCHITTEST, WM_PAINT, WM_TIMER, WNDCLASSEXW, WS_EX_APPWINDOW, WS_EX_LAYERED,
    WS_OVERLAPPEDWINDOW, WS_POPUP,
};

use crate::overlay::{Art, Gdi, HudState, Scene};

const WINDOW_W: i32 = 380;
const WINDOW_H: i32 = 175;
const SPI_GET_WORKAREA: u32 = 0x0030;
const DEFAULT_DURATION: u32 = 15 * 60;
const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
const IDYES: i32 = 6;
const MB_YESNO: u32 = 0x0000_0004;
const MB_ICONQUESTION: u32 = 0x0000_0020;

const BG: u32 = 0x000B0909; // #09090B
const CARD: u32 = 0x000C0C0E; // #0C0C0E
const CARD_BORDER: u32 = 0x001B1818; // #18181B
const TOP_HIGHLIGHT: u32 = 0x002A2A2D;
const TEXT_MUTED: u32 = 0x005B5B60;
const TEXT_SECONDARY: u32 = 0x00AAA1A1; // #A1A1AA
const TEXT_PRIMARY: u32 = 0x00FAFAFA;
const TRACK: u32 = 0x002A2727; // #27272A
const WHITE: u32 = 0x00FFFFFF;
const SUCCESS: u32 = 0x0099D334; // #34D399
const DOT: u32 = 0x00E7E7E7;

const WM_APP_RECREATE: u32 = WM_APP + 1;
const GOVERNOR_FRAMES: u32 = 90;
const FRAME_BUDGET_MICROS: u64 = 12_000;
const ANIMATED_INTERVAL_MS: u32 = 33;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Requested {
    Minimal,
    Themed,
    Animated,
    Card,
    Auto,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Effective {
    Minimal,
    Themed,
    Animated,
    Card,
}

impl Effective {
    fn code(self) -> u8 {
        match self {
            Effective::Minimal => 0,
            Effective::Themed => 1,
            Effective::Animated => 2,
            Effective::Card => 3,
        }
    }

    fn from_code(value: u8) -> Self {
        match value {
            1 => Effective::Themed,
            2 => Effective::Animated,
            3 => Effective::Card,
            _ => Effective::Minimal,
        }
    }
}

struct RunnerConfig {
    title: String,
    exec_name: String,
    duration_secs: u32,
    style: Requested,
    art: Option<PathBuf>,
}

struct RenderState {
    _gdi: Option<Gdi>,
    scene: Option<Scene>,
    art: Option<Art>,
}

// GDI+ objects are only ever touched on the UI thread. `OnceLock` requires the static to be
// Send + Sync, and every field is an opaque pointer handle, so the unsafe markers are safe here.
unsafe impl Send for RenderState {}
unsafe impl Sync for RenderState {}

struct CardSurface {
    mem_dc: HDC,
    _dib: isize,
    bits: usize,
    width: i32,
    height: i32,
}

static CONFIG: OnceLock<RunnerConfig> = OnceLock::new();
static START: OnceLock<Instant> = OnceLock::new();
static RENDER: OnceLock<RenderState> = OnceLock::new();
static CARD_SURFACE: OnceLock<CardSurface> = OnceLock::new();
static GOVERNOR: OnceLock<Mutex<(u32, u64)>> = OnceLock::new();
static STYLE_CODE: AtomicU8 = AtomicU8::new(0);
static RECREATE_CODE: AtomicU8 = AtomicU8::new(0);
static FRAME: AtomicU32 = AtomicU32::new(0);

fn to_wide_str(val: &str) -> Vec<u16> {
    OsStr::new(val).encode_wide().chain(once(0)).collect()
}

fn arg_value(args: &[String], keys: &[&str]) -> Option<String> {
    let mut index = 1;
    while index < args.len() {
        if keys.contains(&args[index].as_str()) && index + 1 < args.len() {
            return Some(args[index + 1].clone());
        }
        index += 1;
    }
    None
}

fn parse_style(raw: &str) -> Requested {
    match raw.trim().to_ascii_lowercase().as_str() {
        "minimal" | "min" | "simple" => Requested::Minimal,
        "themed" | "theme" => Requested::Themed,
        "animated" | "animate" => Requested::Animated,
        "card" | "frameless" => Requested::Card,
        _ => Requested::Auto,
    }
}

fn parse_config() -> RunnerConfig {
    let args: Vec<String> = env_args();

    let env_title = std::env::var("GAME_WINDOW_TITLE")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    let mut title = env_title
        .or_else(|| arg_value(&args, &["--title", "-t", "--name"]))
        .unwrap_or_default();
    if title.is_empty() {
        if let Some(exe_path) = args.first() {
            title = std::path::Path::new(exe_path)
                .file_stem()
                .and_then(|stem| stem.to_str())
                .unwrap_or("Game")
                .to_string();
        }
    }

    let env_exec = std::env::var("GAME_EXECUTABLE_NAME")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    let exec_name = env_exec
        .or_else(|| arg_value(&args, &["--exec", "-e"]))
        .unwrap_or_else(|| {
            args.first()
                .and_then(|path| std::path::Path::new(path).file_name())
                .and_then(|name| name.to_str())
                .unwrap_or("runner.exe")
                .to_string()
        });

    let duration_secs = std::env::var("GAME_SESSION_SECONDS")
        .ok()
        .and_then(|value| value.trim().parse::<u32>().ok())
        .or_else(|| {
            arg_value(&args, &["--duration", "-d"])
                .and_then(|value| value.trim().parse::<u32>().ok())
        })
        .map(|value| if value == 0 { 0 } else { value.min(86_400) })
        .unwrap_or(DEFAULT_DURATION);

    let style = parse_style(
        &std::env::var("RUNNER_OVERLAY_STYLE")
            .ok()
            .or_else(|| arg_value(&args, &["--style", "-s"]))
            .unwrap_or_else(|| "auto".to_string()),
    );

    let art = std::env::var("RUNNER_OVERLAY_ART")
        .ok()
        .or_else(|| arg_value(&args, &["--art"]))
        .map(PathBuf::from)
        .filter(|path| path.is_file());

    RunnerConfig {
        title,
        exec_name,
        duration_secs,
        style,
        art,
    }
}

fn env_args() -> Vec<String> {
    std::env::args().collect()
}

unsafe fn make_font(height: i32, weight: i32, face: &str) -> HFONT {
    let face_w = to_wide_str(face);
    CreateFontW(
        -height,
        0,
        0,
        0,
        weight,
        0,
        0,
        0,
        1, // DEFAULT_CHARSET
        0,
        0,
        5, // CLEARTYPE_QUALITY
        0,
        face_w.as_ptr(),
    )
}

unsafe fn fill(hdc: HDC, x: i32, y: i32, w: i32, h: i32, color: u32) {
    if w <= 0 || h <= 0 {
        return;
    }
    let brush = CreateSolidBrush(color);
    let rect = RECT {
        left: x,
        top: y,
        right: x + w,
        bottom: y + h,
    };
    FillRect(hdc, &rect, brush);
    DeleteObject(brush);
}

unsafe fn draw_text(
    hdc: HDC,
    text: &str,
    x: i32,
    y: i32,
    color: u32,
    font: HFONT,
    right_align: bool,
) {
    if hdc == 0 || text.is_empty() {
        return;
    }
    let wide = to_wide_str(text);
    SelectObject(hdc, font);
    SetTextColor(hdc, color);
    SetBkMode(hdc, 1); // TRANSPARENT
    SetTextAlign(hdc, if right_align { 2 } else { 0 }); // TA_RIGHT : TA_LEFT
    TextOutW(hdc, x, y, wide.as_ptr(), (wide.len() - 1) as i32);
}

fn clock(total_secs: u32) -> String {
    let minutes = total_secs / 60;
    let seconds = total_secs % 60;
    format!("{:02}:{:02}", minutes, seconds)
}

fn truncate_chars(value: &str, max: usize) -> String {
    let mut out: String = value.chars().take(max).collect();
    if value.chars().count() > max {
        out.push_str("...");
    }
    out
}

fn hud_state() -> HudState {
    let config = CONFIG.get();
    let title = config.map(|c| c.title.as_str()).unwrap_or("Game");
    let exec_name = config.map(|c| c.exec_name.as_str()).unwrap_or("runner.exe");
    let total = config.map(|c| c.duration_secs).unwrap_or(DEFAULT_DURATION);
    let elapsed = START
        .get()
        .map(|start| start.elapsed().as_secs() as u32)
        .unwrap_or(0);
    let progress = if total == 0 {
        0.0
    } else {
        (elapsed as f32 / total as f32).clamp(0.0, 1.0)
    };
    HudState {
        title: title.to_string(),
        exec_name: exec_name.to_string(),
        pid: std::process::id(),
        elapsed,
        total,
        progress,
        complete: total > 0 && elapsed >= total,
        frame: FRAME.load(Ordering::Relaxed),
    }
}

/// The original minimal GDI paint, preserved as the hard fallback.
unsafe fn paint(hwnd: HWND) {
    let mut ps: PAINTSTRUCT = std::mem::zeroed();
    let hdc = BeginPaint(hwnd, &mut ps);
    if hdc == 0 {
        return;
    }

    let mut client: RECT = std::mem::zeroed();
    GetClientRect(hwnd, &mut client);
    let width = client.right;
    let height = client.bottom;
    if width <= 0 || height <= 0 {
        EndPaint(hwnd, &ps);
        return;
    }

    // Double-buffered paint: draw into an off-screen bitmap, blit once.
    let mem = CreateCompatibleDC(hdc);
    let bitmap = CreateCompatibleBitmap(hdc, width, height);
    let previous = SelectObject(mem, bitmap);

    fill(mem, 0, 0, width, height, BG);

    let card_x = 6;
    let card_y = 6;
    let card_w = width - 12;
    let card_h = height - 12;
    fill(mem, card_x, card_y, card_w, card_h, CARD);
    fill(mem, card_x, card_y, card_w, 1, CARD_BORDER);
    fill(mem, card_x, card_y + card_h - 1, card_w, 1, CARD_BORDER);
    fill(mem, card_x, card_y, 1, card_h, CARD_BORDER);
    fill(mem, card_x + card_w - 1, card_y, 1, card_h, CARD_BORDER);
    fill(mem, card_x + 1, card_y + 1, card_w - 2, 1, TOP_HIGHLIGHT);

    let state = hud_state();
    let total = state.total;
    let elapsed = state.elapsed;
    let progress = state.progress;
    let complete = state.complete;

    let body = make_font(11, 400, "Segoe UI");
    let mono = make_font(12, 400, "Consolas");
    let title_font = make_font(18, 700, "Segoe UI");
    let badge_font = make_font(10, 600, "Consolas");

    // Top row: status dot + wordmark, signal pill right aligned.
    fill(mem, card_x + 14, card_y + 13, 6, 6, DOT);
    draw_text(
        mem,
        "LUNARQUEST RUNNER",
        card_x + 26,
        card_y + 9,
        TEXT_MUTED,
        badge_font,
        false,
    );
    draw_text(
        mem,
        "● SIGNAL ACTIVE",
        card_x + card_w - 14,
        card_y + 9,
        TEXT_SECONDARY,
        badge_font,
        true,
    );

    // Hero: game title + binary / PID readout.
    draw_text(
        mem,
        &truncate_chars(&state.title, 30),
        card_x + 14,
        card_y + 28,
        TEXT_PRIMARY,
        title_font,
        false,
    );
    draw_text(
        mem,
        &format!(
            "{} · PID {}",
            truncate_chars(&state.exec_name, 24),
            std::process::id()
        ),
        card_x + 14,
        card_y + 54,
        TEXT_SECONDARY,
        mono,
        false,
    );

    // 4px progress track with tabular timer.
    let bar_x = card_x + 14;
    let bar_y = card_y + 76;
    let bar_w = card_w - 28;
    fill(mem, bar_x, bar_y, bar_w, 4, TRACK);
    let fill_w = (bar_w as f32 * progress) as i32;
    if fill_w > 0 {
        fill(mem, bar_x, bar_y, fill_w, 4, if complete { SUCCESS } else { WHITE });
    }

    let timer_text = if total == 0 {
        format!("{} / continuous", clock(elapsed))
    } else {
        format!("{} / {}", clock(elapsed.min(total)), clock(total))
    };
    draw_text(
        mem,
        &timer_text,
        bar_x,
        bar_y + 10,
        if complete { SUCCESS } else { TEXT_PRIMARY },
        mono,
        false,
    );
    let percent_text = if total == 0 {
        "MANUAL".to_string()
    } else {
        format!("{}%", (progress * 100.0).round() as u32)
    };
    draw_text(
        mem,
        &percent_text,
        bar_x + bar_w,
        bar_y + 10,
        TEXT_SECONDARY,
        mono,
        true,
    );

    // Footer strip + minimize hot zone.
    let footer_y = card_y + card_h - 18;
    fill(mem, card_x + 14, footer_y - 5, card_w - 28, 1, CARD_BORDER);
    draw_text(
        mem,
        "Safe to minimize · Closing stops quest progress",
        card_x + 14,
        footer_y + 1,
        TEXT_MUTED,
        body,
        false,
    );
    draw_text(
        mem,
        "[ Minimize ]",
        card_x + card_w - 14,
        footer_y + 1,
        TEXT_SECONDARY,
        badge_font,
        true,
    );

    BitBlt(hdc, 0, 0, width, height, mem, 0, 0, SRCCOPY);

    SelectObject(mem, previous);
    DeleteObject(bitmap);
    DeleteDC(mem);
    DeleteObject(body);
    DeleteObject(mono);
    DeleteObject(title_font);
    DeleteObject(badge_font);
    EndPaint(hwnd, &ps);
}

/// Themed / animated paint: art scene rendered with GDI+ into the same double buffer.
unsafe fn paint_scene(hwnd: HWND, animated: bool) {
    let mut ps: PAINTSTRUCT = std::mem::zeroed();
    let hdc = BeginPaint(hwnd, &mut ps);
    if hdc == 0 {
        return;
    }

    let mut client: RECT = std::mem::zeroed();
    GetClientRect(hwnd, &mut client);
    let width = client.right;
    let height = client.bottom;
    if width <= 0 || height <= 0 {
        EndPaint(hwnd, &ps);
        return;
    }

    let mem = CreateCompatibleDC(hdc);
    let bitmap = CreateCompatibleBitmap(hdc, width, height);
    let previous = SelectObject(mem, bitmap);
    let started = Instant::now();
    let mut painted = false;

    if let Some(render) = RENDER.get() {
        if let Some(scene) = render.scene.as_ref() {
            if let Some(graphics) = crate::overlay::graphics_from_hdc(mem) {
                let state = hud_state();
                scene.draw_window_scene(
                    graphics,
                    width,
                    height,
                    &state,
                    render.art.as_ref(),
                    animated,
                );
                crate::overlay::delete_graphics(graphics);
                painted = true;
            }
        }
    }
    if !painted {
        fill(mem, 0, 0, width, height, BG);
    }

    BitBlt(hdc, 0, 0, width, height, mem, 0, 0, SRCCOPY);

    SelectObject(mem, previous);
    DeleteObject(bitmap);
    DeleteDC(mem);
    EndPaint(hwnd, &ps);

    if animated {
        FRAME.fetch_add(1, Ordering::Relaxed);
        govern(started.elapsed());
    }
}

unsafe fn create_card_surface(width: i32, height: i32) -> Option<CardSurface> {
    let mut info: BITMAPINFO = std::mem::zeroed();
    info.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
    info.bmiHeader.biWidth = width;
    info.bmiHeader.biHeight = -height; // top-down
    info.bmiHeader.biPlanes = 1;
    info.bmiHeader.biBitCount = 32;
    info.bmiHeader.biCompression = BI_RGB;

    let mut bits: *mut core::ffi::c_void = std::ptr::null_mut();
    let dib = CreateDIBSection(0, &info, DIB_RGB_COLORS, &mut bits, 0, 0);
    if dib == 0 || bits.is_null() {
        return None;
    }
    let mem_dc = CreateCompatibleDC(0);
    if mem_dc == 0 {
        DeleteObject(dib);
        return None;
    }
    SelectObject(mem_dc, dib);
    Some(CardSurface {
        mem_dc,
        _dib: dib,
        bits: bits as usize,
        width,
        height,
    })
}

unsafe fn paint_card(hwnd: HWND) {
    let render = match RENDER.get() {
        Some(render) => render,
        None => return,
    };
    let card = match CARD_SURFACE.get() {
        Some(card) => card,
        None => return,
    };
    let scene = match render.scene.as_ref() {
        Some(scene) => scene,
        None => return,
    };
    let context = crate::overlay::graphics_for_dib(
        card.bits as *mut core::ffi::c_void,
        card.width,
        card.height,
    );
    let (bitmap, graphics) = match context {
        Some(context) => context,
        None => return,
    };

    let started = Instant::now();
    let state = hud_state();
    scene.draw_card_scene(graphics, card.width, card.height, &state, render.art.as_ref());
    crate::overlay::release_dib_context(bitmap, graphics);

    let blend = BLENDFUNCTION {
        BlendOp: AC_SRC_OVER as u8,
        BlendFlags: 0,
        SourceConstantAlpha: 255,
        AlphaFormat: AC_SRC_ALPHA as u8,
    };
    let size = SIZE {
        cx: card.width,
        cy: card.height,
    };
    let source = POINT { x: 0, y: 0 };
    let _ = UpdateLayeredWindow(
        hwnd,
        0,
        std::ptr::null(),
        &size,
        card.mem_dc,
        &source,
        0,
        &blend,
        ULW_ALPHA,
    );

    FRAME.fetch_add(1, Ordering::Relaxed);
    govern(started.elapsed());
    if RECREATE_CODE.load(Ordering::Relaxed) != 0 {
        PostMessageW(hwnd, WM_APP_RECREATE, 0, 0);
    }
}

fn govern(elapsed: Duration) {
    let governor = match GOVERNOR.get() {
        Some(governor) => governor,
        None => return,
    };
    let mut guard = governor
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    guard.0 += 1;
    guard.1 = guard.1.saturating_add(elapsed.as_micros() as u64);
    if guard.0 < GOVERNOR_FRAMES {
        return;
    }
    let average = guard.1 / u64::from(guard.0.max(1));
    guard.0 = 0;
    guard.1 = 0;
    if average <= FRAME_BUDGET_MICROS {
        return;
    }

    match Effective::from_code(STYLE_CODE.load(Ordering::Relaxed)) {
        Effective::Card => {
            STYLE_CODE.store(Effective::Themed.code(), Ordering::Relaxed);
            RECREATE_CODE.store(Effective::Themed.code(), Ordering::Relaxed);
        }
        Effective::Animated => {
            STYLE_CODE.store(Effective::Themed.code(), Ordering::Relaxed);
        }
        _ => {}
    }
}

fn capable_machine() -> bool {
    unsafe {
        let mut info: SYSTEM_INFO = std::mem::zeroed();
        GetSystemInfo(&mut info);
        let cores = info.dwNumberOfProcessors;

        let mut power: SYSTEM_POWER_STATUS = std::mem::zeroed();
        let power_ok = GetSystemPowerStatus(&mut power) != 0;
        let no_battery = !power_ok || power.BatteryFlag == 128;
        let on_ac = no_battery || power.ACLineStatus == 1;
        let remote = GetSystemMetrics(SM_REMOTESESSION) != 0;

        cores >= 8 && on_ac && !remote
    }
}

fn resolve_style(requested: Requested, scene_ready: bool, gdi_ready: bool) -> Effective {
    if !scene_ready || !gdi_ready {
        return Effective::Minimal;
    }
    match requested {
        Requested::Minimal => Effective::Minimal,
        Requested::Themed => Effective::Themed,
        Requested::Animated => {
            if capable_machine() {
                Effective::Animated
            } else {
                Effective::Themed
            }
        }
        Requested::Card => {
            if capable_machine() {
                Effective::Card
            } else {
                Effective::Themed
            }
        }
        Requested::Auto => {
            if capable_machine() {
                Effective::Animated
            } else {
                Effective::Themed
            }
        }
    }
}

unsafe fn card_chip_hit(hwnd: HWND, x: i32, y: i32) -> Option<bool> {
    let mut client: RECT = std::mem::zeroed();
    GetClientRect(hwnd, &mut client);
    let width = client.right;
    let height = client.bottom;
    let card_x = 4;
    let card_w = width - 8;
    let chip_y = 4 + (height - 8) - 30;
    if y < chip_y - 4 || y > chip_y + 26 {
        return None;
    }
    let close_x = card_x + card_w - 108;
    let minimize_x = card_x + card_w - 204;
    if x >= close_x - 4 && x <= close_x + 96 + 4 {
        return Some(false); // close
    }
    if x >= minimize_x - 4 && x <= minimize_x + 88 + 4 {
        return Some(true); // minimize
    }
    None
}

unsafe extern "system" fn window_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_PAINT => {
            match Effective::from_code(STYLE_CODE.load(Ordering::Relaxed)) {
                Effective::Minimal => paint(hwnd),
                Effective::Animated => paint_scene(hwnd, true),
                Effective::Themed => paint_scene(hwnd, false),
                Effective::Card => {
                    let mut ps: PAINTSTRUCT = std::mem::zeroed();
                    let hdc = BeginPaint(hwnd, &mut ps);
                    if hdc != 0 {
                        paint_card(hwnd);
                        EndPaint(hwnd, &ps);
                    }
                }
            }
            0
        }
        WM_ERASEBKGND => 1,
        WM_TIMER => {
            if Effective::from_code(STYLE_CODE.load(Ordering::Relaxed)) == Effective::Card {
                paint_card(hwnd);
            } else {
                InvalidateRect(hwnd, std::ptr::null(), 0);
            }
            0
        }
        WM_NCHITTEST => {
            if Effective::from_code(STYLE_CODE.load(Ordering::Relaxed)) != Effective::Card {
                return DefWindowProcW(hwnd, msg, wparam, lparam);
            }
            let mut point = POINT {
                x: (lparam & 0xffff) as i16 as i32,
                y: ((lparam >> 16) & 0xffff) as i16 as i32,
            };
            ScreenToClient(hwnd, &mut point);
            if point.y < 28 {
                HTCAPTION as LRESULT
            } else {
                HTCLIENT as LRESULT
            }
        }
        WM_LBUTTONUP => {
            let x = (lparam & 0xffff) as i16 as i32;
            let y = ((lparam >> 16) & 0xffff) as i16 as i32;
            if Effective::from_code(STYLE_CODE.load(Ordering::Relaxed)) == Effective::Card {
                if let Some(minimize) = card_chip_hit(hwnd, x, y) {
                    if minimize {
                        ShowWindow(hwnd, SW_MINIMIZE);
                    } else {
                        PostMessageW(hwnd, WM_CLOSE, 0, 0);
                    }
                }
                return 0;
            }
            let mut client: RECT = std::mem::zeroed();
            GetClientRect(hwnd, &mut client);
            if y >= client.bottom - 30 && x >= client.right - 120 {
                ShowWindow(hwnd, SW_MINIMIZE);
            }
            0
        }
        WM_APP_RECREATE => {
            DestroyWindow(hwnd);
            0
        }
        WM_CLOSE => {
            let (total, elapsed) = CONFIG
                .get()
                .map(|config| {
                    let elapsed = START
                        .get()
                        .map(|start| start.elapsed().as_secs() as u32)
                        .unwrap_or(0);
                    (config.duration_secs, elapsed)
                })
                .unwrap_or((0, 0));

            if total > 0 && elapsed < total {
                let text = to_wide_str(
                    "Quest still in progress.\n\nClosing this window stops Discord quest progress. Close anyway?",
                );
                let caption = to_wide_str("LunarQuest Sandbox Runner");
                let answer = MessageBoxW(
                    hwnd,
                    text.as_ptr(),
                    caption.as_ptr(),
                    MB_YESNO | MB_ICONQUESTION,
                );
                if answer != IDYES {
                    return 0;
                }
            }

            DestroyWindow(hwnd);
            0
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            0
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

unsafe fn run_window(
    mut effective: Effective,
    title_wide: &[u16],
    class_name: &[u16],
    instance: isize,
) -> Option<Effective> {
    if effective == Effective::Card && CARD_SURFACE.get().is_none() {
        match create_card_surface(WINDOW_W, WINDOW_H) {
            Some(surface) => {
                let _ = CARD_SURFACE.set(surface);
            }
            None => {
                effective = Effective::Themed;
                STYLE_CODE.store(effective.code(), Ordering::Relaxed);
            }
        }
    }
    STYLE_CODE.store(effective.code(), Ordering::Relaxed);

    // Bottom-right of the primary work area, 16px from the taskbar/edge.
    let mut work: RECT = std::mem::zeroed();
    SystemParametersInfoW(SPI_GET_WORKAREA, 0, &mut work as *mut _ as *mut _, 0);
    let x = (work.right - WINDOW_W - 16).max(work.left + 16);
    let y = (work.bottom - WINDOW_H - 16).max(work.top + 16);

    let (ex_style, style) = if effective == Effective::Card {
        (WS_EX_LAYERED | WS_EX_APPWINDOW, WS_POPUP)
    } else {
        (0, WS_OVERLAPPEDWINDOW)
    };

    let hwnd = CreateWindowExW(
        ex_style,
        class_name.as_ptr(),
        title_wide.as_ptr(),
        style,
        x,
        y,
        WINDOW_W,
        WINDOW_H,
        0,
        0,
        instance,
        std::ptr::null_mut(),
    );
    if hwnd == 0 {
        return None;
    }

    if effective != Effective::Card {
        // Dark native titlebar chrome on Windows 10/11.
        let dark: BOOL = 1;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            &dark as *const _ as *const core::ffi::c_void,
            std::mem::size_of::<BOOL>() as u32,
        );
        // Visible top-level HWND for Discord's Win32 window scan, without stealing focus.
        ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        InvalidateRect(hwnd, std::ptr::null(), 0);
        SetTimer(
            hwnd,
            1,
            if effective == Effective::Animated {
                ANIMATED_INTERVAL_MS
            } else {
                1000
            },
            None,
        );
    } else {
        ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        paint_card(hwnd);
        SetTimer(hwnd, 1, ANIMATED_INTERVAL_MS, None);
    }

    let mut msg: MSG = std::mem::zeroed();
    while GetMessageW(&mut msg, 0, 0, 0) > 0 {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }

    let recreate = RECREATE_CODE.swap(0, Ordering::Relaxed);
    if recreate != 0 {
        Some(Effective::from_code(recreate))
    } else {
        None
    }
}

pub fn run() {
    let config = parse_config();
    let requested = config.style;
    let title_wide = to_wide_str(&config.title);
    let _ = CONFIG.set(config);
    let _ = START.set(Instant::now());
    let _ = GOVERNOR.set(Mutex::new((0, 0)));

    let gdi = Gdi::start();
    let scene = Scene::new();
    let art = match CONFIG.get().and_then(|config| config.art.as_deref()) {
        Some(path) => Art::load(path),
        None => None,
    };
    let effective = resolve_style(requested, scene.is_some(), gdi.is_some());
    STYLE_CODE.store(effective.code(), Ordering::Relaxed);
    let _ = RENDER.set(RenderState {
        _gdi: gdi,
        scene,
        art,
    });

    // Use a standard engine window class so the window is indistinguishable from a normal game.
    let executable_hint = CONFIG
        .get()
        .map(|config| config.exec_name.to_lowercase())
        .unwrap_or_default();
    let class_name_str = if executable_hint.contains("unity") {
        "UnityWndClass"
    } else if executable_hint.contains("godot") {
        "GodotWindowClass"
    } else {
        "UnrealWindow"
    };
    let class_name = to_wide_str(class_name_str);

    unsafe {
        // Only System32 may satisfy DLL loads from the sandbox working directory.
        SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32);

        let instance = GetModuleHandleW(std::ptr::null());
        let wc = WNDCLASSEXW {
            cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
            style: 0,
            lpfnWndProc: Some(window_proc),
            cbClsExtra: 0,
            cbWndExtra: 0,
            hInstance: instance,
            hIcon: 0,
            hCursor: 0,
            hbrBackground: 0,
            lpszMenuName: std::ptr::null(),
            lpszClassName: class_name.as_ptr(),
            hIconSm: 0,
        };
        RegisterClassExW(&wc);

        let mut effective = effective;
        while let Some(next) = run_window(effective, &title_wide, &class_name, instance) {
            effective = next;
        }
    }
}
