import Link from 'next/link';
import { Cleanup } from './Cleanup';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default function CleanupPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 pt-6 pb-24">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h1 className="font-display text-3xl font-extrabold">Wrong sources</h1>
        <Link href="/admin" className="font-mono text-[0.68rem] uppercase tracking-wide" style={{ color: 'var(--text-on-ink-dim)' }}>
          ← Admin
        </Link>
      </div>
      <p className="text-[0.85rem] mb-5 max-w-2xl" style={{ color: 'var(--text-body)' }}>
        Finds articles listed on a live story that are about something else. Untick any that belong, then remove the rest.
        This changes the source list only, not the story&apos;s text.
      </p>
      <Cleanup />
    </div>
  );
}
