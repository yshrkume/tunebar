// TuneBar Media Bridge - YouTube Music ↔ Rust IPC bridge
(function () {
  "use strict";

  // Utility: get the video element
  function getVideo() {
    return document.querySelector("video");
  }

  // Utility: simulate click on a button by selector
  function clickButton(selector) {
    const btn = document.querySelector(selector);
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  }

  const TITLE_SELECTOR = ".title.ytmusic-player-bar, .content-info-wrapper .title";
  const pendingCommands = [];
  const validCommands = new Set(["toggle", "play", "pause", "next", "previous", "prev"]);

  function normalizeRemoteCommand(command) {
    if (typeof command !== "string") return "";
    return command.trim().toLowerCase();
  }

  // Public bridge API
  window.__MUSIC_BRIDGE__ = {
    play() {
      const video = getVideo();
      if (video) video.play().catch(() => console.warn("TuneBar: playback requires interaction"));
    },

    pause() {
      const video = getVideo();
      if (video) video.pause();
    },

    togglePlay() {
      const video = getVideo();
      if (!video) return;
      if (video.paused) {
        video.play().catch(() => console.warn("TuneBar: playback requires interaction"));
      } else {
        video.pause();
      }
    },

    next() {
      // Use YouTube Music's next button
      clickButton(".next-button, .ytmusic-player-bar .next-button, tp-yt-paper-icon-button.next-button") ||
        clickButton('[aria-label="Next"]') ||
        clickButton(".ytp-next-button");
    },

    previous() {
      // Use YouTube Music's previous button
      clickButton(".previous-button, .ytmusic-player-bar .previous-button, tp-yt-paper-icon-button.previous-button") ||
        clickButton('[aria-label="Previous"]') ||
        clickButton(".ytp-prev-button");
    },

    getState() {
      const video = getVideo();
      const titleEl = document.querySelector(TITLE_SELECTOR);
      const artistEl = document.querySelector(
        ".byline.ytmusic-player-bar a, .content-info-wrapper .byline a, .subtitle .byline a"
      );

      return {
        playing: video ? !video.paused : false,
        title: titleEl?.textContent?.trim() || "",
        artist: artistEl?.textContent?.trim() || "",
        duration: video?.duration || 0,
        currentTime: video?.currentTime || 0,
      };
    },

    requestPiP() {
      const video = getVideo();
      if (video && document.pictureInPictureEnabled) {
        video.requestPictureInPicture().catch((e) => {
          console.warn("TuneBar: PiP request failed:", e);
        });
      }
    },

    exitPiP() {
      if (document.pictureInPictureElement) {
        document.exitPictureInPicture().catch(() => {});
      }
    },

    runCommand(command) {
      const normalized = normalizeRemoteCommand(command);
      if (!validCommands.has(normalized)) return false;
      if (!getVideo()) {
        if (pendingCommands.length < 32) pendingCommands.push(normalized);
        scheduleCheck();
        return false;
      }
      switch (normalized) {
        case "toggle":
          this.togglePlay();
          return true;
        case "play":
          this.play();
          return true;
        case "pause":
          this.pause();
          return true;
        case "next":
          this.next();
          return true;
        case "previous":
        case "prev":
          this.previous();
          return true;
        default:
          console.warn("TuneBar: Unknown remote command:", normalized);
          return true;
      }
    },
  };

  function flushPendingRemoteCommand() {
    if (!getVideo()) return;
    const commands = pendingCommands.splice(0);
    for (const command of commands) window.__MUSIC_BRIDGE__.runCommand(command);
  }

  // Track and playback change detection
  let lastTitle = "";
  let lastArtist = "";
  let lastPlaying = null;
  let checkQueued = false;
  let retryTimer = 0;
  let trackInfo = null;

  // Title and byline share a parent that excludes the elapsed time, which changes every second.
  const trackObserver = new MutationObserver(scheduleCheck);
  // Replacing that parent or any ancestor detaches it without a record on it. The ancestors'
  // own child lists show the replacement and nothing else.
  const ancestorObserver = new MutationObserver(() => {
    if (!trackInfo?.isConnected) scheduleCheck();
  });
  // Watches the whole document only while the title is missing or commands wait for a <video>.
  const pageObserver = new MutationObserver(scheduleCheck);

  // One check per task, however many events and mutations triggered it.
  function scheduleCheck() {
    if (checkQueued) return;
    checkQueued = true;
    queueMicrotask(checkTrackChange);
  }

  // A failed notification is sent again even if nothing else changes.
  function retryLater() {
    if (retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = 0;
      scheduleCheck();
    }, 2000);
  }

  function updateWatchers() {
    if (!trackInfo?.isConnected) {
      trackObserver.disconnect();
      ancestorObserver.disconnect();
      trackInfo = document.querySelector(TITLE_SELECTOR)?.parentElement ?? null;
      if (trackInfo) {
        trackObserver.observe(trackInfo, { childList: true, subtree: true, characterData: true });
        for (let node = trackInfo.parentNode; node; node = node.parentNode) {
          ancestorObserver.observe(node, { childList: true });
        }
      }
    }
    if (!trackInfo || pendingCommands.length) {
      pageObserver.observe(document.documentElement, { childList: true, subtree: true });
    } else {
      pageObserver.disconnect();
    }
    // A video removed while playing pauses without its event reaching document.
    getVideo()?.addEventListener("pause", scheduleCheck);
  }

  function checkTrackChange() {
    checkQueued = false;
    flushPendingRemoteCommand();
    updateWatchers();
    const state = window.__MUSIC_BRIDGE__.getState();

    // Notify Rust on track change
    if (state.title && (state.title !== lastTitle || state.artist !== lastArtist)) {
      lastTitle = state.title;
      lastArtist = state.artist;

      if (window.__TAURI_INTERNALS__) {
        window.__TAURI_INTERNALS__.invoke("update_track_info", {
          title: state.title,
          artist: state.artist,
        }).catch(() => { lastTitle = ""; lastArtist = ""; retryLater(); });
      }
    }

    // Notify Rust on playback state change
    if (lastPlaying !== state.playing) {
      lastPlaying = state.playing;

      if (window.__TAURI_INTERNALS__) {
        window.__TAURI_INTERNALS__.invoke("update_playback_state", {
          playing: state.playing,
        }).catch(() => { lastPlaying = null; retryLater(); });
      }
    }
  }

  // Media events do not bubble, but a capturing listener on document sees every <video>,
  // including one created or replaced after injection.
  for (const type of ["play", "pause", "emptied", "loadedmetadata"]) {
    document.addEventListener(type, scheduleCheck, true);
  }
  scheduleCheck();

  console.log("TuneBar: Media bridge initialized");
})();
