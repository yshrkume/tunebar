// TuneBar Ad Blocker - CSS-based ad hiding + JS video ad skipping
(function () {
  "use strict";

  // CSS-based ad element hiding (more stable than JS DOM manipulation)
  const style = document.createElement("style");
  style.textContent = `
    /* Banner ads */
    ytmusic-mealbar-promo-renderer,
    ytmusic-statement-banner-renderer,
    ytmusic-brand-promo-renderer,
    /* Video ads overlay */
    .ytp-ad-module,
    .ytp-ad-overlay-container,
    .ytp-ad-text-overlay,
    .ytp-ad-skip-button-container,
    .ytp-ad-player-overlay,
    .ytp-ad-image-overlay,
    /* Ad badges */
    .ytd-ad-slot-renderer,
    .ytmusic-ad-badge,
    /* Premium upsell */
    ytmusic-popup-container[dialog-type="PREMIUM_UPSELL"],
    tp-yt-paper-dialog:has(ytmusic-premium-upsell-dialog-renderer),
    /* Masthead ads */
    #masthead-ad,
    .ytd-primetime-promo-renderer
 {
      display: none !important;
    }
  `;
  document.documentElement.appendChild(style);

  // Video ad skipper - detects and skips video ads
  function skipVideoAds() {
    const video = document.querySelector("video");
    if (!video) return;

    // Check for ad indicators
    const adPlaying =
      document.querySelector(".ad-showing") ||
      document.querySelector(".ytp-ad-player-overlay") ||
      document.querySelector('[class*="ad-interrupting"]');

    if (adPlaying) {
      // Retry on every playback tick while the ad lasts: its duration and skip button can appear late.
      document.addEventListener("timeupdate", skipVideoAds, true);

      // Skip to end of ad. A seek ends with a timeupdate, so seek only when not already there.
      if (Number.isFinite(video.duration) && video.duration > 0 && !video.seeking && video.currentTime < video.duration) {
        try { video.currentTime = video.duration; } catch { /* Not seekable yet. */ }
      }

      // Click skip button if available
      const skipBtn =
        document.querySelector(".ytp-ad-skip-button") ||
        document.querySelector(".ytp-ad-skip-button-modern") ||
        document.querySelector('[class*="skip-button"]');
      if (skipBtn) {
        skipBtn.click();
      }
    } else {
      document.removeEventListener("timeupdate", skipVideoAds, true);
    }
  }

  // An ad starts by adding classes or overlay elements inside the player. Media events reveal
  // which element that is, so a player created or replaced after injection is still watched.
  const playerObserver = new MutationObserver(skipVideoAds);
  let player = null;

  function watch(current) {
    if (!current || current === player) return;
    player = current;
    playerObserver.disconnect();
    playerObserver.observe(player, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
  }

  function onMediaEvent(event) {
    watch(event.target.closest("#movie_player"));
    skipVideoAds();
  }

  // Media events do not bubble, but a capturing listener on document sees every <video>.
  for (const type of ["loadstart", "durationchange", "playing"]) {
    document.addEventListener(type, onMediaEvent, true);
  }
  watch(document.querySelector("#movie_player"));
  skipVideoAds();
})();
