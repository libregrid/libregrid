import { Component, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { AgGridAngular } from 'ag-grid-angular';
import { AllCommunityModule, type ColDef, type GridApi } from 'ag-grid-community';
import { provideLibreGrid, createGridApiSignals } from '@libregrid/angular';
import { RowGroupingModule } from '@libregrid/row-grouping';
import {
  MaterialStatusBarComponent,
  LibreGridThemeService,
  provideLibreGridMaterialTheme,
} from '@libregrid/material';
import { ColumnsToolPanelModule, SideBarModule } from '@libregrid/all';

type Sale = { region: string; value: number };
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AgGridAngular, MaterialStatusBarComponent],
  template: `<lgr-material-status-bar text="Orders" /><span id="count">{{
      state.displayedRowCount()
    }}</span>
    <button (click)="theme.mode.set('dark')">Dark</button>
    <ag-grid-angular
      style="height:400px;display:block;width:750px"
      sideBar="columns"
      [theme]="theme.gridTheme()"
      [columnDefs]="columns"
      [rowData]="sales"
      [groupDefaultExpanded]="1"
      (gridReady)="api.set($event.api)"
    />`,
})
class App {
  readonly theme = inject(LibreGridThemeService);
  readonly api = signal<GridApi<Sale> | undefined>(undefined);
  readonly state = createGridApiSignals(this.api);
  readonly columns: ColDef<Sale>[] = [
    { field: 'region', rowGroup: true, hide: true },
    { field: 'value', aggFunc: 'sum' },
  ];
  readonly sales = [
    { region: 'Asia Pacific', value: 12 },
    { region: 'Asia Pacific', value: 34 },
  ];
}
bootstrapApplication(App, {
  providers: [
    provideLibreGrid(AllCommunityModule, RowGroupingModule, SideBarModule, ColumnsToolPanelModule),
    provideLibreGridMaterialTheme(),
  ],
});
