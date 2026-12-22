/**
 * Compile a real consumer outside the workspace. The docs build resolves source
 * aliases, so it cannot catch missing Angular metadata in published libraries.
 * Run after the package builds.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixture = join(root, 'apps/angular-consumer');
const grid = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).devDependencies[
  'ag-grid-community'
];
const temp = mkdtempSync(join(tmpdir(), 'libregrid-angular-'));
// npm run exports the parent project's script policy, which npm rejects on
// nested installs. The fixture explicitly disables install scripts.
const env = { ...process.env };
delete env.npm_config_allow_scripts;
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run this check with npm run check:angular');

try {
  const packages = readdirSync(join(root, 'packages'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => './packages/' + entry.name);
  const packed = JSON.parse(
    execFileSync(
      process.execPath,
      [npm, 'pack', '--ignore-scripts', '--json', '--pack-destination', temp, ...packages],
      { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
    ),
  );

  for (const [angular, cli, ts] of [
    ['21.0.0', '21.2.34', '5.9.3'],
    ['22.3.4', '22.3.2', '6.0.3'],
  ]) {
    console.log(`Building Angular ${angular} with TypeScript ${ts} and AG Grid ${grid}`);
    const cwd = join(temp, angular);
    cpSync(fixture, cwd, { recursive: true });
    const deps = {
      'ag-grid-angular': grid,
      'ag-grid-community': grid,
      'ag-charts-community': '15.0.0',
      '@angular/build': cli,
      '@angular/cli': cli,
      typescript: ts,
      rxjs: '7.8.2',
      tslib: '2.8.1',
    };
    for (const name of [
      'core',
      'common',
      'compiler',
      'compiler-cli',
      'forms',
      'platform-browser',
      'cdk',
      'material',
    ]) {
      deps['@angular/' + name] = angular;
    }
    for (const { name, filename } of packed) deps[name] = 'file:../' + filename;
    writeFileSync(
      join(cwd, 'package.json'),
      JSON.stringify({ private: true, type: 'module', dependencies: deps }),
    );
    execFileSync(
      process.execPath,
      [npm, 'install', '--ignore-scripts', '--no-audit', '--no-fund', '--prefer-online'],
      { cwd, env, stdio: 'inherit' },
    );
    execFileSync(process.execPath, ['node_modules/@angular/cli/bin/ng.js', 'build'], {
      cwd,
      stdio: 'inherit',
    });
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
