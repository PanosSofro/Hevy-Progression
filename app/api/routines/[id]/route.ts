import { callHevyApi, hevyErrorResponse } from "@/lib/hevy";
import {
  recordRoutineChangeGates,
  saveRoutineBaselineIfMissing,
} from "@/lib/database";
import {
  applyObservedWorkingWeights,
  applyRoutineChanges,
  getLatestLoggedWorkingSetWeights,
  getRoutineExercisesWithChangedWeights,
  toHevyRoutineUpdate,
  type RoutineChange,
  type RoutineChangeAction,
} from "@/lib/routine-modifications";
import { getRecentWorkouts } from "@/lib/routine-analysis";
import { getSessionUserIdOrNull } from "@/lib/session";

export const runtime = "nodejs";

const ROUTINE_ACTIONS = ["progress", "plateau", "deload"] as const;
const MAX_ROUTINE_CHANGES = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/routines/[id]">,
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
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!isRecord(body)) {
    return Response.json(
      { error: "A valid routine change is required" },
      { status: 400 },
    );
  }

  let changes: RoutineChange[];
  if (Array.isArray(body.changes)) {
    if (
      body.changes.length === 0 ||
      body.changes.length > MAX_ROUTINE_CHANGES ||
      !body.changes.every(
        (change) =>
          isRecord(change) &&
          typeof change.exerciseTemplateId === "string" &&
          change.exerciseTemplateId.length > 0 &&
          typeof change.action === "string" &&
          (ROUTINE_ACTIONS as readonly string[]).includes(change.action),
      )
    ) {
      return Response.json(
        { error: "The routine changes list is invalid" },
        { status: 400 },
      );
    }
    changes = body.changes as RoutineChange[];
  } else if (
    typeof body.exerciseTemplateId === "string" &&
    body.exerciseTemplateId.length > 0 &&
    typeof body.action === "string" &&
    (ROUTINE_ACTIONS as readonly string[]).includes(body.action)
  ) {
    changes = [
      {
        exerciseTemplateId: body.exerciseTemplateId,
        action: body.action as RoutineChangeAction,
      },
    ];
  } else {
    return Response.json(
      { error: "A valid action and exerciseTemplateId are required" },
      { status: 400 },
    );
  }

  try {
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
        { status: 502 },
      );
    }

    const workoutHistory = await getRecentWorkouts(
      userId,
      Date.now() - 8 * 7 * 24 * 60 * 60 * 1000,
    );
    const sourceWithWeights = applyObservedWorkingWeights(
      source,
      getLatestLoggedWorkingSetWeights(source, workoutHistory),
    );
    const result = applyRoutineChanges(sourceWithWeights, changes);
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: 422 });
    }

    const updatePayload = toHevyRoutineUpdate(result.routine);
    if (!updatePayload.ok) {
      return Response.json({ error: updatePayload.error }, { status: 422 });
    }

    await saveRoutineBaselineIfMissing(userId, id, source);

    const updatedRoutine = await callHevyApi<unknown>(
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
      getRoutineExercisesWithChangedWeights(sourceWithWeights, result.routine),
    );

    return Response.json(
      {
        routine: updatedRoutine,
        modifications: result.modifications,
        adjustedSets: result.adjustedSets,
        removedSets: result.removedSets,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return hevyErrorResponse(error);
  }
}
