use font8x8::UnicodeFonts;
use std::env;
use std::num::NonZeroU32;
use std::rc::Rc;
use std::time::{Duration, Instant};
use winit::event::{Event, WindowEvent};
use winit::event_loop::{ControlFlow, EventLoop};
use winit::window::WindowBuilder;

const DEFAULT_DURATION_SECS: u32 = 15 * 60;

const BG: u32 = 0x0009090b;
const CARD: u32 = 0x000c0c0e;
const CARD_BORDER: u32 = 0x0018181b;
const TOP_HIGHLIGHT: u32 = 0x002a2a2d;
const TEXT_MUTED: u32 = 0x005b5b60;
const TEXT_SECONDARY: u32 = 0x00a1a1aa;
const TEXT_PRIMARY: u32 = 0x00fafafa;
const TRACK: u32 = 0x0027272a;
const WHITE: u32 = 0x00ffffff;
const SUCCESS: u32 = 0x0034d399;
const DOT: u32 = 0x00e7e7e7;

#[derive(Debug, Clone)]
struct RunnerConfig {
    title: String,
    exec_name: String,
    duration_secs: u32,
}

impl Default for RunnerConfig {
    fn default() -> Self {
        RunnerConfig {
            title: "LunarQuest Game Runner".to_string(),
            exec_name: "runner".to_string(),
            duration_secs: DEFAULT_DURATION_SECS,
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
            _ => {
                idx += 1;
            }
        }
    }

    config
}

#[allow(clippy::too_many_arguments)]
fn fill_rect(
    buffer: &mut [u32],
    w: usize,
    h: usize,
    rx: usize,
    ry: usize,
    rw: usize,
    rh: usize,
    color: u32,
) {
    for y in ry..(ry + rh) {
        if y >= h {
            break;
        }
        for x in rx..(rx + rw) {
            if x >= w {
                break;
            }
            buffer[y * w + x] = color;
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn draw_text(
    buffer: &mut [u32],
    w: usize,
    h: usize,
    text: &str,
    start_x: i32,
    start_y: usize,
    scale: usize,
    color: u32,
) {
    let mut cursor_x = start_x;
    for ch in text.chars() {
        if let Some(glyph) = font8x8::BASIC_FONTS.get(ch) {
            for (gy, row) in glyph.iter().enumerate() {
                for gx in 0..8 {
                    if (row & (1 << gx)) != 0 {
                        let px = cursor_x + (gx * scale) as i32;
                        let py = start_y + gy * scale;
                        if px >= 0 {
                            fill_rect(buffer, w, h, px as usize, py, scale, scale, color);
                        }
                    }
                }
            }
        }
        cursor_x += (8 * scale) as i32;
    }
}

fn text_width(text: &str, scale: usize) -> i32 {
    (text.chars().count() * 8 * scale) as i32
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

fn main() {
    let config = parse_cli_args();
    let pid = std::process::id();
    let start_time = Instant::now();

    // Parent watchdog: never leave an orphaned emulated-game process running if LunarQuest dies.
    {
        let parent = unsafe { libc::getppid() };
        std::thread::spawn(move || loop {
            std::thread::sleep(Duration::from_secs(2));
            let current = unsafe { libc::getppid() };
            if current != parent || current <= 1 {
                std::process::exit(0);
            }
        });
    }

    let event_loop = EventLoop::new().unwrap_or_else(|e| {
        eprintln!("LunarQuest runner: failed to initialize event loop: {e}");
        std::process::exit(1);
    });
    let window = Rc::new(
        WindowBuilder::new()
            .with_title(config.title.clone())
            .with_inner_size(winit::dpi::LogicalSize::new(380.0, 175.0))
            .with_resizable(false)
            .build(&event_loop)
            .unwrap_or_else(|e| {
                eprintln!("LunarQuest runner: failed to build window: {e}");
                std::process::exit(1);
            }),
    );

    let context = softbuffer::Context::new(window.clone()).unwrap_or_else(|e| {
        eprintln!("LunarQuest runner: failed to create softbuffer context: {e}");
        std::process::exit(1);
    });
    let mut surface = softbuffer::Surface::new(&context, window.clone()).unwrap_or_else(|e| {
        eprintln!("LunarQuest runner: failed to create surface: {e}");
        std::process::exit(1);
    });

    window.request_redraw();
    event_loop
        .set_control_flow(ControlFlow::WaitUntil(Instant::now() + Duration::from_millis(1000)));

    let exec_name = config
        .exec_name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(&config.exec_name)
        .to_string();
    let duration_secs = config.duration_secs;
    let game_title = config.title.clone();

    let window_clone = window.clone();
    let _ = event_loop.run(move |event, elwt| {
        match event {
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                elwt.exit();
            }
            Event::WindowEvent {
                event: WindowEvent::RedrawRequested,
                ..
            }
            | Event::AboutToWait => {
                let size = window_clone.inner_size();
                let width = size.width as usize;
                let height = size.height as usize;

                if width == 0 || height == 0 {
                    return;
                }

                if let (Some(w), Some(h)) =
                    (NonZeroU32::new(size.width), NonZeroU32::new(size.height))
                {
                    if surface.resize(w, h).is_err() {
                        return;
                    }

                    if let Ok(mut buffer) = surface.buffer_mut() {
                        let elapsed = start_time.elapsed().as_secs() as u32;
                        let progress = if duration_secs == 0 {
                            0.0_f32
                        } else {
                            (elapsed as f32 / duration_secs as f32).clamp(0.0, 1.0)
                        };
                        let complete = duration_secs > 0 && elapsed >= duration_secs;

                        // Background: obsidian. Row-major order keeps writes cache-friendly.
                        for y in 0..height {
                            for x in 0..width {
                                buffer[y * width + x] = BG;
                            }
                        }

                        // Hairline card.
                        let card_x = 8;
                        let card_y = 8;
                        let card_w = width.saturating_sub(16).max(1);
                        let card_h = height.saturating_sub(16).max(1);
                        fill_rect(&mut buffer, width, height, card_x, card_y, card_w, card_h, CARD);
                        fill_rect(&mut buffer, width, height, card_x, card_y, card_w, 1, CARD_BORDER);
                        fill_rect(
                            &mut buffer,
                            width,
                            height,
                            card_x,
                            card_y + card_h - 1,
                            card_w,
                            1,
                            CARD_BORDER,
                        );
                        fill_rect(&mut buffer, width, height, card_x, card_y, 1, card_h, CARD_BORDER);
                        fill_rect(
                            &mut buffer,
                            width,
                            height,
                            card_x + card_w - 1,
                            card_y,
                            1,
                            card_h,
                            CARD_BORDER,
                        );
                        fill_rect(
                            &mut buffer,
                            width,
                            height,
                            card_x + 1,
                            card_y + 1,
                            card_w - 2,
                            1,
                            TOP_HIGHLIGHT,
                        );

                        // Top row: dot + wordmark, right-aligned signal pill.
                        fill_rect(&mut buffer, width, height, card_x + 12, card_y + 12, 5, 5, DOT);
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            "LUNARQUEST RUNNER",
                            (card_x + 22) as i32,
                            card_y + 11,
                            1,
                            TEXT_MUTED,
                        );
                        let badge = "\u{25cf} SIGNAL ACTIVE";
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            badge,
                            (card_x + card_w - 12) as i32 - text_width(badge, 1),
                            card_y + 11,
                            1,
                            TEXT_SECONDARY,
                        );

                        // Hero title.
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            &truncate_chars(&game_title, 20),
                            (card_x + 12) as i32,
                            card_y + 30,
                            2,
                            TEXT_PRIMARY,
                        );

                        // Binary / PID readout.
                        let readout = format!("{} \u{00b7} PID {}", exec_name, pid);
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            &truncate_chars(&readout, 38),
                            (card_x + 12) as i32,
                            card_y + 56,
                            1,
                            TEXT_SECONDARY,
                        );

                        // Progress track.
                        let bar_x = card_x + 12;
                        let bar_y = card_y + 78;
                        let bar_w = card_w.saturating_sub(24);
                        fill_rect(&mut buffer, width, height, bar_x, bar_y, bar_w, 4, TRACK);
                        let fill_w = (bar_w as f32 * progress) as usize;
                        if fill_w > 0 {
                            fill_rect(
                                &mut buffer,
                                width,
                                height,
                                bar_x,
                                bar_y,
                                fill_w,
                                4,
                                if complete { SUCCESS } else { WHITE },
                            );
                        }

                        // Timer + percent.
                        let timer = if duration_secs == 0 {
                            format!("{} / continuous", clock(elapsed))
                        } else {
                            format!(
                                "{} / {}",
                                clock(elapsed.min(duration_secs)),
                                clock(duration_secs)
                            )
                        };
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            &timer,
                            (bar_x) as i32,
                            bar_y + 11,
                            1,
                            if complete { SUCCESS } else { TEXT_PRIMARY },
                        );
                        let percent = if duration_secs == 0 {
                            "MANUAL".to_string()
                        } else {
                            format!("{}%", (progress * 100.0).round() as u32)
                        };
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            &percent,
                            (bar_x + bar_w) as i32 - text_width(&percent, 1),
                            bar_y + 11,
                            1,
                            TEXT_SECONDARY,
                        );

                        // Footer.
                        let footer_y = card_y + card_h - 18;
                        fill_rect(
                            &mut buffer,
                            width,
                            height,
                            card_x + 12,
                            footer_y - 6,
                            card_w.saturating_sub(24),
                            1,
                            CARD_BORDER,
                        );
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            "Keep open \u{00b7} Closing stops quest progress",
                            (card_x + 12) as i32,
                            footer_y,
                            1,
                            TEXT_MUTED,
                        );

                        let _ = buffer.present();
                    }
                }

                elwt.set_control_flow(
                    ControlFlow::WaitUntil(Instant::now() + Duration::from_millis(1000)),
                );
            }
            _ => (),
        }
    });
}
