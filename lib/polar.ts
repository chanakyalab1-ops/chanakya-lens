import { createPolar } from "@polar-sh/sdk/2026-10";

// Polar (merchant of record). Server-only: reads secrets from the environment.
//   POLAR_ACCESS_TOKEN    organization access token (Vercel env, never in code)
//   POLAR_WEBHOOK_SECRET  signing secret of the webhook endpoint
//   POLAR_SERVER          "production" (default) or "sandbox"
let client: ReturnType<typeof createPolar> | null = null;

export function polarClient() {
  if (client) return client;
  const accessToken = process.env.POLAR_ACCESS_TOKEN;
  if (!accessToken) throw new Error("Missing POLAR_ACCESS_TOKEN env var.");
  client = createPolar({ accessToken, environment: process.env.POLAR_SERVER === "sandbox" ? "sandbox" : "production" });
  return client;
}
