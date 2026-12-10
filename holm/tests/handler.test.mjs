import assert from "node:assert/strict";
import { test } from "node:test";
import app from "../api/main.js";
import { demoPages } from "../api/demo-pages.js";
import { cleanData } from "../api/page-data.js";

const home = "https://puck.example.test";
const data = (text) => ({ root: {}, content: [{ type: "Heading", props: { id: "Heading-test", text } }] });

function fixture() {
  let member = null;
  let admin = false;
  const rows = new Map();
  const ds = {
    findOne: (_, { path }) => rows.get(path),
    insert: (_, doc) => rows.set(doc.path, { ...doc, id: doc.path }),
    update: (_, { id }, { $set }) => rows.set(id, { ...rows.get(id), ...$set }),
    transaction: (callback) => callback(ds),
  };
  const env = { holm: { app: { ds }, web: { fetch: () => new Response("SPA") }, auth: {
    getMember: () => member, isAppAdmin: () => admin,
    getLoginURL: (back) => "/auth/login?redirect=" + encodeURIComponent(back),
    getAccountURL: () => "/auth/account", getLogoutURL: () => "/auth/logout",
  } } };
  return {
    signIn(canEdit) { member = { id: "holm_usr_Test", name: "Editor", picture: home + "/auth/avatar?seed=test", email: "private@example.test" }; admin = canEdit; },
    get: (path) => app.fetch(new Request(home + path), env),
    save: (endpoint, payload, origin = home) => app.fetch(new Request(home + endpoint, {
      method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(payload),
    }), env),
  };
}

test("anonymous and ordinary members cannot access draft reads or writes", async () => {
  const f = fixture();
  const payload = { path: "/", expectedRevision: 0, data: data("first") };
  assert.equal((await f.get("/api/draft?path=%2F")).status, 401);
  assert.equal((await f.save("/puck/api", payload)).status, 401);
  const session = await f.get("/api/me?returnTo=%2Fexample%2Fedit");
  assert.equal(session.headers.get("cache-control"), "no-store");
  assert.deepEqual(await session.json(), { canEdit: false, member: null, loginURL: "/auth/login?redirect=%2Fexample%2Fedit" });
  f.signIn(false);
  assert.deepEqual(await (await f.get("/api/me")).json(), {
    member: { name: "Editor", picture: home + "/auth/avatar?seed=test" },
    canEdit: false,
    accountURL: "/auth/account",
    logoutURL: "/auth/logout",
  });
  assert.equal((await f.get("/api/draft?path=%2F")).status, 403);
  assert.equal((await f.save("/api/draft", payload)).status, 403);
});

test("draft stays private until publish; revision stops stale writes", async () => {
  const f = fixture();
  f.signIn(true);
  const save = (route, revision, text) => f.save(route, { path: "/", expectedRevision: revision, data: data(text) });
  assert.equal((await save("/api/draft", 0, "first draft")).status, 200);
  const home = await (await f.get("/api/pages?path=%2F")).json();
  assert.equal(home.data.content[0].props.title, "This page was built with Puck");
  assert.equal((await f.get("/api/pages?path=%2Fnot-published")).status, 404);
  assert.equal((await f.get("/api/draft?path=%2F")).status, 200);
  assert.equal((await save("/puck/api", 0, "stale overwrite")).status, 409);
  assert.equal((await save("/puck/api", 1, "published")).status, 200);
  assert.equal((await save("/api/draft", 2, "later draft")).status, 200);
  assert.equal((await (await f.get("/api/pages?path=%2F")).json()).data.content[0].props.text, "published");
  assert.equal((await (await f.get("/api/draft?path=%2F")).json()).data.content[0].props.text, "later draft");
});

test("the demo pages are valid editable seeds; unsafe link and markup values are rejected", () => {
  for (const page of Object.values(demoPages)) assert.ok(cleanData(page));
  const edited = structuredClone(demoPages["/"]);
  edited.content[0].props.buttons[0].href = "javascript:alert(1)";
  assert.equal(cleanData(edited), null);
  edited.content[0].props.buttons = [];
  edited.content[0].props.description = "<img src=/ onerror=alert(1)>";
  assert.equal(cleanData(edited), null);
});

test("stores nested demo blocks without accepting unsafe child links", () => {
  const page = { root: {}, content: [{ type: "Template", props: {
    id: "Template-test", template: "example_2", children: [{ type: "Grid", props: {
      id: "Grid-test", numColumns: 2, gap: 24, items: [{ type: "Button", props: {
        id: "Button-test", label: "Read more", href: "/about", variant: "secondary",
      } }],
    } }],
  } }] };
  assert.ok(cleanData(page));
  page.content[0].props.children[0].props.items[0].props.href = "javascript:alert(1)";
  assert.equal(cleanData(page), null);
});

test("rejects cross-origin writes, invalid blocks and reserved paths", async () => {
  const f = fixture();
  f.signIn(true);
  const payload = { path: "/", expectedRevision: 0, data: data("body") };
  assert.equal((await f.save("/api/draft", payload, "https://other.example")).status, 403);
  assert.equal((await f.save("/api/draft", { ...payload, path: "/auth/login" })).status, 400);
  payload.data.content[0].type = "Unregistered";
  assert.equal((await f.save("/api/draft", payload)).status, 400);
  assert.equal((await f.get("/api/unknown")).status, 404);
  assert.equal(await (await f.get("/edit")).text(), "SPA");
});
