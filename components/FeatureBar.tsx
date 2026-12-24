"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Home" },
  { href: "/lens", label: "The Lens" },
  { href: "/map", label: "Map" },
  { href: "/off-lens", label: "Off-Lens" },
  { href: "/analyst-desk", label: "Analyst Desk" },
  { href: "/sources", label: "Sources" },
  { href: "/digest", label: "Daily digest" },
];

// PCs only: the main features in plain view under the header. Phones use the bottom bar.
export default function FeatureBar() {
  const pathname = usePathname();
  return (
    <nav aria-label="Features" className="hidden md:flex justify-center gap-1 border-b px-5 py-1.5" style={{ borderColor: "var(--border)" }}>
      {ITEMS.map(({ href, label }) => {
        const active = href === "/" ? pathname === "/" || pathname.startsWith("/story") : pathname.startsWith(href);
        return (
          <Link
            key={href}
            prefetch={false}
            href={href}
            aria-current={active ? "page" : undefined}
            className="font-mono text-[0.72rem] uppercase tracking-wide px-3 py-1.5 rounded-full hover:opacity-80"
            style={active ? { background: "var(--surface-strong)", color: "var(--brand-soft)" } : { color: "var(--text-body)" }}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
