import assert from "node:assert/strict";
import { test } from "node:test";
import { api, ApiError } from "../src/api.ts";
import { editorPath, pageRoute } from "../src/routes.ts";

const json = (body, status = 200) => Response.json(body, { status });
const data = { root: {}, content: [] };

test("maps home and nested editor routes without accepting unsafe link targets", () => {
  assert.deepEqual(pageRoute("/"), { edit: false, path: "/" });
  assert.deepEqual(pageRoute("/edit"), { edit: true, path: "/" });
  assert.deepEqual(pageRoute("/docs/intro/edit/"), { edit: true, path: "/docs/intro" });
  assert.equal(editorPath("/"), "/edit");
  assert.equal(editorPath("/docs/intro"), "/docs/intro/edit");
  assert.equal(pageRoute("//example.com/edit"), null);
  assert.equal(pageRoute("/a/%2f/b"), null);
});

test("uses separate public, editor, draft save, and publish requests", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => json({ data, revision: 3 }));
  const payload = { path: "/docs/intro", expectedRevision: 2, data };

  await api.session("/docs/intro/edit");
  await api.page(payload.path);
  await api.draft(payload.path);
  await api.saveDraft(payload);
  await api.publish(payload);

  assert.deepEqual(fetch.mock.calls.map(({ arguments: [url] }) => url), [
    "/api/me?returnTo=%2Fdocs%2Fintro%2Fedit",
    "/api/pages?path=%2Fdocs%2Fintro",
    "/api/draft?path=%2Fdocs%2Fintro",
    "/api/draft",
    "/puck/api",
  ]);
  for (const { arguments: [, init] } of fetch.mock.calls.slice(3)) {
    assert.equal(init.method, "POST");
    assert.equal(init.credentials, "same-origin");
    assert.deepEqual(JSON.parse(init.body), payload);
  }
});

test("preserves conflict and missing-page status codes", async (t) => {
  t.mock.method(globalThis, "fetch", async () => json({}, 409));
  await assert.rejects(api.saveDraft({ path: "/", data, expectedRevision: 1 }), (error) =>
    error instanceof ApiError && error.status === 409
  );
  globalThis.fetch = async () => json({}, 404);
  await assert.rejects(api.page("/"), { status: 404 });
});
