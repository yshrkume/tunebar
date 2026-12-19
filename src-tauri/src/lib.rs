mod commands;
mod media;
mod tray;

#[derive(Clone, Copy)]
enum RemoteCommand {
    Toggle,
    Play,
    Pause,
    Next,
    Previous,
}

impl RemoteCommand {
    fn from_str(value: &str) -> Option<Self> {
        match value.to_ascii_lowercase().as_str() {
            "toggle" => Some(Self::Toggle),
            "play" => Some(Self::Play),
            "pause" => Some(Self::Pause),
            "next" => Some(Self::Next),
            "previous" | "prev" => Some(Self::Previous),
            _ => None,
        }
    }

    fn as_bridge_command(self) -> &'static str {
        match self {
            Self::Toggle => "toggle",
            Self::Play => "play",
            Self::Pause => "pause",
            Self::Next => "next",
            Self::Previous => "previous",
        }
    }
}

fn parse_remote_command(args: &[String]) -> Option<RemoteCommand> {
    let mut args_iter = args.iter();
    while let Some(arg) = args_iter.next() {
        if arg == "--remote" {
            return args_iter
                .next()
                .and_then(|command| RemoteCommand::from_str(command));
        }
    }
    None
}

enum Startup {
    Remote(RemoteCommand),
    Hidden,
    ShowPlayer,
}

/// A native launch shows the player before any tray click. Only a login-item launch
/// (`--background`) stays hidden, and `--remote` only sends its command.
fn startup(args: &[String]) -> Startup {
    if let Some(command) = parse_remote_command(args) {
        Startup::Remote(command)
    } else if args.iter().any(|arg| arg == "--background") {
        Startup::Hidden
    } else {
        Startup::ShowPlayer
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if let Some(command) = parse_remote_command(&args) {
                tray::run_remote_command(app, command.as_bridge_command());
                return;
            }

            // When a second instance is launched without remote command, show the popover.
            tray::show_popover(app);
        }))
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .args(["--background"])
                .build(),
        )
        .plugin(tauri_plugin_positioner::init())
        .menu(|app| {
            use tauri::menu::{Menu, MenuItem, Submenu};
            // The menu bar is hidden (Accessory app), but its shortcuts work while the
            // player is in front. They are the way back from Google sign-in.
            let menu = Menu::default(app)?;
            menu.append(&Submenu::with_items(
                app,
                "Navigate",
                true,
                &[
                    &MenuItem::with_id(app, "back", "Back", true, Some("CmdOrCtrl+["))?,
                    &MenuItem::with_id(app, "forward", "Forward", true, Some("CmdOrCtrl+]"))?,
                    &MenuItem::with_id(app, "home", "Home", true, Some("CmdOrCtrl+Shift+H"))?,
                ],
            )?)?;
            Ok(menu)
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            "back" => tray::go_back_or_forward(app, true),
            "forward" => tray::go_back_or_forward(app, false),
            "home" => tray::go_home(app),
            _ => {}
        })
        .manage(std::sync::Mutex::new(tray::RemoteState::default()))
        .invoke_handler(tauri::generate_handler![
            commands::update_track_info,
            commands::update_playback_state,
        ])
        .setup(|app| {
            // Hide from Dock (Accessory app — menu bar only)
            #[cfg(target_os = "macos")]
            {
                use tauri::ActivationPolicy;
                let _ = app
                    .handle()
                    .set_activation_policy(ActivationPolicy::Accessory);
            }

            tray::create_tray(app.handle())?;
            media::setup_media_controls(app.handle());

            match startup(&std::env::args().collect::<Vec<_>>()) {
                Startup::Remote(command) => {
                    tray::run_remote_command(app.handle(), command.as_bridge_command())
                }
                Startup::Hidden => {}
                Startup::ShowPlayer => tray::show_popover(app.handle()),
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building TuneBar")
        .run(|app, event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                tray::show_popover(app);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::{startup, RemoteCommand, Startup};

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|arg| arg.to_string()).collect()
    }

    #[test]
    fn a_native_launch_shows_the_player() {
        for launch in [
            &["tunebar"][..],
            &["tunebar", "-psn_0_12345"],
            &["tunebar", "--remote", "nonsense"],
        ] {
            assert!(
                matches!(startup(&args(launch)), Startup::ShowPlayer),
                "{launch:?}"
            );
        }
        assert!(matches!(
            startup(&args(&["tunebar", "--background"])),
            Startup::Hidden
        ));
        assert!(matches!(
            startup(&args(&["tunebar", "--remote", "pause"])),
            Startup::Remote(RemoteCommand::Pause)
        ));
    }
}
