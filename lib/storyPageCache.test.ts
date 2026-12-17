import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Without generateStaticParams, Next 16 renders /story/[slug] fresh on every view
// (response is no-store), so every reader costs a server render and several
// database reads. This guards the declaration that lets each story be cached.
describe('story page caching', () => {
  const src = readFileSync('app/story/[slug]/page.tsx', 'utf8');
  it('declares generateStaticParams', () => {
    expect(src).toMatch(/export function generateStaticParams\s*\(/);
  });
  it('keeps the 12 hour revalidate window', () => {
    expect(src).toMatch(/export const revalidate = 43200/);
  });
});
