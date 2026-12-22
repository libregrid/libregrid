# Firebase Hosting launch guide

Firebase Hosting serves the current Angular app at `/` and independent release
builds at `/versions/<version>/`. The version menu keeps the current page,
query and fragment when the target release has that page. Otherwise it opens
that release’s overview. Each archive has a banner, pinned install commands
and a noindex directive. Archived AI demos use local sample responses.

## Build and deploy all editions

Run these commands from the repository root. Fetch the release tags once
or whenever a new archive is added.

```sh
git fetch origin --tags
npm ci
npm run hosting:build
firebase emulators:start --only hosting
```

In another terminal, verify the version picker against the emulator.

```sh
DOCS_ARCHIVES=1 BASE_URL=http://127.0.0.1:5000 npx playwright test --config apps/docs-e2e/playwright.config.ts versions.spec.ts
```

Preview and then deploy the same assembled directory after reviewing it.

```sh
firebase hosting:channel:deploy preview
firebase deploy --only hosting
```

The `hosting:serve`, `hosting:preview` and `hosting:deploy` npm scripts each
build all editions before their respective Firebase command. The Angular
development server and `npm -w apps/docs run build` only build the current
edition and show the version as a badge.

## Release archives

[Firebase rewrites](../firebase.json) list the archived versions, newest first,
between the API and the catch-all rule. The stable release sync records the
previous version before updating the docs stamp. Candidate builds skip this
step. Check the release diff for a new rewrite and make sure the corresponding
stable tag is available before deploying.

[The builder](../tools/docs-versions/build.mjs) exports each tag to a temporary
directory, uses its own lockfile, and builds with that release’s base URL.
Only the temporary copy receives the shared picker, pinned commands and local
AI transport. Each index gets the same list of versions and routes.
The completed site is in `.firebase/docs/browser`. A missing tag or failed
archive build stops deployment. To backfill another release, add its rewrite
and check whether the [archive adapter](../tools/docs-versions/archive.mjs)
needs to handle an older template.

## Local AI gateway for the docs demo

The `/ai-toolkit` demo can call a real model. Run the gateway on your own
machine. Let the dev server proxy to it. The browser stays on one origin,
so the demo needs no CORS.

Put your provider key in a git-ignored `.secrets` file in the repository root.
See [`packages/ai-gateway/.env.example`](../packages/ai-gateway/.env.example)
for the OpenRouter recipe.

```sh
NX_DAEMON=false NX_ISOLATE_PLUGINS=false npx nx build ai-gateway
node --env-file=.secrets packages/ai-gateway/dist/server.js
npx nx serve docs
```

Open `/ai-toolkit`. The dev server sends `/v1/grid-command` to the gateway
on port 8787. Use `/ai-toolkit?mock=1` for local sample responses.

The Vite dev server behind `npx nx serve docs` bundles the `cors` package as
global middleware, and it reflects an `Access-Control-Allow-Origin` header on
every proxied request. That header comes from the local dev server, not from
the gateway. The LibreGrid gateway itself ships zero CORS code and never adds
a CORS header. A direct cross-origin call to the deployed gateway fails by
design; only the same-origin Firebase Hosting rewrite (or your own reverse
proxy) is a supported path.

To deploy this gateway for the live site, read
[AI gateway hosting](ai-gateway-hosting.md).

## Custom domain

In Firebase Console, open **Hosting → Add custom domain** and enter `libregrid.dev`, then add the DNS records Firebase provides. Complete certificate provisioning before redirecting any existing domain traffic. Add `www.libregrid.dev` only if it should redirect to the canonical root domain.

## Privacy and analytics launch checklist

- Review `/privacy` and `/cookies` for the live service and publish the actual effective date.
- In Google Analytics, disable advertising features, Google Signals, User-ID, and BigQuery export; set and record the selected retention period.
- Review Google/Firebase data-processing terms and transfer safeguards for the applicable jurisdiction.
- Confirm that Analytics network traffic and `_ga`-family cookies are absent before consent, appear only after acceptance, and stop after withdrawal.
- Confirm the footer’s **Privacy choices** control opens the consent dialog and that accept and reject are equally available.
- Set Firebase/Google Cloud budget alerts and review Hosting usage before launch.

## Klaro vendor source

The docs app vendors the supplied Klaro 0.7.22 browser builds (BSD-3-Clause) under `apps/docs/src/assets/vendor/klaro`. Its `klaro-no-css.js` build is emitted as `/assets/vendor/klaro/klaro-no-css.js`; `klaro.min.css` is bundled as a first-party application stylesheet and overridden by the Azure Material theme in `apps/docs/src/styles.scss`.
