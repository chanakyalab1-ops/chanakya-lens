import type { FactCheck } from '@/lib/factCheck';

// Checks saved before December 2026 have another shape and never really ran.
function read(flags: unknown): FactCheck | null {
  const f = flags as Partial<FactCheck> | null;
  return f && f.version === 2 && Array.isArray(f.claims) ? (f as FactCheck) : null;
}

export function isClean(flags: unknown): boolean {
  const f = read(flags);
  return !!f && f.claims.length > 0 && f.claims.every((c) => c.status === 'supported') && f.missingNumbers.length === 0 && f.missingQuotes.length === 0;
}

// Only what needs a person's eyes is open; supported claims stay folded away.
export function FactFlags({ flags }: { flags: unknown }) {
  const f = read(flags);
  if (!f) return null;
  const bad = [...f.claims].filter((c) => c.status !== 'supported').sort((a, b) => a.status.localeCompare(b.status));
  const good = f.claims.filter((c) => c.status === 'supported');
  const nothing = bad.length + f.missingNumbers.length + f.missingQuotes.length === 0;
  return (
    <div className="mt-2 text-[0.8rem] leading-snug space-y-1">
      {f.claims.length === 0 && <p className="text-[#C9A94E]"><b>Claims not checked:</b> {f.error ?? 'no answer from the checker'}</p>}
      {nothing && f.claims.length > 0 && <p className="text-[#6FA98A]">Every claim was found in the sources.</p>}
      {bad.map((c, i) => (
        <p key={i} style={{ color: c.status === 'contradicted' ? '#E58A6B' : '#C9A94E' }}>
          <b>{c.status === 'contradicted' ? 'Conflicts with a source' : 'Not in the articles we read'}:</b> {c.claim}
          {c.evidence && <span className="text-[#8A93A6]"> {c.source ? `${c.source}: ` : ''}&ldquo;{c.evidence}&rdquo;</span>}
        </p>
      ))}
      {f.missingNumbers.length > 0 && <p className="text-[#C9A94E]"><b>Numbers to check:</b> {f.missingNumbers.join(', ')}</p>}
      {f.missingQuotes.map((q, i) => (
        <p key={i} className="text-[#C9A94E]"><b>Quotation not found:</b> &ldquo;{q}&rdquo;</p>
      ))}
      <details className="text-[#8A93A6]">
        <summary className="cursor-pointer">{good.length} supported · read {f.read.length} full {f.read.length === 1 ? 'article' : 'articles'}</summary>
        <ul className="mt-1 space-y-1">
          {good.map((c, i) => <li key={i}>{c.claim} <span className="opacity-70">{c.searched ? 'web search, ' : ''}{c.source ? `${c.source}: ` : ''}&ldquo;{c.evidence}&rdquo;</span></li>)}
        </ul>
      </details>
    </div>
  );
}
