import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const readme = readFileSync(new URL('README.md', root), 'utf8');

test('every image the README ships in the repo exists at 2x its display width', () => {
  const images = [...readme.matchAll(/<img\b[^>]*>/g)]
    .map(([tag]) => ({
      src: /\ssrc="([^"]+)"/.exec(tag)?.[1],
      width: Number(/\swidth="(\d+)"/.exec(tag)?.[1]),
    }))
    .filter(({ src }) => src && !/^https?:/.test(src));
  const sources = [...readme.matchAll(/<source\b[^>]*>/g)]
    .map(([tag]) => /\ssrcset="([^"]+)"/.exec(tag)?.[1])
    .filter((src) => src && !/^https?:/.test(src));
  assert.ok(images.length > 0, 'the README shows no image from the repo');
  for (const { src, width } of images) {
    const file = new URL(src, root);
    assert.ok(existsSync(file), `${src} does not exist`);
    assert.equal(readFileSync(file).readUInt32BE(16), width * 2, `${src} is not 2x its display width`);
  }
  for (const src of sources) {
    assert.ok(existsSync(new URL(src, root)), `${src} does not exist`);
  }
});
