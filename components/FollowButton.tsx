"use client";
import { useFollows } from "@/lib/useFollows";

export default function FollowButton({ slug, name }: { slug: string; name: string }) {
  const { follows, toggle } = useFollows();
  const on = follows.includes(slug);
  return (
    <button
      type="button"
      onClick={() => toggle(slug)}
      aria-pressed={on}
      aria-label={on ? `Stop following ${name}` : `Follow ${name}`}
      className="inline-flex items-center gap-1.5 font-mono text-[0.72rem] uppercase tracking-wide px-3 py-1.5 rounded-full border hover:opacity-80"
      style={on ? { background: "var(--brand-soft)", borderColor: "var(--brand-soft)", color: "var(--on-brand)" } : { borderColor: "var(--brand-soft)", color: "var(--brand-soft)" }}
    >
      {on ? "Following ✓" : "+ Follow"}
    </button>
  );
}
