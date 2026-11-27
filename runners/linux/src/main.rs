use std::env;
use std::ffi::CString;
use std::os::raw::{c_char, c_int, c_uint, c_ulong, c_void};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

const DEFAULT_DURATION_SECS: u32 = 15 * 60;
const WINDOW_W: u32 = 380;
const WINDOW_H: u32 = 175;

// 0xRRGGBB pixels for the default 24-bit TrueColor visual.
const BG: c_ulong = 0x0009_090b;
const CARD: c_ulong = 0x000c_0c0e;
const CARD_BORDER: c_ulong = 0x0018_181b;
const TEXT_MUTED: c_ulong = 0x005b_5b60;
const TEXT_SECONDARY: c_ulong = 0x00a1_a1aa;
const TEXT_PRIMARY: c_ulong = 0x00fa_fafa;
const TRACK: c_ulong = 0x0027_272a;
const WHITE: c_ulong = 0x00ff_ffff;
const SUCCESS: c_ulong = 0x0034_d399;
const DOT: c_ulong = 0x00e7_e7e7;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum OverlayStyle {
    Minimal,
    Themed,
    Animated,
    Card,
}

fn parse_overlay_style(value: &str) -> OverlayStyle {
    match value.trim().to_ascii_lowercase().as_str() {
        "minimal" => OverlayStyle::Minimal,
        "animated" => OverlayStyle::Animated,
        "card" => OverlayStyle::Card,
        _ => OverlayStyle::Themed,
    }
}

#[derive(Debug, Clone)]
struct RunnerConfig {
    title: String,
    exec_name: String,
    duration_secs: u32,
    style: OverlayStyle,
}

impl Default for RunnerConfig {
    fn default() -> Self {
        RunnerConfig {
            title: "LunarQuest Game Runner".to_string(),
            exec_name: "runner".to_string(),
            duration_secs: DEFAULT_DURATION_SECS,
            style: OverlayStyle::Themed,
        }
    }
}

fn parse_cli_args() -> RunnerConfig {
    let args: Vec<String> = env::args().collect();
    let mut config = RunnerConfig::default();

    // Neutral launch metadata delivered through the environment. Production launches pass no
    // custom CLI flags, so the command line is simply the executable path.
    let fallback_name = args
        .first()
        .and_then(|path| std::path::Path::new(path).file_stem())
        .and_then(|stem| stem.to_str())
        .unwrap_or("Game")
        .to_string();
    config.title = fallback_name.clone();
    config.exec_name = fallback_name;
    if let Ok(value) = env::var("GAME_WINDOW_TITLE") {
        let value = value.trim();
        if !value.is_empty() {
            config.title = value.to_string();
        }
    }
    if let Ok(value) = env::var("GAME_EXECUTABLE_NAME") {
        let value = value.trim();
        if !value.is_empty() {
            config.exec_name = value.to_string();
        }
    }
    if let Ok(value) = env::var("GAME_SESSION_SECONDS") {
        if let Ok(seconds) = value.trim().parse::<u32>() {
            config.duration_secs = if seconds == 0 { 0 } else { seconds.min(86_400) };
        }
    }

    if let Ok(value) = env::var("RUNNER_OVERLAY_STYLE") {
        config.style = parse_overlay_style(&value);
    }

    let mut idx = 1;

    while idx < args.len() {
        match args[idx].as_str() {
            "--title" | "-t" | "--name" if idx + 1 < args.len() => {
                config.title = args[idx + 1].clone();
                idx += 2;
            }
            "--exec" | "-e" if idx + 1 < args.len() => {
                config.exec_name = args[idx + 1].clone();
                idx += 2;
            }
            "--duration" | "-d" if idx + 1 < args.len() => {
                if let Ok(value) = args[idx + 1].trim().parse::<u32>() {
                    config.duration_secs = if value == 0 { 0 } else { value.min(86_400) };
                }
                idx += 2;
            }
            "--style" | "-s" if idx + 1 < args.len() => {
                config.style = parse_overlay_style(&args[idx + 1]);
                idx += 2;
            }
            _ => idx += 1,
        }
    }

    config
}

fn truncate_chars(value: &str, max: usize) -> String {
    let mut out: String = value.chars().take(max).collect();
    if value.chars().count() > max {
        out.push_str("...");
    }
    out
}

fn clock(total_secs: u32) -> String {
    format!("{:02}:{:02}", total_secs / 60, total_secs % 60)
}

// --- Minimal Xlib surface, loaded at runtime so the static binary needs no X11 at build time ---

type FnOpenDisplay = unsafe extern "C" fn(*const c_char) -> *mut c_void;
type FnDisplayScreen = unsafe extern "C" fn(*mut c_void) -> c_int;
type FnRootWindow = unsafe extern "C" fn(*mut c_void, c_int) -> c_ulong;
type FnDefaultDepth = unsafe extern "C" fn(*mut c_void, c_int) -> c_int;
type FnCreateSimpleWindow =
    unsafe extern "C" fn(*mut c_void, c_ulong, c_int, c_int, c_uint, c_uint, c_uint, c_ulong, c_ulong) -> c_ulong;
type FnStoreName = unsafe extern "C" fn(*mut c_void, c_ulong, *const c_char) -> c_int;
type FnMapWindow = unsafe extern "C" fn(*mut c_void, c_ulong) -> c_int;
type FnFlush = unsafe extern "C" fn(*mut c_void) -> c_int;
type FnCreateGc = unsafe extern "C" fn(*mut c_void, c_ulong, c_ulong, *mut c_void) -> *mut c_void;
type FnSetForeground = unsafe extern "C" fn(*mut c_void, *mut c_void, c_ulong) -> c_int;
type FnFillRectangle =
    unsafe extern "C" fn(*mut c_void, c_ulong, *mut c_void, c_int, c_int, c_uint, c_uint) -> c_int;
type FnDrawString =
    unsafe extern "C" fn(*mut c_void, c_ulong, *mut c_void, c_int, c_int, *const c_char, c_int) -> c_int;
type FnCreatePixmap = unsafe extern "C" fn(*mut c_void, c_ulong, c_uint, c_uint, c_uint) -> c_ulong;
type FnCopyArea = unsafe extern "C" fn(
    *mut c_void,
    c_ulong,
    c_ulong,
    *mut c_void,
    c_int,
    c_int,
    c_uint,
    c_uint,
    c_int,
    c_int,
) -> c_int;
type FnLoadQueryFont = unsafe extern "C" fn(*mut c_void, *const c_char) -> *mut c_void;
type FnSetFont = unsafe extern "C" fn(*mut c_void, *mut c_void, *mut c_void) -> c_int;
type FnTextWidth = unsafe extern "C" fn(*mut c_void, *const c_char, c_int) -> c_int;
type FnPending = unsafe extern "C" fn(*mut c_void) -> c_int;
type FnNextEvent = unsafe extern "C" fn(*mut c_void, *mut c_void) -> c_int;
type FnGetGeometry = unsafe extern "C" fn(
    *mut c_void,
    c_ulong,
    *mut c_ulong,
    *mut c_int,
    *mut c_int,
    *mut c_uint,
    *mut c_uint,
    *mut c_uint,
    *mut c_uint,
) -> c_int;
type FnCloseDisplay = unsafe extern "C" fn(*mut c_void) -> c_int;

struct X11 {
    display: *mut c_void,
    window: c_ulong,
    pixmap: c_ulong,
    gc: *mut c_void,
    font: *mut c_void,
    flush: FnFlush,
    set_foreground: FnSetForeground,
    fill_rectangle: FnFillRectangle,
    draw_string: FnDrawString,
    copy_area: FnCopyArea,
    text_width: FnTextWidth,
    pending: FnPending,
    next_event: FnNextEvent,
    close_display: FnCloseDisplay,
}

unsafe fn load_symbol<T>(handle: *mut c_void, name: &[u8]) -> Option<T> {
    let symbol = libc::dlsym(handle, name.as_ptr() as *const c_char);
    if symbol.is_null() {
        return None;
    }
    Some(std::mem::transmute_copy::<*mut c_void, T>(&symbol))
}

impl X11 {
    fn open(title: &str) -> Option<X11> {
        unsafe {
            let handle = [b"libX11.so.6\0".as_slice(), b"libX11.so\0".as_slice()]
                .iter()
                .find_map(|name| {
                    let h = libc::dlopen(name.as_ptr() as *const c_char, libc::RTLD_LAZY);
                    if h.is_null() {
                        None
                    } else {
                        Some(h)
                    }
                })?;

            let open_display: FnOpenDisplay = load_symbol(handle, b"XOpenDisplay\0")?;
            let display_screen: FnDisplayScreen = load_symbol(handle, b"XDefaultScreen\0")?;
            let root_window: FnRootWindow = load_symbol(handle, b"XRootWindow\0")?;
            let default_depth: FnDefaultDepth = load_symbol(handle, b"XDefaultDepth\0")?;
            let create_simple_window: FnCreateSimpleWindow =
                load_symbol(handle, b"XCreateSimpleWindow\0")?;
            let gc_create: FnCreateGc = load_symbol(handle, b"XCreateGC\0")?;
            let create_pixmap: FnCreatePixmap = load_symbol(handle, b"XCreatePixmap\0")?;
            let get_geometry: FnGetGeometry = load_symbol(handle, b"XGetGeometry\0")?;

            let display = open_display(std::ptr::null());
            if display.is_null() {
                return None;
            }

            let screen = display_screen(display);
            let root = root_window(display, screen);
            let depth = default_depth(display, screen).max(1) as c_uint;

            let mut root_x = 0;
            let mut root_y = 0;
            let mut screen_w: c_uint = 1280;
            let mut screen_h: c_uint = 720;
            let mut border = 0;
            let mut root_depth = 0;
            let _ = get_geometry(
                display,
                root,
                &mut 0,
                &mut root_x,
                &mut root_y,
                &mut screen_w,
                &mut screen_h,
                &mut border,
                &mut root_depth,
            );

            let x = (screen_w as i32 - WINDOW_W as i32 - 16).max(0);
            let y = (screen_h as i32 - WINDOW_H as i32 - 48).max(0);

            let window = create_simple_window(
                display,
                root,
                x,
                y,
                WINDOW_W,
                WINDOW_H,
                0,
                0,
                BG,
            );
            if window == 0 {
                return None;
            }

            let gc = gc_create(display, window, 0, std::ptr::null_mut());
            if gc.is_null() {
                return None;
            }

            let pixmap = create_pixmap(display, root, WINDOW_W, WINDOW_H, depth);
            let font = load_symbol::<FnLoadQueryFont>(handle, b"XLoadQueryFont\0")
                .map(|load| load(display, c"fixed".as_ptr()))
                .filter(|font| !font.is_null())
                .unwrap_or(std::ptr::null_mut());

            let title_c = CString::new(title.replace('\0', "")).unwrap_or_default();
            let store_name: FnStoreName = load_symbol(handle, b"XStoreName\0")?;
            store_name(display, window, title_c.as_ptr());
            let map_window: FnMapWindow = load_symbol(handle, b"XMapWindow\0")?;
            map_window(display, window);

            let set_font = load_symbol::<FnSetFont>(handle, b"XSetFont\0")
                .filter(|_| !font.is_null());
            if let Some(set_font) = set_font {
                set_font(display, gc, font);
            }

            let flush: FnFlush = load_symbol(handle, b"XFlush\0")?;
            flush(display);

            Some(X11 {
                display,
                window,
                pixmap,
                gc,
                font,
                flush,
                set_foreground: load_symbol(handle, b"XSetForeground\0")?,
                fill_rectangle: load_symbol(handle, b"XFillRectangle\0")?,
                draw_string: load_symbol(handle, b"XDrawString\0")?,
                copy_area: load_symbol(handle, b"XCopyArea\0")?,
                text_width: load_symbol(handle, b"XTextWidth\0")?,
                pending: load_symbol(handle, b"XPending\0")?,
                next_event: load_symbol(handle, b"XNextEvent\0")?,
                close_display: load_symbol(handle, b"XCloseDisplay\0")?,
            })
        }
    }

    unsafe fn fill(&self, x: i32, y: i32, w: i32, h: i32, color: c_ulong) {
        if w <= 0 || h <= 0 {
            return;
        }
        (self.set_foreground)(self.display, self.gc, color);
        (self.fill_rectangle)(self.display, self.pixmap, self.gc, x, y, w as c_uint, h as c_uint);
    }

    unsafe fn measure(&self, text: &str) -> c_int {
        let bytes = text.as_bytes();
        if !self.font.is_null() {
            (self.text_width)(self.font, bytes.as_ptr() as *const c_char, bytes.len() as c_int)
        } else {
            (bytes.len() * 6) as c_int
        }
    }

    unsafe fn text(&self, text: &str, x: c_int, y: c_int, color: c_ulong, right: bool) {
        if text.is_empty() {
            return;
        }
        let bytes = text.as_bytes();
        let draw_x = if right { x - self.measure(text) } else { x };
        (self.set_foreground)(self.display, self.gc, color);
        (self.draw_string)(
            self.display,
            self.pixmap,
            self.gc,
            draw_x,
            y,
            bytes.as_ptr() as *const c_char,
            bytes.len() as c_int,
        );
    }

    #[allow(clippy::too_many_arguments)]
    unsafe fn draw(
        &self,
        elapsed: u32,
        elapsed_ms: u64,
        total: u32,
        title: &str,
        exec_name: &str,
        pid: u32,
        style: OverlayStyle,
    ) {
        let w = WINDOW_W as i32;
        let h = WINDOW_H as i32;

        self.fill(0, 0, w, h, BG);

        let (progress, complete) = if total == 0 {
            (0.0_f32, false)
        } else {
            (
                (elapsed as f32 / total as f32).clamp(0.0, 1.0),
                elapsed >= total,
            )
        };

        if style == OverlayStyle::Minimal {
            self.fill(12, 14, 5, 5, DOT);
            self.text("LUNARQUEST", 24, 22, TEXT_MUTED, false);
            self.text(&truncate_chars(title, 40), 12, 48, TEXT_PRIMARY, false);
            let timer = if total == 0 { format!("{} / continuous", clock(elapsed)) } else { format!("{} / {}", clock(elapsed.min(total)), clock(total)) };
            self.text(&timer, 12, 66, TEXT_SECONDARY, false);
            let percent = if total == 0 { "MANUAL".to_string() } else { format!("{}%", (progress * 100.0).round() as u32) };
            self.text(&percent, w - 12, 66, TEXT_SECONDARY, true);
            self.fill(0, h - 6, w, 3, TRACK);
            let fill_w = (w as f32 * progress) as i32;
            if fill_w > 0 { self.fill(0, h - 6, fill_w, 3, if complete { SUCCESS } else { WHITE }); }
            (self.copy_area)(self.display, self.pixmap, self.window, self.gc, 0, 0, w as c_uint, h as c_uint, 0, 0);
            (self.flush)(self.display);
            return;
        }

        let monogram = style == OverlayStyle::Card;
        let animated = style == OverlayStyle::Animated;
        let cx = 8;
        let cy = 8;
        let cw = w - 16;
        let ch = h - 16;
        self.fill(cx, cy, cw, ch, CARD);
        self.fill(cx, cy, cw, 1, CARD_BORDER);
        self.fill(cx, cy + ch - 1, cw, 1, CARD_BORDER);
        self.fill(cx, cy, 1, ch, CARD_BORDER);
        self.fill(cx + cw - 1, cy, 1, ch, CARD_BORDER);

        self.fill(cx + 12, cy + 14, 5, 5, DOT);
        self.text(if monogram { "LUNARQUEST \u{00b7} CARD" } else if animated { "LUNARQUEST \u{00b7} ANIMATED" } else { "LUNARQUEST RUNNER" }, cx + 22, cy + 24, TEXT_MUTED, false);
        self.text(if animated { "\u{25cf} LIVE" } else { "\u{25cf} SIGNAL ACTIVE" }, cx + cw - 12, cy + 24, TEXT_SECONDARY, true);

        let content_x = if monogram { cx + 68 } else { cx + 12 };
        if monogram {
            self.fill(cx + 12, cy + 34, 44, 44, BG);
            self.fill(cx + 12, cy + 34, 44, 1, CARD_BORDER);
            self.fill(cx + 12, cy + 77, 44, 1, CARD_BORDER);
            self.fill(cx + 12, cy + 34, 1, 44, CARD_BORDER);
            self.fill(cx + 55, cy + 34, 1, 44, CARD_BORDER);
            let initial = title.chars().next().unwrap_or('L').to_ascii_uppercase().to_string();
            self.text(&initial, cx + 26, cy + 58, TEXT_PRIMARY, false);
        }

        // Fake-bold hero title (drawn twice, 1px apart).
        let hero = truncate_chars(title, if monogram { 24 } else { 34 });
        self.text(&hero, content_x, cy + 50, TEXT_PRIMARY, false);
        self.text(&hero, content_x + 1, cy + 50, TEXT_PRIMARY, false);

        let readout = format!("{} \u{00b7} PID {}", truncate_chars(exec_name, if monogram { 20 } else { 22 }), pid);
        self.text(&readout, content_x, cy + 68, TEXT_SECONDARY, false);

        let bar_x = content_x;
        let bar_y = cy + 80;
        let bar_w = cx + cw - 12 - content_x;
        self.fill(bar_x, bar_y, bar_w, 4, TRACK);
        let fill_w = (bar_w as f32 * progress) as i32;
        if fill_w > 0 {
            self.fill(bar_x, bar_y, fill_w, 4, if complete { SUCCESS } else { WHITE });
        }
        if animated && !complete && bar_w > 0 {
            let shimmer_w = 46.min(bar_w);
            let travel = (bar_w - shimmer_w).max(1) as u64;
            let offset = ((elapsed_ms / 18) % (travel + shimmer_w as u64)) as i32;
            let shimmer_x = bar_x + offset.min(bar_w - 1);
            let visible = shimmer_w.min(bar_w - (shimmer_x - bar_x));
            if visible > 0 { self.fill(shimmer_x, bar_y, visible, 1, TEXT_MUTED); }
        }

        let timer = if total == 0 {
            format!("{} / continuous", clock(elapsed))
        } else {
            format!("{} / {}", clock(elapsed.min(total)), clock(total))
        };
        self.text(
            &timer,
            bar_x,
            bar_y + 20,
            if complete { SUCCESS } else { TEXT_PRIMARY },
            false,
        );
        let percent = if total == 0 {
            "MANUAL".to_string()
        } else {
            format!("{}%", (progress * 100.0).round() as u32)
        };
        self.text(&percent, bar_x + bar_w, bar_y + 20, TEXT_SECONDARY, true);

        self.fill(cx + 12, cy + ch - 36, cw - 24, 1, CARD_BORDER);
        self.text(
            "Keep open \u{00b7} Closing stops quest progress",
            cx + 12,
            cy + ch - 16,
            TEXT_MUTED,
            false,
        );

        (self.copy_area)(
            self.display,
            self.pixmap,
            self.window,
            self.gc,
            0,
            0,
            w as c_uint,
            h as c_uint,
            0,
            0,
        );
        (self.flush)(self.display);
    }

    unsafe fn pump(&self) {
        let mut event = [0u8; 192];
        while (self.pending)(self.display) > 0 {
            (self.next_event)(self.display, event.as_mut_ptr() as *mut c_void);
        }
    }
}

fn main() {
    let config = parse_cli_args();
    let title = config.title.clone();
    let exec_name = config
        .exec_name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(&config.exec_name)
        .to_string();
    println!(
        "[LunarQuest Runner (Linux)] Emulated game session active: '{}'",
        title
    );
    println!(
        "[LunarQuest Runner (Linux)] Process ID: {}",
        std::process::id()
    );

    // Exit automatically if the LunarQuest parent process dies, so no orphaned runner
    // processes linger after the app quits or crashes.
    let parent = unsafe { libc::getppid() };
    #[cfg(target_os = "linux")]
    unsafe {
        libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGTERM);
    }
    if unsafe { libc::getppid() } != parent {
        std::process::exit(0);
    }
    std::thread::spawn(move || loop {
        thread::sleep(Duration::from_secs(2));
        let current = unsafe { libc::getppid() };
        if current != parent || current <= 1 {
            std::process::exit(0);
        }
    });

    let running = Arc::new(AtomicBool::new(true));
    let r = running.clone();

    match X11::open(&title) {
        Some(hud) => {
            let start = Instant::now();
            let pid = std::process::id();
            let total = config.duration_secs;
            let style = config.style;
            let mut last_second = u32::MAX;

            while r.load(Ordering::SeqCst) {
                let elapsed = start.elapsed().as_secs() as u32;
                let elapsed_ms = start.elapsed().as_millis() as u64;
                if style == OverlayStyle::Animated || elapsed != last_second {
                    last_second = elapsed;
                    unsafe {
                        hud.pump();
                        hud.draw(elapsed, elapsed_ms, total, &title, &exec_name, pid, style);
                    }
                }
                thread::sleep(Duration::from_millis(if style == OverlayStyle::Animated { 16 } else { 250 }));
            }

            unsafe {
                (hud.close_display)(hud.display);
            }
        }
        None => {
            // Headless/remote session without an X display: keep the process alive so Discord's
            // process-table detection still sees the game binary.
            println!("[LunarQuest Runner (Linux)] No X display — running headless.");
            while r.load(Ordering::SeqCst) {
                thread::sleep(Duration::from_secs(1));
            }
        }
    }

    println!("[LunarQuest Runner (Linux)] Emulated session exiting cleanly.");
}
