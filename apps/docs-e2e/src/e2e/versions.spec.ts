import { expect, test } from '@playwright/test';

// These paths require the assembled Hosting build, including the tagged apps.
test.skip(!process.env['DOCS_ARCHIVES'], 'Run with DOCS_ARCHIVES=1 against Firebase Hosting');

test('switches editions on the same route and survives deep links', async ({ page }) => {
  await page.goto('/row-grouping?example=1#grid');
  const picker = page.getByRole('button', { name: /Documentation version/ });
  await picker.click();
  const latest = page.getByRole('menuitem', { name: /Latest/ });
  await expect(latest).toHaveAttribute('aria-current', 'true');
  for (const [version, grid] of [['1.4.0', '36.3.0'], ['1.3.5', '36.2.0'], ['1.2.3', '36.1.0']] as const) {
    const option = page.getByRole('menuitem').filter({ hasText: version });
    await expect(option).toContainText('AG Grid ' + grid);
    await option.click();
    await expect(page).toHaveURL('/versions/' + version + '/row-grouping?example=1#grid');
    await page.reload();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    await expect(page.locator('lgr-archive-notice')).toContainText(version);
    await expect(page.locator('.ag-row').first()).toBeVisible();
    await picker.click();
  }
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'View latest docs' }).click();
  await expect(page).toHaveURL('/row-grouping?example=1#grid');
  await expect(page.locator('lgr-archive-notice')).toBeEmpty();
});

test('archived AI runs locally and missing pages open the target overview', async ({ page }) => {
  const calls: string[] = [];
  await page.route(/challenges\.cloudflare\.com|\/v1\/grid-command/, (route) => {
    calls.push(route.request().url());
    return route.abort();
  });
  await page.goto('/versions/1.4.0/ai-toolkit');
  await expect(page.getByText(/archived demo uses local sample responses/)).toBeVisible();
  await page.getByRole('button', { name: /Show sales over/ }).click();
  await expect(page.getByTestId('ai-status')).toContainText('Applied 1 change');
  expect(calls).toEqual([]);
  await page.getByRole('button', { name: /Documentation version/ }).click();
  await page.getByRole('menuitem').filter({ hasText: '1.2.3' }).click();
  await expect(page).toHaveURL('/versions/1.2.3/');
  await expect(page.getByText(/npm install ag-grid-community@36.1.0/).first()).toContainText('@libregrid/angular@1.2.3');
});

test('toolbar actions fit on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/versions/1.4.0/');
  const toolbar = page.locator('mat-toolbar').first();
  await expect(toolbar).toBeVisible();
  expect(await toolbar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});
