import { BeanStub, type NamedBean, type ToolPanelDef } from 'ag-grid-community';
import { registerToolPanel } from '@libregrid/side-bar';
import { FiltersToolPanel } from './filtersToolPanel';

export class FiltersToolPanelFactory extends BeanStub implements NamedBean {
  public beanName = 'filterPanelSvc' as const;
  public onDataTypesInferred(): void {
    // Rows can arrive after the panel was mounted.
    const panel = this.beans.sideBar?.comp?.getToolPanelInstance(filtersToolPanelDef.id);
    if (panel instanceof FiltersToolPanel) panel.onDataTypesInferred();
  }

  public postConstruct(): void { registerToolPanel(this.beans, filtersToolPanelDef); }
}

export const filtersToolPanelDef: ToolPanelDef = {
  id: 'filters', labelKey: 'filters', labelDefault: 'Filters', iconKey: 'filter', width: 300, minWidth: 240, maxWidth: 460, toolPanel: FiltersToolPanel,
};
