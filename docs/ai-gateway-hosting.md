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

```sh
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
  --set-env-vars='^@^AI_PROVIDER=openai-chat@OPENAI_BASE_URL=https://openrouter.ai/api/v1@OPENAI_MODEL=nvidia/nemotron-3.5-super-vl:free@OPENROUTER_REQUIRE_PARAMETERS=true@HOST=0.0.0.0@GATEWAY_TIMEOUT_MS=50000@OPENROUTER_REFERER=https://libregrid.dev@OPENROUTER_TITLE=LibreGrid Docs@TURNSTILE_HOSTNAMES=libregrid.dev,libregrid.web.app,libregrid.firebaseapp.com,libregrid--preview-g04ztv7z.web.app' \
  --set-secrets=OPENAI_API_KEY=libregrid-openrouter-key:latest,TURNSTILE_SECRET_KEY=libregrid-turnstile-secret:latest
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

The public docs use `openai-chat` with OpenRouter’s
[Nemotron 3.5 Super VL Free](https://openrouter.ai/nvidia/nemotron-3.5-super-vl:free).
The server disables reasoning for this model and adds numeric filter guidance.
The 50-second provider timeout leaves ten seconds under Cloud Run’s timeout.
The public demo has no Jev or paid fallback. Check the exact model ID and
pricing against the [model catalog](https://openrouter.ai/api/v1/models)
before switching. Removing `:free` selects a different billing option.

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

Turnstile reduces automated abuse. An accepted request can still use provider
capacity. Use a dedicated OpenRouter key with a spending limit and review
usage. If enabling Jev with a chat fallback on another deployment, budget
for up to two provider calls per command. Apply a request rate limit before
the gateway when enabling paid traffic.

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
