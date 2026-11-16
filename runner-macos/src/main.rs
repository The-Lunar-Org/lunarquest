use std::env;
use winit::event::{Event, WindowEvent};
use winit::event_loop::{ControlFlow, EventLoop};
use winit::window::WindowBuilder;

#[derive(Debug)]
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

fn main() {
    let config = parse_cli_args();
    let event_loop = EventLoop::new().expect("LunarQuest: failed to initialize event loop");
    let _window = WindowBuilder::new()
        .with_title(config.title)
        .with_inner_size(winit::dpi::LogicalSize::new(450.0, 260.0))
        .with_resizable(true)
        .build(&event_loop)
        .expect("LunarQuest: failed to build window");

    event_loop.set_control_flow(ControlFlow::Wait);

    let _ = event_loop.run(move |event, elwt| match event {
        Event::WindowEvent {
            event: WindowEvent::CloseRequested,
            ..
        } => {
            elwt.exit();
        }
        _ => (),
    });
}
