# @libregrid/ai-gateway

A server-side HTTP handler and command-line service for LibreGrid AI commands.
It validates requests and provider output against the live grid schema.
Provider credentials and model selection stay on the server.

[Documentation and examples](https://libregrid.dev/ai-toolkit)

## Install

For the CLI or a Node application (Node.js `>=20.19.0`):

```bash
npm install @libregrid/ai-gateway
```

The gateway belongs on the server; do not bundle it in a TypeScript browser or
Angular application. Use [`@libregrid/ai-client`](../ai-client/README.md) there.

## Integration options

| Your server environment                                        | Integration work                                                                                                                               |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Any language, no AI route desired                              | Run the included container as a private sidecar/service and reverse-proxy `/v1/grid-command` through your existing authenticated API boundary. |
| Node or a Node framework with Web `Request`/`Response` support | Mount `createGridCommandHandler()` in one route; provider and validation behavior remain inside this package.                                  |
| Java, C#, Go, Python, Rust, PHP, Ruby, or another stack        | Generate a route stub from the shipped OpenAPI document, or call the sidecar. Run the conformance executable against the result.               |
| Custom model/provider protocol                                 | Implement the `GridModelProvider.complete()` interface; the browser protocol, limits, validation, errors, and state safety remain unchanged.   |

Choose the handler for an existing Node application, the CLI or container for
a separate service, or the OpenAPI contract when implementing your own server.

## Self-host a model

The [self-hosting guide](https://libregrid.dev/ai-self-hosting) covers a private
Chat Completions endpoint, local Ollama and the Responses API. Set the model
ID, private base URL and credentials on the gateway. Test strict JSON Schema
support with synthetic data before using a production grid. The
`openrouter-jev` adapter and its optional chat fallback contact OpenRouter
directly, even when `OPENAI_BASE_URL` points to an internal server.

## Run the included OpenAI gateway

```bash
# Set OPENAI_API_KEY and OPENAI_MODEL in your server environment first.
npx --package=@libregrid/ai-gateway libregrid-ai-gateway
```

It exposes `POST /v1/grid-command` and `GET /health` on `127.0.0.1:8787` by
default. Set `HOST` and `PORT` as needed. Put the process behind your normal API
authentication, rate limiting, and TLS, or use the `authorize` hook when
embedding the handler.

Set `OPENAI_BASE_URL` to use a private or proxied endpoint that implements the
same Responses API contract. `OPENAI_ORGANIZATION` and `OPENAI_PROJECT` add the
corresponding optional routing headers. These values and `OPENAI_MODEL` are
server configuration; none are accepted from browser requests.

The included Dockerfile and `docker-compose.example.yml` provide the same
standalone deployment. Copy `.env.example`, set the provider key in your secret
manager or local environment (never in source control), then build from the
repository root.

```ts
import { createGridCommandHandler, createOpenAiResponsesProvider } from '@libregrid/ai-gateway';

export function createApplicationGateway(
  apiKey: () => string,
  model: string,
  authorize: (request: Request) => boolean | Promise<boolean>,
) {
  return createGridCommandHandler({
    provider: createOpenAiResponsesProvider({ apiKey, model }),
    authorize,
  });
}
```

Pass your secret reader, configured model, and session authorization function
to `createApplicationGateway`; mount the returned handler at
`POST /v1/grid-command` using your server framework’s route adapter.

The OpenAI adapter uses the Responses API strict `text.format` JSON Schema
contract. There is no OpenAI SDK dependency. For other provider protocols, implement `GridModelProvider`. The grid-command
HTTP contract and browser client can stay the same.

`createMockProvider()` provides a deterministic, network-free adapter for CI,
local development, and contract tests. A production-oriented Dockerfile is
included. Teams implementing the endpoint in another language can generate
server stubs from `@libregrid/ai-protocol/openapi.json`.

## OpenAI-compatible chat completions

Set `AI_PROVIDER=openai-chat` to use a service that speaks the OpenAI Chat
Completions API. OpenRouter is one such service.

```sh
AI_PROVIDER=openai-chat
OPENAI_BASE_URL=https://openrouter.ai/api/v1
OPENAI_API_KEY=sk-or-v1-...
OPENAI_MODEL=openrouter/free
OPENROUTER_REQUIRE_PARAMETERS=true
```

The OpenRouter-specific `OPENROUTER_REQUIRE_PARAMETERS` setting requests
providers that support the supplied parameters. Check that your chosen model
and endpoint support structured output; provider validation still runs on
every response.

The gateway validates provider responses, and the browser validates them again.
Output that fails schema validation produces `INVALID_PROVIDER_OUTPUT`. A
schema-valid response can still misunderstand user intent; use proposal review
in the browser when your workflow calls for it.

Verify any implementation—Node or otherwise—with the shipped executable:

```bash
npx --package=@libregrid/ai-gateway libregrid-ai-conformance https://your-api.example/v1/grid-command
```

If the endpoint needs a bearer or application token, put the complete value in
`LIBREGRID_AI_AUTHORIZATION`; the tool sends it without printing it.

## System One decisions with Jev (experimental)

The gateway can use [OpenRouter Decisions](https://openrouter.ai/typesafe/jev-1.16)
to select grid actions from a finite list. Supply `OPENROUTER_API_KEY` through
your server's secret manager. The CLI accepts the following settings.

```sh
AI_PROVIDER=openrouter-jev
JEV_MODEL=typesafe/jev-1.16
JEV_MIN_CONFIDENCE=0.8
```

For an embedded gateway, construct the provider explicitly.

```ts
import {
  createGridCommandHandler,
  createOpenRouterJevEngine,
  createSystemOneProvider,
} from '@libregrid/ai-gateway';

const provider = createSystemOneProvider({
  engine: createOpenRouterJevEngine({ apiKey: () => process.env.OPENROUTER_API_KEY! }),
  minConfidence: 0.8,
});
const handler = createGridCommandHandler({ provider, authorize });
```

Use the application's existing `authorize` function and review proposals with
`assistant.run()` before applying them. The browser API and HTTP contract stay
the same. Other typed decision services can implement `DecisionEngine.decide`.
For each question ID, return a `choice` key from its criteria and a numeric
`confidence` between 0 and 1 in `answers`, along with a nullable `providerRequestId`.

The gateway sends Jev the command, column descriptions and allowed actions,
including any enumerated set-filter values. It keeps the current grid state
for local compilation. It asks whether the entire request is supported and
which actions to take in one call. Any answer below the threshold, a conflict
or an unsupported request produces `MODEL_REFUSAL`. The default threshold is
a starting point. Evaluate it on representative examples. A confident choice
can still be wrong.

### Supported commands

| Example | Behavior |
| --- | --- |
| `Group by warehouse and average unit price` | Combine one sort, group, pivot, aggregation, visibility change or explicit pixel width per feature. Sort, group, pivot and aggregation replace the corresponding feature's model. Visibility and sizing preserve other eligible columns. |
| `Hardware sales above $5,000` | Select one key per set column with `includeSetValues`. Use a decimal point and US thousands separators. Other active column filters stay in place. |
| `Region is Asia Pacific` | With a text or set column ID, equality accepts bare phrases and quoted strings such as `Region is "Asia Pacific"`. Quote values containing conjunctions or punctuation. A set value must match a listed key. |
| `Product contains "Blue pencil"` | Quote text, including identifiers with digits. Single words after contains, starts with and ends with can be unquoted. |
| `Arrival between 2026-03-01 and 2026-05-31` | Column filters support numeric and date ranges where the grid exposes `inRange`. The grid's range settings determine whether endpoints are included. |
| `Arrival on or after June 1, 2026` | Use ISO dates or full English month names. Configure `JEV_TIME_ZONE` (embedded option `timeZone`) for today, yesterday and tomorrow. Relative dates are refused by default. |
| `Units above 8 and below 18` | Combine conditions within the column's configured limit. Ordinary column filters combine different columns with AND. |
| `(Units below 5 or price above 6) and arrival after 2026-06-25` | Enable Advanced Filter to build nested conditions across columns. Use explicit AND, OR and parentheses. An existing advanced expression is combined with the new expression using AND. |
| `Clear all filters` | Clear the entire filter model. Clear sorting separately with `Remove sorting`. |

The implementation targets English commands. Percentage scaling, locale-dependent
dates, automatic sizing, arbitrary calculations, multi-column sorting and
general free-form logic are outside the supported set. Advanced mode uses
scalar comparisons, so write out both bounds of a range. Requests are limited
to eight literals, 512 characters per literal, 32 action questions, 254
candidates per question and 65,536 characters of serialized decision input.
A large column or set-value list can exceed these limits. The server limits
provider responses to 256 KiB.

### Operating the provider

- `JEV_MAX_CONCURRENT` (embedded option `maxConcurrent`) defaults to eight
  in-flight commands per provider instance. Excess requests receive HTTP 429.
  Set per-user quotas and a provider spend limit separately.
- The CLI emits `decision` metrics. Embedded applications can pass
  `onDecision` to receive the outcome, question count, minimum confidence
  and reported Jev cost when available. A compiled decision still goes
  through gateway validation. Use the gateway's completion and failure logs
  for final status. Avoid logging commands, schemas, answers and headers.
- The Node server aborts inference when the client disconnects. Cancellation
  and timeouts can still incur a charge. Each provider is called at most once per command.
### Jev first with optional LLM fallback

For a CLI gateway running `AI_PROVIDER=openrouter-jev`, set
`JEV_FALLBACK_MODEL=nvidia/nemotron-3.5-super-vl:free` or another OpenRouter
chat model that accepts strict structured output. The CLI reuses
`OPENROUTER_API_KEY`. Leaving the model unset keeps the gateway Jev-only.
For slow models, consider `GATEWAY_TIMEOUT_MS=68000` if the hosting platform
allows that deadline.

Embedded applications can pass any compatible provider to
`createSystemOneProvider({ engine, fallback: chatProvider })`. Successful
Jev decisions use no chat calls. An unsupported or low-confidence decision,
a primary timeout, or a retryable upstream failure can trigger one chat
attempt. Invalid decision output, authentication failures, local capacity
limits, client cancellation and the overall deadline stop processing.
The CLI allows Jev up to eight seconds or one third of the gateway deadline,
whichever is shorter. The embedded `decisionTimeoutMs` defaults to 8000.
Both providers share the original gateway deadline and cancellation signal.

The fallback receives the original request prompt, including grid state and
context. Both providers can incur charges. The gateway validates the result
and reports the responding provider in `response.provider`. Decision metrics
record `fallbackReason` when chat takes over. Client-side clarification happens
before either provider sees the request.

### Rollout and rollback

1. Set the server key and pinned model in a staging environment. Keep the
   existing authorization, rate limits and provider timeout. Run the
   conformance CLI against the authenticated route.
2. Run the benchmarks below. Add cases for your own column definitions,
   phrases, restricted operators, dates and pre-existing state. Test the
   resulting rows in a real grid. Check cancellation and refusal behavior.
3. Start with a small audience using `assistant.run()` and explicit review.
   Track incorrect proposals separately from refusals, latency and provider
   failures. Server confidence alone cannot determine correctness.
4. If a proposal changes an unintended feature, pause rollout and retain a
   synthetic reproduction. Restore the previous server-side provider and
   credential configuration and restart the gateway. The browser endpoint
   and protocol stay the same.


### Compare providers locally

From the repository root, use Node 22+ and set `OPENROUTER_API_KEY`. The
local tools can also read an OpenRouter key from the ignored `.secrets`
file under `OPENROUTER_API_KEY` or the existing `OPENAI_API_KEY` alias.
The published gateway CLI requires the dedicated OpenRouter variable.

- `npm run ai:demo` serves [the local comparison](http://127.0.0.1:8790).
  Preview tries Jev and falls back to Nemotron 3.5 Super VL when needed.
  Compare both runs each provider independently. Both panels use the same
  synthetic grid and local matching settings. Try `Region is Asia`,
  `Show me Asian sales over 5k biggest first` or `Hide both region and category`.
  Click a proposed change to edit it or remove it before applying.
  The demo disables extra reasoning on Nemotron and supplies column hints.
  If chat times out, use Retry Nemotron to keep the Jev proposal.
  Applying one proposal discards the other. Switch to Advanced Filter
  for nested expressions, or cancel an outstanding comparison. Use
  synthetic commands only.
- `npm run ai:benchmark` runs 29 labeled synthetic commands, including
  ambiguous and unsupported requests. It reports matches, refusals, wrong
  proposals, errors, median and p95 gateway time for network calls and reported USD
  cost. It stops before the next call at 30 attempts or $0.10 in reported
  usage per run. A network failure may have no usage record.
- `JEV_SUITE=matching npm run ai:benchmark` checks 15 cases covering
  spelling, aliases, case, punctuation, shorthand, ambiguous values and
  Advanced Filter. Add `AI_BENCHMARK_MODEL=nemotron` to run the same
  cases through chat. Both runs check exact changed state and report local
  clarifications separately. Neither benchmark uses fallback.
- `JEV_SUITE=inventory npm run ai:benchmark` runs 25 inventory examples on a
  second grid. `JEV_SUITE=review npm run ai:benchmark` runs 12 additional
  phrasings that were held out of the initial development cases.

The benchmark fails on any incorrect proposal or provider error, or if fewer
than 90% of supported commands produce the expected result. This is a smoke
test for regressions. The small fixtures cannot establish production accuracy.

The demo and benchmarks make live requests when you run a query or benchmark and
can consume OpenRouter credits. Ordinary unit tests use injected decisions.

## Guard the public endpoint with Turnstile

Set `TURNSTILE_SECRET_KEY` and `TURNSTILE_HOSTNAMES` to require a valid
Cloudflare Turnstile token on every request. Without that variable, the CLI does not perform a bot check. If the secret is set without an
approved hostname, the process refuses to start.

Get the secret key from the Turnstile widget settings in the Cloudflare
dashboard. Keep the secret key private. Never put it in browser code or in
source control.

The Turnstile site key is a different value. The site key is public. You may
put it in browser code. You may commit it to source control.

```bash
TURNSTILE_SECRET_KEY=0x0000000000000000000000000000000AA \
TURNSTILE_HOSTNAMES=localhost,127.0.0.1 \
npx --package=@libregrid/ai-gateway libregrid-ai-gateway
```

The browser client sends the token in the `x-turnstile-token` header. The
gateway requires Siteverify to return the exact action `grid_command` and a
hostname in `TURNSTILE_HOSTNAMES`. Mint a fresh token for every request. Each
Turnstile token works only once.

Set `GATEWAY_TIMEOUT_MS` to change the provider response deadline from its
30-second default. Keep it below your hosting platform's request timeout so the
gateway can still return a conformant `TIMEOUT` response. The startup log line
reports both the provider timeout and whether Turnstile is enabled. Check this
line before you expose the endpoint publicly.

## Production checklist

- Authenticate the caller before invoking the handler. The gateway deliberately
  does not invent an identity system for your application.
- If using Turnstile, configure its secret and allowed hostnames. Bot checks
  supplement application authentication; they do not identify an authorized user.
- Store `OPENAI_API_KEY` (or another provider credential) only in server-side
  secret storage. The protocol has no credential or model-name request field.
- Treat the live grid schema, current GridState, command, and context metadata
  as potentially sensitive outbound data. Apply your provider/data-residency
  policy and disclose it to users.
- Keep the configured model server-side. Because requests cannot select a
  model, the configured provider is also the effective model allowlist.
- Retain the default 512 KiB request limit. Change the 30-second provider
  timeout only from measured workload data, and keep it below the platform
  request timeout. Apply rate limits at the reverse proxy or application
  boundary.
- Log request IDs, status, latency, and normalized error codes—not commands,
  schemas, state payloads, authorization headers, or provider keys. The built-in
  log callback follows that metadata-only shape.
- Keep TLS termination, CORS, CSRF protection, and session-cookie policy in the
  same trusted edge that protects the rest of your API.

## License

MIT — see [LICENSE](./LICENSE) and [NOTICE](./NOTICE). LibreGrid is an independent
project and is not affiliated with, endorsed by, or sponsored by AG Grid Ltd.
