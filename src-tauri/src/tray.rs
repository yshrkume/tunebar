use std::sync::Mutex;

use tauri::{
    menu::{CheckMenuItemBuilder, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_positioner::{Position, WindowExt};

const MAIN_WINDOW_LABEL: &str = "main";
const TRAY_IMAGE: &str = "TrayTemplate";
const MUSIC_HOME: &str = "https://music.youtube.com/";
const WINDOW_WIDTH: f64 = 400.0;
const WINDOW_HEIGHT: f64 = 600.0;
// Pressing the tray icon takes focus from the player before the click arrives.
// The left-press count when a held press hid the player tells the click that
// follows apart from a later one.
static HIDDEN_BY_PRESS: Mutex<Option<u32>> = Mutex::new(None);
// Use Safari UA — WKWebView IS WebKit so this is legitimate.
// Chrome UA gets blocked by Google Sign-In ("This browser may not be secure").
// Safari UA works for both Google login and YouTube Music.
const USER_AGENT: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15";

pub fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    // Check current autostart state
    let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);

    let launch_login_item = CheckMenuItemBuilder::with_id("launch_login", "Launch at Login")
        .checked(autostart_enabled)
        .build(app)?;
    let show_item = MenuItem::with_id(app, "show", "Open TuneBar", true, None::<&str>)?;
    let reload_item = MenuItem::with_id(app, "reload", "Reload YouTube Music", true, None::<&str>)?;
    let pip_item = MenuItem::with_id(app, "pip", "Picture in Picture", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit TuneBar", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &show_item,
            &reload_item,
            &launch_login_item,
            &pip_item,
            &separator,
            &quit_item,
        ],
    )?;

    let launch_login_clone = launch_login_item.clone();

    let tray = TrayIconBuilder::new()
        .icon_templated(tauri::include_image!("icons/TrayTemplate.png"))
        .tooltip("TuneBar")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "show" => show_popover(app),
            "reload" => {
                show_popover(app);
                if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
                    if let Err(error) =
                        window.navigate(MUSIC_HOME.parse().expect("valid music URL"))
                    {
                        eprintln!("TuneBar: could not reload music: {error}");
                    }
                }
            }
            "quit" => {
                app.exit(0);
            }
            "pip" => {
                if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
                    let _ = window.eval("window.__MUSIC_BRIDGE__?.requestPiP()");
                }
            }
            "launch_login" => {
                let autolaunch = app.autolaunch();
                let currently_enabled = autolaunch.is_enabled().unwrap_or(false);
                let result = if currently_enabled {
                    autolaunch.disable()
                } else {
                    autolaunch.enable()
                };
                if let Err(error) = result {
                    eprintln!("TuneBar: could not change launch at login: {error}");
                }
                let _ = launch_login_clone
                    .set_checked(autolaunch.is_enabled().unwrap_or(currently_enabled));
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            tauri_plugin_positioner::on_tray_event(tray.app_handle(), &event);
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                toggle_popover(app);
            }
        })
        .build(app)?;
    // AppKit loads TrayTemplate.png and TrayTemplate@2x.png from the bundle's Resources
    // as one image with both resolutions, and the "Template" suffix makes it a template.
    // An unbundled run (`tauri dev`) has no Resources and keeps the 1x image above.
    if let Err(error) = tray.with_inner_tray_icon(|tray| {
        tray.set_native_icon(Some(tray_icon::NativeIcon::Raw(TRAY_IMAGE.into())))
    })? {
        eprintln!("TuneBar: using the 1x tray image: {error}");
    }

    Ok(())
}

pub fn show_popover(app: &AppHandle) {
    let window = app
        .get_webview_window(MAIN_WINDOW_LABEL)
        .or_else(|| create_main_window(app));
    if let Some(window) = window {
        if window
            .move_window_constrained(Position::TrayBottomCenter)
            .is_err()
        {
            let _ = window.center();
        }
        if let Err(error) = window.show().and_then(|_| window.set_focus()) {
            eprintln!("TuneBar: could not show player: {error}");
        }
    }
}

fn is_music_page(url: &tauri::Url) -> bool {
    url.origin().ascii_serialization() == "https://music.youtube.com"
}

/// Returns to the Music home page from any page, Google sign-in included. On the Music
/// page it uses the app's own navigation (home-button.js), so playback keeps going.
pub fn go_home(app: &AppHandle) {
    let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) else {
        return;
    };
    let result = if window.url().is_ok_and(|url| is_music_page(&url)) {
        window.eval(format!(
            "window.__TUNEBAR_HOME__ ? window.__TUNEBAR_HOME__() : location.assign({MUSIC_HOME:?})"
        ))
    } else {
        window.navigate(MUSIC_HOME.parse().expect("valid music URL"))
    };
    if let Err(error) = result {
        eprintln!("TuneBar: could not go home: {error}");
    }
}

pub fn go_back_or_forward(app: &AppHandle, back: bool) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = window.eval(if back {
            "history.back()"
        } else {
            "history.forward()"
        });
    }
}

/// Links that ask for a new window go to the default browser. Only https, so a page can
/// never make TuneBar launch a local file or another app's URL scheme.
fn opens_in_browser(url: &tauri::Url) -> bool {
    url.scheme() == "https" && url.username().is_empty() && url.password().is_none()
}

fn open_in_browser(url: &tauri::Url) {
    match std::process::Command::new("/usr/bin/open")
        .arg(url.as_str())
        .spawn()
    {
        Ok(mut child) => {
            std::thread::spawn(move || child.wait());
        }
        Err(error) => eprintln!("TuneBar: could not open {url} in the browser: {error}"),
    }
}

fn is_allowed_navigation(url: &tauri::Url) -> bool {
    if url.scheme() != "https"
        || url.port_or_known_default() != Some(443)
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return false;
    }
    let host = url.host_str().unwrap_or("");
    [
        "youtube.com",
        "google.com",
        "googleapis.com",
        "gstatic.com",
        "googlevideo.com",
        "googletagmanager.com",
        "googleusercontent.com",
        "ytimg.com",
    ]
    .iter()
    .any(|suffix| host == *suffix || host.ends_with(&format!(".{suffix}")))
}

fn toggle_popover(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        if window.is_visible().unwrap_or(false) {
            let _ = window.hide();
            return;
        }
        let hidden_by = HIDDEN_BY_PRESS
            .lock()
            .ok()
            .and_then(|mut press| press.take());
        if hidden_by.is_some_and(|press| press == left_press_count()) {
            return;
        }
    }
    show_popover(app);
}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGEventSourceButtonState(state: i32, button: u32) -> bool;
    fn CGEventSourceCounterForEventType(state: i32, event_type: u32) -> u32;
}

const COMBINED_SESSION_STATE: i32 = 0;
const LEFT_BUTTON: u32 = 0;
const LEFT_MOUSE_DOWN: u32 = 1;

fn left_button_down() -> bool {
    // SAFETY: reads the session's mouse state; takes plain integers, no pointers.
    unsafe { CGEventSourceButtonState(COMBINED_SESSION_STATE, LEFT_BUTTON) }
}

fn left_press_count() -> u32 {
    // SAFETY: as above.
    unsafe { CGEventSourceCounterForEventType(COMBINED_SESSION_STATE, LEFT_MOUSE_DOWN) }
}

#[derive(Default)]
pub struct RemoteState {
    ready: bool,
    pending: Vec<String>,
}

pub fn run_remote_command(app: &AppHandle, command: &str) {
    let state = app.state::<Mutex<RemoteState>>();
    let Ok(mut state) = state.lock() else { return };
    if state.ready {
        if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
            send_command(&window, command);
            return;
        }
    }
    // Bound commands while offline or waiting for sign-in.
    if state.pending.len() < 32 {
        state.pending.push(command.to_owned());
    }
    drop(state);
    if app.get_webview_window(MAIN_WINDOW_LABEL).is_none() {
        create_main_window(app);
    }
}

fn send_command(window: &tauri::WebviewWindow, command: &str) {
    let command_json = serde_json::to_string(command).expect("serialize command");
    if let Err(error) = window.eval(format!(
        "window.__MUSIC_BRIDGE__?.runCommand({command_json})"
    )) {
        eprintln!("TuneBar: failed to send playback command: {error}");
    }
}

const BOOTSTRAP: &str = include_str!("../../src/scripts/bootstrap.js");
const SCRIPTS_MARKER: &str = "/* TUNEBAR_SCRIPTS */";

/// The injected scripts wrapped in bootstrap.js, which limits them to the top-level Music page.
fn init_script() -> String {
    let scripts = [
        include_str!("../../src/scripts/ad-blocker.js"),
        include_str!("../../src/scripts/media-bridge.js"),
        include_str!("../../src/scripts/error-handler.js"),
        include_str!("../../src/scripts/home-button.js"),
    ];
    BOOTSTRAP.replacen(SCRIPTS_MARKER, &scripts.join("\n"), 1)
}

fn create_main_window(app: &AppHandle) -> Option<tauri::WebviewWindow> {
    let builder = WebviewWindowBuilder::new(
        app,
        MAIN_WINDOW_LABEL,
        WebviewUrl::External(MUSIC_HOME.parse().unwrap()),
    )
    .title("TuneBar")
    .inner_size(WINDOW_WIDTH, WINDOW_HEIGHT)
    .decorations(false)
    .always_on_top(true)
    .visible(false)
    .skip_taskbar(true)
    .user_agent(USER_AGENT)
    .on_page_load(|window, payload| {
        let state = window.state::<Mutex<RemoteState>>();
        let Ok(mut state) = state.lock() else { return };
        state.ready = matches!(payload.event(), tauri::webview::PageLoadEvent::Finished)
            && is_music_page(payload.url());
        if state.ready {
            for command in state.pending.drain(..) {
                send_command(&window, &command);
            }
        }
    })
    .on_navigation(is_allowed_navigation)
    .on_new_window(|url, _| {
        if opens_in_browser(&url) {
            open_in_browser(&url);
        }
        tauri::webview::NewWindowResponse::Deny
    })
    .initialization_script(init_script());

    match builder.build() {
        Ok(window) => {
            // A newly created macOS window may report an initial unfocused
            // event. Only dismiss after it has actually acquired focus.
            let win_clone = window.clone();
            let has_focus = std::sync::atomic::AtomicBool::new(false);
            window.on_window_event(move |event| {
                use std::sync::atomic::Ordering;
                match event {
                    tauri::WindowEvent::Focused(true) => {
                        has_focus.store(true, Ordering::Relaxed);
                    }
                    tauri::WindowEvent::Focused(false)
                        if has_focus.swap(false, Ordering::Relaxed) =>
                    {
                        if let Ok(mut press) = HIDDEN_BY_PRESS.lock() {
                            *press = left_button_down().then(left_press_count);
                        }
                        let _ = win_clone.hide();
                    }
                    tauri::WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        let _ = win_clone.hide();
                    }
                    _ => {}
                }
            });
            Some(window)
        }
        Err(e) => {
            eprintln!("TuneBar: failed to create main window: {e}");
            None
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{is_allowed_navigation, opens_in_browser, BOOTSTRAP, SCRIPTS_MARKER};

    #[test]
    fn the_bootstrap_holds_one_place_for_the_scripts() {
        assert_eq!(BOOTSTRAP.matches(SCRIPTS_MARKER).count(), 1);
    }

    #[test]
    fn navigation_requires_https_and_real_google_domain_boundaries() {
        for url in [
            "https://music.youtube.com/",
            "https://accounts.google.com/signin",
            "https://www.youtube.com/",
        ] {
            assert!(is_allowed_navigation(&url.parse().unwrap()), "{url}");
        }
        for url in [
            "http://music.youtube.com/",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "https://youtube.com.evil.example/",
            "https://evilyoutube.com/",
            "https://music.youtube.com:8443/",
            "https://user:password@music.youtube.com/",
            "mailto:test@example.com",
        ] {
            assert!(!is_allowed_navigation(&url.parse().unwrap()), "{url}");
        }
    }

    #[test]
    fn new_windows_open_only_https_pages_in_the_browser() {
        for url in [
            "https://policies.google.com/privacy",
            "https://music.youtube.com/channel/UCvpredjG93ifbCP1Y77JyFA",
        ] {
            assert!(opens_in_browser(&url.parse().unwrap()), "{url}");
        }
        for url in [
            "http://example.com/",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "mailto:test@example.com",
            "itms-apps://apps.apple.com/app/id1",
            "https://user:password@example.com/",
        ] {
            assert!(!opens_in_browser(&url.parse().unwrap()), "{url}");
        }
    }
}
