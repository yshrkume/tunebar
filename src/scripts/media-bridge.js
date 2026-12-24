// TuneBar Media Bridge - YouTube Music ↔ Rust IPC bridge
(function () {
  "use strict";

  // Utility: get the video element
  function getVideo() {
    return document.querySelector("video");
  }

  // YouTube Music's track skip buttons, in the order to try them.
  const NEXT_BUTTONS = [
    ".next-button, .ytmusic-player-bar .next-button, tp-yt-paper-icon-button.next-button",
    '[aria-label="Next"]',
    ".ytp-next-button",
  ];
  const PREVIOUS_BUTTONS = [
    ".previous-button, .ytmusic-player-bar .previous-button, tp-yt-paper-icon-button.previous-button",
    '[aria-label="Previous"]',
    ".ytp-prev-button",
  ];
  const skipButtons = { next: NEXT_BUTTONS, previous: PREVIOUS_BUTTONS, prev: PREVIOUS_BUTTONS };

  function findButton(selectors) {
    for (const selector of selectors) {
      const button = document.querySelector(selector);
      if (button) return button;
    }
    return null;
  }

  const TITLE_SELECTOR = ".title.ytmusic-player-bar, .content-info-wrapper .title";
  const pendingCommands = [];
  const validCommands = new Set(["toggle", "play", "pause", "next", "previous", "prev"]);

  function normalizeRemoteCommand(command) {
    if (typeof command !== "string") return "";
    return command.trim().toLowerCase();
  }

  // A skip starts the next video asynchronously. Pause the outgoing video immediately
  // and honor the same pause once if YouTube starts the incoming video afterward.
  let skipDeadline = 0;
  let pauseOnStart = false;

  function clearSkip() {
    skipDeadline = 0;
    pauseOnStart = false;
  }

  let pausedWhileHidden = null;

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    const video = pausedWhileHidden;
    pausedWhileHidden = null;
    if (video && video === getVideo() && !video.paused) video.pause();
  });

  document.addEventListener("emptied", (event) => {
    if (event.target === pausedWhileHidden) pausedWhileHidden = null;
  }, true);

  function skip(selectors) {
    clearSkip();
    const button = findButton(selectors);
    if (!button || button.matches(':disabled, [disabled], [aria-disabled="true"]')) return;
    pausedWhileHidden = null;
    // Bound the wait if the player never starts a new track.
    skipDeadline = performance.now() + 5000;
    button.click();
  }

  document.addEventListener("play", (event) => {
    if (event.target !== getVideo() || event.target.paused) return;
    pausedWhileHidden = null;
    if (!skipDeadline) return;
    if (pauseOnStart && performance.now() < skipDeadline) event.target.pause();
    clearSkip();
  }, true);
  for (const type of ["click", "keydown"]) {
    document.addEventListener(type, (event) => {
      if (event.isTrusted) clearSkip();
    }, true);
  }

  // Public bridge API
  window.__MUSIC_BRIDGE__ = {
    play() {
      pausedWhileHidden = null;
      clearSkip();
      const video = getVideo();
      if (video) video.play().catch(() => console.warn("TuneBar: playback requires interaction"));
    },

    pause() {
      pauseOnStart = performance.now() < skipDeadline;
      const video = getVideo();
      pausedWhileHidden = document.hidden ? video : null;
      if (video) video.pause();
    },

    togglePlay() {
      const video = getVideo();
      if (!video) return;
      if (video.paused) this.play();
      else this.pause();
    },

    next() {
      skip(NEXT_BUTTONS);
    },

    previous() {
      skip(PREVIOUS_BUTTONS);
    },

    getState() {
      const video = getVideo();
      const titleEl = document.querySelector(TITLE_SELECTOR);
      // The byline links the artist when signed in, but the narrow player shows plain
      // text, sometimes followed by " • album • year".
      const byline = document.querySelector(
        ".byline.ytmusic-player-bar, .content-info-wrapper .byline, .subtitle .byline"
      );
      const artistLink = byline?.querySelector("a");
      const artist = artistLink ? artistLink.textContent : byline?.textContent.split("•")[0] ?? "";

      return {
        playing: video ? !video.paused : false,
        title: titleEl?.textContent?.trim() || "",
        artist: artist.trim(),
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
      if (pendingCommands.length) {
        pendingCommands.push(normalized);
        flushPendingRemoteCommand();
        return !pendingCommands.length;
      }
      executeCommand(normalized);
      return true;
    },
  };

  function executeCommand(command) {
    const bridge = window.__MUSIC_BRIDGE__;
    switch (command) {
      case "toggle": return bridge.togglePlay();
      case "play": return bridge.play();
      case "pause": return bridge.pause();
      case "next": return bridge.next();
      case "previous":
      case "prev": return bridge.previous();
    }
  }

  // A queued command runs once it can act: every command needs the video, and a track skip
  // also needs its button, which the player bar can render later.
  function canRun(command) {
    if (!getVideo()) return false;
    const buttons = skipButtons[command];
    return !buttons || Boolean(findButton(buttons));
  }

  // Only the last queued command may wait for its button. A newer command supersedes a skip
  // that cannot run yet, so the skip is dropped rather than holding the queue or firing late.
  function flushPendingRemoteCommand() {
    while (pendingCommands.length && getVideo()) {
      if (canRun(pendingCommands[0])) {
        executeCommand(pendingCommands.shift());
      } else if (pendingCommands.length > 1) {
        pendingCommands.shift();
      } else {
        break;
      }
    }
  }

  // Track and playback change detection
  let lastTitle = "";
  let lastArtist = "";
  let lastPlaying = null;
  let checkQueued = false;
  let retried = false;
  let trackInfo = null;

  // Title and byline share a parent that excludes the elapsed time, which changes every second.
  const trackObserver = new MutationObserver(scheduleCheck);
  // Replacing that parent or any ancestor detaches it without a record on it. The ancestors'
  // own child lists show the replacement and nothing else.
  const ancestorObserver = new MutationObserver(() => {
    if (!trackInfo.isConnected) scheduleCheck();
  });
  // Watches the whole document only while the title is missing or a queued command cannot run.
  const pageObserver = new MutationObserver(scheduleCheck);

  // One check per task, however many events and mutations triggered it.
  function scheduleCheck() {
    if (checkQueued) return;
    checkQueued = true;
    queueMicrotask(checkTrackChange);
  }

  // A failed notification is sent again by the next check. One check runs 2 s after a failure,
  // even if nothing else changes, and only once until a notification succeeds.
  function sent() {
    retried = false;
  }

  function failed() {
    if (retried) return;
    retried = true;
    setTimeout(scheduleCheck, 2000);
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
        }).then(sent, () => { lastTitle = ""; lastArtist = ""; failed(); });
      }
    }

    // Notify Rust on playback state change
    if (lastPlaying !== state.playing) {
      lastPlaying = state.playing;

      if (window.__TAURI_INTERNALS__) {
        window.__TAURI_INTERNALS__.invoke("update_playback_state", {
          playing: state.playing,
        }).then(sent, () => { lastPlaying = null; failed(); });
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
