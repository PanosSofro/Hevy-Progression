import {
  getRoutineBaseline,
  hasRoutineBaseline,
  recordRoutineChangeGates,
  saveRoutineBaselineIfMissing,
} from "@/lib/database";
import { callHevyApi, hevyErrorResponse } from "@/lib/hevy";
import {
  getRoutineExercisesWithChangedWeights,
  toHevyRoutineUpdate,
} from "@/lib/routine-modifications";
import { getSessionUserIdOrNull } from "@/lib/session";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(
  _request: Request,
  context: RouteContext,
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
    return Response.json(
      { error: "Routine id is required" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    if (!(await hasRoutineBaseline(userId, id))) {
      const sourceResponse = await callHevyApi<unknown>(
        userId,
        `routines/${encodeURIComponent(id)}`,
      );
      const source =
        isRecord(sourceResponse) && isRecord(sourceResponse.routine)
          ? sourceResponse.routine
          : sourceResponse;
      if (!isRecord(source)) {
        return Response.json(
          { error: "Hevy returned an invalid routine" },
          { status: 502, headers: { "Cache-Control": "no-store" } },
        );
      }

      const updatePayload = toHevyRoutineUpdate(source);
      if (!updatePayload.ok) {
        return Response.json(
          { error: updatePayload.error },
          { status: 502, headers: { "Cache-Control": "no-store" } },
        );
      }
      await saveRoutineBaselineIfMissing(userId, id, source);
    }

    return Response.json(
      { available: await hasRoutineBaseline(userId, id) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return hevyErrorResponse(error);
  }
}

export async function POST(
  _request: Request,
  context: RouteContext,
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
    return Response.json(
      { error: "Routine id is required" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const baseline = await getRoutineBaseline(userId, id);
  if (!baseline) {
    return Response.json(
      { error: "No saved restore point exists for this routine." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const updatePayload = toHevyRoutineUpdate(baseline);
  if (!updatePayload.ok) {
    return Response.json(
      { error: updatePayload.error },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const currentResponse = await callHevyApi<unknown>(
      userId,
      `routines/${encodeURIComponent(id)}`,
    );
    const currentRoutine =
      isRecord(currentResponse) && isRecord(currentResponse.routine)
        ? currentResponse.routine
        : currentResponse;
    if (!isRecord(currentRoutine)) {
      return Response.json(
        { error: "Hevy returned an invalid routine" },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }

    const routine = await callHevyApi<unknown>(
      userId,
      `routines/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatePayload.body),
      },
    );
    await recordRoutineChangeGates(
      userId,
      id,
      getRoutineExercisesWithChangedWeights(currentRoutine, baseline),
    );

    return Response.json(
      { routine },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return hevyErrorResponse(error);
  }
}
