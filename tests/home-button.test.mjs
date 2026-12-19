import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../src/scripts/home-button.js', import.meta.url), 'utf8');

// YouTube Music at 400px: `player-ui-state` on ytmusic-app-layout says whether the
// full player page or its tabs sheet (Lyrics, Related, ...) covers the header.
function page({ logo = true } = {}) {
  const layoutAttrs = {};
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
    show(state) { layoutAttrs['player-ui-state'] = state; observers.forEach(fn => fn([])); },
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

test('Home on the Lyrics sheet sits below the 64px mini player instead of over it', () => {
  const p = page();
  const [home] = p.controls();
  p.show('MINIPLAYER_IN_PLAYER_PAGE');
  assert.ok(parseInt(home.style.top, 10) >= 64, home.style.top);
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
