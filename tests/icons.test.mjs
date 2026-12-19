import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../src-tauri/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root));

function png(path) {
  const b = read(path);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), bitDepth: b[24], rgba: b[25] === 6 };
}

test('the tray image AppKit looks up by name ships at 1x and 2x', () => {
  const name = /const TRAY_IMAGE: &str = "(\w+)";/.exec(read('src/tray.rs').toString())[1];
  assert.match(name, /Template$/, 'AppKit treats an image as a template only when its name ends in Template');
  const files = JSON.parse(read('tauri.conf.json')).bundle.macOS.files;
  for (const [suffix, size] of [['', 18], ['@2x', 36]]) {
    const source = files[`Resources/${name}${suffix}.png`];
    assert.ok(source, `Resources/${name}${suffix}.png is not bundled`);
    assert.deepEqual(png(source), { width: size, height: size, bitDepth: 8, rgba: true });
  }
});

test('every PNG app icon is 8-bit RGBA, the only format Tauri embeds', () => {
  for (const path of JSON.parse(read('tauri.conf.json')).bundle.icon.filter((p) => p.endsWith('.png'))) {
    const { bitDepth, rgba } = png(path);
    assert.deepEqual({ path, bitDepth, rgba }, { path, bitDepth: 8, rgba: true });
  }
});
