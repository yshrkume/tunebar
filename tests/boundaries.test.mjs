import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { source } from './page.mjs';

// bootstrap.js with a probe in place of the injected scripts, run in a fake page.
function inject({ origin = 'https://music.youtube.com', topLevel = true, readyState = 'loading' } = {}) {
  const listeners = [];
  const runs = [];
  const window = { runs };
  window.top = topLevel ? window : {};
  runInNewContext(source('src/scripts/bootstrap.js').replace('/* TUNEBAR_SCRIPTS */', 'window.runs.push(1);'), {
    window,
    location: { origin },
    document: {
      readyState,
      addEventListener: (type, fn, options) => listeners.push({ type, fn, options }),
    },
  });
  return { runs, listeners };
}

test('injected scripts wait for DOMContentLoaded on the top-level Music page and run once', () => {
  const { runs, listeners } = inject();
  assert.equal(runs.length, 0);
  assert.deepEqual(listeners.map(({ type, options }) => `${type} once=${options?.once}`), ['DOMContentLoaded once=true']);
  listeners[0].fn();
  assert.equal(runs.length, 1);

  assert.equal(inject({ readyState: 'interactive' }).runs.length, 1);
});

test('injected scripts never run in frames or off the Music origin', () => {
  for (const page of [
    { topLevel: false },
    { origin: 'https://accounts.google.com' },
    { origin: 'https://www.youtube.com' },
    { origin: 'http://music.youtube.com' },
  ]) {
    for (const readyState of ['loading', 'complete']) {
      const { runs, listeners } = inject({ ...page, readyState });
      listeners.forEach(({ fn }) => fn());
      assert.equal(runs.length, 0, JSON.stringify({ ...page, readyState }));
    }
  }
});

const MEDIA_PERMISSIONS = ['allow-update-track-info', 'allow-update-playback-state'];

test('remote pages get only the two media commands', () => {
  const dir = 'src-tauri/capabilities';
  const capabilities = readdirSync(dir).map(file => [file, JSON.parse(source(`${dir}/${file}`))]);
  const config = JSON.parse(source('src-tauri/tauri.conf.json'));
  for (const [index, capability] of (config.app.security.capabilities ?? []).entries()) {
    capabilities.push([`tauri.conf.json capabilities[${index}]`, capability]);
  }
  for (const [name, capability] of capabilities) {
    if (!capability.remote) continue;
    for (const permission of capability.permissions) {
      const id = typeof permission === 'string' ? permission : permission.identifier;
      assert.ok(
        MEDIA_PERMISSIONS.includes(id),
        `${name} grants ${id} to ${capability.remote.urls}. The remote Music page may hold only ${MEDIA_PERMISSIONS.join(', ')}; never core or plugin permissions.`,
      );
    }
  }
});

test('tauri.conf.json declares no windows', () => {
  assert.deepEqual(
    JSON.parse(source('src-tauri/tauri.conf.json')).app.windows,
    [],
    'Create the player in tray.rs create_main_window, which sets its navigation, new-window and focus handlers.',
  );
});
