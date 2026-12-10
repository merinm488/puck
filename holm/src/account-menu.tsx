import { useEffect, useRef, useState, type RefObject } from "react";
import { api, type Session } from "./api";

function Avatar({ member }: { member: Session["member"] }) {
  const [failedPicture, setFailedPicture] = useState<string>();
  const picture = member?.picture;
  const initials = member?.name.trim().split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0]).join("").toUpperCase();

  return (
    <span className="account-avatar" aria-hidden="true">
      {initials || (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20v-1a7 7 0 0 1 14 0v1" />
        </svg>
      )}
      {picture && picture !== failedPicture && (
        <img src={picture} alt="" onError={() => setFailedPicture(picture)} />
      )}
    </span>
  );
}

export function AccountMenu({ session, busy = false, menuRef, saveDraft, canSaveDraft, notice }: {
  session: Session;
  busy?: boolean;
  menuRef?: RefObject<HTMLDetailsElement | null>;
  saveDraft?: () => void;
  canSaveDraft?: boolean;
  notice?: { text: string; error?: boolean };
}) {
  const localRef = useRef<HTMLDetailsElement>(null);
  const details = menuRef ?? localRef;
  const trigger = useRef<HTMLElement>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      const menu = details.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [details]);

  async function signOut(url: string) {
    if (busy || signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      await api.signOut(url);
      window.location.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out.");
      setSigningOut(false);
    }
  }

  return (
    <details className="account-menu" ref={details} onKeyDown={(event) => {
      const menu = details.current;
      if (event.key === "Escape" && menu?.open) {
        event.stopPropagation();
        menu.open = false;
        trigger.current?.focus();
      }
    }}>
      <summary ref={trigger} aria-label="Holm account" title="Holm account">
        <Avatar member={session.member} />
      </summary>
      <div className="account-panel">
        <strong>{session.member ? (session.member.name || "Holm account") : "Holm"}</strong>
        {notice?.text && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}
        {saveDraft && (
          <button type="button" disabled={busy || signingOut || !canSaveDraft} onClick={saveDraft}
            title="Save privately without updating the public page">Save draft</button>
        )}
        {session.member ? (
          <>
            {session.accountURL && <a href={session.accountURL}>Account</a>}
            {session.logoutURL && (
              <button type="button" disabled={busy || signingOut} onClick={() => void signOut(session.logoutURL!)}>
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            )}
          </>
        ) : (
          session.loginURL && <a href={session.loginURL}>Sign in</a>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  );
}
