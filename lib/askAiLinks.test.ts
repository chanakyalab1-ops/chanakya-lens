import { describe, expect, it } from 'vitest';
import { ASK_AI_QUESTION, askAiLinks } from './askAiLinks';

describe('askAiLinks', () => {
  it('gives four assistants, each carrying the encoded question', () => {
    const links = askAiLinks();
    expect(links.map((l) => l.name)).toEqual(['ChatGPT', 'Claude', 'Perplexity', 'Google AI']);
    for (const l of links) {
      const url = new URL(l.href);
      expect(url.protocol).toBe('https:');
      expect(url.searchParams.get('q')).toBe(ASK_AI_QUESTION);
    }
  });
  it('encodes unusual characters so the link cannot break out', () => {
    const [first] = askAiLinks('a&b=c #x');
    expect(new URL(first.href).searchParams.get('q')).toBe('a&b=c #x');
  });
  it('names the site in the question', () => {
    expect(ASK_AI_QUESTION).toContain('chanakyalens.com');
  });
});
