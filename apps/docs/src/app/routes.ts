import type { Route, Routes } from '@angular/router';

/**
 * One route per feature.
 *
 * Every phase adds its route here, and a working docs route is part of the
 * Definition of Done (standards.md §9). Keep NAV and `routes` in step.
 */
export const NAV: ReadonlyArray<{ path: string; label: string }> = [
  { path: '', label: 'Overview' },
  { path: 'getting-started', label: 'Getting started' },
  { path: 'packages', label: 'Package catalog' },
  { path: 'grid', label: 'Grid (Community)' },
  { path: 'menus', label: 'Menus' },
  { path: 'side-bar', label: 'Side bar' },
  { path: 'toolbar', label: 'Toolbar' },
  { path: 'row-grouping', label: 'Row Grouping' },
  { path: 'group-editing', label: 'Editing Groups' },
  { path: 'pivot', label: 'Pivot' },
  { path: 'columns', label: 'Columns' },
  { path: 'filters', label: 'Filters' },
  { path: 'selection', label: 'Selection & Clipboard' },
  { path: 'excel-export', label: 'Excel Export' },
  { path: 'server-side', label: 'Server-side rows' },
  { path: 'server-side-advanced', label: 'Server-Side Analytics' },
  { path: 'server-side-selection', label: 'Server-side Selection' },
  { path: 'viewport', label: 'Viewport rows' },
  { path: 'tree-data', label: 'Tree Data' },
  { path: 'master-detail', label: 'Master / Detail' },
  { path: 'calculated-columns', label: 'Calculated Columns' },
  { path: 'formulas', label: 'Formulas' },
  { path: 'advanced-filter-find', label: 'Advanced Filter & Find' },
  { path: 'batch-edit', label: 'Batch Edit' },
  { path: 'charts', label: 'Integrated Charts' },
  { path: 'sparklines', label: 'Sparklines' },
  { path: 'row-numbers', label: 'Row Numbers' },
  { path: 'column-header-edit', label: 'Column Header Edit' },
  { path: 'notes', label: 'Cell Notes' },
  { path: 'ai-toolkit', label: 'AI Toolkit' },
  { path: 'ai-self-hosting', label: 'Self-hosted AI' },
  { path: 'angular', label: 'Angular' },
  { path: 'material', label: 'Material theme bridge' },
  { path: 'api', label: 'API Reference' },
];

const benchmarkRoute: Route = {
  path: 'benchmark',
  loadComponent: () => import('./routes/benchmark').then((m) => m.BenchmarkRoute),
  title: 'LibreGrid — Benchmark',
};

const isLocalhost =
  typeof location !== 'undefined' &&
  (location.hostname === 'localhost' || location.hostname === '127.0.0.1');

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./routes/overview').then((m) => m.Overview),
    title: 'LibreGrid — Overview',
  },
  {
    path: 'grid',
    loadComponent: () => import('./routes/grid-demo').then((m) => m.GridDemo),
    title: 'LibreGrid — Grid',
  },
  {
    path: 'getting-started',
    loadComponent: () => import('./routes/getting-started').then((m) => m.GettingStarted),
    title: 'LibreGrid — Getting Started',
  },
  {
    path: 'packages',
    loadComponent: () => import('./routes/package-catalog').then((m) => m.PackageCatalog),
    title: 'LibreGrid — Package Catalog',
  },
  {
    path: 'menus',
    loadComponent: () => import('./routes/menus-demo').then((m) => m.MenusDemo),
    title: 'LibreGrid — Menus',
  },
  {
    path: 'side-bar',
    loadComponent: () => import('./routes/side-bar-demo').then((m) => m.SideBarDemo),
    title: 'LibreGrid — Side Bar',
  },
  {
    path: 'toolbar',
    loadComponent: () => import('./routes/toolbar').then((m) => m.ToolbarDemo),
    title: 'LibreGrid — Toolbar',
  },
  {
    path: 'row-grouping',
    loadComponent: () => import('./routes/row-grouping').then((m) => m.RowGroupingDemo),
    title: 'LibreGrid — Row Grouping',
  },
  {
    path: 'group-editing',
    loadComponent: () => import('./routes/group-editing').then((m) => m.GroupEditingDemo),
    title: 'LibreGrid — Editing Groups',
  },
  {
    path: 'pivot',
    loadComponent: () => import('./routes/pivot').then((m) => m.PivotDemo),
    title: 'LibreGrid — Pivot',
  },
  {
    path: 'columns',
    loadComponent: () => import('./routes/columns').then((m) => m.ColumnsDemo),
    title: 'LibreGrid — Columns',
  },
  {
    path: 'filters',
    loadComponent: () => import('./routes/filters').then((m) => m.FiltersDemo),
    title: 'LibreGrid — Filters',
  },
  {
    path: 'selection',
    loadComponent: () => import('./routes/selection').then((m) => m.SelectionDemo),
    title: 'LibreGrid — Selection & Clipboard',
  },
  {
    path: 'excel-export',
    loadComponent: () => import('./routes/excel-export').then((m) => m.ExcelExportDemo),
    title: 'LibreGrid — Excel Export',
  },
  {
    path: 'server-side',
    loadComponent: () =>
      import('./routes/server-side-row-model').then((m) => m.ServerSideRowModelDemo),
    title: 'LibreGrid — Server-Side Row Model',
  },
  {
    path: 'server-side-advanced',
    loadComponent: () =>
      import('./routes/server-side-advanced').then((m) => m.ServerSideAdvancedDemo),
    title: 'LibreGrid — Server-Side Analytics',
  },
  {
    path: 'server-side-selection',
    loadComponent: () =>
      import('./routes/server-side-selection').then((m) => m.ServerSideSelectionDemo),
    title: 'LibreGrid — Server-Side Selection',
  },
  {
    path: 'viewport',
    loadComponent: () => import('./routes/viewport-row-model').then((m) => m.ViewportRowModelDemo),
    title: 'LibreGrid — Viewport Row Model',
  },
  {
    path: 'tree-data',
    loadComponent: () => import('./routes/tree-data').then((m) => m.TreeDataDemo),
    title: 'LibreGrid — Tree Data',
  },
  {
    path: 'master-detail',
    loadComponent: () => import('./routes/master-detail').then((m) => m.MasterDetailDemo),
    title: 'LibreGrid — Master Detail',
  },
  {
    path: 'calculated-columns',
    loadComponent: () =>
      import('./routes/calculated-columns').then((m) => m.CalculatedColumnsDemo),
    title: 'LibreGrid — Calculated Columns',
  },
  {
    path: 'formulas',
    loadComponent: () => import('./routes/formulas').then((m) => m.FormulasDemo),
    title: 'LibreGrid — Formulas',
  },
  {
    path: 'advanced-filter-find',
    loadComponent: () =>
      import('./routes/advanced-filter-find').then((m) => m.AdvancedFilterFindDemo),
    title: 'LibreGrid — Advanced Filter & Find',
  },
  {
    path: 'batch-edit',
    loadComponent: () => import('./routes/batch-edit').then((m) => m.BatchEditDemo),
    title: 'LibreGrid — Batch Edit',
  },
  {
    path: 'charts',
    loadComponent: () => import('./routes/charts').then((m) => m.ChartsDemo),
    title: 'LibreGrid — Charts & Sparklines',
  },
  {
    path: 'sparklines',
    loadComponent: () => import('./routes/sparklines').then((m) => m.SparklinesDemo),
    title: 'LibreGrid — Sparklines',
  },
  {
    path: 'row-numbers',
    loadComponent: () => import('./routes/row-numbers').then((m) => m.RowNumbersDemo),
    title: 'LibreGrid — Row Numbers',
  },
  {
    path: 'column-header-edit',
    loadComponent: () => import('./routes/column-header-edit').then((m) => m.ColumnHeaderEditDemo),
    title: 'LibreGrid — Column Header Edit',
  },
  {
    path: 'notes',
    loadComponent: () => import('./routes/notes').then((m) => m.NotesDemo),
    title: 'LibreGrid — Cell Notes',
  },
  {
    path: 'ai-toolkit',
    loadComponent: () => import('./routes/ai-toolkit').then((m) => m.AiToolkitDemo),
    title: 'LibreGrid — AI Toolkit',
  },
  {
    path: 'ai-self-hosting',
    loadComponent: () => import('./routes/ai-self-hosting').then((m) => m.AiSelfHosting),
    title: 'LibreGrid — Self-hosted AI',
  },
  // Perf-harness route for apps/bench; only registered on a local dev server so
  // it is not publicly reachable in production.
  ...(isLocalhost ? [benchmarkRoute] : []),
  {
    path: 'angular',
    loadComponent: () => import('./routes/angular').then((m) => m.AngularDemo),
    title: 'LibreGrid — Angular',
  },
  {
    path: 'material',
    loadComponent: () => import('./routes/material').then((m) => m.MaterialDemo),
    title: 'LibreGrid — Material Theme Bridge',
  },
  {
    path: 'api',
    loadComponent: () => import('./routes/api').then((m) => m.ApiReference),
    title: 'LibreGrid — API Reference',
  },
  {
    path: 'privacy',
    loadComponent: () => import('./routes/privacy').then((m) => m.PrivacyPage),
    title: 'LibreGrid — Privacy notice',
  },
  {
    path: 'cookies',
    loadComponent: () => import('./routes/cookies').then((m) => m.CookiesPage),
    title: 'LibreGrid — Cookie notice',
  },
  {
    path: '**',
    loadComponent: () => import('./routes/not-found').then((m) => m.NotFound),
    title: 'LibreGrid — Page Not Found',
  },
];
