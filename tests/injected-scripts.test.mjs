import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { page, settle, source, PLAYER } from './page.mjs';

function adPage(body = PLAYER) {
  const p = page(body);
  p.run('src/scripts/ad-blocker.js');
  return p;
}

const showAd = (p, on = true) => p.document.querySelector('#movie_player').classList.toggle('ad-showing', on);
const seeks = p => p.log.filter(entry => entry.startsWith('seek:'));

test('an ad is skipped when the player starts showing one', async () => {
  const p = adPage();
  const video = p.addVideo();
  video.setDuration(180);
  await settle();
  assert.deepEqual(seeks(p), []);

  video.load();
  video.setDuration(15);
  await settle();
  showAd(p);
  await settle();
  assert.deepEqual(seeks(p), ['seek:15']);
});

test('an ad already showing when its media loads is skipped', async () => {
  const p = adPage();
  const video = p.addVideo();
  showAd(p);
  video.load();
  await settle();
  assert.deepEqual(seeks(p), []);
  video.setDuration(20);
  await settle();
  assert.deepEqual(seeks(p), ['seek:20']);
});

test('a skip button that appears during the ad is clicked until the ad ends', async () => {
  const p = adPage();
  const video = p.addVideo(undefined, { duration: Infinity });
  showAd(p);
  video.fire('playing');
  await settle();
  assert.deepEqual(p.log, []);

  const click = 'click:ytp-ad-skip-button-modern';
  p.document.querySelector('#movie_player').insertAdjacentHTML('beforeend', '<button class="ytp-ad-skip-button-modern"></button>');
  await settle();
  assert.deepEqual(p.log, [click]);
  video.fire('timeupdate');
  await settle();
  assert.deepEqual(p.log, [click, click]);

  showAd(p, false);
  await settle();
  video.fire('timeupdate');
  await settle();
  assert.deepEqual(p.log, [click, click]);
});

test('ad skipping never seeks to infinity or changes playback rate', async () => {
  const p = adPage();
  const video = p.addVideo(undefined, { duration: Infinity });
  video.fire('loadstart');
  await settle();
  showAd(p);
  await settle();
  video.fire('timeupdate');
  await settle();
  assert.deepEqual(seeks(p), []);
  assert.equal(video.playbackRate, 1);
});

test('music without an ad is never seeked', async () => {
  const p = adPage();
  const video = p.addVideo();
  video.load();
  video.setDuration(180);
  video.fire('playing');
  for (let tick = 0; tick < 8; tick++) video.fire('timeupdate');
  p.document.querySelector('#movie_player').classList.add('playing-mode');
  await settle();
  assert.deepEqual(seeks(p), []);
});

test('an ad already playing at injection is skipped', async () => {
  const p = page(PLAYER);
  p.addVideo(undefined, { duration: 25 });
  showAd(p);
  p.run('src/scripts/ad-blocker.js');
  assert.deepEqual(seeks(p), ['seek:25']);
});

test('a player created after injection is watched', async () => {
  const p = adPage('');
  await settle();
  p.document.body.insertAdjacentHTML('beforeend', PLAYER);
  const video = p.addVideo();
  video.setDuration(10);
  await settle();
  showAd(p);
  await settle();
  assert.deepEqual(seeks(p), ['seek:10']);
});

test('a replaced player is watched', async () => {
  const p = adPage();
  p.addVideo().setDuration(180);
  await settle();
  p.document.querySelector('ytmusic-player').innerHTML = '<div id="movie_player"></div>';
  const video = p.addVideo();
  video.setDuration(12);
  await settle();
  showAd(p);
  await settle();
  assert.deepEqual(seeks(p), ['seek:12']);
});

test('an ad overlay added to the player is skipped', async () => {
  const p = adPage();
  const video = p.addVideo(undefined, { duration: 30 });
  video.fire('playing');
  await settle();
  p.document.querySelector('#movie_player').insertAdjacentHTML('beforeend', '<div class="ytp-ad-player-overlay"></div>');
  await settle();
  assert.deepEqual(seeks(p), ['seek:30']);
});

test('an ad class on an element inside the player is skipped', async () => {
  const p = adPage();
  const video = p.addVideo(undefined, { duration: 30 });
  const ads = p.document.createElement('div');
  p.document.querySelector('#movie_player').append(ads);
  video.fire('playing');
  await settle();
  ads.className = 'ad-interrupting';
  await settle();
  assert.deepEqual(seeks(p), ['seek:30']);
});

test('an ad on a video playing since before injection is skipped', async () => {
  const p = page(PLAYER);
  const video = p.addVideo(undefined, { duration: 25 });
  video.play();
  await settle();
  p.run('src/scripts/ad-blocker.js');
  await settle();
  assert.deepEqual(seeks(p), []);
  showAd(p);
  await settle();
  assert.deepEqual(seeks(p), ['seek:25']);
});

test('an ad is seeked to its end once', async () => {
  const p = adPage();
  const video = p.addVideo(undefined, { duration: 15 });
  video.fire('playing');
  await settle();
  showAd(p);
  await settle();
  for (let tick = 0; tick < 4; tick++) video.fire('timeupdate');
  await settle();
  assert.deepEqual(seeks(p), ['seek:15']);
});

test('steady playback after an ad does no page queries and schedules no timers', async () => {
  const p = adPage();
  const video = p.addVideo();
  video.setDuration(180);
  video.fire('playing');
  await settle();
  showAd(p);
  await settle();
  showAd(p, false);
  await settle();
  const querySelector = p.window.Document.prototype.querySelector;
  let queries = 0;
  p.window.Document.prototype.querySelector = function (...args) {
    queries++;
    return querySelector.apply(this, args);
  };
  for (let tick = 0; tick < 240; tick++) video.fire('timeupdate');
  await settle();
  assert.equal(queries, 0);
  assert.deepEqual(p.timers, []);
});

test('slow initialization is not falsely covered with a network error', () => {
  let overlays = 0;
  const listeners = {};
  runInNewContext(source('src/scripts/error-handler.js'), {
    document: {
      readyState: 'complete',
      getElementById: () => null,
      documentElement: { appendChild() { overlays++; } },
    },
    navigator: { onLine: true },
    window: { addEventListener: (name, fn) => { listeners[name] = fn; } },
    // Executing scheduled checks immediately also catches the former 5s heuristic.
    setTimeout: fn => fn(), console,
  });
  assert.equal(overlays, 0);
  assert.equal(typeof listeners.offline, 'function');
});
