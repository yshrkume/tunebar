// A YouTube Music-shaped page in jsdom, with media elements that change state and fire
// events the way WebKit does: state changes at once, events arrive in a later task.
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

export const PLAYER_BAR = `
  <ytmusic-player-bar>
    <div class="left-controls">
      <button class="next-button"></button>
      <span class="time-info">0:00 / 3:00</span>
    </div>
    <div class="middle-controls">
      <div class="content-info-wrapper">
        <yt-formatted-string class="title ytmusic-player-bar"></yt-formatted-string>
        <span class="subtitle"><yt-formatted-string class="byline ytmusic-player-bar"></yt-formatted-string></span>
      </div>
    </div>
  </ytmusic-player-bar>`;

export const PLAYER = '<ytmusic-player><div id="movie_player" class="html5-video-player"></div></ytmusic-player>';

export function source(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

// Lets queued media events, mutation records and the checks they trigger all run.
export async function settle() {
  for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 0));
}

export function page(body = '', { invoke } = {}) {
  const { window } = new JSDOM(`<!DOCTYPE html><body>${body}</body>`, {
    url: 'https://music.youtube.com/',
    runScripts: 'outside-only',
  });
  const { document } = window;
  const messages = [];
  const timers = [];
  // Tauri sends invoke arguments as JSON, so record them the same way.
  window.__TAURI_INTERNALS__ = {
    invoke: invoke ?? (async (command, args) => { messages.push([command, JSON.parse(JSON.stringify(args))]); }),
  };
  // Records timers instead of running them, so a test can see that nothing polls.
  window.setInterval = (callback, ms) => timers.push({ callback, ms, repeat: true });
  window.setTimeout = (callback, ms) => timers.push({ callback, ms, repeat: false });
  window.console = { log() {}, warn() {} };

  const log = [];
  document.addEventListener('click', event => log.push(`click:${event.target.className}`), true);

  return {
    window, document, messages, timers, log,
    run(...scripts) {
      for (const script of scripts) window.eval(source(script));
      return window.__MUSIC_BRIDGE__;
    },
    sent(command) {
      return messages.filter(([name]) => name === command).map(([, args]) => args);
    },
    addVideo(parent = document.querySelector('#movie_player') ?? document.body, { duration = 180 } = {}) {
      const video = document.createElement('video');
      let paused = true;
      let currentTime = 0;
      let seeking = false;
      // Unreferenced, so a script that loops on media events fails its test instead of hanging the run.
      const later = callback => setTimeout(callback, 0).unref();
      const fire = type => later(() => video.dispatchEvent(new window.Event(type)));
      Object.defineProperties(video, {
        paused: { get: () => paused },
        duration: { get: () => duration },
        seeking: { get: () => seeking },
        // A seek moves the position at once. WebKit fires timeupdate and seeked when it completes.
        currentTime: {
          get: () => currentTime,
          set: value => {
            log.push(`seek:${value}`);
            currentTime = value;
            seeking = true;
            later(() => {
              seeking = false;
              video.dispatchEvent(new window.Event('timeupdate'));
              video.dispatchEvent(new window.Event('seeked'));
            });
          },
        },
      });
      video.play = () => {
        log.push('play');
        if (paused) { paused = false; fire('play'); }
        return Promise.resolve();
      };
      video.pause = () => {
        log.push('pause');
        if (!paused) { paused = true; fire('pause'); }
      };
      // A new source resets the element: it pauses without a pause event.
      video.load = () => {
        paused = true;
        duration = NaN;
        fire('emptied');
        fire('loadstart');
      };
      // The new source's metadata arrives later.
      video.setDuration = value => {
        duration = value;
        fire('durationchange');
        fire('loadedmetadata');
      };
      video.fire = fire;
      // WebKit pauses a removed media element and fires pause at the detached element.
      video.detach = () => {
        video.remove();
        video.pause();
      };
      parent.append(video);
      return video;
    },
  };
}
