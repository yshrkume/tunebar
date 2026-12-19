// Replays a synthetic minute of YouTube Music playback in jsdom against two versions of the
// injected scripts, with page-probe.js in early mode, and prints what TuneBar did.
// The page is a small stand-in, so compare counts, not times. Live numbers come from the probe.
//
//   node scripts/bench/simulate.mjs [base-ref] [head-ref]   (default: main and the working tree)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { PLAYER, PLAYER_BAR } from '../../tests/page.mjs';

const root = new URL('../../', import.meta.url);
const [baseRef = 'main', headRef = 'worktree'] = process.argv.slice(2);
const probe = readFileSync(new URL('scripts/bench/page-probe.js', root), 'utf8');
const read = (ref, file) => ref === 'worktree'
  ? readFileSync(new URL(file, root), 'utf8')
  : execFileSync('git', ['show', `${ref}:${file}`], { cwd: root, encoding: 'utf8' });
const flush = () => new Promise(resolve => setImmediate(resolve));

async function run(ref, scenario) {
  const { window } = new JSDOM(`<!DOCTYPE html><body>${scenario.atInjection}</body>`, {
    url: 'https://music.youtube.com/', runScripts: 'outside-only',
  });
  const { document } = window;
  let now = 0;
  const timers = [];
  window.setInterval = (fn, ms) => timers.push({ fn, ms, at: now + ms, repeat: true });
  window.setTimeout = (fn, ms = 0) => timers.push({ fn, ms, at: now + ms, repeat: false });
  window.console = { log() {}, warn() {}, table() {} };
  window.__TAURI_INTERNALS__ = { invoke: async () => {} };
  window.eval(probe);
  for (const name of ['ad-blocker', 'media-bridge']) window.eval(read(ref, `src/scripts/${name}.js`));
  await flush();
  document.body.insertAdjacentHTML('beforeend', scenario.afterInjection);

  const video = document.createElement('video');
  let paused = true;
  Object.defineProperty(video, 'paused', { get: () => paused });
  Object.defineProperty(video, 'duration', { value: 200 });
  document.querySelector('#movie_player').append(video);
  const fire = type => video.dispatchEvent(new window.Event(type));
  const title = document.querySelector('.title');
  const byline = document.querySelector('.byline');
  const time = document.querySelector('.time-info').firstChild;
  const slider = document.body.appendChild(document.createElement('tp-yt-paper-slider'));

  async function playTrack(name) {
    for (const type of ['emptied', 'loadstart', 'durationchange', 'loadedmetadata']) { fire(type); await flush(); }
    title.textContent = name;
    byline.innerHTML = `<a>${name} artist</a> • <a>Album</a> • 2024`;
    paused = false;
    for (const type of ['play', 'playing']) { fire(type); await flush(); }
  }

  // One minute in 250 ms steps: timeupdate at 4 Hz, the elapsed time and slider at 1 Hz.
  async function minute(trackChangeAt) {
    window.__TUNEBAR_PROBE__.reset();
    for (let step = 1; step <= 240; step++) {
      now += 250;
      for (const timer of timers.filter(t => t.at <= now)) {
        timer.fn();
        if (timer.repeat) timer.at += timer.ms; else timers.splice(timers.indexOf(timer), 1);
      }
      if (step === trackChangeAt) await playTrack('Next song');
      fire('timeupdate');
      if (step % 4 === 0) {
        time.data = `${Math.floor(step / 240)}:${String((step / 4) % 60).padStart(2, '0')} / 3:20`;
        slider.setAttribute('value', String(step / 4));
      }
      await flush();
    }
    const { rows } = window.__TUNEBAR_PROBE__.report();
    let callbacks = 0;
    let queries = 0;
    for (const [key, { count }] of Object.entries(rows)) {
      if (key.startsWith('callback ')) callbacks += count; else queries += count;
    }
    return { callbacks, queries, rows };
  }

  await playTrack('First song');
  await flush();
  return { steady: await minute(), withTrackChange: await minute(120) };
}

const scenarios = [
  { name: 'player rendered before injection', atInjection: PLAYER_BAR + PLAYER, afterInjection: '' },
  { name: 'player rendered after injection', atInjection: '', afterInjection: PLAYER_BAR + PLAYER },
];
for (const scenario of scenarios) {
  console.log(`\n## ${scenario.name}`);
  for (const ref of [baseRef, headRef]) {
    const { steady, withTrackChange } = await run(ref, scenario);
    console.log(`${ref.padEnd(10)} steady minute: ${String(steady.callbacks).padStart(4)} callbacks ${String(steady.queries).padStart(5)} queries`
      + ` | minute with a track change: ${String(withTrackChange.callbacks).padStart(4)} callbacks ${String(withTrackChange.queries).padStart(5)} queries`);
    if (process.env.VERBOSE) console.log(steady.rows, withTrackChange.rows);
  }
}
