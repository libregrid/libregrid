#!/usr/bin/env node
/**
 * Conformance matrix (phase-00 Task 0.7).
 *
 * Runs framework-neutral tests against each supported `ag-grid-community` version.
 * Angular-decorated Material tests run through `material:test`, which initializes
 * Angular's compiler and TestBed before loading their specs.
 * Run once per installed version. An unrecognised version fails the check.
 *
 * Usage:  node tools/conformance/matrix.mjs
 * Exit:   0 = all versions pass, 1 = one or more fail
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// ag-grid-community versions we explicitly support.
const SUPPORTED = ['37.0.0'];

/** Read the currently installed version from node_modules. */
function installedVersion() {
  const p = join(root, 'node_modules', 'ag-grid-community', 'package.json');
  return JSON.parse(readFileSync(p, 'utf8')).version;
}

function announce(msg) {
  console.log(`\n━━━ ${msg}`);
}

const target = installedVersion();
if (!SUPPORTED.includes(target)) {
  console.error('No conformance target for ag-grid-community@' + target);
  process.exit(1);
}

announce('Testing ag-grid-community@' + target);
const options = {
  cwd: root,
  stdio: 'inherit',
  timeout: 180_000,
  env: { ...process.env, NX_DAEMON: 'false', AG_GRID_VERSION: target },
};
execSync('npx vitest run packages tools --maxWorkers=6', options);
execSync('npx nx run material:test', options);
announce('Conformance passed for ag-grid-community@' + target);
