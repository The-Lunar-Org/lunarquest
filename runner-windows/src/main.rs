#![windows_subsystem = "windows"]

use std::env;
use std::ffi::OsStr;
use std::iter::once;
use std::os::windows::ffi::OsStrExt;
use std::ptr::null_mut;
use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::System::LibraryLoader::{
    GetModuleHandleW, SetDefaultDllDirectories, LOAD_LIBRARY_SEARCH_SYSTEM32,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW,
    PostQuitMessage, RegisterClassExW, ShowWindow, TranslateMessage, MSG, SW_SHOW,
    WM_CLOSE, WM_DESTROY, WNDCLASSEXW, WS_OVERLAPPEDWINDOW, WS_VISIBLE,
};

fn to_wide_str(val: &str) -> Vec<u16> {
    OsStr::new(val).encode_wide().chain(once(0)).collect()
}

fn parse_title_arg() -> String {
    let args: Vec<String> = env::args().collect();
    let mut title = String::new();
    let mut i = 1;
    while i < args.len() {
        if args[i] == "--title" || args[i] == "-t" || args[i] == "--name" {
            if i + 1 < args.len() {
                title = args[i + 1].clone();
                i += 2;
                continue;
            }
        }
        i += 1;
    }
    // Fall back to the process binary name (argv[0] basename) so the window title
    // matches the exe name exactly — this is what Discord reads from the process table.
    if title.is_empty() {
        if let Some(exe_path) = args.first() {
            title = std::path::Path::new(exe_path)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Game")
                .to_string();
        }
    }
    title
}

unsafe extern "system" fn window_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_CLOSE => {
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
    let title_str = parse_title_arg();
    let title_wide = to_wide_str(&title_str);

    // Use the window title as the class name so the Win32 class registered here
    // matches the game name — avoids leaking any internal tool name via spy tools.
    let class_name_str = format!("{}Class", title_str);
    let class_name = to_wide_str(&class_name_str);

    unsafe {
        // Block DLL sideloading/hijacking from the sandbox working directory: only System32 may
        // satisfy dynamic library loads for this process.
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
            hbrBackground: 6 as _,
            lpszMenuName: std::ptr::null(),
            lpszClassName: class_name.as_ptr(),
            hIconSm: 0,
        };

        RegisterClassExW(&wc);

        let hwnd = CreateWindowExW(
            0,
            class_name.as_ptr(),
            title_wide.as_ptr(),
            WS_OVERLAPPEDWINDOW | WS_VISIBLE,
            100,
            100,
            460,
            280,
            0,
            0,
            instance,
            null_mut(),
        );

        if hwnd == 0 {
            return;
        }

        ShowWindow(hwnd, SW_SHOW);

        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, 0, 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&mut msg);
        }
    }
}
