# @libregrid/ai-client

## 2.0.1

### Patch Changes

- @libregrid/ai-protocol@2.0.1

## 2.0.0

### Minor Changes

- 8ba08d8: Add an opt-in System One provider with OpenRouter Jev support, confidence checks, deterministic grid state compilation and optional fallback. Bundle the gateway entry point for direct Node ESM imports.

  Protect validated proposals during review and check cancellation and current application context before applying.

  Add opt-in schema-based vocabulary matching, local clarification and validated proposal editing. Support a configured OpenRouter chat fallback for Jev in the gateway CLI.

### Patch Changes

- @libregrid/ai-protocol@2.0.0

## 1.4.0

### Patch Changes

- @libregrid/ai-protocol@1.4.0

## 1.3.5

### Patch Changes

- Updated dependencies [bab329a]
  - @libregrid/ai-protocol@1.3.5

## 1.3.4

### Patch Changes

- @libregrid/ai-protocol@1.3.4

## 1.3.3

### Patch Changes

- @libregrid/ai-protocol@1.3.3

## 1.3.1

### Patch Changes

- @libregrid/ai-protocol@1.3.1

## 1.3.0

### Minor Changes

- 4839d34: Rebuild the AI Toolkit around a pure live-grid schema and a provider-neutral
  BYOM boundary.

  - `@libregrid/ai-toolkit` now exposes only `AiToolkitModule` and the registered
    `GridApi.getStructuredSchema()` capability. The experimental command,
    provider, model, prompt, action-plan, and `advanced` APIs are removed.
  - `@libregrid/all` no longer re-exports those removed AI Toolkit values and
    types. Consumers of that convenience barrel must migrate to the new
    `@libregrid/ai-client` and `@libregrid/ai-protocol` boundaries.
  - Generate strict schemas for aggregation, simple/set/advanced filtering,
    sorting, pivoting, column visibility, exclusive width/flex sizing, and row
    grouping from the current grid's real capabilities.
  - Add `@libregrid/ai-protocol` with versioned envelopes, runtime validation,
    conformance fixtures, JSON Schemas, and OpenAPI 3.1.
  - Add `@libregrid/ai-client` with same-origin HTTP transport, browser-side
    revalidation, stale-state rejection, dry-run diffs, protected ignore lists,
    and explicit application.
  - Add `@libregrid/ai-gateway` with a provider port, OpenAI Responses strict
    output adapter, deterministic mock, portable HTTP handler, Node CLI/server,
    conformance CLI, and container deployment files.

### Patch Changes

- Updated dependencies [4839d34]
  - @libregrid/ai-protocol@1.3.0

## Unreleased

- Initial browser assistant with live snapshots, HTTP/custom transport,
  revalidation, stale checks, dry-run diff, and explicit safe apply.
- Preserve nested Grid State keys that are intentionally not model-visible
  when replacing an advertised feature.
