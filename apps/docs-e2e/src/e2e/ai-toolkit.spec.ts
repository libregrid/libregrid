import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('AI Toolkit BYOM workbench', () => {
  // A wide viewport keeps every demo column rendered so visibility assertions
  // see all cells.
  test.use({ viewport: { width: 1720, height: 900 } });

  test.beforeEach(async ({ page }) => {
    // ?mock=1 selects the hidden deterministic transport so tests never need
    // a live gateway or a Turnstile token; the demo page itself always uses
    // the HTTP endpoint and exposes no selector.
    await page.goto('/ai-toolkit?mock=1');
    await expect(page.locator('.ag-root-wrapper')).toBeVisible({ timeout: 15_000 });
  });

  test('explains the three-module architecture and never requests a provider key', async ({ page }) => {
    const architecture = page.locator('.lgr-ai-architecture');
    await expect(architecture.getByText('@libregrid/ai-toolkit', { exact: true })).toBeVisible();
    await expect(architecture.getByText('@libregrid/ai-client', { exact: true })).toBeVisible();
    await expect(architecture.getByText('POST /v1/grid-command', { exact: true })).toBeVisible();
    await expect(page.getByText(/Provider keys never enter the browser/)).toBeVisible();
    await expect(page.getByLabel(/api key/i)).toHaveCount(0);
  });

  test('applies the query directly when review is off', async ({ page }) => {
    await page.getByRole('button', { name: SUGGESTION }).click();
    await expect(page.getByTestId('ai-status')).toContainText('Applied 1 change(s) to the grid');
    await expect(page.getByTestId('ai-proposal')).toHaveCount(0);
    await expect(page.getByTestId('ai-routing')).toHaveCount(0);
    await expect(page.getByTestId('ai-toolkit-grid').locator('.ag-cell[col-id="order"]')).toHaveCount(3);
  });

  test('shows the base system prompt, live request, and strict output envelope when review is on', async ({ page }) => {
    await page.getByTestId('ai-show-review').click();
    await page.getByRole('button', { name: SUGGESTION }).click();
    await expect(page.getByTestId('ai-proposal')).toBeVisible();
    await expect(page.getByTestId('ai-inspector')).toBeVisible();
    await expect(page.getByTestId('ai-system-prompt')).toContainText('Preserve current state');
    await expect(page.getByTestId('ai-system-prompt')).toContainText('Never invent row values');

    await page.getByText('Request sent to your server').click();
    const request = page.getByTestId('ai-request');
    await expect(request).toContainText('libregrid.ai/v1');
    await expect(request).toContainText('amountUsd');
    await expect(request).toContainText('startsWith');
    await expect(request).toContainText('closedDate');
    await expect(request).toContainText('currentState');

    await page.getByText('Output schema the model must follow').click();
    const envelope = page.getByTestId('ai-envelope');
    await expect(envelope).toContainText('propertiesToIgnore');
    await expect(envelope).toContainText('additionalProperties');
  });

  test('generates an advanced multi-column filter proposal without applying it automatically', async ({ page }) => {
    await page.getByTestId('ai-show-review').click();
    await page.getByRole('button', { name: SUGGESTION }).click();
    await expect(page.getByTestId('ai-proposal')).toBeVisible();
    await expect(page.getByTestId('ai-diff')).toContainText('Filters');
    await expect(page.getByTestId('ai-diff')).toContainText('amountUsd > 5000');
    await expect(page.getByTestId('ai-diff')).toContainText('region in [North America]');
    await expect(page.getByTestId('ai-response')).toContainText('greaterThan');
    await expect(page.getByTestId('ai-response')).toContainText('North America');
    await expect(page.getByTestId('ai-response')).toContainText('Hardware');

    // The proposal is dry-run: all six records remain until explicit apply.
    await expect(page.getByTestId('ai-toolkit-grid').locator('.ag-cell[col-id="order"]')).toHaveCount(6);
    await page.getByTestId('ai-apply').click();
    await expect(page.getByTestId('ai-status')).toContainText('Applied 1 change(s) to the grid');
    await expect(page.getByTestId('ai-toolkit-grid').locator('.ag-cell[col-id="order"]')).toHaveCount(3);
  });

  test('applies visibility only after confirmation and supports discard', async ({ page }) => {
    await page.getByTestId('ai-show-review').click();
    await page.getByRole('button', { name: 'Hide the sales rep column' }).click();
    await expect(page.getByTestId('ai-toolkit-grid').locator('.ag-cell[col-id="salesRep"]')).toHaveCount(6);
    await page.getByTestId('ai-discard').click();
    await expect(page.getByTestId('ai-toolkit-grid').locator('.ag-cell[col-id="salesRep"]')).toHaveCount(6);

    await page.getByRole('button', { name: 'Hide the sales rep column' }).click();
    await page.getByTestId('ai-apply').click();
    await expect(page.getByTestId('ai-toolkit-grid').locator('.ag-cell[col-id="salesRep"]')).toHaveCount(0);
  });

  test('always uses the HTTP endpoint and exposes no mode selector or endpoint input', async ({ page }) => {
    await expect(page.getByTestId('ai-mode')).toHaveCount(0);
    await expect(page.getByTestId('ai-endpoint')).toHaveCount(0);
    await expect(page.getByTestId('ai-apply-query')).toHaveText('Apply Query');
    await expect(page.getByTestId('ai-reset')).toBeVisible();
  });

  test('explains the request flow and disables Apply Query for an empty prompt', async ({ page }) => {
    await expect(page.getByText(/validated against the live grid → sent to your server/)).toBeVisible();
    await page.getByTestId('ai-prompt').fill('');
    await expect(page.getByTestId('ai-apply-query')).toBeDisabled();
    await page.getByTestId('ai-prompt').fill('Sort by sales amount, highest first');
    await expect(page.getByTestId('ai-apply-query')).toBeEnabled();
  });

  test('shows a clear retry message when the Turnstile script fails to load', async ({ page }) => {
    // HTTP mode with Turnstile blocked: the request fails before the network
    // call and the page must surface it instead of hanging.
    await page.route('https://challenges.cloudflare.com/**', (route) => route.abort());
    await page.goto('/ai-toolkit');
    await expect(page.locator('.ag-root-wrapper')).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('ai-apply-query').click();
    await expect(page.getByTestId('ai-error')).toBeVisible();
    await expect(page.getByTestId('ai-error')).toContainText('Cloudflare verification could not load. Check your connection and try again.');
    await expect(page.getByTestId('ai-spinner')).toHaveCount(0);
  });

  test('shows a spinner while a query is running', async ({ page }) => {
    await page.getByRole('button', { name: SUGGESTION }).click();
    await expect(page.getByTestId('ai-spinner')).toBeVisible();
    await expect(page.getByTestId('ai-status')).toContainText('Applied 1 change(s) to the grid');
    await expect(page.getByTestId('ai-spinner')).toHaveCount(0);
  });

  test('resets the grid to its original state after applied changes', async ({ page }) => {
    await page.getByRole('button', { name: 'Hide the sales rep column' }).click();
    await expect(page.getByTestId('ai-toolkit-grid').locator('.ag-cell[col-id="salesRep"]')).toHaveCount(0);

    await page.getByTestId('ai-reset').click();
    await expect(page.getByTestId('ai-status')).toContainText('Grid reset');
    await expect(page.getByTestId('ai-toolkit-grid').locator('.ag-cell[col-id="salesRep"]')).toHaveCount(6);
  });

  test('turnstile host does not break the accessibility tree', async ({ page }) => {
    await expect(page.getByTestId('ai-turnstile')).toBeAttached();
    const results = await new AxeBuilder({ page }).include('[data-testid="ai-turnstile"]').analyze();
    expect(results.violations).toEqual([]);
  });
});

const SUGGESTION = 'Show sales over $5,000 from North America, hardware only';

test.describe('AI Toolkit accessibility', () => {
  for (const mode of ['light', 'dark'] as const) {
    test(`${mode} theme has no axe violations`, async ({ page }) => {
      await page.goto('/ai-toolkit?mock=1');
      await expect(page.locator('.ag-root-wrapper')).toBeVisible({ timeout: 15_000 });
      if (mode === 'dark') await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      // Open the review and traffic boxes so axe covers the full surface.
      await page.getByTestId('ai-show-review').click();
      await page.getByRole('button', { name: SUGGESTION }).click();
      await expect(page.getByTestId('ai-proposal')).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
});

test('shows interactive verification, fails closed and uses a fresh token on retry', async ({ page }) => {
  // Stub both ends. No token or demo data leaves the browser during this check.
  const tokens: string[] = [];
  await page.route('**/v1/grid-command', async (route) => {
    tokens.push(route.request().headers()['x-turnstile-token'] ?? '');
    await route.fulfill({ status: 401, json: {} });
  });
  await page.route('https://challenges.cloudflare.com/turnstile/**', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `
      let attempt = 0, host, options;
      window.turnstile = {
        render(container, settings) {
          host = container;
          options = settings;
          return String(++attempt);
        },
        execute(id) {
          const button = document.createElement('button');
          button.textContent = 'Verify ' + id;
          button.onclick = () => id === '1'
            ? options['timeout-callback']()
            : options.callback('sample-' + id);
          host.appendChild(button);
          options['before-interactive-callback']();
        },
        remove() { host.replaceChildren(); }
      };`,
  }));
  await page.goto('/ai-toolkit');
  await expect(page.locator('.ag-root-wrapper')).toBeVisible();
  const run = page.getByTestId('ai-apply-query');
  await run.click();
  await expect(page.getByTestId('ai-turnstile')).toBeVisible();
  await expect(page.getByTestId('ai-status')).toContainText('Complete the Cloudflare check');
  await page.getByRole('button', { name: 'Verify 1' }).click();
  await expect(page.getByText(/verification timed out/)).toBeVisible();
  await expect(run).toBeEnabled();
  expect(tokens).toEqual([]);
  await run.click();
  await page.getByRole('button', { name: 'Verify 2' }).click();
  await expect(run).toBeEnabled();
  expect(tokens).toEqual(['sample-2']);
});

test('reports the responding model once per validated query, including review mode', async ({ page }) => {
  // Use the same command twice. The response, never the text, determines attribution.
  await page.route('https://challenges.cloudflare.com/turnstile/**', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `let options;
      window.turnstile = {
        render(_, settings) { options = settings; return 'widget'; },
        execute() { options.callback('sample'); },
        remove() {}
      };`,
  }));
  let calls = 0;
  await page.route('**/v1/grid-command', (route) => {
    calls++;
    if (calls > 2) return route.fulfill({ status: 502, json: {} });
    const { protocol, requestId, revision, gridSchema } = route.request().postDataJSON();
    const ignored = Object.keys(gridSchema.properties).filter((key) => key !== 'sort');
    const provider = calls === 1
      ? { service: 'openrouter-decisions', model: 'typesafe/jev-1.16', latencyMs: 158.4 }
      : { service: 'openai-chat-completions', model: 'nvidia/nemotron-3.5-super-vl:free', latencyMs: 3750 };
    return route.fulfill({ json: {
      protocol, requestId, revision, status: 'ok',
      provider: { ...provider, providerRequestId: null },
      output: {
        propertiesToIgnore: ignored,
        explanation: 'Sort by sales',
        gridState: {
          ...Object.fromEntries(ignored.map((key) => [key, null])),
          sort: { sortModel: [{ colId: 'amountUsd', sort: 'desc', type: 'default' }] },
        },
      },
    } });
  });
  await page.goto('/ai-toolkit');
  await expect(page.locator('.ag-root-wrapper')).toBeVisible();
  const run = page.getByRole('button', { name: 'Sort by sales amount, highest first' });
  const routing = page.getByTestId('ai-routing');
  await run.click();
  await expect(routing).toContainText('Jev 1.16');
  await expect(routing).toContainText('No chat call');
  await expect(routing).toContainText('158 ms');
  await expect(routing).toContainText('1 of 1');
  await page.getByTestId('ai-reset').click();
  await page.getByTestId('ai-show-review').click();
  await run.click();
  await expect(routing).toContainText('Nemotron 3.5 Super VL Free');
  await expect(routing).toContainText('Chat fallback');
  await expect(routing).toContainText('3.75 s');
  await page.getByTestId('ai-apply').click();
  await expect(routing).toContainText('1 of 2');
  expect(calls).toBe(2);
  await run.click();
  await expect(page.getByTestId('ai-error')).toBeVisible();
  await expect(routing).not.toContainText('Chat fallback');
  await expect(routing).toContainText('1 of 2');
  expect(calls).toBe(3);
});
