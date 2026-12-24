"use client";
import { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { insertDigestSignup, readRefCookie } from "@/lib/referral";
import FeatureBar from "@/components/FeatureBar";
import ThemeToggle from "@/components/ThemeToggle";
import NotifyBell from "@/components/NotifyBell";
import ThemeSegmentedControl from "@/components/ThemeSegmentedControl";
import { HeaderSearchDesktop, HeaderSearchMobile } from "@/components/HeaderSearch";
import { useLensPlus } from "@/lib/useLensPlus";

const ADMIN_EMAIL = "chanakya.lab1@gmail.com";
const REGIONS = ["Asia", "Americas", "Europe", "Middle East", "Africa"];

export default function NavDrawer() {
  const [open, setOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [tools, setTools] = useState(false);
  const member = useLensPlus();
  const [email, setEmail] = useState("");
  const [subStatus, setSubStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setIsAdmin(data.user?.email === ADMIN_EMAIL);
      if (data.user) {
        fetch("/api/me", { cache: "no-store" })
          .then((r) => r.json())
          .then((d: { enabled?: boolean }) => setTools(!!d.enabled))
          .catch(() => {});
      }
    });
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  async function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSubStatus("loading");
    const { error } = await insertDigestSignup(supabase, { email: email.trim(), regions: [] }, readRefCookie(document.cookie));
    if (error && error.code !== "23505") { setSubStatus("error"); return; }
    setSubStatus("done");
  }

  return (
    <div ref={ref}>
      <header className="sticky top-0 z-20 flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] border-b px-4 md:px-5 py-3 md:py-4 backdrop-blur"
        style={{ borderColor: "var(--border)", background: "var(--overlay)" }}>
        <div className="justify-self-start hidden md:block">
          <ThemeSegmentedControl />
        </div>
        <Link prefetch={false} href="/" className="flex items-center gap-2 md:gap-3 md:justify-self-center">
          <Image src="/logo-mark.png" alt="" width={40} height={40} className="rounded-full w-8 h-8 md:w-10 md:h-10" />
          <span className="font-display text-lg md:text-2xl font-extrabold uppercase tracking-wide whitespace-nowrap">
            Chanakya <span style={{ color: "var(--brand-soft)" }}>Lens</span>
          </span>
        </Link>
        <div className="flex items-center gap-2.5 md:gap-3 justify-self-end">
          <Suspense fallback={null}>
            <div className="md:hidden"><HeaderSearchMobile /></div>
            <div className="hidden md:block"><HeaderSearchDesktop /></div>
          </Suspense>
          <div className="md:hidden"><ThemeToggle /></div>
          <NotifyBell />
          <Link
            href={member ? "/tools" : "/membership"}
            className="hidden md:inline-flex items-center gap-1.5 font-mono text-[0.6875rem] uppercase tracking-widest px-3 py-1.5 rounded-sm border font-semibold hover:opacity-90"
            style={member ? { background: "#0E7080", borderColor: "#0E7080", color: "#fff" } : { borderColor: "#0E7080", color: "var(--brand-soft)" }}
            title={member ? "Your Lens+ tools" : "See Lens+"}
          >
            Lens+
          </Link>
          <Link href="/account" className="hidden md:inline-block font-mono text-[0.6875rem] uppercase tracking-widest px-3 py-1.5 rounded-sm border hover:opacity-80" style={{ borderColor: "var(--border)", color: "var(--text-on-ink-dim)" }}>
            Account
          </Link>
          <button
            aria-label="Open menu"
            onClick={() => setOpen(!open)}
            className="flex flex-col gap-1 p-1.5"
          >
            <span className="h-px w-[18px]" style={{ background: "var(--text-on-ink)" }} />
            <span className="h-px w-[12px]" style={{ background: "var(--text-on-ink)" }} />
            <span className="h-px w-[18px]" style={{ background: "var(--text-on-ink)" }} />
          </button>
        </div>
      </header>
      <FeatureBar />

      {open && (
        <div
          className="fixed left-0 right-0 top-[57px] md:top-[73px] z-30 border-b shadow-2xl max-h-[calc(100vh-57px)] overflow-y-auto"
          style={{ background: "var(--overlay)", borderColor: "var(--border)" }}
        >
          <div className="max-w-7xl mx-auto px-5 py-6 grid grid-cols-2 md:grid-cols-5 gap-6">
            <div>
              <div className="font-mono text-[0.6875rem] uppercase tracking-widest mb-4" style={{ color: "var(--brand-soft)" }}>Read</div>
              <div className="space-y-3">
                {tools && <Link href="/tools" onClick={() => setOpen(false)} className="block text-sm font-semibold hover:opacity-60" style={{ color: "var(--brand-soft)" }}>Your tools</Link>}
                <Link prefetch={false} href="/" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Latest stories</Link>
                <Link href="/today" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Today&apos;s Signal</Link>
                <Link href="/off-lens" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Off-Lens</Link>
                <Link href="/lens" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>The Lens</Link>
                <Link href="/map" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Conflict map</Link>
                <Link href={member ? "/tools" : "/membership"} onClick={() => setOpen(false)} className="md:hidden block text-sm font-semibold hover:opacity-60" style={{ color: "var(--accent-warm)" }}>Lens+</Link>
                <Link href="/sources" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Our sources</Link>
                <Link href="/analyst-desk" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>The Analyst Desk</Link>
                <Link href="/digest" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Daily digest</Link>
              </div>
            </div>
            <div>
              <div className="font-mono text-[0.6875rem] uppercase tracking-widest mb-4" style={{ color: "var(--brand-soft)" }}>Regions</div>
              <div className="space-y-3">
                <Link prefetch={false} href="/regions" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>All regions</Link>
                {REGIONS.map((r) => (
                  <Link key={r} href="/regions" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-body)" }}>{r}</Link>
                ))}
              </div>
            </div>
            <div>
              <div className="font-mono text-[0.6875rem] uppercase tracking-widest mb-4" style={{ color: "var(--brand-soft)" }}>Follow</div>
              <div className="space-y-3">
                <a href="https://www.instagram.com/chanakya.lab/" target="_blank" rel="noreferrer" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Instagram</a>
                <a href="https://www.youtube.com/@Chanakya_lab" target="_blank" rel="noreferrer" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>YouTube</a>
                <a href="https://www.facebook.com/share/1HntT8Xo6x/" target="_blank" rel="noreferrer" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Facebook</a>
              </div>
            </div>
            <div>
              <div className="font-mono text-[0.6875rem] uppercase tracking-widest mb-4" style={{ color: "var(--brand-soft)" }}>About</div>
              <div className="space-y-3">
                <Link href="/about" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Our approach</Link>
                <Link href="/how-we-rate" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>How we rate this</Link>
                <Link href="/feedback" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Feedback</Link>
                <Link href="/privacy" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Privacy policy</Link>
                <Link href="/terms" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--text-on-ink)" }}>Terms of service</Link>
                {isAdmin && <Link href="/admin" onClick={() => setOpen(false)} className="block text-sm hover:opacity-60" style={{ color: "var(--brand-soft)" }}>Admin</Link>}
              </div>
            </div>
            <div className="col-span-2 md:col-span-1 md:block">
              <div className="font-mono text-[0.6875rem] uppercase tracking-widest mb-4" style={{ color: "var(--brand-soft)" }}>Stay ahead</div>
              {subStatus === "done" ? (
                <p className="text-sm" style={{ color: "var(--brand-soft)" }}>You are on the list.</p>
              ) : (
                <form onSubmit={handleSubscribe} className="flex flex-col gap-2">
                  <p className="text-[0.78rem] mb-1" style={{ color: "var(--text-on-ink-dim)" }}>Daily geopolitics digest, free.</p>
                  <input
                    type="email"
            aria-label="Email address"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="your@email.com"
                    className="rounded-sm border px-3 py-1.5 text-sm outline-none w-full"
                    style={{ background: "var(--ink-card)", borderColor: "var(--border)", color: "var(--text-on-ink)" }}
                  />
                  <button
                    type="submit"
                    disabled={subStatus === "loading"}
                    className="rounded-sm px-4 py-1.5 text-sm font-semibold"
                    style={{ background: "var(--brand-soft)", color: "var(--on-brand)" }}
                  >
                    {subStatus === "loading" ? "..." : "Subscribe"}
                  </button>
                  {subStatus === "error" && <p className="text-xs" style={{ color: "var(--developing)" }}>Something went wrong.</p>}
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}