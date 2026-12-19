// Runs the injected scripts once, only in the top-level YouTube Music document, after the
// DOM exists. tray.rs puts the scripts in place of the marker below.
(function () {
  if (location.origin !== 'https://music.youtube.com' || window.top !== window) return;
  const initialize = () => {
    /* TUNEBAR_SCRIPTS */
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})();
