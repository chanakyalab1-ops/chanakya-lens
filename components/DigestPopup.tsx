"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { insertDigestSignup, readRefCookie } from "@/lib/referral";

const KEY = "cl_digest_popup";
const QUIET_DAYS = 14;
const DELAY_MS = 6000;
const SESSION_KEY = "cl_digest_popup_session";
// Pages where a pop-up would get in the way.
const SKIP = ["/account", "/admin", "/membership", "/digest", "/checkout", "/writer", "/gift", "/redeem", "/unsubscribe", "/auth", "/creators"];

function recentlySeen(): boolean {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return false;
    if (raw === "subscribed") return true;
    return Date.now() - Number(raw) < QUIET_DAYS * 86400000;
  } catch {
    return false;
  }
}

function remember(value: string) {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // fine without it
  }
}

// An invitation to the daily digest, shown only when someone first opens the
// site (not on every page they visit), and only to people who are not signed in
// and have not already subscribed. It appears a few seconds after they land (a
// bottom sheet on phones, a card on desktop), is easy to close, and stays away
// for two weeks after it is closed. Nothing is locked behind it.
export default function DigestPopup() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");

  useEffect(() => {
    // Only the page they opened the site on, once per visit.
    try {
      if (window.sessionStorage.getItem(SESSION_KEY)) return;
    } catch {
      // storage blocked: fall through, the two-week memory below still limits it
    }
    const path = window.location.pathname;
    if (SKIP.some((p) => path === p || path.startsWith(p + "/")) || recentlySeen()) return;

    let cancelled = false;
    let timer: number | undefined;
    const show = () => {
      try {
        window.sessionStorage.setItem(SESSION_KEY, "1");
      } catch {
        // fine without it
      }
      setOpen(true);
    };
    // Signed-in readers already have an account, so they are not asked.
    supabaseBrowser()
      .auth.getSession()
      .then(({ data }) => {
        if (cancelled || data.session) return;
        timer = window.setTimeout(show, DELAY_MS);
      })
      .catch(() => {
        if (!cancelled) timer = window.setTimeout(show, DELAY_MS);
      });
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function close() {
    if (status !== "done") remember(String(Date.now()));
    setOpen(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("loading");
    const { error } = await insertDigestSignup(supabase, { email: email.trim(), regions: [] }, readRefCookie(document.cookie));
    if (error && error.code !== "23505") {
      setStatus("error");
      return;
    }
    remember("subscribed");
    setStatus("done");
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center" role="dialog" aria-modal="true" aria-label="Sign up for the daily digest">
      <button aria-label="Close" onClick={close} className="absolute inset-0 cursor-default" style={{ background: "rgba(8,14,26,0.55)" }} />
      <div
        className="relative w-full md:max-w-md rounded-t-xl md:rounded-sm border p-6 pb-8 md:pb-6"
        style={{ background: "var(--ink-card)", borderColor: "var(--border)", color: "var(--text-on-ink)" }}
      >
        <button onClick={close} aria-label="Close" className="absolute top-2 right-2 h-11 w-11 text-xl leading-none hover:opacity-70" style={{ color: "var(--text-on-ink-dim)" }}>
          ×
        </button>
        {status === "done" ? (
          <>
            <h2 className="font-display font-extrabold text-xl mb-2">You are on the list.</h2>
            <p className="text-sm mb-5" style={{ color: "var(--text-body)" }}>Your first digest lands tomorrow morning.</p>
            <button onClick={close} className="w-full rounded-sm py-3 text-sm font-semibold" style={{ background: "var(--brand-soft)", color: "var(--on-brand)" }}>
              Keep reading
            </button>
          </>
        ) : (
          <>
            <div className="font-mono text-[0.6875rem] uppercase tracking-widest mb-2" style={{ color: "var(--brand-soft)" }}>Free daily digest</div>
            <h2 className="font-display font-extrabold text-2xl leading-tight mb-2">Stay ahead of the map.</h2>
            <p className="text-sm mb-5" style={{ color: "var(--text-body)" }}>
              One short email a day on what mattered in geopolitics and what it means for you. Every story on the site stays free either way.
            </p>
            <form onSubmit={submit} className="flex flex-col gap-3">
              <input
                type="email"
                required
                autoComplete="email"
                aria-label="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                className="w-full rounded-sm border px-3 py-3 text-base outline-none"
                style={{ background: "var(--bg)", borderColor: "var(--border)", color: "var(--text-on-ink)" }}
              />
              <button type="submit" disabled={status === "loading"} className="w-full rounded-sm py-3 text-sm font-semibold" style={{ background: "var(--brand-soft)", color: "var(--on-brand)" }}>
                {status === "loading" ? "Signing you up…" : "Send me the digest"}
              </button>
              {status === "error" && <p className="text-sm" style={{ color: "#C97B4A" }}>That did not go through. Please try again.</p>}
              <button type="button" onClick={close} className="text-sm underline py-1" style={{ color: "var(--text-on-ink-dim)" }}>
                Not now, let me read
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
