# Puck on Holm

An optional standalone starter using the published Puck editor and renderer. It does not change the upstream recipes or use Puck Cloud. The first scope is Holm sign-in, private drafts, and public publishing; no Puck AI or SSR.

## Build and deploy

The starter ships a Vite frontend and a Holm v1 API. See [PORTING.md](PORTING.md) for the endpoint and storage contract.

From this directory, with Node.js 22.13+:

```sh
npm ci
npm test
npm run build
```

Vite builds the static site into `web/`. Stage only the runtime files before deploying so the source, test files and `node_modules` never enter the deployment bundle:

```sh
# Optional: set HOLM_EDITOR_IDS to comma-separated Holm member IDs before staging.
node scripts/stage.mjs
holm app identity generate .deploy
holm app validate .deploy --spec-v1
holm @<peer> app deploy .deploy --spec-v1 --host <hostname>
```

Keep the same explicit editor allowlist when restaging a redeploy. By default only Holm app admins can edit; a Space deployment credential alone does not grant browser edit access. The node needs a sign-in provider enabled. The app compares editor IDs to the signed-in Holm identity; editor IDs are never served from `web/`.

## Try it

1. Open `/edit` (or `/some-page/edit`), select the bottom-left avatar, and sign in as an authorized editor. The avatar switches to your Holm profile picture and opens Account and Sign out.
2. Edit a block, then select **Save draft** in the bottom-left avatar menu. Open the public URL in a second browser window: it still shows the old publication (including the initial demo, if present) or a not-found message.
3. Return to the editor, select **Publish**, and reload the public URL.

The homepage, Pricing, and About start with the upstream Puck demo's example data and light/dark theme. An editor can draft changes to the example without changing its public version; publishing takes precedence over the built-in example. Redeploying does not replace saved drafts or publications. The starter reuses the official demo’s block palette, Audit panel, header controls, and favicon. Puck AI is not included. Signed-out visitors can try the editor using public data; only authorized users can save drafts or publish. The Latin subset of Inter 4.1 is served locally under the [SIL Open Font License](src/fonts/OFL.txt).

The starter is client-rendered. It does not preserve Next.js SSR or ISR behavior.

## Redeploy to an existing app

```sh
HOLM_EDITOR_IDS=<existing-allowlist> bash scripts/redeploy.sh <peer> <hostname> <expected-app-id>
```

The command checks the destination app ID, runs tests and the build, validates the deployment bundle, then redeploys it. Use an empty but explicitly set `HOLM_EDITOR_IDS` for app-admin-only access.
