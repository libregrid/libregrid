import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { generateDocsVersion, syncManifests } from '../version/workspace.mjs';

test('a stable release archives the preceding stable docs once and keeps the API first', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'docs-release-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['apps/docs/src', 'packages/core']) mkdirSync(join(root, dir), { recursive: true });
  const write = (file, data) => writeFileSync(join(root, file), JSON.stringify(data, null, 2));
  const bump = (version) => {
    for (const path of ['packages/core', 'apps/docs', '.']) {
      write(path + '/package.json', { name: path, version });
    }
    syncManifests(root);
    generateDocsVersion(root);
  };
  const sources = () => JSON.parse(readFileSync(join(root, 'firebase.json'), 'utf8'))
    .hosting.rewrites.map((rule) => rule.source);
  write('firebase.json', { hosting: { rewrites: [{ source: '/v1/grid-command' }, { source: '**' }] } });
  write('packages/core/package.json', { version: '2.0.0' });
  generateDocsVersion(root);
  bump('2.0.1');
  bump('2.0.1');
  bump('2.1.0');
  bump('3.0.0-rc.1');
  assert.deepEqual(sources(), ['/v1/grid-command', '/versions/2.0.1{,/**}', '/versions/2.0.0{,/**}', '**']);
});
