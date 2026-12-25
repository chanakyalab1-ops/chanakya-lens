"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import type { AskBoxResult } from "@/app/ask/everyone";
import { splitLeftOut } from "@/lib/askDocs";

const EXAMPLES = ["What happens to oil if Hormuz closes?", "Why does Taiwan matter for chips?", "How does the Red Sea affect shipping?"];
const CLAIMS = ["Most of the world's oil passes through Hormuz", "Taiwan makes most advanced chips", "The Suez Canal carries 12% of world trade"];
const VERDICT_COLOR: Record<string, string> = { SUPPORTED: "#2E8B57", CONTRADICTED: "#C0392B", PARTLY: "#C97B4A", "NOT COVERED": "#8A8F98" };
const VERDICT_LABEL: Record<string, string> = { SUPPORTED: "Supported by our reporting", CONTRADICTED: "Contradicted by our reporting", PARTLY: "Partly supported", "NOT COVERED": "Not covered by us" };

export default function AskBox() {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<AskBoxResult | null>(null);
  const [mode, setMode] = useState<"ask" | "check">("ask");
  const [pending, start] = useTransition();

  function submit(text: string, m: "ask" | "check" = mode) {
    if (!text.trim() || pending) return;
    start(async () => {
      const { askEveryone } = await import("@/app/ask/everyone");
      setRes(await askEveryone(text, m));
    });
  }

  return (
    <div className="mb-3 rounded-sm border p-3.5" style={{ borderColor: "var(--brand-soft)", background: "var(--surface-strong)" }}>
      <div role="tablist" className="flex gap-1.5 mb-2.5">
        {([["ask", "Ask a question"], ["check", "Fact-check a claim"]] as const).map(([m, label]) => (
          <button key={m} role="tab" type="button" aria-selected={mode === m} onClick={() => { setMode(m); setRes(null); setQ(""); }}
            className="font-mono text-[0.6875rem] uppercase tracking-wide px-3 py-1.5 rounded-full border"
            style={mode === m ? { background: "var(--brand-soft)", borderColor: "var(--brand-soft)", color: "var(--on-brand)" } : { borderColor: "var(--border)", color: "var(--text-body)" }}>
            {label}
          </button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); submit(q); }} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={300}
          placeholder={mode === "check" ? "Paste a claim you saw…" : "Ask anything about the news…"}
          aria-label={mode === "check" ? "Claim to check" : "Your question"}
          className="flex-1 min-w-0 rounded-sm border px-3 py-2.5 text-[0.92rem]"
          style={{ borderColor: "var(--border)", background: "var(--surface)", color: "var(--text-on-ink)" }}
        />
        <button type="submit" disabled={pending} className="shrink-0 rounded-sm px-4 py-2.5 font-mono text-[0.72rem] uppercase tracking-wide disabled:opacity-60" style={{ background: "var(--brand-soft)", color: "var(--on-brand)" }}>
          {pending ? "…" : mode === "check" ? "Check" : "Ask"}
        </button>
      </form>
      {!res && !pending && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {(mode === "check" ? CLAIMS : EXAMPLES).map((x) => (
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
              {res.verdict && (
                <div className="inline-block font-mono text-[0.75rem] uppercase tracking-widest px-2.5 py-1 mb-2.5 rounded-sm border" style={{ borderColor: VERDICT_COLOR[res.verdict], color: VERDICT_COLOR[res.verdict] }}>
                  {VERDICT_LABEL[res.verdict]}
                </div>
              )}
              {(() => {
                const { main, leftOut } = splitLeftOut(res.answer);
                return (
                  <>
                    <p>{main}</p>
                    {leftOut && <p className="mt-2 text-[0.85rem]" style={{ color: "var(--text-on-ink-dim)" }}><strong>Left out:</strong> {leftOut}</p>}
                  </>
                );
              })()}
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
        Answers and checks use only our own stories and analysis. &ldquo;Supported&rdquo; means our reporting says so, not that we verified it independently. Questions are processed by an AI service; don&apos;t include personal details.
      </p>
    </div>
  );
}
