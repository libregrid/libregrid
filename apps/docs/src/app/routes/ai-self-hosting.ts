import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LIBREGRID_VERSION } from '../../version';
import { DocsCodeExampleComponent, type DocsCodeExample } from '../docs/docs-code-example';

const privateServer = `export OPENAI_BASE_URL=https://models.internal.example/v1
export OPENAI_MODEL=grid-instruct
export OPENAI_API_KEY="\${PRIVATE_MODEL_TOKEN:?Set the internal model token}"`;

function gateway(provider: 'openai-chat' | 'openai-responses', settings: string): string {
  const commands = [
    'set -eu',
    'export AI_PROVIDER=' + provider,
    ...settings.split('\n'),
    ...(provider === 'openai-chat' ? ['export OPENROUTER_REQUIRE_PARAMETERS=false'] : []),
    'export HOST=127.0.0.1',
    'export PORT=8787',
    './node_modules/.bin/libregrid-ai-gateway',
  ];
  return '(\n  ' + commands.join('\n  ') + '\n)';
}

const servers: DocsCodeExample[] = [
  {
    id: 'private', label: 'Private server', language: 'Shell',
    description: 'For vLLM or another Chat Completions server, replace the base URL and model ID. Inject PRIVATE_MODEL_TOKEN through your server’s secret manager.',
    code: gateway('openai-chat', privateServer),
  },
  {
    id: 'ollama', label: 'Local Ollama', language: 'Shell',
    description: 'Start Ollama on this machine with cloud features disabled. Replace llama3.2 with a locally installed model from ollama list. The placeholder key is only for loopback Ollama.',
    code: gateway('openai-chat', `export OPENAI_BASE_URL=http://127.0.0.1:11434/v1
export OPENAI_MODEL=llama3.2
export OPENAI_API_KEY=ollama`),
  },
  {
    id: 'responses', label: 'Responses API', language: 'Shell',
    description: 'Use this for an internal server that accepts strict JSON Schema in text.format at /v1/responses. Replace the URL and model ID and supply the private token.',
    code: gateway('openai-responses', privateServer),
  },
];

const client: DocsCodeExample[] = [
  {
    id: 'browser', label: 'Browser', language: 'TypeScript', filename: 'grid-assistant.ts',
    description: 'With AiToolkitModule registered, pass the GridApi from gridReady. Display the proposal changes and call apply() only after approval.',
    code: `import { createGridAssistant } from '@libregrid/ai-client';
import type { GridApi } from 'ag-grid-community';

export async function previewCommand(api: GridApi, command: string) {
  const assistant = createGridAssistant({
    api,
    endpoint: '/v1/grid-command',
    credentials: 'same-origin',
  });
  return assistant.run(command);
}`,
  },
];

@Component({
  selector: 'lgr-ai-self-hosting',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatIconModule, DocsCodeExampleComponent],
  styles: `
    :host { display: block; min-width: 0; }
    .lgr-page { max-width: 1060px; overflow-wrap: anywhere; }
    h1 { margin: .6rem 0; }
    h2 { margin: 1.8rem 0 .6rem; }
    p, li { max-width: 80ch; line-height: 1.6; }
    li + li { margin-top: .55rem; }
    a { color: var(--mat-sys-primary); text-underline-offset: .18em; }
    .back { display: inline-flex; align-items: center; gap: .35rem; font-weight: 500; }
    .flow {
      display: flex;
      align-items: center;
      gap: .8rem;
      margin-block: 1.5rem;
      padding: 1.25rem;
      background: var(--mat-sys-surface-container-low);
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--lgr-radius-lg);
    }
    .flow div { flex: 1; display: grid; gap: .35rem; min-width: 0; }
    .flow span { font-size: .9rem; color: var(--mat-sys-on-surface-variant); }
    .flow mat-icon { color: var(--mat-sys-primary); flex: none; }
    .note { border-inline-start: 3px solid var(--mat-sys-primary); padding-inline-start: 1rem; }
    pre { overflow: auto; padding: 1rem; background: var(--mat-sys-surface-container); border-radius: var(--lgr-radius-md); }
    pre code { background: transparent; padding: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    details { padding-block: .9rem; border-block-start: 1px solid var(--mat-sys-outline-variant); }
    summary { cursor: pointer; font-weight: 600; color: var(--mat-sys-primary); }
    @media (max-width: 760px) {
      .flow { flex-direction: column; align-items: flex-start; gap: .5rem; }
      .flow mat-icon { transform: rotate(90deg); }
    }
  `,
  template: `
    <article class="lgr-page">
      <a class="back" routerLink="/ai-toolkit"><mat-icon aria-hidden="true">arrow_back</mat-icon>AI Toolkit</a>
      <h1>Self-host an AI model</h1>
      <p>You can use the AI Toolkit without a public AI service. Run the gateway and model
        inside your network so the browser sends grid commands only to your application.</p>

      <div class="flow" role="group" aria-label="Private request path">
        <div><strong>Your application</strong><span>Checks the user’s session and permissions</span></div>
        <mat-icon aria-hidden="true">arrow_forward</mat-icon>
        <div><strong>LibreGrid gateway</strong><span>Builds the request and validates the result</span></div>
        <mat-icon aria-hidden="true">arrow_forward</mat-icon>
        <div><strong>Your model server</strong><span>Returns structured grid changes</span></div>
      </div>

      <h2>1. Connect the gateway to your model</h2>
      <p>On a server with Node.js 20.19 or later, install the gateway in your backend project.
        Use your internal package mirror if the server has no internet access.</p>
      <pre><code>npm install --save-exact &#64;libregrid/ai-gateway&#64;{{ version }}</code></pre>
      <p>Choose the API your model server supports. For Chat Completions, check that it
        accepts <code>response_format.type = "json_schema"</code> with strict output.
        <a href="https://docs.vllm.ai/en/stable/features/structured_outputs/">vLLM</a>
        supports structured output. For a local trial, use an installed model with
        <a href="https://docs.ollama.com/api/openai-compatibility">Ollama’s compatible API</a>.
        Start Ollama in <a href="https://docs.ollama.com/faq">local-only mode</a> with
        <code>OLLAMA_NO_CLOUD=1 ollama serve</code> in a separate terminal.</p>
      <lgr-docs-code-example heading="Start the gateway" [examples]="servers" />
      <p>The <code>OPENAI_</code> variables describe the API format. Set the base URL
        explicitly, including <code>/v1</code>. The gateway appends <code>/chat/completions</code>
        or <code>/responses</code>. Omitting the base URL can send requests to OpenAI.
        Setting <code>OPENROUTER_REQUIRE_PARAMETERS=false</code> removes an OpenRouter-specific
        routing field while keeping schema validation enabled.</p>
      <p class="note"><strong>Keep public services out of the request path.</strong> Start with a clean environment.
        The public demo’s <code>openrouter-jev</code> provider and its chat fallback call
        OpenRouter directly. A private base URL does not redirect them. Leave Turnstile
        disabled if your policy excludes external verification services.</p>

      <h2>2. Test with a synthetic command</h2>
      <p>Run these commands from the backend project in a second terminal on the gateway host.</p>
      <pre><code>curl -fsS http://127.0.0.1:8787/health
./node_modules/.bin/libregrid-ai-conformance http://127.0.0.1:8787/v1/grid-command</code></pre>
      <p>The health check only tests the gateway. The second command asks the model to
        hide an internal notes column in a synthetic grid. Look for <code>"status": "ok"</code>
        and confirm the request reached your internal model server. Then test a real grid
        schema with synthetic values and check that the proposed changes match your intent.</p>

      <h2>3. Connect your application</h2>
      <p>The standalone gateway accepts requests without user authentication by default.
        Expose <code>POST /v1/grid-command</code> through your application’s authenticated
        HTTPS route. Check authorization and rate limits there, then proxy to
        <code>http://127.0.0.1:8787/v1/grid-command</code> on the same host.
        Keep the gateway and model ports private. For separate containers, use private
        service addresses and protect traffic between them.</p>
      <p>Install <code>&#64;libregrid/ai-toolkit</code> and <code>&#64;libregrid/ai-client</code>
        at the same version as your other LibreGrid packages. See the
        <a routerLink="/ai-toolkit">AI Toolkit setup</a> for module registration.
        Only your gateway needs the model credential.</p>
      <lgr-docs-code-example heading="Preview a grid change" [examples]="client" />

      <h2>4. Check what stays inside your network</h2>
      <ul>
        <li><strong>Inspect the payload.</strong> Use the browser’s network panel with synthetic
          data. The command, grid schema, current state and context can contain filter values,
          identifiers and record counts. The client does not send the full row array by default.
          Enable <code>includeSetValues</code> only for approved columns.</li>
        <li><strong>Check outbound connections.</strong> Restrict the gateway to approved model
          endpoints. Check the model server for remote fallbacks and telemetry. Block public
          internet access and repeat the test. Stop the model and verify the request fails locally.</li>
        <li><strong>Review retention.</strong> Inspect proxy, gateway and model logs, traces and
          backups for prompts, credentials and results. Agree on access and deletion rules
          with your security team. Self-hosting alone does not establish compliance.</li>
      </ul>

      <details>
        <summary>How do I use more than one private model?</summary>
        <p>Run one gateway per model. For example, use port 8787 for the gateway serving
          a small model and port 8788 for a larger one. Change <code>OPENAI_MODEL</code> and <code>PORT</code>
          in the second configuration. If the model runs on a different server, update
          <code>OPENAI_BASE_URL</code> and the credential too. Your application can route each authenticated
          team to its approved gateway. Keep the same browser endpoint. The CLI uses one
          private model per process and does not automatically retry on another private model.</p>
        <p>For a custom model API, implement <code>GridModelProvider.complete()</code> in
          your backend and pass it to <code>createGridCommandHandler()</code>. Apply the
          same data policy to every model eligible to receive a request.</p>
      </details>
      <details>
        <summary>What if the model returns an error?</summary>
        <p>For a 404, check that the URL contains the API prefix only once.
          For <code>INVALID_PROVIDER_OUTPUT</code>, check strict JSON Schema support,
          output length and the model’s context window. A small conformance request
          can succeed while a wider grid exceeds the model’s limits.</p>
      </details>
    </article>
  `,
})
export class AiSelfHosting {
  protected readonly version = LIBREGRID_VERSION;
  protected readonly servers = servers;
  protected readonly client = client;
}
