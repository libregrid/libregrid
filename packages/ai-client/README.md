# @libregrid/ai-client

Connect a grid to a server that turns natural-language commands into proposed
grid state changes. The browser client captures the schema and state, validates
responses, detects stale proposals, and lets your application control when to apply them.

[Documentation and examples](https://libregrid.dev/ai-toolkit)

## Install

```bash
npm install "ag-grid-community@^36.3.0" @libregrid/ai-client @libregrid/ai-toolkit
```

Requires `ag-grid-community >=36.1.0 <37`. Register `AiToolkitModule` so
the client can inspect the grid's live schema. The client itself is a function
API and has no module to register.

## Usage

This browser example expects a protocol-compatible endpoint at
`/v1/grid-command`. Add the controls to your page:

```html
<button id="suggest">Suggest sort order</button>
<button id="apply" disabled>Apply proposal</button>
<pre id="proposal" aria-live="polite"></pre>
<div id="grid" style="height: 400px"></div>
```

```ts
import { AllCommunityModule, ModuleRegistry, createGrid } from 'ag-grid-community';
import { AiToolkitModule } from '@libregrid/ai-toolkit';
import { createGridAssistant, type GridCommandProposal } from '@libregrid/ai-client';

ModuleRegistry.registerModules([AllCommunityModule, AiToolkitModule]);

const api = createGrid(document.querySelector<HTMLElement>('#grid')!, {
  columnDefs: [{ field: 'product' }, { field: 'sales' }],
  rowData: [
    { product: 'Notebook', sales: 120 },
    { product: 'Pen', sales: 80 },
  ],
});
const assistant = createGridAssistant({ api, endpoint: '/v1/grid-command' });
const suggest = document.querySelector<HTMLButtonElement>('#suggest')!;
const apply = document.querySelector<HTMLButtonElement>('#apply')!;
const output = document.querySelector<HTMLElement>('#proposal')!;
let proposal: GridCommandProposal | undefined;

suggest.addEventListener('click', async () => {
  suggest.disabled = true;
  apply.disabled = true;
  proposal = undefined;
  try {
    proposal = await assistant.run('Sort sales from highest to lowest');
    output.textContent = JSON.stringify(proposal.changes, null, 2);
    apply.disabled = false;
  } catch (error) {
    output.textContent = error instanceof Error ? error.message : 'Request failed';
  } finally {
    suggest.disabled = false;
  }
});

apply.addEventListener('click', () => {
  try {
    proposal?.apply();
    output.textContent = 'Proposal applied';
  } catch (error) {
    output.textContent = error instanceof Error ? error.message : 'Apply failed';
  } finally {
    proposal = undefined;
    apply.disabled = true;
  }
});
```

`run()` returns a proposal without changing the grid. `apply()` rejects stale
proposals if the schema, grid state, or application context has changed.
Pass an AbortSignal to `run()` to cancel a pending command or invalidate its
proposal before applying it. Editing the review objects does not change the
validated state that will be applied. For applications that deliberately
apply immediately after validation, `execute(command)` combines both steps.

## Matching natural language

Matching is opt-in. Configure it on the client so every provider receives
the same command. Enable set values only for columns whose keys can be shared
with the gateway.

```ts
const assistant = createGridAssistant({
  api,
  endpoint: '/v1/grid-command',
  schema: { columns: { region: { includeSetValues: true } } },
  matching: {
    caseSensitive: false,
    fuzzy: true,
    allowPartialMatches: true,
    clarifyAmbiguousMatches: true,
  },
  columns: {
    amountUsd: { aliases: ['sales', 'revenue', 'order total'] },
    region: {
      aliases: ['territory', 'market'],
      valueAliases: {
        'Asia Pacific': ['APAC', 'Asian'],
        'North America': ['NA', 'N America'],
        Europe: ['European'],
      },
    },
    order: { exact: true },
    salesRep: { exact: true },
  },
});
```

Passing `matching` or `columns` enables matching. The options above are the
defaults when enabled. Matching prefers a full key, then a configured alias,
a whole word of at least four characters and finally a single spelling edit
(including a transposition). Examples include `Region is Asia`,
`Market is APAC` and `Region is "Aisa Pacific"`. All three resolve to
`region is "Asia Pacific"` when that is the unique matching key.

The client uses the current schema. It never reads rows to expand its vocabulary.
For a standard set filter the schema must enumerate the key. Advanced Filter
exposes text predicates, so provide the complete vocabulary for those fields
through `valueAliases`, using empty alias lists for keys without synonyms.
Free text stays literal. Common identifier fields use exact values by default.
Set `exact: true` for other sensitive fields such as names. This controls
interpretation. Configure the grid's own case sensitivity separately.

An ambiguous match or unknown explicit category stops before transport.
Catch `GridAssistantError` with code `CLARIFICATION_REQUIRED` and read
`error.details as GridClarification`. Each choice contains a display `label`
and a complete `command` to run if the user selects it. Turning off
`clarifyAmbiguousMatches` rejects unresolved inputs with `INVALID_COMMAND`.
Use `interpretGridCommand(command, gridSchema, vocabulary)` for a local preview.

The client checks resolved filters against the returned proposal, including
simple numeric comparisons such as `sales over 5k`. This is a limited check.
Review the complete proposed changes, especially compound conditions.
To edit a proposal, use `proposal.revise(feature, newFeatureState)`. It
validates the replacement against the original schema and returns a new
proposal with the original cancellation and staleness checks. For example,
`proposal.revise('sort', null)` drops a proposed sort and leaves the current
sort intact. Only features present in the proposal can be revised.

## Server integration

The default HTTP transport uses same-origin credentials. Keep provider keys
on the server. Use the `headers` option only for your application's endpoint
authentication, or inject a `GridCommandTransport` for tests or another transport.

Implement the endpoint from [`@libregrid/ai-protocol`](../ai-protocol/README.md)
or deploy [`@libregrid/ai-gateway`](../ai-gateway/README.md). The schema, grid
state, command, and supplied context are sent to that endpoint; review what
your application shares with the configured provider. Browser validation does
not replace server authorization.

## Angular

Register `AiToolkitModule` with `provideLibreGrid`, create the assistant from
the API received in `gridReady`, and bind proposal state to your component UI.
See the [Angular setup](../angular/README.md) and the
[AI Toolkit examples](https://libregrid.dev/ai-toolkit).

## License

MIT — see [LICENSE](./LICENSE) and [NOTICE](./NOTICE). LibreGrid is an independent
project and is not affiliated with, endorsed by, or sponsored by AG Grid Ltd.
