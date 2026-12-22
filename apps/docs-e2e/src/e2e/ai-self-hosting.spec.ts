import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('links from the Toolkit and keeps model credentials out of the browser example', async ({ page }) => {
  const calls: string[] = [];
  await page.route(/challenges\.cloudflare\.com|\/v1\/(grid-command|chat\/completions|responses)/, (route) => {
    calls.push(route.request().url());
    return route.abort();
  });
  await page.goto('/ai-toolkit');
  await expect(page.getByText(/This public demo uses OpenRouter/)).toBeVisible();
  await page.getByRole('link', { name: 'Self-host an AI model' }).click();
  await expect(page).toHaveURL('/ai-self-hosting');
  const article = page.locator('article.lgr-page');
  await expect(article.getByRole('heading', { level: 1 })).toHaveText('Self-host an AI model');
  await expect(article).toContainText('without a public AI service');
  const browser = article.getByRole('tabpanel', { name: 'Browser' });
  await expect(browser).toContainText("endpoint: '/v1/grid-command'");
  await expect(browser).not.toContainText(/API_KEY|PRIVATE_MODEL_TOKEN|https?:\/\//);
  await article.getByText('How do I use more than one private model?').click();
  await expect(article.getByText(/Run one gateway per model/)).toBeVisible();
  await article.getByRole('link', { name: 'AI Toolkit', exact: true }).click();
  await expect(page).toHaveURL('/ai-toolkit');
  expect(calls).toEqual([]);
});

test('private model examples set explicit endpoints and remain keyboard accessible', async ({ page }) => {
  await page.goto('/ai-self-hosting');
  const gateway = page.getByRole('region', { name: 'Start the gateway' });
  const code = gateway.getByRole('tabpanel');
  await expect(code).toContainText('AI_PROVIDER=openai-chat');
  await expect(code).toContainText('OPENAI_BASE_URL=https://models.internal.example/v1');
  await expect(code).toContainText('OPENROUTER_REQUIRE_PARAMETERS=false');
  await expect(code).toContainText('PRIVATE_MODEL_TOKEN:?');
  await gateway.getByRole('tab', { name: 'Private server' }).press('ArrowRight');
  await expect(code).toContainText('OPENAI_BASE_URL=http://127.0.0.1:11434/v1');
  await expect(code).toContainText('HOST=127.0.0.1');
  await gateway.getByRole('tab', { name: 'Local Ollama' }).press('ArrowRight');
  await expect(code).toContainText('AI_PROVIDER=openai-responses');
  await expect(code).toContainText('OPENAI_BASE_URL=https://models.internal.example/v1');
  await expect(gateway.getByRole('button', { name: 'Copy Responses API code' })).toBeEnabled();
  await expect(page.locator('article.lgr-page')).toContainText('libregrid-ai-conformance');
  const results = await new AxeBuilder({ page }).include('article.lgr-page').analyze();
  expect(results.violations).toEqual([]);
});

test('sidebar search finds the guide and the phone layout fits', async ({ page }) => {
  await page.goto('/ai-toolkit');
  await page.getByRole('searchbox', { name: 'Filter features' }).fill('ollama');
  await page.getByRole('navigation', { name: 'Features', exact: true })
    .getByRole('link', { name: 'Self-hosted AI' }).click();
  await page.setViewportSize({ width: 360, height: 740 });
  const article = page.locator('article.lgr-page');
  await expect(article).toBeVisible();
  expect(await article.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});
