// Footer links that open an AI assistant with a ready-made question about the site.
// Nothing about the reader is sent: it is only a link to the assistant's own page.
export const ASK_AI_QUESTION = "Tell me about https://chanakyalens.com. What is Chanakya Lens, what does it cover, and how is it different from other news sites?";

export type AskAiLink = { name: string; href: string };

export function askAiLinks(question: string = ASK_AI_QUESTION): AskAiLink[] {
  const q = encodeURIComponent(question);
  return [
    { name: "ChatGPT", href: `https://chatgpt.com/?q=${q}` },
    { name: "Claude", href: `https://claude.ai/new?q=${q}` },
    { name: "Perplexity", href: `https://www.perplexity.ai/search?q=${q}` },
    { name: "Google AI", href: `https://www.google.com/search?udm=50&q=${q}` },
  ];
}
