import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

function replaceRequired(text, before, after) {
  if (!text.includes(before)) throw new Error('Unsupported docs template, expected ' + before);
  return text.replace(before, after);
}

// The three 1.x releases and v2.0.0 predate the shared version picker.
export function addPicker(source) {
  if (source.includes('<lgr-version-picker />')) return source;
  source = "import { ArchiveNotice, VersionPicker } from './version-picker';\n" + source;
  source = replaceRequired(source, '    ThemePicker,', '    ArchiveNotice,\n    VersionPicker,\n    ThemePicker,');
  source = replaceRequired(source, '<lgr-theme-picker />', '<lgr-version-picker />\n          <lgr-theme-picker />');
  source = replaceRequired(source, '</mat-toolbar>', '</mat-toolbar>\n      <lgr-archive-notice />');
  return replaceRequired(source, '.lgr-spacer {', `@media (max-width: 420px) {
      .lgr-toolbar mat-toolbar { padding-inline: 4px; gap: 0; }
      .lgr-brand-mark { display: none; }
      .lgr-brand { font-size: 1rem; margin: 0; }
    }

    .lgr-spacer {`);
}

export function prepareArchive(root, { version, grid }) {
  const app = join(root, 'apps/docs/src/app');
  const edit = (file, update) => {
    const path = join(app, file);
    writeFileSync(path, update(readFileSync(path, 'utf8')));
  };
  copyFileSync('apps/docs/src/app/version-picker.ts', join(app, 'version-picker.ts'));
  edit('app.ts', addPicker);

  const install = 'npm install ag-grid-community@' + grid + ' ag-grid-angular@' + grid +
    ' @libregrid/angular@' + version + ' @libregrid/row-grouping@' + version;
  if (existsSync(join(app, 'docs/installation.ts'))) {
    edit('docs/installation.ts', () =>
      "export const INSTALL_NOTICE = '';\nexport const ANGULAR_INSTALL = '" + install + "';\n");
  } else {
    for (const file of ['routes/overview.ts', 'routes/getting-started.ts']) {
      edit(file, (s) => s.replace('npm install ag-grid-community @libregrid/angular @libregrid/row-grouping', install));
    }
  }
  edit('routes/api.ts', (s) => s.replace('npm install ${entry.name}', 'npm install ${entry.name}@' + version));
  if (version === '1.2.3') {
    edit('docs/docs-route-guide.ts', (s) => s.replace("npm install ${feature.packages.join(' ')}",
      "npm install ${feature.packages.map(name => name + '@" + version + "').join(' ')}"));
  }
  if (existsSync(join(app, 'routes/ai-toolkit.ts'))) {
    edit('routes/ai-toolkit.ts', (s) => replaceRequired(s,
      "const useMock = new URLSearchParams(window.location.search).get('mock') === '1';",
      'const useMock = true;')
      .replace(/Requests run against the real protocol[^<]+/, 'This archived demo uses local sample responses. No requests are sent to a model.')
      .replace('sent to your server', 'handled locally')
      .replace(/npm install (@libregrid\/[\w-]+)( @libregrid\/[\w-]+)?/g,
        (line) => line.replace(/@libregrid\/[\w-]+/g, '$&@' + version)));
  }
}
