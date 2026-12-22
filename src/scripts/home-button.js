// TuneBar Home - a way back to the Music home page while the player page hides the header
(function () {
  "use strict";

  const ID = "tunebar-home";
  if (document.getElementById(ID)) return;

  // At the popover's width YouTube Music's player page covers its header and Home link.
  // `player-ui-state` says whether the page is open; `player-page-ui-state` what it shows.
  // They disagree when a track opens while the tabs sheet was last open: the layout reports
  // PLAYER_PAGE_OPEN, yet the page shows the sheet.
  const OPEN_PLAYER_STATES = new Set(["PLAYER_PAGE_OPEN", "MINIPLAYER_IN_PLAYER_PAGE"]);

  // Full player: beside the collapse chevron, whose hit area ends 68px from the row's start
  // edge (left, or right in right-to-left languages). YouTube Music centers its Song/Video
  // (Audio/Video) toggle in the same row. It starts at 129px in English but as close as 94px
  // with long labels (Slovenian), so Home narrows to fit the gap, down to a 24px target.
  const CHEVRON_END = 68;
  const GAP = 4;
  function fullPlayerPlace() {
    const toggle = document
      .querySelector("ytmusic-player-page[has-av-switcher] ytmusic-av-toggle")
      ?.getBoundingClientRect();
    const rtl = document.documentElement.dir === "rtl";
    const toggleStart = toggle ? (rtl ? innerWidth - toggle.right : toggle.left) : innerWidth;
    const room = toggleStart - CHEVRON_END;
    const size = Math.max(24, Math.min(32, room - 2 * GAP));
    const start = CHEVRON_END + Math.min(GAP, (room - size) / 2);
    return { top: `${32 - size / 2}px`, insetInlineStart: `${start}px`, width: `${size}px`, height: `${size}px` };
  }

  // Tabs sheet (Up next, Lyrics, ...): the 20px band between the 64px mini player and the tabs.
  const PLACE_BY_PAGE_VIEW = {
    FULL_PLAYER_VIEW: fullPlayerPlace,
    TABS_VIEW: () => ({ top: "64px", insetInlineStart: "calc(50% - 14px)", width: "28px", height: "20px" }),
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
  button.textContent = "⌂";
  button.title = "Home";
  button.setAttribute("aria-label", "Back to Home");
  button.style.cssText = [
    "position: fixed",
    // Above the player, below YouTube Music's queue menus and dialogs.
    "z-index: 100",
    "align-items: center",
    "justify-content: center",
    "padding: 0",
    "border: none",
    "border-radius: 999px",
    "background: rgba(255, 255, 255, 0.14)",
    "color: #fff",
    "font: 600 15px -apple-system, BlinkMacSystemFont, sans-serif",
    "cursor: pointer",
    "-webkit-backdrop-filter: blur(8px)",
    "display: none",
  ].join(";");
  button.addEventListener("click", goHome);
  document.documentElement.appendChild(button);

  function sync() {
    const state = document.querySelector("ytmusic-app-layout")?.getAttribute("player-ui-state");
    const view = document.querySelector("ytmusic-player-page")?.getAttribute("player-page-ui-state");
    const place = OPEN_PLAYER_STATES.has(state) && PLACE_BY_PAGE_VIEW[view]?.();
    button.style.display = place ? "flex" : "none";
    if (place) Object.assign(button.style, place);
  }

  new MutationObserver(sync).observe(document.documentElement, {
    attributes: true,
    subtree: true,
    attributeFilter: ["player-ui-state", "player-page-ui-state", "has-av-switcher"],
  });
  sync();
})();
