import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareArchive } from './archive.mjs';

const read = (path) => readFileSync(path, 'utf8');
const hosting = JSON.parse(read('firebase.json')).hosting;
const stage = '.firebase/docs';
if (hosting.public !== stage + '/browser') throw new Error('Unexpected Firebase output directory');
const versions = hosting.rewrites.flatMap(({ destination }) => {
  const match = destination?.match(/^\/versions\/(\d+\.\d+\.\d+)\/index\.html$/);
  return match ? [match[1]] : [];
});
if (!versions.length) throw new Error('No documentation archives configured');

function build(root, base, version) {
  const docs = join(root, 'apps/docs');
  const pkg = JSON.parse(read(join(docs, 'package.json')));
  if (pkg.version !== version) throw new Error('Version mismatch for ' + version);
  const grid = pkg.dependencies['ag-grid-community'];
  const routes = read(join(docs, 'src/app/routes.ts'));
  const paths = [...new Set(Array.from(routes.matchAll(/\bpath:\s*['"]([\w-]*)['"]/g), (m) => m[1]))]
    .filter((path) => path !== 'benchmark');
  if (!paths.includes('') || !paths.includes('getting-started')) throw new Error('Unsupported route layout');
  console.log('Building LibreGrid ' + version + ' with AG Grid ' + grid);
  const options = { cwd: root, stdio: 'inherit', env: { ...process.env, NG_BUILD_MAX_WORKERS: '3' } };
  // npm exports project-scoped script permissions to child processes.
  delete options.env.npm_config_allow_scripts;
  if (base !== '/') {
    prepareArchive(root, { version, grid });
    execFileSync('npm', ['ci', '--ignore-scripts', '--prefer-offline', '--no-audit', '--no-fund'], options);
  }
  execFileSync('npm', ['-w', 'apps/docs', 'run', 'build', '--', '--base-href', base], options);
  cpSync(join(docs, 'dist/browser'), join(output, base), { recursive: true });
  return { version, grid, paths, base };
}

mkdirSync(stage, { recursive: true });
const output = mkdtempSync(join(stage, 'build-'));
try {
  const editions = [build('.', '/', JSON.parse(read('packages/core/package.json')).version)];
  for (const version of versions) {
    const temp = mkdtempSync(join(tmpdir(), 'libregrid-archive-'));
    try {
      // Export only committed release files, never the working tree or .secrets.
      const tar = join(temp, 'release.tar');
      execFileSync('git', ['archive', '--output', tar, 'refs/tags/v' + version]);
      execFileSync('tar', ['-xf', tar, '-C', temp]);
      editions.push(build(temp, '/versions/' + version + '/', version));
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  }

  const inventory = '<script type="application/json" id="docs-editions">' +
    JSON.stringify(editions).replaceAll('<', '\\u003c') + '</script>';
  for (const { base } of editions) {
    const file = join(output, base, 'index.html');
    const html = read(file);
    if (!html.includes('<base href="' + base + '"')) throw new Error('Incorrect base for ' + base);
    const robots = base === '/' ? '' : '<meta name="robots" content="noindex">';
    writeFileSync(file, html.replace('</head>', robots + inventory + '</head>'));
  }
  rmSync(hosting.public, { recursive: true, force: true });
  renameSync(output, hosting.public);
  console.log('Built ' + editions.length + ' editions in ' + hosting.public);
} finally {
  rmSync(output, { recursive: true, force: true });
}
