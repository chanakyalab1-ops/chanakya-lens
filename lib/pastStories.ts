import type { supabaseServer } from "./supabase-server";
import type { PastStory } from "./research";

// Recent published stories, as background for a new draft. Drafting still works
// without them, so a failed read just means no background.
export async function loadPastStories(supabase: ReturnType<typeof supabaseServer>, days = 90): Promise<PastStory[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("stories")
    .select("slug, headline, dek, created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1000);
  return ((data ?? []) as { slug: string; headline: string; dek: string | null; created_at: string }[]).map((s) => ({
    slug: s.slug,
    headline: s.headline,
    dek: s.dek,
    publishedAt: s.created_at,
  }));
}
