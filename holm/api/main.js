import { editorIds } from "./editors.js";
import { demoPages } from "./demo-pages.js";
import { cleanData, isRecord } from "./page-data.js";

const collection = "pages";
const maxBodyBytes = 128 * 1024;
const privateHeaders = { "Cache-Control": "no-store" };

function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { ...privateHeaders, ...headers } });
}

function error(message, status, headers) {
  return json({ error: message }, status, headers);
}

function pagePath(value) {
  return typeof value === "string" && value.length <= 200 &&
    /^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?$/.test(value) &&
    !/^\/(?:api|puck|auth|assets|_holm|_ws)(?:\/|$)/.test(value) &&
    !value.endsWith("/edit");
}

async function write(request, ds, publish) {
  if ((request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase() !== "application/json") {
    return error("Send application/json.", 415);
  }
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > maxBodyBytes) return error("Page is too large.", 413);
  let input;
  try { input = JSON.parse(new TextDecoder().decode(bytes)); } catch { return error("Invalid JSON.", 400); }
  if (!isRecord(input) || !pagePath(input.path) || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) {
    return error("Invalid page path or revision.", 400);
  }
  const data = cleanData(input.data);
  if (!data) return error("Invalid page data.", 400);

  const result = ds.transaction((tx) => {
    const previous = tx.findOne(collection, { path: input.path });
    const revision = previous?.revision ?? 0;
    if (revision !== input.expectedRevision) return { conflict: true };
    const next = publish
      ? { draft: null, published: data, revision: revision + 1 }
      : { draft: data, published: previous?.published ?? null, revision: revision + 1 };
    if (previous) tx.update(collection, { id: previous.id }, { $set: next });
    else tx.insert(collection, { path: input.path, ...next });
    return { revision: next.revision };
  });
  if (result.conflict) return error("A newer revision exists.", 409);
  return json({ status: "ok", revision: result.revision });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const isApi = pathname === "/api" || pathname.startsWith("/api/") || pathname === "/puck/api";
    const { auth, app, web } = env.holm;
    if (!isApi) return web.fetch(request);
    const { method } = request;
    const allowed = {
      "/api/me": ["GET"], "/api/pages": ["GET"],
      "/api/draft": ["GET", "POST"], "/puck/api": ["POST"],
    }[pathname];
    if (!allowed) return error("Not found.", 404);
    if (!allowed.includes(method)) return error("Method not allowed.", 405, { Allow: allowed.join(", ") });

    if (pathname === "/api/pages") {
      const path = url.searchParams.get("path");
      if (!pagePath(path)) return error("Invalid page path.", 400);
      const page = app.ds.findOne(collection, { path });
      const data = page?.published ?? demoPages[path];
      return data ? json({ data }) : error("No published page.", 404);
    }

    const member = auth.getMember();
    const canEdit = !!member && (auth.isAppAdmin() || editorIds.includes(member.id));
    if (pathname === "/api/me") {
      const returnTo = url.searchParams.get("returnTo");
      const back = returnTo?.endsWith("/edit") && pagePath(returnTo.slice(0, -5) || "/") ? returnTo : "/edit";
      return json(member
        ? { member: { name: member.name ?? "", picture: member.picture || undefined }, canEdit, accountURL: auth.getAccountURL(back), logoutURL: auth.getLogoutURL() }
        : { member: null, canEdit: false, loginURL: auth.getLoginURL(back) });
    }
    if (!member) return error("Sign in to edit.", 401);
    if (!canEdit) return error("Editor access required.", 403);
    if (method === "POST") {
      if (request.headers.get("origin") !== url.origin) return error("Use the same site to edit.", 403);
      return write(request, app.ds, pathname === "/puck/api");
    }

    const path = url.searchParams.get("path");
    if (!pagePath(path)) return error("Invalid page path.", 400);
    const page = app.ds.findOne(collection, { path });
    return json({ data: page?.draft ?? page?.published ?? demoPages[path] ?? { root: { props: {} }, content: [] }, revision: page?.revision ?? 0 });
  },
};
