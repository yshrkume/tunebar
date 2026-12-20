import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../src/scripts/home-button.js', import.meta.url), 'utf8');

// YouTube Music at 400px: `player-ui-state` on ytmusic-app-layout says whether the
// player page covers the header, and `player-page-ui-state` on ytmusic-player-page
// whether it shows the full player or its tabs sheet (Lyrics, Related, ...).
function page({ logo = true, dir = 'ltr' } = {}) {
  const layoutAttrs = {};
  const playerPageAttrs = {};
  let toggleRect = null;
  const appended = [];
  const observers = [];
  const logoClicks = [];
  const assigned = [];
  const element = () => {
    const listeners = {};
    return {
      style: {},
      setAttribute(name, value) { this[name] = value; },
      addEventListener(type, fn) { listeners[type] = fn; },
      click() { listeners.click?.({ preventDefault() {} }); },
    };
  };
  const document = {
    documentElement: { dir, appendChild: el => appended.push(el) },
    createElement: element,
    getElementById: id => appended.find(el => el.id === id) ?? null,
    querySelector: selector => {
      if (selector === 'ytmusic-app-layout') return { getAttribute: name => layoutAttrs[name] ?? null };
      if (selector === 'ytmusic-player-page') return { getAttribute: name => playerPageAttrs[name] ?? null };
      if (selector === 'ytmusic-player-page[has-av-switcher] ytmusic-av-toggle' && 'has-av-switcher' in playerPageAttrs) {
        return { getBoundingClientRect: () => toggleRect };
      }
      if (selector === 'ytmusic-logo a' && logo) return { click: () => logoClicks.push(1) };
      return null;
    },
  };
  const window = {};
  const context = {
    window, document, innerWidth: 400,
    location: { assign: url => assigned.push(url) },
    // Like the real observer, it only reports attributes named in attributeFilter.
    MutationObserver: class {
      constructor(fn) { this.fn = fn; }
      observe(_target, { attributeFilter }) { observers.push({ fn: this.fn, attributeFilter }); }
    },
  };
  const changed = name => observers.filter(o => o.attributeFilter.includes(name)).forEach(o => o.fn([]));
  const set = (attrs, name, value) => {
    if (attrs[name] === value) return;
    attrs[name] = value;
    changed(name);
  };
  const inject = () => runInNewContext(script, context);
  inject();
  return {
    window, logoClicks, assigned, inject,
    controls: () => appended.filter(el => el.id === 'tunebar-home'),
    show(state, view = state === 'MINIPLAYER_IN_PLAYER_PAGE' ? 'TABS_VIEW' : 'FULL_PLAYER_VIEW') {
      set(layoutAttrs, 'player-ui-state', state);
      set(playerPageAttrs, 'player-page-ui-state', view);
    },
    // YouTube Music shows its Song/Video toggle centered in the full player's top row.
    showToggle(left, right) {
      toggleRect = { left, right };
      set(playerPageAttrs, 'has-av-switcher', '');
    },
  };
}

const visible = el => el.style.display !== 'none';

test('Home appears only while the player page hides the Music header', () => {
  const p = page();
  const [home] = p.controls();
  assert.equal(visible(home), false);
  p.show('PLAYER_PAGE_OPEN');
  assert.equal(visible(home), true);
  p.show('MINIPLAYER_IN_PLAYER_PAGE');
  assert.equal(visible(home), true);
  p.show('PLAYER_BAR_ONLY');
  assert.equal(visible(home), false);
});

const px = value => parseInt(value, 10);

// Measured in the 400px player: the collapse chevron's hit area ends at x=68, and YouTube
// Music centers its Song/Video toggle (Audio/Video for podcasts) from x=129 in English.
test('Home on the player page sits beside the chevron, clear of the centered toggle', () => {
  const p = page();
  const [home] = p.controls();
  p.show('PLAYER_PAGE_OPEN');
  p.showToggle(129, 271);
  assert.ok(px(home.style.insetInlineStart) >= 68, home.style.insetInlineStart);
  assert.ok(px(home.style.insetInlineStart) + px(home.style.width) <= 129, `${home.style.insetInlineStart} + ${home.style.width}`);
});

// Measured: Slovenian labels widen the toggle to start at x=94.
test('Home narrows to stay clear of a toggle with long labels', () => {
  const p = page();
  const [home] = p.controls();
  p.show('PLAYER_PAGE_OPEN');
  p.showToggle(94, 306);
  const start = px(home.style.insetInlineStart), width = px(home.style.width);
  assert.ok(start >= 68 && start + width <= 94, `${start} + ${width}`);
  assert.ok(width >= 24, `target ${width}px`);
});

test('Home keeps to the chevron in right-to-left layouts, where the row is mirrored', () => {
  const p = page({ dir: 'rtl' });
  const [home] = p.controls();
  p.show('PLAYER_PAGE_OPEN');
  // Off-center, so measuring from the wrong edge leaves a narrower gap.
  p.showToggle(100, 290);
  assert.equal(home.style.left, undefined);
  const start = px(home.style.insetInlineStart), width = px(home.style.width);
  assert.ok(start >= 68 && start + width <= 400 - 290, `${start} + ${width}`);
  assert.equal(width, 32, `${start} + ${width}`);
});

// Measured: the mini player ends at y=64 and the tab row (Up next, Lyrics, ...) starts at y=84.
test('Home on the tabs sheet fits between the mini player and the tab row', () => {
  const p = page();
  const [home] = p.controls();
  p.show('MINIPLAYER_IN_PLAYER_PAGE');
  assert.ok(px(home.style.top) >= 64, home.style.top);
  assert.ok(px(home.style.top) + px(home.style.height) <= 84, `${home.style.top} + ${home.style.height}`);
});

// Opening another track while the sheet was last open: the layout reports the player page,
// yet the page shows the sheet, with the mini player where the chevron would be.
test('Home follows the tabs sheet even while the layout reports the full player page', () => {
  const p = page();
  const [home] = p.controls();
  p.show('PLAYER_PAGE_OPEN', 'TABS_VIEW');
  assert.equal(visible(home), true);
  assert.ok(px(home.style.top) >= 64, home.style.top);
});

// Choosing the mini player on the sheet changes only `player-page-ui-state`.
test('Home moves back beside the chevron when only the page view changes', () => {
  const p = page();
  const [home] = p.controls();
  p.show('PLAYER_PAGE_OPEN', 'TABS_VIEW');
  p.show('PLAYER_PAGE_OPEN', 'FULL_PLAYER_VIEW');
  assert.ok(px(home.style.top) < 64, home.style.top);
});

test('Home uses the Music app navigation so playback continues', () => {
  const p = page();
  p.show('PLAYER_PAGE_OPEN');
  p.controls()[0].click();
  assert.equal(p.logoClicks.length, 1);
  assert.deepEqual(p.assigned, []);
});

test('Home loads the Music home page when the app navigation is missing', () => {
  const p = page({ logo: false });
  p.controls()[0].click();
  assert.deepEqual(p.assigned, ['https://music.youtube.com/']);
});

test('the native Home shortcut reaches the same navigation', () => {
  const p = page();
  p.window.__TUNEBAR_HOME__();
  assert.equal(p.logoClicks.length, 1);
});

test('injecting the script twice leaves one Home control', () => {
  const p = page();
  p.inject();
  assert.equal(p.controls().length, 1);
});
