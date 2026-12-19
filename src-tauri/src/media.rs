use std::ptr::NonNull;

use block2::RcBlock;
use objc2::runtime::AnyObject;
use objc2_foundation::{NSDictionary, NSString};
use objc2_media_player::{
    MPMediaItemPropertyArtist, MPMediaItemPropertyTitle, MPNowPlayingInfoCenter,
    MPNowPlayingPlaybackState, MPRemoteCommandCenter, MPRemoteCommandEvent,
    MPRemoteCommandHandlerStatus,
};
use tauri::AppHandle;

pub fn setup_media_controls(app: &AppHandle) {
    // SAFETY: objc2-media-player marks these bindings unsafe because they are unaudited.
    // The command center is a process-wide singleton. Each handler block owns an AppHandle
    // (Send + Sync) and a &'static str, and run_remote_command locks its own state, so the
    // queue MediaPlayer calls it on does not matter. MediaPlayer retains the block.
    unsafe {
        let center = MPRemoteCommandCenter::sharedCommandCenter();
        for (command, name) in [
            (center.playCommand(), "play"),
            (center.pauseCommand(), "pause"),
            (center.togglePlayPauseCommand(), "toggle"),
            (center.nextTrackCommand(), "next"),
            (center.previousTrackCommand(), "previous"),
        ] {
            let app = app.clone();
            let handler = RcBlock::new(move |_: NonNull<MPRemoteCommandEvent>| {
                crate::tray::run_remote_command(&app, name);
                MPRemoteCommandHandlerStatus::Success
            });
            command.setEnabled(true);
            let _ = command.addTargetWithHandler(&handler);
        }
    }
}

pub fn update_metadata(title: &str, artist: &str) {
    let title = NSString::from_str(title);
    let artist = NSString::from_str(artist);
    // SAFETY: the keys are MediaPlayer's own NSString constants and the values are NSStrings,
    // the types nowPlayingInfo documents for title and artist. The center copies the dictionary.
    unsafe {
        let info = NSDictionary::<NSString, AnyObject>::from_slices(
            &[MPMediaItemPropertyTitle, MPMediaItemPropertyArtist],
            &[&title, &artist],
        );
        MPNowPlayingInfoCenter::defaultCenter().setNowPlayingInfo(Some(&info));
    }
}

pub fn update_playback(playing: bool) {
    let state = if playing {
        MPNowPlayingPlaybackState::Playing
    } else {
        MPNowPlayingPlaybackState::Paused
    };
    // SAFETY: an enum value on the process-wide info center.
    unsafe { MPNowPlayingInfoCenter::defaultCenter().setPlaybackState(state) };
}

#[cfg(test)]
mod tests {
    use super::*;

    // Publishes to this Mac's Now Playing center, which a live player may own. CI runs it.
    #[test]
    #[ignore = "writes to the system Now Playing center; run with --include-ignored"]
    fn track_info_reaches_now_playing() {
        update_metadata("Song", "Artist");

        let info = unsafe { MPNowPlayingInfoCenter::defaultCenter().nowPlayingInfo() }.unwrap();
        let read = |key: &NSString| {
            let value = info
                .objectForKey(key)
                .unwrap()
                .downcast::<NSString>()
                .unwrap();
            value.to_string()
        };
        assert_eq!(read(unsafe { MPMediaItemPropertyTitle }), "Song");
        assert_eq!(read(unsafe { MPMediaItemPropertyArtist }), "Artist");
    }
}
