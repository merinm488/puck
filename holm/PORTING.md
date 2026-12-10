# Puck on Holm — backend contract

Outreach: [puckeditor/puck#1962](https://github.com/puckeditor/puck/issues/1962). This is a proposed opt-in starter, not a change to Puck core or the existing recipes. Use the non-AI Next.js recipe as the behavior reference, not as a runtime dependency. Keep the standalone build and all Holm-specific code under `holm/`.

## Existing behavior and proposed equivalent

| Workflow | Existing Next.js recipe | Holm starter |
| --- | --- | --- |
| Public page | `app/[...puckPath]/page.tsx` calls `lib/get-page.ts`, which reads `database.json` by path. Found pages render with `<Render>`; missing pages return 404. | Browser page reads the published snapshot (or the built-in demo for its three paths) from `GET /api/pages?path=…` and renders it with `<Render>`. Published edits show on the next read; no Next revalidation or app rebuild. The API returns 404 for unpublished or missing pages; the SPA can show that not-found state but its initial HTML can still return 200. |
| Open editor | `proxy.ts` rewrites GET `/<path>/edit` to `app/puck/[...puckPath]/page.tsx`, which reads the same store. The recipe leaves route authorization to the app. | Keep the `/edit` and `/<path>/edit` URL convention. The app checks the Holm session and loads draft data from a protected API. The editor starts from the draft when present, then the published snapshot, then the built-in demo if available, then empty data for a new page. |
| Publish | `app/puck/[...puckPath]/client.tsx` calls `POST /puck/api` with `{ path, data }` from `onPublish`. The handler rewrites the JSON file, calls `revalidatePath`, and returns `{ status: "ok" }`. | Keep the publish path and payload fields; require a revision token in the Holm client as an added safeguard. The server atomically saves the current editor snapshot as published and clears the superseded draft. Report failures in the editor; a failed publish must not change the public page. |
| Draft | No separate draft endpoint. | A custom header action sends the current Puck `Data` to the protected draft endpoint without changing the published snapshot. |
| Identity | No built-in session or editor permissions in this recipe. | Node-provided Holm sign-in and account links, POST sign-out, and server-side authorization for every private read and write. |

The non-AI recipe has one browser write endpoint and performs its page reads on the server. It has no Firebase, socket, or external AI calls to port. SSR, Next.js metadata generation, and incremental static regeneration are not part of the browser-rendered MVP. Existing recipes retain those behaviors.

## Proposed HTTP surface

| Method and route | Access | Contract |
| --- | --- | --- |
| `GET /api/me` | Public session check | Accept an optional validated `returnTo` path for sign-in. Return `{ member: { name, picture? } | null, canEdit, loginURL?, logoutURL?, accountURL? }` with node-provided URLs. The editor displays these account actions in its bottom-left avatar menu. A signed-out caller gets `canEdit: false`; don't expose email or provider credentials. |
| `GET /api/pages?path=…` | Public | Return `{ data }` for the published snapshot, or the built-in demo when that path has no publication. Return 404 when neither exists. Never ship a draft or editor metadata in this response. |
| `GET /api/draft?path=…` | Editor | Return `{ data, revision }` from the draft, published fallback, built-in demo, or empty data (`revision: 0` for a new page). |
| `POST /api/draft` | Editor | Accept `{ path, data, expectedRevision }`; return `{ status: "ok", revision }`. Do not modify published data. |
| `POST /puck/api` | Editor | Accept `{ path, data, expectedRevision }`; return `{ status: "ok", revision }`. This preserves the original method, route, and `path`/`data` fields, not the original unguarded write behavior. |

Use `401` for no session, `403` for a signed-in user without edit access, `409` for a stale revision, and `400` for invalid input. Allow Holm app admins and, when configured at staging time, an explicit allowlist of Holm member IDs. Use same-origin requests and prevent caching of editor/session responses. Normalize and validate page paths on the server; put lookup paths in a query parameter and reject reserved and ambiguous routes. Validate the Puck JSON against the starter's supported component set and enforce a size limit before storage. Treat stored props as untrusted at render time: use the prebuilt component registry and don't execute user-supplied code.

## Storage and first implementation step

Use shared Holm document storage for project pages, not per-user storage: authorized editors need the same drafts, and public rendering must not depend on an editor session. Keep a normalized path, draft snapshot, published snapshot, and revision in one document. Do the read/check/write in a synchronous `ds.transaction` so a stale save cannot overwrite a newer one. Render public pages by reading only the published field. Use `web.spa: true` for browser deep links and delegate non-API routes to `env.holm.web.fetch(request)`.

The standalone browser client in `src/` wires session, public load, draft load/save, and publish to `<Puck>` and `<Render>`. The Holm handler in `api/main.js` implements the contract and was deployed to the `zyt-space` node. Production-like testing of an actual authenticated draft and publish is still required.

Acceptance checks: an authorized editor can save and reopen a draft; anonymous and unauthorized users cannot read or write it; a visitor sees the previous version until publish; a stale write returns 409; publish takes effect without rebuilding; a same-app redeploy keeps page data. Verify sign-in, sign-out, and the original recipe remaining unchanged. Live anonymous checks passed; authenticated writes and persistence after redeploy remain to verify.
