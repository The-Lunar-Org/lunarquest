#![windows_subsystem = "windows"]

use std::env;
use std::ffi::OsStr;
use std::iter::once;
use std::os::windows::ffi::OsStrExt;
use std::ptr::null_mut;
use std::sync::OnceLock;
use std::time::Instant;
use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows_sys::Win32::Graphics::Dwm::DwmSetWindowAttribute;
use windows_sys::Win32::Graphics::Gdi::{
    BeginPaint, BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, CreateFontW, CreateSolidBrush,
    DeleteDC, DeleteObject, EndPaint, FillRect, InvalidateRect, SelectObject, SetBkMode,
    SetTextAlign, SetTextColor, TextOutW, HDC, HFONT, PAINTSTRUCT, SRCCOPY,
};
use windows_sys::Win32::System::LibraryLoader::{
    GetModuleHandleW, SetDefaultDllDirectories, LOAD_LIBRARY_SEARCH_SYSTEM32,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetClientRect, GetMessageW,
    MessageBoxW, PostQuitMessage, RegisterClassExW, SetTimer, ShowWindow, SystemParametersInfoW,
    TranslateMessage, MSG, SW_MINIMIZE, SW_SHOWNOACTIVATE, WM_CLOSE, WM_DESTROY, WM_ERASEBKGND,
    WM_LBUTTONUP, WM_PAINT, WM_TIMER, WNDCLASSEXW, WS_OVERLAPPEDWINDOW,
};

// --- Monochrome palette (COLORREF is 0x00BBGGRR) --------------------------------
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

const WINDOW_W: i32 = 380;
const WINDOW_H: i32 = 175;
const DEFAULT_DURATION: u32 = 17 * 60 + 30;
const SPI_GETWORKAREA: u32 = 0x0030;
const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
const IDYES: i32 = 6;
const MB_YESNO: u32 = 0x0000_0004;
const MB_ICONQUESTION: u32 = 0x0000_0020;

struct RunnerConfig {
    title: String,
    exec_name: String,
    duration_secs: u32,
}

static CONFIG: OnceLock<RunnerConfig> = OnceLock::new();
static START: OnceLock<Instant> = OnceLock::new();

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

fn parse_config() -> RunnerConfig {
    let args: Vec<String> = env::args().collect();

    let env_title = env::var("GAME_WINDOW_TITLE")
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

    let env_exec = env::var("GAME_EXECUTABLE_NAME")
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

    let duration_secs = env::var("GAME_SESSION_SECONDS")
        .ok()
        .and_then(|value| value.trim().parse::<u32>().ok())
        .or_else(|| {
            arg_value(&args, &["--duration", "-d"])
                .and_then(|value| value.trim().parse::<u32>().ok())
        })
        .map(|value| if value == 0 { 0 } else { value.min(86_400) })
        .unwrap_or(DEFAULT_DURATION);

    RunnerConfig {
        title,
        exec_name,
        duration_secs,
    }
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

#[allow(clippy::too_many_arguments)]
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

    let config = CONFIG.get();
    let title = config.map(|c| c.title.as_str()).unwrap_or("Game");
    let exec_name = config.map(|c| c.exec_name.as_str()).unwrap_or("runner.exe");
    let total = config.map(|c| c.duration_secs).unwrap_or(DEFAULT_DURATION);
    let elapsed = START
        .get()
        .map(|start| start.elapsed().as_secs() as u32)
        .unwrap_or(0);

    let (progress, complete) = if total == 0 {
        (0.0_f32, false)
    } else {
        let ratio = (elapsed as f32 / total as f32).clamp(0.0, 1.0);
        (ratio, elapsed >= total)
    };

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
        &truncate_chars(title, 30),
        card_x + 14,
        card_y + 28,
        TEXT_PRIMARY,
        title_font,
        false,
    );
    draw_text(
        mem,
        &format!("{} · PID {}", truncate_chars(exec_name, 24), std::process::id()),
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

unsafe extern "system" fn window_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_PAINT => {
            paint(hwnd);
            0
        }
        WM_ERASEBKGND => 1,
        WM_TIMER => {
            InvalidateRect(hwnd, std::ptr::null(), 0);
            0
        }
        WM_LBUTTONUP => {
            let x = (lparam & 0xffff) as i16 as i32;
            let y = ((lparam >> 16) & 0xffff) as i16 as i32;
            let mut client: RECT = std::mem::zeroed();
            GetClientRect(hwnd, &mut client);
            if y >= client.bottom - 30 && x >= client.right - 120 {
                ShowWindow(hwnd, SW_MINIMIZE);
            }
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

fn main() {
    let config = parse_config();
    let title_wide = to_wide_str(&config.title);
    // Use a standard engine window class so the window is indistinguishable from a normal game.
    let executable_hint = config.exec_name.to_lowercase();
    let class_name_str = if executable_hint.contains("unity") {
        "UnityWndClass".to_string()
    } else if executable_hint.contains("godot") {
        "GodotWindowClass".to_string()
    } else {
        "UnrealWindow".to_string()
    };
    let class_name = to_wide_str(&class_name_str);

    let _ = CONFIG.set(config);
    let _ = START.set(Instant::now());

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
            hbrBackground: CreateSolidBrush(BG),
            lpszMenuName: std::ptr::null(),
            lpszClassName: class_name.as_ptr(),
            hIconSm: 0,
        };

        RegisterClassExW(&wc);

        // Bottom-right of the primary work area, 16px from the taskbar/edge, so the HUD never
        // covers the centre of LunarQuest.
        let mut work: RECT = std::mem::zeroed();
        SystemParametersInfoW(SPI_GETWORKAREA, 0, &mut work as *mut _ as *mut _, 0);
        let x = (work.right - WINDOW_W - 16).max(work.left + 16);
        let y = (work.bottom - WINDOW_H - 16).max(work.top + 16);

        let hwnd = CreateWindowExW(
            0,
            class_name.as_ptr(),
            title_wide.as_ptr(),
            WS_OVERLAPPEDWINDOW,
            x,
            y,
            WINDOW_W,
            WINDOW_H,
            0,
            0,
            instance,
            null_mut(),
        );

        if hwnd == 0 {
            return;
        }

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
        SetTimer(hwnd, 1, 1000, None);

        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, 0, 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
}
