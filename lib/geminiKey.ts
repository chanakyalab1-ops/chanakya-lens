// The Gemini key. The newer GEMINI_API_KEY2 (any capitalisation) wins so a
// replacement key can be added without deleting the old one; the original name is the fallback.
export function geminiKey(env: Record<string, string | undefined> = process.env): string | undefined {
  return env.GEMINI_API_KEY2 || env.gemini_api_key2 || env.GEMINI_API_KEY || undefined;
}
