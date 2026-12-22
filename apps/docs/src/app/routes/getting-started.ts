import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ANGULAR_INSTALL, INSTALL_NOTICE } from '../docs/installation';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';

const BOOTSTRAP = `import { AllCommunityModule } from 'ag-grid-community';
import { provideLibreGrid } from '@libregrid/angular';
import { RowGroupingModule } from '@libregrid/row-grouping';

bootstrapApplication(AppComponent, {
  providers: [provideLibreGrid(AllCommunityModule, RowGroupingModule)],
});`;
const TEMPLATE = `<ag-grid-angular
  [columnDefs]="columnDefs"
  [rowData]="orders"
  [autoGroupColumnDef]="{ minWidth: 220 }"
  [groupDefaultExpanded]="1"
/>`;

@Component({
  selector: 'lgr-getting-started',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatButtonModule, MatCardModule, MatIconModule],
  styles: `
    .steps { display: grid; gap: 1rem; margin: 1.5rem 0; }
    .step { display: grid; grid-template-columns: auto 1fr; gap: 1rem; padding: 1.25rem; }
    .step-number { display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 50%; background: var(--mat-sys-primary); color: var(--mat-sys-on-primary); font-weight: 700; }
    .step > div { min-width: 0; }
    .upgrade { scroll-margin-top: 6rem; }
    .upgrade li { margin-block: .65rem; }
    .step h2 { margin: 0 0 .35rem; }
    pre { margin: .75rem 0 0; overflow: auto; padding: 1rem; border-radius: var(--lgr-radius-md); background: var(--mat-sys-surface-container); border: 1px solid var(--mat-sys-outline-variant); line-height: 1.5; }
    pre code { padding: 0; background: transparent; border: 0; }
    .next { display: flex; flex-wrap: wrap; gap: .75rem; margin-top: 1.5rem; }
  `,
  template: `
    <div class="lgr-page">
      <p class="lgr-eyebrow">Developer quick start</p>
      <h1>Set up LibreGrid with AG Grid 37</h1>
      <p>This Angular example adds row grouping to AG Grid Community.
        Use Angular 21 with TypeScript 5.9.3 or Angular 22 with TypeScript 6.0.x.
        Keep <code>ag-grid-angular</code> at the same version as <code>ag-grid-community</code>.</p>
      <div class="steps">
        <mat-card appearance="outlined" class="step">
          <span class="step-number">1</span><div><h2>Install the grid and row grouping</h2>
            @if (installNotice) { <p><strong>{{ installNotice }}</strong></p> }
            <pre><code>{{ installCommand }}</code></pre>
            <p>For charts or sparklines, also install <code>ag-charts-community&#64;15</code>.</p></div>
        </mat-card>
        <mat-card appearance="outlined" class="step">
          <span class="step-number">2</span><div><h2>Register modules at startup</h2><p>Register Community and the row grouping module before the first grid mounts.</p><pre><code>{{ bootstrap }}</code></pre></div>
        </mat-card>
        <mat-card appearance="outlined" class="step">
          <span class="step-number">3</span><div><h2>Group your rows</h2><p>Import <code>AgGridAngular</code> in the component.
            Set <code>rowGroup: true</code> on a column definition and bind your rows to the grid.
            View the <a routerLink="/row-grouping">row grouping demo</a> for a complete example.</p><pre><code>{{ templateCode }}</code></pre></div>
        </mat-card>
      </div>
      <section class="upgrade" id="upgrading">
        <h2>Upgrading from AG Grid 36</h2>
        <ol>
          <li>Check your <a href="https://angular.dev/reference/versions">Angular and TypeScript versions</a>.
            Angular 20 apps should stay on AG Grid 36 and LibreGrid 1.x until they upgrade Angular.
            If you use Material and CDK, match their major versions to Angular.</li>
          <li>Update every LibreGrid package together to 2.x.</li>
          <li>Upgrade the grid, framework wrapper and charts together. This site tests Community 37.0.0 with Charts 15.</li>
          <li>Await Excel and CSV downloads and handle rejected promises. Use <code>exportEnd</code> to report success.
            See the <a routerLink="/excel-export">Excel example</a>.</li>
          <li>Test your saved grid state. Existing calculated columns still load. When reading <code>userColumns</code>,
            check for <code>type === 'duplicate'</code> before reading formula properties.</li>
          <li>Review keyboard selection and Set Filter searches. To make the search box case-sensitive,
            set <code>miniFilterCaseSensitive</code> explicitly.</li>
        </ol>
        <p>Review the <a href="https://www.ag-grid.com/javascript-data-grid/upgrading-to-ag-grid-37/">AG Grid 37 upgrade guide</a>
          for application changes and the <a href="https://github.com/libregrid/libregrid/blob/main/docs/guides/migration-guide.md">LibreGrid migration guide</a> for module mappings.</p>
      </section>
      <mat-card appearance="outlined"><mat-card-content><h2>Where your backend belongs</h2><p>Client-side features need only rows. Server-side features hand your existing API a typed request containing range, sorting, grouping and filters; your service applies it to the database and returns rows plus a total count. Visit Server-Side Analytics for the complete request and response contract.</p></mat-card-content></mat-card>
      <div class="next"><a matButton="filled" routerLink="/packages">Choose a package <mat-icon>arrow_forward</mat-icon></a><a matButton="tonal" routerLink="/server-side-advanced">See a backend integration</a></div>
    </div>
  `,
})
export class GettingStarted {
  protected readonly installCommand = ANGULAR_INSTALL;
  protected readonly installNotice = INSTALL_NOTICE;
  protected readonly bootstrap = BOOTSTRAP;
  protected readonly templateCode = TEMPLATE;
}
