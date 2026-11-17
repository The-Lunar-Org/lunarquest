use std::env;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

fn parse_title() -> String {
    let args: Vec<String> = env::args().collect();
    let mut title = "LunarQuest Linux Game Runner".to_string();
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
    title
}

fn main() {
    let title = parse_title();
    println!("[LunarQuest Runner (Linux)] Emulated game session active: '{}'", title);
    println!("[LunarQuest Runner (Linux)] Process ID: {}", std::process::id());

    let running = Arc::new(AtomicBool::new(true));
    let r = running.clone();

    // Exit automatically if the LunarQuest parent process dies, so no orphaned fake-game
    // processes linger after the app quits or crashes.
    #[cfg(target_os = "linux")]
    {
        let parent = unsafe { libc::getppid() };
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
    }

    // Loop until signaled
    while r.load(Ordering::SeqCst) {
        thread::sleep(Duration::from_secs(1));
    }

    println!("[LunarQuest Runner (Linux)] Emulated session exiting cleanly.");
}
