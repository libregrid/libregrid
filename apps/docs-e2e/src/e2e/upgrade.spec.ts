import { test, expect } from '@playwright/test';

test('the overview and quick start agree on AG Grid 37 and the LibreGrid major', async ({
  page,
}) => {
  await page.goto('/');
  const command = page.locator('.install code');
  await expect(command).toContainText('ag-grid-community@37.0.0 ag-grid-angular@37.0.0');
  await expect(command).toContainText('@libregrid/row-grouping@2');
  const install = await command.innerText();
  await page.getByRole('link', { name: 'Read the upgrade steps' }).click();
  await expect(page).toHaveURL(/getting-started#upgrading$/);
  await expect(page.locator('.lgr-page')).toContainText(
    'Angular 21 with TypeScript 5.9.3 or Angular 22 with TypeScript 6.0.x',
  );
  await expect(page.locator('#upgrading')).toContainText(
    'Angular 20 apps should stay on AG Grid 36 and LibreGrid 1.x',
  );
  await expect(page.locator('#upgrading')).toContainText('miniFilterCaseSensitive');
  await expect(page.locator('.step pre code').first()).toHaveText(install);
  await page.setViewportSize({ width: 390, height: 850 });
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    )
    .toBe(true);
});
