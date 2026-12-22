import { clearSession } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(): Promise<Response> {
  await clearSession();
  return Response.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
