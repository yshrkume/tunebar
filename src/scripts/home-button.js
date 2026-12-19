// TuneBar Home - a way back to the Music home page while the player page hides the header
(function () {
  "use strict";

  const ID = "tunebar-home";
  if (document.getElementById(ID)) return;

  // At the popover's width YouTube Music's player page covers its header and Home link.
  // Full player page: free space between the collapse chevron and the menu button.
  // Tabs sheet (Up next, Lyrics, ...): just below the 64px mini player.
  const TOP_BY_PLAYER_STATE = {
    PLAYER_PAGE_OPEN: "12px",
    MINIPLAYER_IN_PLAYER_PAGE: "68px",
  };

  // The logo link uses YouTube Music's own navigation, which keeps playback going.
  function goHome() {
    const logo = document.querySelector("ytmusic-logo a");
    if (logo) logo.click();
    else location.assign("https://music.youtube.com/");
  }
  window.__TUNEBAR_HOME__ = goHome;

  const button = document.createElement("button");
  button.id = ID;
  button.type = "button";
  button.textContent = "⌂ Home";
  button.setAttribute("aria-label", "Back to Home");
  button.style.cssText = [
    "position: fixed",
    "left: 50%",
    "transform: translateX(-50%)",
    "z-index: 2147483647",
    "padding: 4px 14px",
    "border: none",
    "border-radius: 14px",
    "background: rgba(255, 255, 255, 0.14)",
    "color: #fff",
    "font: 600 13px -apple-system, BlinkMacSystemFont, sans-serif",
    "cursor: pointer",
    "-webkit-backdrop-filter: blur(8px)",
    "display: none",
  ].join(";");
  button.addEventListener("click", goHome);
  document.documentElement.appendChild(button);

  function sync() {
    const state = document.querySelector("ytmusic-app-layout")?.getAttribute("player-ui-state");
    const top = TOP_BY_PLAYER_STATE[state];
    button.style.display = top ? "block" : "none";
    if (top) button.style.top = top;
  }

  new MutationObserver(sync).observe(document.documentElement, {
    attributes: true,
    subtree: true,
    attributeFilter: ["player-ui-state"],
  });
  sync();
})();
