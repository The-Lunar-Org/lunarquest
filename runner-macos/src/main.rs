use font8x8::UnicodeFonts;
use std::env;
use std::num::NonZeroU32;
use std::rc::Rc;
use std::time::{Duration, Instant};
use winit::event::{Event, WindowEvent};
use winit::event_loop::{ControlFlow, EventLoop};
use winit::window::WindowBuilder;

#[derive(Debug, Clone)]
struct RunnerConfig {
    title: String,
}

impl Default for RunnerConfig {
    fn default() -> Self {
        RunnerConfig {
            title: "LunarQuest Game Runner".to_string(),
        }
    }
}

fn parse_cli_args() -> RunnerConfig {
    let args: Vec<String> = env::args().collect();
    let mut config = RunnerConfig::default();
    let mut idx = 1;

    while idx < args.len() {
        match args[idx].as_str() {
            "--title" | "-t" | "--name" => {
                if idx + 1 < args.len() {
                    config.title = args[idx + 1].clone();
                    idx += 2;
                } else {
                    idx += 1;
                }
            }
            _ => {
                idx += 1;
            }
        }
    }

    config
}

/// Draw a single pixel if within bounds
#[inline]
fn set_pixel(buffer: &mut [u32], w: usize, h: usize, x: usize, y: usize, color: u32) {
    if x < w && y < h {
        buffer[y * w + x] = color;
    }
}

/// Fill a rectangle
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

/// Draw text using font8x8 with integer scaling
fn draw_text(
    buffer: &mut [u32],
    w: usize,
    h: usize,
    text: &str,
    start_x: usize,
    start_y: usize,
    scale: usize,
    color: u32,
) {
    let mut cursor_x = start_x;
    for ch in text.chars() {
        if ch == '\n' {
            cursor_x = start_x;
            continue;
        }
        if let Some(glyph) = font8x8::BASIC_FONTS.get(ch) {
            for (gy, row) in glyph.iter().enumerate() {
                for gx in 0..8 {
                    if (row & (1 << gx)) != 0 {
                        let px = cursor_x + gx * scale;
                        let py = start_y + gy * scale;
                        fill_rect(buffer, w, h, px, py, scale, scale, color);
                    }
                }
            }
        }
        cursor_x += 8 * scale;
    }
}

fn main() {
    let config = parse_cli_args();
    let game_title = config.title.clone();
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

    let event_loop = EventLoop::new().expect("LunarQuest: failed to initialize event loop");
    let window = Rc::new(
        WindowBuilder::new()
            .with_title(config.title)
            .with_inner_size(winit::dpi::LogicalSize::new(540.0, 340.0))
            .with_min_inner_size(winit::dpi::LogicalSize::new(400.0, 260.0))
            .with_resizable(true)
            .build(&event_loop)
            .expect("LunarQuest: failed to build window"),
    );

    let context = softbuffer::Context::new(window.clone()).expect("Failed to create softbuffer context");
    let mut surface =
        softbuffer::Surface::new(&context, window.clone()).expect("Failed to create surface");

    // Guarantee the window paints an opaque dark frame on launch even if the first
    // `AboutToWait`/redraw timing differs across macOS versions, so the runner is never shown
    // as a blank white surface.
    window.request_redraw();

    event_loop.set_control_flow(ControlFlow::WaitUntil(Instant::now() + Duration::from_millis(33)));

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

                if let (Some(w), Some(h)) = (NonZeroU32::new(size.width), NonZeroU32::new(size.height)) {
                    if surface.resize(w, h).is_err() {
                        return;
                    }

                    if let Ok(mut buffer) = surface.buffer_mut() {
                        let elapsed = start_time.elapsed();
                        let total_secs = elapsed.as_secs();
                        let mins = total_secs / 60;
                        let secs = total_secs % 60;
                        let target_secs = 15 * 60; // 15 mins Discord quest standard
                        let progress = ((total_secs as f32 / target_secs as f32).min(1.0) * 100.0) as u32;

                        // Pulse calculation for animation (sinusoidal 0..255)
                        let t = (elapsed.as_millis() as f64) / 400.0;
                        let pulse_factor = (t.sin() * 0.5 + 0.5) as f32; // 0.0 to 1.0

                        // 1. Background: Matte Pitch Black
                        let bg_color = 0x0009090b;
                        for x in 0..width {
                            for y in 0..height {
                                buffer[y * width + x] = bg_color;
                            }
                        }

                        // 2. Central HUD Card Box
                        let card_w = (width as isize - 32).max(300) as usize;
                        let card_h = (height as isize - 32).max(200) as usize;
                        let card_x = (width - card_w) / 2;
                        let card_y = (height - card_h) / 2;

                        fill_rect(&mut buffer, width, height, card_x, card_y, card_w, card_h, 0x000c0c0e);

                        // Card Border: Clean Minimalist Hairline
                        for x in card_x..(card_x + card_w) {
                            set_pixel(&mut buffer, width, height, x, card_y, 0x0027272a);
                            set_pixel(&mut buffer, width, height, x, card_y + card_h - 1, 0x0027272a);
                        }
                        for y in card_y..(card_y + card_h) {
                            set_pixel(&mut buffer, width, height, card_x, y, 0x0027272a);
                            set_pixel(&mut buffer, width, height, card_x + card_w - 1, y, 0x0027272a);
                        }

                        // 3. Header: Clean Monospace Identifier
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            "LUNARQUEST // DISCORD GAME BRIDGE",
                            card_x + 20,
                            card_y + 18,
                            1,
                            0x0071717a,
                        );

                        // Animated Minimal Beacon Dot (emerald / white glow)
                        let dot_g = (180.0 + pulse_factor * 75.0) as u32;
                        let dot_color = (0x0010 << 16) | (dot_g << 8) | 0x0080;
                        fill_rect(&mut buffer, width, height, card_x + card_w - 28, card_y + 18, 6, 6, dot_color);

                        // 4. Game Title (Crisp Pure White Scale 2)
                        let title_display = if game_title.len() > 24 {
                            format!("{}...", &game_title[..21])
                        } else {
                            game_title.clone()
                        };
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            &title_display,
                            card_x + 20,
                            card_y + 44,
                            2,
                            0x00fafafa,
                        );

                        // 5. Process & System Metadata
                        let pid_text = format!("HOST PID: {} • NATIVE DARWIN WINDOW • ACTIVE BRIDGE", pid);
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            &pid_text,
                            card_x + 20,
                            card_y + 78,
                            1,
                            0x0052525b,
                        );

                        // Subtle Divider Line
                        fill_rect(&mut buffer, width, height, card_x + 20, card_y + 98, card_w - 40, 1, 0x001f1f23);

                        // 6. Quest Timer Section
                        let timer_text = format!("QUEST PROGRESS: {:02}:{:02} / 15:00   ({}%)", mins, secs, progress);
                        let timer_color = if progress >= 100 { 0x0034d399 } else { 0x00e4e4e7 };
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            &timer_text,
                            card_x + 20,
                            card_y + 115,
                            1,
                            timer_color,
                        );

                        // 7. Sleek Thin Progress Bar (6px Height)
                        let bar_x = card_x + 20;
                        let bar_y = card_y + 135;
                        let bar_w = card_w - 40;
                        let bar_h = 6;

                        // Track
                        fill_rect(&mut buffer, width, height, bar_x, bar_y, bar_w, bar_h, 0x0018181b);

                        // Fill (pure white or emerald)
                        let fill_w = ((bar_w as f32) * (progress as f32 / 100.0)) as usize;
                        if fill_w > 0 {
                            let bar_color = if progress >= 100 { 0x0010b981 } else { 0x00ffffff };
                            fill_rect(&mut buffer, width, height, bar_x, bar_y, fill_w, bar_h, bar_color);
                        }

                        // Subtle border
                        for x in bar_x..(bar_x + bar_w) {
                            set_pixel(&mut buffer, width, height, x, bar_y, 0x0027272a);
                            set_pixel(&mut buffer, width, height, x, bar_y + bar_h - 1, 0x0027272a);
                        }
                        for y in bar_y..(bar_y + bar_h) {
                            set_pixel(&mut buffer, width, height, bar_x, y, 0x0027272a);
                            set_pixel(&mut buffer, width, height, card_x + bar_w - 1, y, 0x0027272a);
                        }

                        // 8. Status Footer Inside Card
                        let (footer_text, footer_color) = if progress >= 100 {
                            ("[ 15:00 COMPLETE ] DISCORD REWARD READY TO CLAIM", 0x0034d399)
                        } else {
                            ("KEEP WINDOW OPEN TO COMPLETE DISCORD QUEST PROGRESS", 0x0071717a)
                        };
                        draw_text(
                            &mut buffer,
                            width,
                            height,
                            footer_text,
                            card_x + 20,
                            card_y + card_h - 26,
                            1,
                            footer_color,
                        );

                        let _ = buffer.present();
                    }
                }

                // Schedule next frame (~30 FPS)
                elwt.set_control_flow(ControlFlow::WaitUntil(Instant::now() + Duration::from_millis(33)));
            }
            _ => (),
        }
    });
}
