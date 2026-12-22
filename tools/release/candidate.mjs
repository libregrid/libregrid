#!/usr/bin/env node
// Run only in a disposable checkout. Snapshot versioning consumes changesets.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateDocsVersion, syncManifests } from '../version/workspace.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const expected = process.argv[2];
const suffix = /^\d+\.\d+\.\d+-(rc\.[1-9]\d*)$/.exec(expected)?.[1];
if (!suffix) throw new Error('Expected a full candidate version such as 2.0.0-rc.1');

execFileSync(
  'changeset',
  ['version', '--snapshot', suffix, '--snapshot-prerelease-template', '{tag}'],
  {
    cwd: root,
    stdio: 'inherit',
  },
);

// Verify the calculated version and all internal pins before any publish step.
const read = (file) => JSON.parse(readFileSync(join(root, file), 'utf8'));
const names = new Set(read('.changeset/config.json').fixed.flat());
for (const name of names) {
  const pkg = read(`packages/${name.slice('@libregrid/'.length)}/package.json`);
  if (pkg.name !== name || pkg.version !== expected) {
    throw new Error(`Expected ${name}@${expected}, got ${pkg.name}@${pkg.version}`);
  }
  for (const [dep, version] of Object.entries(pkg.dependencies ?? {})) {
    if (names.has(dep) && version !== expected) {
      throw new Error(`${name} must pin ${dep} to ${expected}, got ${version}`);
    }
  }
}
syncManifests();
generateDocsVersion();
console.log(`Staged ${names.size} packages at ${expected} for the rc tag.`);
