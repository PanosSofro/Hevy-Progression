import { hevyErrorResponse } from "@/lib/hevy";
import { getRoutineAnalysis } from "@/lib/routine-analysis";
import { getSessionUserIdOrNull } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: RouteContext<"/api/routines/[id]/suggestions">,
): Promise<Response> {
  const userId = await getSessionUserIdOrNull();
  if (!userId) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { id } = await context.params;
  if (!id) {
    return Response.json({ error: "Routine id is required" }, { status: 400 });
  }

  const url = new URL(request.url);
  const weeks = Number(url.searchParams.get("weeks") ?? 6);
  if (!Number.isInteger(weeks) || weeks < 4 || weeks > 8) {
    return Response.json(
      { error: "weeks must be an integer from 4 through 8" },
      { status: 400 },
    );
  }

  const cutoff = Date.now() - weeks * 7 * 24 * 60 * 60 * 1000;
  try {
    const analysis = await getRoutineAnalysis(userId, id, weeks, cutoff);
    return Response.json(analysis, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return hevyErrorResponse(error);
  }
}
