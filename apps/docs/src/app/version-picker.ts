import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatIconModule } from '@angular/material/icon';
import { LIBREGRID_VERSION } from '../version';

interface Edition {
  version: string;
  grid: string;
  base: string;
  paths: string[];
}

// The hosting build embeds the same inventory in every edition. The ordinary
// Angular dev server only serves one edition, so it gets a plain version badge.
const editions: Edition[] = JSON.parse(document.getElementById('docs-editions')?.textContent ?? '[]');

function editionLinks() {
  const router = inject(Router);
  return computed(() => {
    const url = router.lastSuccessfulNavigation()?.finalUrl;
    const route = url ? router.serializeUrl(url).slice(1) : '';
    const path = route.replace(/[?#].*/, '').replace(/\/$/, '');
    return editions.map((edition) => ({
      ...edition,
      href: edition.base + (edition.paths.includes(path) ? route : ''),
    }));
  });
}

@Component({
  selector: 'lgr-version-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatMenuModule],
  styles: `
    :host { display: inline-flex; font-size: 0.85rem; }
    .trigger { padding: 0 8px; font-variant-numeric: tabular-nums; }
    .trigger mat-icon { margin: 0 0 0 2px; }
    .version { display: flex; align-items: center; gap: 8px; font-weight: 600; }
    .status, .grid { font-size: 0.78rem; font-weight: 400; }
    .status { color: var(--mat-sys-primary); }
    .grid { display: block; color: var(--mat-sys-on-surface-variant); }
    a[aria-current] { background: var(--mat-sys-secondary-container); }
    a[mat-menu-item] { min-width: 200px; padding-block: 6px; }
  `,
  template: `
    @if (links().length > 1) {
      <button mat-button class="trigger" [matMenuTriggerFor]="menu"
        [attr.aria-label]="'Documentation version ' + current">
        v{{ current }}<mat-icon iconPositionEnd>expand_more</mat-icon>
      </button>
      <mat-menu #menu="matMenu" xPosition="before" aria-label="Documentation versions">
        @for (item of links(); track item.version) {
          <a mat-menu-item [href]="item.href" [attr.aria-current]="item.version === current ? 'true' : null">
            <span class="version">v{{ item.version }}
              <span class="status">{{ $first ? 'Latest' : 'Archived' }}</span>
            </span>
            <span class="grid">AG Grid {{ item.grid }}</span>
          </a>
        }
      </mat-menu>
    } @else {
      v{{ current }}
    }
  `,
})
export class VersionPicker {
  protected readonly current = LIBREGRID_VERSION;
  protected readonly links = editionLinks();
}

@Component({
  selector: 'lgr-archive-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    p {
      margin: 0;
      padding: 6px 12px;
      text-align: center;
      font-size: 0.85rem;
      color: var(--mat-sys-on-secondary-container);
      background: var(--mat-sys-secondary-container);
    }
    a { color: inherit; font-weight: 600; margin-left: 6px; }
  `,
  template: `
    @if (archive) {
      <p>Archived docs for LibreGrid {{ archive.version }} · AG Grid {{ archive.grid }}
        <a [href]="links()[0]?.href">View latest docs</a>
      </p>
    }
  `,
})
export class ArchiveNotice {
  protected readonly archive = editions.slice(1).find((edition) => edition.version === LIBREGRID_VERSION);
  protected readonly links = editionLinks();
}
