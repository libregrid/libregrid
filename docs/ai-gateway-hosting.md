# AI gateway hosting

The docs site serves the AI gateway from Cloud Run on its own origin. Firebase
Hosting sends `/v1/grid-command` to the Cloud Run service. The browser sees one
origin, so the gateway needs no CORS header. The demo keeps the same
security model that the published packages describe.

## Rewrite order

Firebase reads the `rewrites` array in order and uses the first match. The
`**` rule matches every path. Put the `/v1/grid-command` rule before it. A rule
placed after `**` never runs.

## Build the container

`gcloud run deploy --source packages/ai-gateway` does not work. The Dockerfile
copies `package.json`, `nx.json`, `tsconfig.base.json`, `tools`, and `packages`
from the build context root. The context must be the repository root, not the
package directory.

Build from the repository root with `cloudbuild.yaml`:

```sh
gcloud builds submit --billing-project=libregrid \
  --project=libregrid \
  --config=cloudbuild.yaml \
  --substitutions=_IMAGE=us-central1-docker.pkg.dev/libregrid/libregrid/ai-gateway:v1 \
  .
```

Create the Artifact Registry repository once, before the first build:

```sh
gcloud artifacts repositories create libregrid \
  --project=libregrid \
  --repository-format=docker \
  --location=us-central1
```

A `.gcloudignore` file in the repository root excludes `node_modules`, `.git`,
build output, and `.secrets` from the upload. `gcloud builds submit` does not
read `.gitignore`. Without `.gcloudignore`, the upload ships gigabytes of local
build artifacts. Worse, it could ship a secret file that Git ignores but
`gcloud` does not.

## Deploy

Choose a numeric Secret Manager version for the provider key. Verify the
monthly cap first as described under [Cost control](#cost-control). Use the
existing Turnstile allowlist for the current deployment. The example below
lists only the production domains.

```sh
: "${OPENROUTER_KEY_VERSION:?Set the verified numeric secret version}"
gcloud run deploy libregrid-ai-gateway \
  --project=libregrid \
  --image=us-central1-docker.pkg.dev/libregrid/libregrid/ai-gateway:v1 \
  --region=us-central1 \
  --service-account=libregrid-ai-gateway@libregrid.iam.gserviceaccount.com \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=3 \
  --concurrency=20 \
  --timeout=60s \
  --set-env-vars='^@^AI_PROVIDER=openrouter-jev@JEV_MODEL=typesafe/jev-1.16@JEV_MIN_CONFIDENCE=0.8@JEV_FALLBACK_MODEL=nvidia/nemotron-3.5-super-vl:free@HOST=0.0.0.0@GATEWAY_TIMEOUT_MS=50000@TURNSTILE_HOSTNAMES=libregrid.dev,libregrid.web.app,libregrid.firebaseapp.com' \
  --set-secrets="OPENROUTER_API_KEY=libregrid-openrouter-key:${OPENROUTER_KEY_VERSION},TURNSTILE_SECRET_KEY=libregrid-turnstile-secret:latest"
```

`--service-account` is required. Without it Cloud Run uses the default compute
service account. That account holds `roles/editor` on the whole project. A
public endpoint must not run with project-wide Editor.

`--allow-unauthenticated` is required. Firebase Hosting calls the service
without a Google identity. Turnstile screens each model request by checking its
one-use token, exact `grid_command` action, and deployment hostname; it is bot
mitigation, not user authentication.

`--min-instances 0` lets the service scale to zero. An idle demo costs
nothing.

## Secrets

Never write a key into `firebase.json`, the Dockerfile, or any committed file.

```sh
gcloud secrets create libregrid-openrouter-key --project=libregrid --replication-policy=automatic
printf '%s' 'sk-or-v1-your-key' | gcloud secrets versions add libregrid-openrouter-key --project=libregrid --data-file=-
gcloud secrets create libregrid-turnstile-secret --project=libregrid --replication-policy=automatic
printf '%s' 'YOUR-TURNSTILE-SECRET' | gcloud secrets versions add libregrid-turnstile-secret --project=libregrid --data-file=-
```

The `printf` form avoids a trailing newline in the secret value and keeps the
key out of shell history when the shell ignores leading-space commands.

### Runtime service account

Create a dedicated runtime identity once. Do not use the default compute
service account. That account holds `roles/editor` on the whole project.

```sh
gcloud iam service-accounts create libregrid-ai-gateway \
  --project=libregrid \
  --display-name="LibreGrid AI Gateway (Cloud Run runtime)"
```

Give it no project-level role. Grant it read access to each secret only:

```sh
gcloud secrets add-iam-policy-binding libregrid-openrouter-key \
  --project=libregrid \
  --member="serviceAccount:libregrid-ai-gateway@libregrid.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
gcloud secrets add-iam-policy-binding libregrid-turnstile-secret \
  --project=libregrid \
  --member="serviceAccount:libregrid-ai-gateway@libregrid.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

### Changing the hosted model

The public docs use `openrouter-jev` with [Jev 1.16](https://openrouter.ai/typesafe/jev-1.16).
The gateway accepts a decision when it covers the entire command and every
answer meets the 0.8 confidence threshold. It allows eight seconds for Jev
within a shared 50-second deadline, leaving ten seconds under Cloud Run’s
timeout. Unsupported commands, low confidence or transient failures can
trigger a single call to
[Nemotron 3.5 Super VL Free](https://openrouter.ai/nvidia/nemotron-3.5-super-vl:free).
Keep the `:free` suffix. Invalid answers and credential failures fail closed.

To smoke-test both paths, reset the grid between requests. Try “Sort by sales
amount, highest first” and then “Show sales above 5 thousand dollars”.
The latter uses unsupported number syntax, so the gateway asks chat directly.
The browser shows the validated response’s model and gateway time. The
counter includes validated proposals, even if discarded, and clears on
navigation away from the page. Historical demos stay local.

Change only the intended Cloud Run model variable and image. Preserve the
secret bindings, hostname allowlist, runtime identity and scaling limits.
Stage a tagged revision with no production traffic, check `/health` for 200
and confirm a tokenless POST to `/v1/grid-command` returns 401 before
moving traffic. Repeat the tokenless check through Firebase Hosting after
promotion. Verify a built-in suggestion in a regular browser on an allowed
hostname.

[Turnstile server validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
checks the token, action and hostname before the gateway contacts OpenRouter.
The [interaction-only widget](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/widget-configurations/)
appears above the query controls if the visitor needs to complete a challenge.
A failed script load or an unanswered challenge ends the command before any
gateway call. The next attempt creates a fresh widget.

Changing a server-side model ID keeps those checks intact. When adding a new
preview hostname, review both the Cloudflare widget and `TURNSTILE_HOSTNAMES`.
A 403 during a Cloud Build source upload is a separate Google Cloud permissions
or quota-project issue. Check the project and billing project on that command.

## Roll back

List the revisions, then send all traffic to the last good one:

```sh
gcloud run revisions list --service libregrid-ai-gateway --region us-central1 --project=libregrid
gcloud run services update-traffic libregrid-ai-gateway \
  --region us-central1 --project=libregrid --to-revisions <revision-name>=100
```

## Cost control

The demo uses a **$5 monthly OpenRouter key limit**. Confirm
`limit`, `limit_reset` and `limit_remaining` using the
[current key endpoint](https://openrouter.ai/docs/api/api-reference/api-keys/get-current-key)
before switching key versions. Keep the key and authorization header out of
logs. Pin the verified version in Cloud Run and repeat this check on rotation.
Both providers use the same credential, so a blocked key may stop the demo
even when a free model is configured. Turnstile reduces automated abuse.

For the December 2026 example in the docs, each of the six sample commands
ran independently on the initial sales grid. The first five `decision` log
events reported `compiled` and a combined `costUsd` of 0.000210189. The sixth
reported `fallback` with zero decision questions. This sample illustrates
routing and is too small to predict customer spend or coverage. A fallback
after an actual Jev call may still incur charges.

Cloud Run scales to zero when idle. The maximum of three instances and
concurrency of 20 bound simultaneous work. They do not cap cumulative
spending. Keep Google Cloud budget alerts in place.

## Health

The health endpoint is for operators. It is not published on the docs origin.
Reach it on the Cloud Run service URL:

```sh
curl -s "$(gcloud run services describe libregrid-ai-gateway \
  --region us-central1 --project=libregrid --format='value(status.url)')/health"
```
