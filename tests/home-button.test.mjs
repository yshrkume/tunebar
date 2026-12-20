import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../src/scripts/home-button.js', import.meta.url), 'utf8');

// YouTube Music at 400px: `player-ui-state` on ytmusic-app-layout says whether the
// player page covers the header, and `player-page-ui-state` on ytmusic-player-page
// whether it shows the full player or its tabs sheet (Lyrics, Related, ...).
function page({ logo = true } = {}) {
  const layoutAttrs = {};
  const playerPageAttrs = {};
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
    documentElement: { appendChild: el => appended.push(el) },
    createElement: element,
    getElementById: id => appended.find(el => el.id === id) ?? null,
    querySelector: selector => {
      if (selector === 'ytmusic-app-layout') return { getAttribute: name => layoutAttrs[name] ?? null };
      if (selector === 'ytmusic-player-page') return { getAttribute: name => playerPageAttrs[name] ?? null };
      if (selector === 'ytmusic-logo a' && logo) return { click: () => logoClicks.push(1) };
      return null;
    },
  };
  const window = {};
  const context = {
    window, document,
    location: { assign: url => assigned.push(url) },
    MutationObserver: class { constructor(fn) { observers.push(fn); } observe() {} },
  };
  const inject = () => runInNewContext(script, context);
  inject();
  return {
    window, logoClicks, assigned, inject,
    controls: () => appended.filter(el => el.id === 'tunebar-home'),
    show(state, view = state === 'MINIPLAYER_IN_PLAYER_PAGE' ? 'TABS_VIEW' : 'FULL_PLAYER_VIEW') {
      layoutAttrs['player-ui-state'] = state;
      playerPageAttrs['player-page-ui-state'] = view;
      observers.forEach(fn => fn([]));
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

// Measured in the 400px player: the collapse chevron's hit area ends at x=68 and
// YouTube Music centers its Song/Video (Audio/Video for podcasts) toggle from x=129.
test('Home on the player page sits beside the chevron, clear of the centered toggle', () => {
  const p = page();
  const [home] = p.controls();
  p.show('PLAYER_PAGE_OPEN');
  assert.ok(px(home.style.left) >= 68, home.style.left);
  assert.ok(px(home.style.left) + px(home.style.width) <= 129, `${home.style.left} + ${home.style.width}`);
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
