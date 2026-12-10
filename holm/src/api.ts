import type { Data } from "@puckeditor/core";

export type Session = {
  member: { name: string; picture?: string } | null;
  canEdit: boolean;
  loginURL?: string;
  logoutURL?: string;
  accountURL?: string;
};

type Page = { data: Data };
type Draft = Page & { revision: number };
type Save = Page & { path: string; expectedRevision: number };
type SaveResult = { status: "ok"; revision: number };

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: { Accept: "application/json", ...init?.headers },
  });

  if (!response.ok) {
    const messages: Record<number, string> = {
      400: "The page data or path is invalid.",
      401: "Your session ended. Sign in again before retrying.",
      403: "You do not have permission to edit this page.",
      404: "No published page was found.",
      409: "Another editor saved a newer version. Copy any unsaved changes before reloading.",
      413: "This page is too large to save.",
    };
    throw new ApiError(response.status, messages[response.status] ?? "The server could not complete the request.");
  }
  return response;
}

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await request(url, init);
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("The Holm API did not return JSON. Make sure the starter is connected to a running Holm app.");
  }
  return response.json();
}

function lookup(route: string, path: string) {
  return `${route}?${new URLSearchParams({ path })}`;
}

function save(route: string, payload: Save) {
  return json<SaveResult>(route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export const api = {
  session: (returnTo: string, signal?: AbortSignal) =>
    json<Session>(`/api/me?${new URLSearchParams({ returnTo })}`, { signal, cache: "no-store" }),
  page: (path: string, signal?: AbortSignal) =>
    json<Page>(lookup("/api/pages", path), { signal }),
  draft: (path: string, signal?: AbortSignal) =>
    json<Draft>(lookup("/api/draft", path), { signal, cache: "no-store" }),
  saveDraft: (payload: Save) => save("/api/draft", payload),
  publish: (payload: Save) => save("/puck/api", payload),
  signOut: async (url: string) => {
    const target = new URL(url, window.location.origin);
    if (target.origin !== window.location.origin || !target.pathname.startsWith("/auth/")) {
      throw new Error("Invalid Holm sign-out URL.");
    }
    await request(target.href, { method: "POST" });
  },
};
