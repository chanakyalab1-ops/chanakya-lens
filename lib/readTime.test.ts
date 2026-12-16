import { describe, expect, it } from 'vitest';
import { readMinutes } from './readTime';

describe('readMinutes', () => {
  it('is at least one minute', () => {
    expect(readMinutes('')).toBe(1);
    expect(readMinutes(undefined, null)).toBe(1);
  });
  it('counts words across parts at 200 a minute', () => {
    const w = (n: number) => Array(n).fill('word').join(' ');
    expect(readMinutes(w(400), w(200))).toBe(3);
  });
});
