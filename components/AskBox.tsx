"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import type { AskBoxResult } from "@/app/ask/everyone";

const EXAMPLES = ["What happens to oil if Hormuz closes?", "Why does Taiwan matter for chips?", "How does the Red Sea affect shipping?"];

export default function AskBox() {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<AskBoxResult | null>(null);
  const [pending, start] = useTransition();

  function submit(text: string) {
    if (!text.trim() || pending) return;
    start(async () => {
      const { askEveryone } = await import("@/app/ask/everyone");
      setRes(await askEveryone(text));
    });
  }

  return (
    <div className="mb-3 rounded-sm border p-3.5" style={{ borderColor: "var(--brand-soft)", background: "var(--surface-strong)" }}>
      <form onSubmit={(e) => { e.preventDefault(); submit(q); }} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={300}
          placeholder="Ask anything about the news…"
          aria-label="Your question"
          className="flex-1 min-w-0 rounded-sm border px-3 py-2.5 text-[0.92rem]"
          style={{ borderColor: "var(--border)", background: "var(--surface)", color: "var(--text-on-ink)" }}
        />
        <button type="submit" disabled={pending} className="shrink-0 rounded-sm px-4 py-2.5 font-mono text-[0.72rem] uppercase tracking-wide disabled:opacity-60" style={{ background: "var(--brand-soft)", color: "var(--on-brand)" }}>
          {pending ? "…" : "Ask"}
        </button>
      </form>
      {!res && !pending && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {EXAMPLES.map((x) => (
            <button key={x} type="button" onClick={() => { setQ(x); submit(x); }} className="text-left font-mono text-[0.6875rem] px-2.5 py-1.5 rounded-full border hover:opacity-80" style={{ borderColor: "var(--border)", color: "var(--text-body)" }}>
              {x}
            </button>
          ))}
        </div>
      )}
      {res && (
        <div className="mt-3 text-[0.9rem] leading-relaxed" style={{ color: "var(--text-body)" }} aria-live="polite">
          {res.ok ? (
            <>
              <p>{res.answer}</p>
              {res.sources.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {res.sources.map((s) => (
                    <Link key={s.href} href={s.href} className="font-mono text-[0.6875rem] px-2.5 py-1.5 rounded border hover:opacity-80" style={{ borderColor: "var(--border)", color: "var(--brand-soft)" }}>{s.title}</Link>
                  ))}
                </div>
              )}
              {res.left >= 0 && <p className="mt-2 font-mono text-[0.6875rem]" style={{ color: "var(--text-on-ink-dim)" }}>{res.left} of your questions left today</p>}
            </>
          ) : (
            <p style={{ color: "var(--developing)" }}>
              {res.error}{" "}
              {res.needsLogin && <Link href="/account/login" className="underline" style={{ color: "var(--brand-soft)" }}>Sign in or create a free account →</Link>}
            </p>
          )}
        </div>
      )}
      <p className="mt-2.5 text-[0.6875rem]" style={{ color: "var(--text-on-ink-dim)" }}>
        Answers come only from our own stories and analysis. Questions go to Google&apos;s Gemini; don&apos;t include personal details.
      </p>
    </div>
  );
}
