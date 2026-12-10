import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { blocksPlugin, Button, outlinePlugin, Puck, Render, type Data } from "@puckeditor/core";
import headingAnalyzer from "@puckeditor/plugin-heading-analyzer";
import "@puckeditor/core/no-external.css";
import { AccountMenu } from "./account-menu";
import { api, ApiError, type Session } from "./api";
import { config } from "./config";
import { DocsBarCta } from "./demo-components.js";
import { editorPath, pageRoute } from "./routes";
import "./demo-theme.css";
import "./styles.css";

const editorPlugins = [blocksPlugin(), outlinePlugin(), headingAnalyzer];

function message(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}

function PublicPage({ path, data }: { path: string; data: Data | null }) {
  return (
    <main className={data ? undefined : "site"}>
      {data ? <Render config={config} data={data} /> : (
        <>
          <h1>No published page</h1>
          <p>This page doesn’t exist or hasn’t been published yet.</p>
          <a href={editorPath(path)}>Open editor</a>
        </>
      )}
    </main>
  );
}

function Editor({ path, session, initial }: {
  path: string;
  session: Session;
  initial: Awaited<ReturnType<typeof api.draft>>;
}) {
  const revision = useRef(initial.revision);
  const latestData = useRef(initial.data);
  const accountMenu = useRef<HTMLDetailsElement>(null);
  const writing = useRef(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>({ text: "" });
  const [busy, setBusy] = useState(false);
  const [canWrite, setCanWrite] = useState(true);

  function openAccountMenu() {
    if (accountMenu.current) {
      accountMenu.current.open = true;
      accountMenu.current.querySelector<HTMLElement>("summary")?.focus();
    }
  }

  async function write(kind: "draft" | "publish", data: Data) {
    if (!session.canEdit) {
      setNotice({ text: session.member ? "Your account does not have publish access." : "Sign in to publish or save a private draft." });
      openAccountMenu();
      return;
    }
    if (writing.current || !canWrite) return;
    writing.current = true;
    setBusy(true);
    setNotice({ text: "" });

    try {
      const save = kind === "draft" ? api.saveDraft : api.publish;
      const result = await save({ path, data, expectedRevision: revision.current });
      revision.current = result.revision;
    } catch (error) {
      setNotice({ text: message(error), error: true });
      openAccountMenu();
      if (error instanceof ApiError && [401, 403, 409].includes(error.status)) {
        setCanWrite(false);
      }
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="editor">
      <div className="canvas">
        <Puck
          config={config}
          plugins={editorPlugins}
          data={initial.data}
          height="100%"
          headerPath={path}
          _experimentalFullScreenCanvas
          _experimentalVirtualization
          dnd={{ enableDragHandle: true }}
          onChange={(data) => { latestData.current = data; }}
          onPublish={(data) => void write("publish", data)}
          overrides={{
            headerActions: ({ children }) => (
              <>
                <div><Button href={path} newTab variant="secondary">View page</Button></div>
                {children}
              </>
            ),
          }}
        />
      </div>
      <DocsBarCta />
      <AccountMenu session={session} busy={busy} menuRef={accountMenu} notice={notice}
        canSaveDraft={canWrite} saveDraft={session.canEdit ? () => void write("draft", latestData.current) : undefined} />
    </main>
  );
}

type View =
  | { kind: "loading" }
  | { kind: "error"; text: string }
  | { kind: "public"; data: Data | null }
  | { kind: "editor"; initial: Awaited<ReturnType<typeof api.draft>>; session: Session };

function App({ route: { edit, path } }: { route: NonNullable<ReturnType<typeof pageRoute>> }) {
  const pathname = window.location.pathname;
  const [view, setView] = useState<View>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load(): Promise<View> {
      async function publicData() {
        try { return (await api.page(path, signal)).data; }
        catch (error) {
          if (error instanceof ApiError && error.status === 404) return null;
          throw error;
        }
      }
      if (edit) {
        const session = await api.session(pathname, signal);
        const initial = session.canEdit
          ? await api.draft(path, signal)
          : { revision: 0, data: await publicData() ?? { root: {}, content: [] } };
        return { kind: "editor", initial, session };
      }
      return { kind: "public", data: await publicData() };
    }
    void load().then(
      (result) => { if (!signal.aborted) setView(result); },
      (error) => { if (!signal.aborted) setView({ kind: "error", text: message(error) }); },
    );
    return () => controller.abort();
  }, [edit, path, pathname]);

  useEffect(() => {
    if (edit) document.title = "Editing: " + path;
    else if (view.kind === "public") document.title = view.data?.root.props?.title || "Visual Page Starter";
  }, [edit, path, view]);

  switch (view.kind) {
    case "loading": return <main className="site" role="status">Loading…</main>;
    case "error": return <main className="site" role="alert">{view.text}</main>;
    case "public": return <PublicPage path={path} data={view.data} />;
    case "editor": return <Editor path={path} initial={view.initial} session={view.session} />;
  }
}

const route = pageRoute(window.location.pathname);
createRoot(document.getElementById("root")!).render(
  route ? <App route={route} /> : <main className="site" role="alert">Invalid page path.</main>,
);
