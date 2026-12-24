import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('the Raycast ZIP matches its source and sends five fixed commands', t => {
  const dir = mkdtempSync(join(tmpdir(), 'tunebar-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const zip = join(dir, 'commands.zip');
  execFileSync('python3', ['-c', `import runpy, sys
from pathlib import Path
runpy.run_path("scripts/package-raycast.py")["build"](Path(sys.argv[1]))`, zip]);
  assert.deepEqual(readFileSync(zip), readFileSync('raycast/TuneBar-Raycast.zip'));
  execFileSync('unzip', ['-q', zip, '-d', dir]);
  const fake = join(dir, 'fake-player');
  const env = { ...process.env, FAKE: fake };
  for (const command of ['toggle', 'play', 'pause', 'next', 'previous']) {
    const path = join(dir, 'TuneBar', `tunebar-${command}.sh`);
    const script = readFileSync(path, 'utf8');
    assert.match(script, /# @raycast.title TuneBar /);
    assert.ok(script.includes('app=/Applications/TuneBar.app/Contents/MacOS/tunebar'));
    writeFileSync(path, script.replace('app=/Applications/TuneBar.app/Contents/MacOS/tunebar', 'app="$FAKE"'));
    assert.throws(() => execFileSync(path, { env, stdio: 'pipe' }), e => e.stdout.toString().includes('Install TuneBar'));
    writeFileSync(fake, '#!/bin/sh\nset -eu\necho "$@"\n');
    chmodSync(fake, 0o755);
    assert.throws(() => execFileSync(path, { env, stdio: 'pipe' }), e => e.stdout.toString().includes('Open TuneBar'));
    writeFileSync(path, readFileSync(path, 'utf8').replace(/\/bin\/ps .*? \|/, 'echo "$FAKE" |'));
    assert.equal(execFileSync(path, { env, encoding: 'utf8' }).trim(), `--remote ${command}`);
    rmSync(fake);
  }
});
