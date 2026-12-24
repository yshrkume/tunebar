import test from 'node:test';
import assert from 'node:assert/strict';
import { page, settle, PLAYER, PLAYER_BAR } from './page.mjs';

const bridgePage = (body = PLAYER_BAR + PLAYER, options) => {
  const p = page(body, options);
  return { ...p, bridge: p.run('src/scripts/media-bridge.js') };
};

function setTrack(document, title, artists) {
  document.querySelector('.title').textContent = title;
  const byline = document.querySelector('.byline');
  byline.replaceChildren(...artists.map(name => Object.assign(document.createElement('a'), { textContent: name })));
}

test('a command received before the video exists runs once when the video appears', async () => {
  const p = bridgePage();
  await settle();
  assert.equal(p.bridge.runCommand('toggle'), false);
  await settle();
  assert.deepEqual(p.log, []);

  p.addVideo();
  await settle();
  p.document.body.append(p.document.createElement('div'));
  await settle();
  assert.deepEqual(p.log, ['play']);
});

test('queued commands run in order and invalid commands never run', async () => {
  const p = bridgePage();
  await settle();
  assert.equal(p.bridge.runCommand('arbitrary()'), false);
  p.bridge.runCommand('play');
  p.bridge.runCommand(' PAUSE ');
  p.bridge.runCommand('next');
  p.addVideo();
  await settle();
  assert.deepEqual(p.log, ['play', 'pause', 'click:next-button']);
});

test('a queued track skip waits for its button', async () => {
  const p = bridgePage(PLAYER);
  await settle();
  p.bridge.runCommand('play');
  p.bridge.runCommand('next');
  p.addVideo();
  await settle();
  assert.deepEqual(p.log, ['play']);

  p.document.body.insertAdjacentHTML('afterbegin', PLAYER_BAR);
  await settle();
  assert.deepEqual(p.log, ['play', 'click:next-button']);
});

test('a later command is not held behind a skip whose button is missing', async () => {
  const p = bridgePage(PLAYER);
  await settle();
  p.bridge.runCommand('next');
  p.bridge.runCommand('pause');
  p.addVideo();
  await settle();
  assert.deepEqual(p.log, ['pause']);

  p.document.body.insertAdjacentHTML('afterbegin', PLAYER_BAR);
  await settle();
  assert.deepEqual(p.log, ['pause']);
});

test('a command runs at once when the video exists', async () => {
  const p = bridgePage();
  p.addVideo();
  assert.equal(p.bridge.runCommand('play'), true);
  assert.deepEqual(p.log, ['play']);
});

test('the queue of commands waiting for a video is bounded', async () => {
  const p = bridgePage();
  await settle();
  for (let i = 0; i < 100; i++) p.bridge.runCommand('play');
  p.addVideo();
  await settle();
  assert.equal(p.log.length, 32);
});

test('playback changes are reported once per change', async () => {
  const p = bridgePage();
  const video = p.addVideo();
  await settle();
  assert.deepEqual(p.sent('update_playback_state'), [{ playing: false }]);

  video.play();
  await settle();
  video.fire('loadedmetadata');
  await settle();
  video.pause();
  await settle();
  assert.deepEqual(p.sent('update_playback_state'), [{ playing: false }, { playing: true }, { playing: false }]);
});

test('a new source that resets a playing video reports it paused', async () => {
  const p = bridgePage();
  const video = p.addVideo();
  video.play();
  await settle();
  video.load();
  await settle();
  assert.deepEqual(p.sent('update_playback_state').at(-1), { playing: false });
});

test('a video created after injection is followed', async () => {
  const p = bridgePage(PLAYER_BAR + PLAYER);
  await settle();
  const video = p.addVideo();
  video.play();
  await settle();
  assert.deepEqual(p.sent('update_playback_state'), [{ playing: false }, { playing: true }]);
});

test('a replaced video is followed', async () => {
  const p = bridgePage();
  const first = p.addVideo();
  first.play();
  await settle();
  first.detach();
  await settle();
  assert.deepEqual(p.sent('update_playback_state').at(-1), { playing: false });

  const second = p.addVideo();
  second.play();
  await settle();
  assert.deepEqual(p.sent('update_playback_state').at(-1), { playing: true });
  p.log.length = 0;
  p.bridge.runCommand('pause');
  assert.equal(second.paused, true);
  assert.equal(first.paused, true);
  assert.deepEqual(p.log, ['pause']);
});

test('track changes are reported from the title and byline', async () => {
  const p = bridgePage();
  p.addVideo();
  setTrack(p.document, 'Song A', ['Artist A']);
  await settle();
  setTrack(p.document, 'Song A', ['Artist B']);
  await settle();
  p.document.querySelector('.title').firstChild.data = 'Song C';
  await settle();
  setTrack(p.document, 'Song C', ['Artist B']);
  await settle();
  assert.deepEqual(p.sent('update_track_info'), [
    { title: 'Song A', artist: 'Artist A' },
    { title: 'Song A', artist: 'Artist B' },
    { title: 'Song C', artist: 'Artist B' },
  ]);
});

test('a player bar rendered after injection is followed', async () => {
  const p = bridgePage(PLAYER);
  await settle();
  p.document.body.insertAdjacentHTML('afterbegin', PLAYER_BAR);
  setTrack(p.document, 'First Song', ['First Artist']);
  // A new element's first source fires no emptied event.
  p.addVideo().setDuration(180);
  await settle();
  setTrack(p.document, 'Second Song', ['Second Artist']);
  await settle();
  assert.deepEqual(p.sent('update_track_info'), [
    { title: 'First Song', artist: 'First Artist' },
    { title: 'Second Song', artist: 'Second Artist' },
  ]);
});

test('a re-rendered title area is followed', async () => {
  const p = bridgePage();
  const video = p.addVideo();
  setTrack(p.document, 'Song A', ['Artist A']);
  await settle();
  const wrapper = p.document.querySelector('.content-info-wrapper');
  wrapper.replaceWith(wrapper.cloneNode(true));
  video.load();
  await settle();
  setTrack(p.document, 'Song B', ['Artist B']);
  await settle();
  assert.deepEqual(p.sent('update_track_info').at(-1), { title: 'Song B', artist: 'Artist B' });
});

test('a title area re-rendered while paused is followed', async () => {
  const p = bridgePage();
  p.addVideo();
  setTrack(p.document, 'Song A', ['Artist A']);
  await settle();
  const wrapper = p.document.querySelector('.content-info-wrapper');
  wrapper.replaceWith(wrapper.cloneNode(true));
  await settle();
  setTrack(p.document, 'Song B', ['Artist B']);
  await settle();
  assert.deepEqual(p.sent('update_track_info'), [
    { title: 'Song A', artist: 'Artist A' },
    { title: 'Song B', artist: 'Artist B' },
  ]);
});

test('a player bar re-rendered while paused is followed', async () => {
  const p = bridgePage();
  p.addVideo();
  setTrack(p.document, 'Song A', ['Artist A']);
  await settle();
  p.document.querySelector('ytmusic-player-bar').outerHTML = PLAYER_BAR;
  await settle();
  setTrack(p.document, 'Song B', ['Artist B']);
  await settle();
  assert.deepEqual(p.sent('update_track_info'), [
    { title: 'Song A', artist: 'Artist A' },
    { title: 'Song B', artist: 'Artist B' },
  ]);
});

test('a player bar rendered after the last media event is followed', async () => {
  const p = bridgePage(PLAYER);
  p.addVideo().setDuration(180);
  await settle();
  p.document.body.insertAdjacentHTML('afterbegin', PLAYER_BAR);
  setTrack(p.document, 'First Song', ['First Artist']);
  await settle();
  setTrack(p.document, 'Second Song', ['Second Artist']);
  await settle();
  assert.deepEqual(p.sent('update_track_info'), [
    { title: 'First Song', artist: 'First Artist' },
    { title: 'Second Song', artist: 'Second Artist' },
  ]);
});

test('a notification that keeps failing is retried once until one succeeds', async () => {
  let failing = true;
  let attempts = 0;
  const p = bridgePage(undefined, {
    invoke: async () => {
      attempts++;
      if (failing) throw new Error('ipc unavailable');
    },
  });
  await settle();
  assert.equal(attempts, 1);
  assert.equal(p.timers.length, 1);
  p.timers[0].callback();
  await settle();
  assert.equal(attempts, 2);
  assert.equal(p.timers.length, 1);

  failing = false;
  const video = p.addVideo();
  video.play();
  await settle();
  failing = true;
  video.pause();
  await settle();
  assert.equal(p.timers.length, 2);
});

test('a failed notification is sent again', async () => {
  let failures = 1;
  const sent = [];
  const p = bridgePage(undefined, {
    invoke: async (command, args) => {
      if (failures-- > 0) throw new Error('ipc unavailable');
      sent.push([command, JSON.parse(JSON.stringify(args))]);
    },
  });
  await settle();
  assert.deepEqual(sent, []);
  assert.equal(p.timers.length, 1);
  p.timers[0].callback();
  await settle();
  assert.deepEqual(sent, [['update_playback_state', { playing: false }]]);
});

test('steady playback runs no checks and schedules no timers', async () => {
  const p = bridgePage();
  const video = p.addVideo();
  video.play();
  setTrack(p.document, 'Song A', ['Artist A']);
  await settle();
  const time = p.document.querySelector('.time-info').firstChild;
  const querySelector = p.window.Document.prototype.querySelector;
  let queries = 0;
  p.window.Document.prototype.querySelector = function (...args) {
    queries++;
    return querySelector.apply(this, args);
  };

  for (let second = 1; second <= 60; second++) {
    time.data = `0:${String(second).padStart(2, '0')} / 3:00`;
    for (let tick = 0; tick < 4; tick++) video.fire('timeupdate');
    // Unrelated page changes, such as a toast, next to an ancestor of the title.
    p.document.body.append(p.document.createElement('div'));
    p.document.body.lastChild.remove();
    await settle();
  }
  assert.equal(queries, 0);
  assert.deepEqual(p.timers, []);
});

test('an artist shown as plain text is reported without the album and year', async () => {
  const p = bridgePage();
  p.addVideo();
  p.document.querySelector('.title').textContent = 'O Holy Night';
  p.document.querySelector('.byline').textContent = 'Mariah Carey';
  await settle();
  p.document.querySelector('.title').textContent = 'Silent Night';
  p.document.querySelector('.byline').textContent = 'Choir • Carols • 2024';
  await settle();
  assert.deepEqual(p.sent('update_track_info'), [
    { title: 'O Holy Night', artist: 'Mariah Carey' },
    { title: 'Silent Night', artist: 'Choir' },
  ]);
});

test('an artist link is reported whole, even with a "•" in its name', async () => {
  const p = bridgePage();
  p.addVideo();
  setTrack(p.document, 'Song A', ['Artist A • Artist B']);
  await settle();
  assert.deepEqual(p.sent('update_track_info'), [{ title: 'Song A', artist: 'Artist A • Artist B' }]);
});

test('pause after the video arrives cancels a skip still waiting for its button', async () => {
  const p = bridgePage(PLAYER);
  p.bridge.runCommand('next');
  p.addVideo();
  await settle();
  p.bridge.runCommand('pause');
  p.document.body.insertAdjacentHTML('afterbegin', PLAYER_BAR);
  await settle();
  assert.deepEqual(p.log, ['pause']);
});

test('pause during a skip stops delayed autoplay but permits a subsequent play', async () => {
  const p = bridgePage();
  const video = p.addVideo();
  p.bridge.runCommand('next');
  p.bridge.runCommand('pause');
  video.play();
  await settle();
  assert.equal(video.paused, true);
  video.play();
  await settle();
  assert.equal(video.paused, false);
});

test('a new play command overrides pause during a skip', async () => {
  const p = bridgePage();
  const video = p.addVideo();
  p.bridge.runCommand('next');
  p.bridge.runCommand('pause');
  p.bridge.runCommand('play');
  await settle();
  assert.equal(video.paused, false);
});

test('a disabled skip does not pause the next independent playback', async () => {
  for (const attribute of ['disabled', 'aria-disabled']) {
    const p = bridgePage();
    const video = p.addVideo();
    p.document.querySelector('.next-button').setAttribute(attribute, 'true');
    p.bridge.runCommand('next');
    p.bridge.runCommand('pause');
    video.play();
    await settle();
    assert.equal(video.paused, false, attribute);
  }
});

test('revealing a hidden player preserves a remote pause when WebKit resumes before visibilitychange', async () => {
  const p = bridgePage();
  const video = p.addVideo();
  Object.defineProperty(p.document, 'hidden', { configurable: true, value: true });
  p.bridge.runCommand('play');
  await settle();
  p.bridge.runCommand('pause');
  await settle();
  video.play();
  Object.defineProperty(p.document, 'hidden', { value: false });
  p.document.dispatchEvent(new p.window.Event('visibilitychange'));
  await settle();
  assert.equal(video.paused, true);
  p.bridge.runCommand('toggle');
  assert.equal(video.paused, false);
});

test('a newer remote play or skip supersedes a hidden pause', () => {
  for (const command of ['play', 'toggle', 'next']) {
    const p = bridgePage();
    const video = p.addVideo();
    Object.defineProperty(p.document, 'hidden', { configurable: true, value: true });
    p.bridge.runCommand('pause');
    p.bridge.runCommand(command);
    if (command === 'next') video.play();
    Object.defineProperty(p.document, 'hidden', { value: false });
    p.document.dispatchEvent(new p.window.Event('visibilitychange'));
    assert.equal(video.paused, false, command);
  }
});
