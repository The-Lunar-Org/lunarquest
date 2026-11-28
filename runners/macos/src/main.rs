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


#[allow(clippy::too_many_arguments)]
fn draw_progress(
    buffer: &mut [u32],
    w: usize,
    h: usize,
    x: usize,
    y: usize,
    bar_w: usize,
    progress: f32,
    complete: bool,
    animated: bool,
    elapsed_ms: u64,
) {
    fill_rect(buffer, w, h, x, y, bar_w, 4, TRACK);
    let fill_w = (bar_w as f32 * progress) as usize;
    if fill_w > 0 {
        fill_rect(buffer, w, h, x, y, fill_w, 4, if complete { SUCCESS } else { WHITE });
    }
    if animated && !complete && bar_w > 0 {
        let shimmer_w = 46.min(bar_w);
        let travel = bar_w.saturating_sub(shimmer_w).max(1) as u64;
        let offset = ((elapsed_ms / 18) % (travel + shimmer_w as u64)) as usize;
        let shimmer_x = offset.min(bar_w.saturating_sub(1));
        let visible = shimmer_w.min(bar_w.saturating_sub(shimmer_x));
        if visible > 0 {
            fill_rect(buffer, w, h, x + shimmer_x, y, visible, 1, TOP_HIGHLIGHT);
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn render_scene(
    buffer: &mut [u32],
    width: usize,
    height: usize,
    style: OverlayStyle,
    title: &str,
    exec_name: &str,
    pid: u32,
    elapsed: u32,
    elapsed_ms: u64,
    duration_secs: u32,
    progress: f32,
    complete: bool,
) {
    for y in 0..height {
        for x in 0..width {
            buffer[y * width + x] = BG;
        }
    }

    if style == OverlayStyle::Minimal {
        let x = 12usize;
        let y = 12usize;
        fill_rect(buffer, width, height, x, y + 2, 4, 4, if complete { SUCCESS } else { DOT });
        draw_text(buffer, width, height, "LUNARQUEST", (x + 10) as i32, y, 1, TEXT_MUTED);
        draw_text(
            buffer,
            width,
            height,
            &truncate_chars(title, 22),
            x as i32,
            y + 18,
            1,
            TEXT_PRIMARY,
        );
        let timer_text = if complete {
            "COMPLETE".to_string()
        } else if duration_secs == 0 {
            "MANUAL".to_string()
        } else {
            format!("{}%", (progress * 100.0).round() as u32)
        };
        draw_text(
            buffer,
            width,
            height,
            &timer_text,
            (width as i32 - 12) - text_width(&timer_text, 1),
            y + 18,
            1,
            if complete { SUCCESS } else { TEXT_SECONDARY },
        );
        fill_rect(buffer, width, height, 0, height - 3, width, 3, TRACK);
        let fill_w = (width as f32 * progress) as usize;
        if fill_w > 0 {
            fill_rect(buffer, width, height, 0, height - 3, fill_w, 3, if complete { SUCCESS } else { WHITE });
        }
        return;
    }

    let monogram = style == OverlayStyle::Card;
    let animated = style == OverlayStyle::Animated;
    let card_x = 8usize;
    let card_y = 8usize;
    let card_w = width.saturating_sub(16).max(1);
    let card_h = height.saturating_sub(16).max(1);
    fill_rect(buffer, width, height, card_x, card_y, card_w, card_h, CARD);
    fill_rect(buffer, width, height, card_x, card_y, card_w, 1, CARD_BORDER);
    fill_rect(buffer, width, height, card_x, card_y + card_h - 1, card_w, 1, CARD_BORDER);
    fill_rect(buffer, width, height, card_x, card_y, 1, card_h, CARD_BORDER);
    fill_rect(buffer, width, height, card_x + card_w - 1, card_y, 1, card_h, CARD_BORDER);
    fill_rect(buffer, width, height, card_x + 1, card_y + 1, card_w - 2, 1, TOP_HIGHLIGHT);
    if animated {
        let pulse = if (elapsed_ms / 600).is_multiple_of(2) { TOP_HIGHLIGHT } else { CARD_BORDER };
        fill_rect(buffer, width, height, card_x + 1, card_y + 1, card_w - 2, 2, pulse);
    }

    let dot_color = if animated && (elapsed_ms / 400).is_multiple_of(2) { WHITE } else { DOT };
    fill_rect(buffer, width, height, card_x + 12, card_y + 12, 5, 5, dot_color);
    draw_text(
        buffer,
        width,
        height,
        if monogram { "LUNARQUEST \u{00b7} CARD" } else if animated { "LUNARQUEST \u{00b7} ANIMATED" } else { "LUNARQUEST RUNNER" },
        (card_x + 22) as i32,
        card_y + 11,
        1,
        TEXT_MUTED,
    );
    let badge = if complete { "\u{25cf} COMPLETE" } else if animated { "\u{25cf} LIVE" } else { "\u{25cf} SIGNAL ACTIVE" };
    draw_text(
        buffer,
        width,
        height,
        badge,
        (card_x + card_w - 12) as i32 - text_width(badge, 1),
        card_y + 11,
        1,
        if complete { SUCCESS } else { TEXT_SECONDARY },
    );

    // Every card gets a stable mark tile. It anchors the left edge and stops the layout
    // from reading as a title floating in an empty rectangle.
    let tile = 44usize;
    let tile_x = card_x + 12;
    let tile_y = card_y + 30;
    fill_rect(buffer, width, height, tile_x, tile_y, tile, tile, BG);
    fill_rect(buffer, width, height, tile_x, tile_y, tile, 1, CARD_BORDER);
    fill_rect(buffer, width, height, tile_x, tile_y + tile - 1, tile, 1, CARD_BORDER);
    fill_rect(buffer, width, height, tile_x, tile_y, 1, tile, CARD_BORDER);
    fill_rect(buffer, width, height, tile_x + tile - 1, tile_y, 1, tile, CARD_BORDER);
    let initial = title.chars().next().unwrap_or('L').to_ascii_uppercase().to_string();
    draw_text(buffer, width, height, &initial, (tile_x + 14) as i32, tile_y + 12, 3, TEXT_PRIMARY);

    let content_x = card_x + 68;
    draw_text(
        buffer,
        width,
        height,
        &truncate_chars(title, 11),
        content_x as i32,
        card_y + 30,
        2,
        TEXT_PRIMARY,
    );
    let readout = format!("{} \u{00b7} PID {}", exec_name, pid);
    draw_text(
        buffer,
        width,
        height,
        &truncate_chars(&readout, 22),
        content_x as i32,
        card_y + 56,
        1,
        TEXT_SECONDARY,
    );

    // Big remaining/elapsed figure on the right balances the card and makes the state
    // readable at a glance.
    let big_value = if complete {
        "DONE".to_string()
    } else if duration_secs == 0 {
        clock(elapsed)
    } else {
        clock(duration_secs.saturating_sub(elapsed))
    };
    let big_label = if duration_secs == 0 { "ELAPSED" } else { "REMAINING" };
    let right_edge = (card_x + card_w - 12) as i32;
    draw_text(
        buffer,
        width,
        height,
        &big_value,
        right_edge - text_width(&big_value, 2),
        card_y + 36,
        2,
        if complete { SUCCESS } else { TEXT_PRIMARY },
    );
    draw_text(
        buffer,
        width,
        height,
        big_label,
        right_edge - text_width(big_label, 1),
        card_y + 56,
        1,
        TEXT_MUTED,
    );

    let bar_x = card_x + 12;
    let bar_y = card_y + 84;
    let bar_w = (card_x + card_w).saturating_sub(12).saturating_sub(bar_x);
    draw_progress(buffer, width, height, bar_x, bar_y, bar_w, progress, complete, animated, elapsed_ms);

    let timer_text = if duration_secs == 0 {
        format!("{} / continuous", clock(elapsed))
    } else {
        format!("{} / {}", clock(elapsed.min(duration_secs)), clock(duration_secs))
    };
    draw_text(
        buffer,
        width,
        height,
        &timer_text,
        bar_x as i32,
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
        buffer,
        width,
        height,
        &percent,
        (bar_x + bar_w) as i32 - text_width(&percent, 1),
        bar_y + 11,
        1,
        TEXT_SECONDARY,
    );

    let footer_y = card_y + card_h - 18;
    fill_rect(buffer, width, height, card_x + 12, footer_y.saturating_sub(6), card_w.saturating_sub(24), 1, CARD_BORDER);
    draw_text(
        buffer,
        width,
        height,
        "Keep open \u{00b7} Closing stops quest progress",
        (card_x + 12) as i32,
        footer_y,
        1,
        TEXT_MUTED,
    );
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
    let (window_w, window_h) = match config.style {
        OverlayStyle::Minimal => (320.0, 86.0),
        OverlayStyle::Themed => (360.0, 170.0),
        OverlayStyle::Animated => (380.0, 175.0),
        OverlayStyle::Card => (420.0, 190.0),
    };
    let window = Rc::new(
        WindowBuilder::new()
            .with_title(config.title.clone())
            .with_inner_size(winit::dpi::LogicalSize::new(window_w, window_h))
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
    event_loop.set_control_flow(ControlFlow::WaitUntil(
        Instant::now() + Duration::from_millis(if config.style == OverlayStyle::Animated { 33 } else { 1000 }),
    ));

    let exec_name = config
        .exec_name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(&config.exec_name)
        .to_string();
    let duration_secs = config.duration_secs;
    let game_title = config.title.clone();
    let overlay_style = config.style;
    let redraw_ms = if overlay_style == OverlayStyle::Animated { 33 } else { 1000 };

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

                        let elapsed_ms = start_time.elapsed().as_millis() as u64;
                        render_scene(
                            &mut buffer,
                            width,
                            height,
                            overlay_style,
                            &game_title,
                            &exec_name,
                            pid,
                            elapsed,
                            elapsed_ms,
                            duration_secs,
                            progress,
                            complete,
                        );

                        let _ = buffer.present();
                    }
                }

                elwt.set_control_flow(
                    ControlFlow::WaitUntil(Instant::now() + Duration::from_millis(redraw_ms)),
                );
            }
            _ => (),
        }
    });
}
