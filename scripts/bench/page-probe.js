// TuneBar page probe: counts the work TuneBar's injected scripts do on the YouTube Music page.
// Never shipped. It changes nothing unless it is loaded, and it only counts.
//
// Late mode: paste into Safari Web Inspector on the player page of a debug build. It counts
// document.querySelector/querySelectorAll calls by selector. TuneBar's selectors are listed in
// TUNEBAR_SELECTORS; every other selector is the page's own work.
//
// Early mode: scripts/bench/with-probe.sh builds the app with this file run just before the
// injected scripts. It also counts every callback TuneBar registers (observers, timers,
// microtasks, event listeners) and counts queries only while TuneBar code runs. Each minute it
// writes the last minute's counts where the accessibility tree can read them:
//   .claude/skills/verify-tunebar/scripts/tunebar-verify ax dump | grep "TuneBar probe"
//
// In both modes, window.__TUNEBAR_PROBE__.report() returns totals and per-minute rates, and
// reset() starts a new measurement window.
(function () {
  "use strict";
  if (window.__TUNEBAR_PROBE__) return;

  const TUNEBAR_SELECTORS = new Set([
    "video",
    ".ad-showing",
    ".ytp-ad-player-overlay",
    '[class*="ad-interrupting"]',
    ".ytp-ad-skip-button",
    ".ytp-ad-skip-button-modern",
    '[class*="skip-button"]',
    "#movie_player",
    "ytmusic-player-bar",
    ".title.ytmusic-player-bar, .content-info-wrapper .title",
    ".byline.ytmusic-player-bar a, .content-info-wrapper .byline a, .subtitle .byline a",
  ]);
  const PAGE_QUERY = "query by the page (not TuneBar)";

  // TuneBar defines the bridge as it starts, so its absence means TuneBar has not run yet.
  const early = !window.__MUSIC_BRIDGE__;
  const nativeSetInterval = window.setInterval.bind(window);
  const nativeQueueMicrotask = window.queueMicrotask.bind(window);
  let counts = new Map();
  let started = performance.now();
  let published = { callbacks: 0, queries: 0 };
  let depth = 0;
  const bump = key => counts.set(key, (counts.get(key) || 0) + 1);

  function countQueries(proto, name, label) {
    const original = proto[name];
    proto[name] = function (selector) {
      if (early ? depth > 0 : TUNEBAR_SELECTORS.has(selector)) bump(`query ${label}(${selector})`);
      else if (!early) bump(PAGE_QUERY);
      return original.apply(this, arguments);
    };
  }
  countQueries(Document.prototype, "querySelector", "document.querySelector");
  countQueries(Document.prototype, "querySelectorAll", "document.querySelectorAll");

  if (early) {
    countQueries(Element.prototype, "querySelector", "element.querySelector");
    countQueries(Element.prototype, "closest", "element.closest");

    // Wraps a callback TuneBar registers so each run is counted. Work it starts is TuneBar's too.
    const wrappers = new Map();
    function track(kind, callback) {
      if (depth === 0 || typeof callback !== "function") return callback;
      if (!wrappers.has(kind)) wrappers.set(kind, new WeakMap());
      const byCallback = wrappers.get(kind);
      if (!byCallback.has(callback)) {
        byCallback.set(callback, function () {
          bump(`callback ${kind}`);
          depth++;
          try {
            return callback.apply(this, arguments);
          } finally {
            depth--;
          }
        });
      }
      return byCallback.get(callback);
    }

    const NativeObserver = window.MutationObserver;
    window.MutationObserver = class extends NativeObserver {
      constructor(callback) {
        super(track("mutation observer", callback));
      }
    };
    for (const name of ["setInterval", "setTimeout", "queueMicrotask"]) {
      const original = window[name];
      window[name] = function (callback, ...rest) {
        return original.call(this, track(name, callback), ...rest);
      };
    }
    const { addEventListener, removeEventListener } = EventTarget.prototype;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      return addEventListener.call(this, type, track(`event ${type}`, listener), options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      const wrapper = wrappers.get(`event ${type}`)?.get(listener);
      return removeEventListener.call(this, type, wrapper || listener, options);
    };
    // Page handlers that a TuneBar click runs synchronously are the page's work, not TuneBar's.
    const { click } = HTMLElement.prototype;
    HTMLElement.prototype.click = function () {
      const saved = depth;
      depth = 0;
      try {
        return click.call(this);
      } finally {
        depth = saved;
      }
    };

    // TuneBar's scripts run synchronously right after this one; this microtask runs after them.
    depth++;
    nativeQueueMicrotask(() => depth--);
  }

  function totals() {
    let callbacks = 0;
    let queries = 0;
    for (const [key, count] of counts) {
      if (key.startsWith("callback ")) callbacks += count;
      else if (key !== PAGE_QUERY) queries += count;
    }
    return { callbacks, queries };
  }

  window.__TUNEBAR_PROBE__ = {
    report() {
      const minutes = (performance.now() - started) / 60000;
      const rate = count => +(count / minutes).toFixed(1);
      const { callbacks, queries } = totals();
      const rows = {};
      for (const [key, count] of [...counts].sort((a, b) => b[1] - a[1])) {
        rows[key] = { count, perMinute: rate(count) };
      }
      console.table(rows);
      return {
        mode: early ? "early" : "late",
        minutes: +minutes.toFixed(2),
        callbacksPerMinute: early ? rate(callbacks) : "early mode only",
        tunebarQueriesPerMinute: rate(queries),
        rows,
      };
    },
    reset() {
      counts = new Map();
      started = performance.now();
      published = { callbacks: 0, queries: 0 };
    },
  };

  if (early) {
    // Visually hidden but in the accessibility tree, which is all a native test driver can read.
    const label = document.createElement("div");
    label.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)";
    document.documentElement.appendChild(label);
    let minute = 0;
    nativeSetInterval(() => {
      const now = totals();
      minute++;
      label.textContent = `TuneBar probe minute ${minute}: ${now.callbacks - published.callbacks} callbacks, ${now.queries - published.queries} queries`;
      published = now;
    }, 60000);
  }
})();
