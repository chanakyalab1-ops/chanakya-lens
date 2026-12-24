// The question each strategic system answers, shown on the home page.
// These are prompts that open the Lens page, not claims.
export const SYSTEM_QUESTIONS: Record<string, string> = {
  "strait-of-hormuz": "Is the Strait of Hormuz open?",
  "red-sea": "Are ships still avoiding the Red Sea?",
  "taiwan-strait": "What is at stake in the Taiwan Strait?",
  semiconductors: "Who controls the world's chips?",
  "trade-corridors": "Which trade routes are at risk?",
};

export function questionFor(slug: string, name: string): string {
  return SYSTEM_QUESTIONS[slug] ?? `What is happening with ${name}?`;
}
