import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/supabase-user";
import { isOwnerEmail } from "@/lib/memberAccess";
import { geminiKey } from "@/lib/geminiKey";
import { maskKey } from "@/lib/maskKey";

// Owner only. Says which Gemini key settings exist (last 4 characters only), which
// one the site uses, and whether that key can do a plain call and a search call.
// Never prints a full key. Saves nothing.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function probe(key: string, model: string, search: boolean): Promise<string> {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      signal: AbortSignal.timeout(40_000),
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "Reply with the single word: ok" }] }],
        generationConfig: { maxOutputTokens: 20 },
        ...(search ? { tools: [{ googleSearch: {} }] } : {}),
      }),
    });
    if (res.ok) return "OK (200)";
    const body = await res.text().catch(() => "");
    let msg = "";
    try { msg = (JSON.parse(body)?.error?.message as string) ?? ""; } catch { /* not json */ }
    return `FAILED ${res.status}${msg ? `: ${msg.slice(0, 160)}` : ""}`;
  } catch (e) {
    return `FAILED: ${e instanceof Error ? e.message.slice(0, 100) : "no answer"}`;
  }
}

export async function GET() {
  const user = await getSessionUser();
  if (!user || !isOwnerEmail(user.email)) return new NextResponse("Not found", { status: 404 });

  const used = geminiKey();
  const usedName = process.env.GEMINI_API_KEY2 ? "GEMINI_API_KEY2" : process.env.gemini_api_key2 ? "gemini_api_key2" : process.env.GEMINI_API_KEY ? "GEMINI_API_KEY" : "none";
  const models = ["gemini-flash-lite-latest", "gemini-flash-latest"];
  const lines: string[] = [];
  lines.push("Gemini key check (owner only; full keys are never shown)", "");
  lines.push(`GEMINI_API_KEY2:  ${maskKey(process.env.GEMINI_API_KEY2)}`);
  lines.push(`gemini_api_key2:  ${maskKey(process.env.gemini_api_key2)}`);
  lines.push(`GEMINI_API_KEY:   ${maskKey(process.env.GEMINI_API_KEY)}`, "");
  lines.push(`The site uses: ${usedName}`, "");
  if (!used) {
    lines.push("No Gemini key is set, so nothing to test.");
  } else {
    for (const m of models) {
      lines.push(`${m}`);
      lines.push(`  plain text:           ${await probe(used, m, false)}`);
      lines.push(`  with Google search:   ${await probe(used, m, true)}`);
    }
  }
  lines.push("", "Match the last 4 characters against the keys at aistudio.google.com/apikey to see which project each belongs to.");
  return new NextResponse(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
