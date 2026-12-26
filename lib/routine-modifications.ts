import {
  getExerciseName,
  getExerciseTemplateId,
  matchRoutineExerciseId,
} from "@/lib/hevy-exercise";

export type RoutineChangeAction = "progress" | "plateau" | "deload";

export interface RoutineChange {
  exerciseTemplateId: string;
  action: RoutineChangeAction;
}

export type RoutineModificationResult =
  | {
      ok: true;
      routine: Record<string, unknown>;
      exerciseName: string;
      adjustedSets: number;
      removedSets: number;
    }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function positiveNumber(value: unknown): number | null {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function isWarmup(set: Record<string, unknown>): boolean {
  const type =
    typeof set.type === "string"
      ? set.type
      : typeof set.set_type === "string"
        ? set.set_type
        : "";
  return set.is_warmup === true || type.toLowerCase().includes("warmup");
}

function adjustedWeight(weight: number, factor: number): number {
  return Math.round(weight * factor * 10) / 10;
}

function nextDumbbellWeight(weight: number): number {
  if (weight < 10) {
    return Math.min(10, Math.floor(weight) + 1);
  }

  return 10 + (Math.floor((weight - 10) / 2.5) + 1) * 2.5;
}

function getExerciseEquipmentText(exercise: Record<string, unknown>): string {
  const values = [exercise, exercise.exercise_template].flatMap((source) => {
    if (!isRecord(source)) {
      return [];
    }
    return ["equipment", "equipment_type", "equipment_category"]
      .flatMap((key) => {
        const value = source[key];
        return typeof value === "string"
          ? [value]
          : Array.isArray(value)
            ? value.filter((item): item is string => typeof item === "string")
            : [];
      });
  });
  return [getExerciseName(exercise) ?? "", ...values].join(" ").toLowerCase();
}

function getEquipmentWeightIncrease(
  exercise: Record<string, unknown>,
): number | null {
  const equipment = getExerciseEquipmentText(exercise);
  if (/dumbbell|\bdb\b/.test(equipment)) {
    return null;
  }
  if (/cable/.test(equipment)) {
    return 2.5;
  }
  if (/plate|barbell/.test(equipment)) {
    return 1;
  }
  if (/machine|smith/.test(equipment)) {
    return 2;
  }
  return null;
}

function getRoutineWorkingWeightsByExercise(
  routine: Record<string, unknown>,
): Map<string, number[]> {
  const weightsByExercise = new Map<string, number[]>();
  if (!Array.isArray(routine.exercises)) {
    return weightsByExercise;
  }

  for (const exercise of routine.exercises) {
    if (!isRecord(exercise) || !Array.isArray(exercise.sets)) {
      continue;
    }
    const exerciseTemplateId = getExerciseTemplateId(exercise);
    if (!exerciseTemplateId) {
      continue;
    }

    const weights = weightsByExercise.get(exerciseTemplateId) ?? [];
    for (const set of exercise.sets) {
      if (!isRecord(set) || isWarmup(set)) {
        continue;
      }
      const weight = positiveNumber(set.weight_kg);
      if (weight !== null) {
        weights.push(weight);
      }
    }
    weightsByExercise.set(exerciseTemplateId, weights);
  }
  return weightsByExercise;
}

export function getRoutineWorkingSetWeights(
  routine: Record<string, unknown>,
  exerciseTemplateId: string,
): number[] {
  return getRoutineWorkingWeightsByExercise(routine).get(exerciseTemplateId) ?? [];
}

export function getLatestLoggedWorkingSetWeights(
  routine: Record<string, unknown>,
  workouts: Record<string, unknown>[],
): Map<string, number[]> {
  const routineExercises = Array.isArray(routine.exercises)
    ? routine.exercises.flatMap((exercise) => {
        if (!isRecord(exercise)) {
          return [];
        }
        const id = getExerciseTemplateId(exercise);
        const name = getExerciseName(exercise);
        return id ? [{ id, name: name ?? `Exercise ${id}` }] : [];
      })
    : [];
  const latestByExercise = new Map<
    string,
    { loggedAt: number; weights: number[] }
  >();

  for (const workout of workouts) {
    const rawDate =
      typeof workout.start_time === "string"
        ? workout.start_time
        : typeof workout.created_at === "string"
          ? workout.created_at
          : null;
    const loggedAt = rawDate ? Date.parse(rawDate) : Number.NaN;
    if (
      !Number.isFinite(loggedAt) ||
      !Array.isArray(workout.exercises)
    ) {
      continue;
    }

    const workoutWeights = new Map<string, number[]>();
    for (const exercise of workout.exercises) {
      if (!isRecord(exercise)) {
        continue;
      }
      const exerciseTemplateId = matchRoutineExerciseId(
        exercise,
        routineExercises,
      );
      if (!exerciseTemplateId || !Array.isArray(exercise.sets)) {
        continue;
      }

      const weights = workoutWeights.get(exerciseTemplateId) ?? [];
      for (const set of exercise.sets) {
        if (!isRecord(set) || isWarmup(set)) {
          continue;
        }
        const weight = positiveNumber(set.weight_kg);
        if (weight !== null) {
          weights.push(weight);
        }
      }
      if (weights.length > 0) {
        workoutWeights.set(exerciseTemplateId, weights);
      }
    }

    for (const [exerciseTemplateId, weights] of workoutWeights) {
      const previous = latestByExercise.get(exerciseTemplateId);
      if (!previous || loggedAt >= previous.loggedAt) {
        latestByExercise.set(exerciseTemplateId, { loggedAt, weights });
      }
    }
  }

  return new Map(
    [...latestByExercise].map(([exerciseTemplateId, entry]) => [
      exerciseTemplateId,
      entry.weights,
    ]),
  );
}

export function applyObservedWorkingWeights(
  routine: Record<string, unknown>,
  loggedWeightsByExercise: ReadonlyMap<string, number[]>,
): Record<string, unknown> {
  if (!Array.isArray(routine.exercises)) {
    return routine;
  }

  let routineChanged = false;
  const exercises = routine.exercises.map((exercise) => {
    if (!isRecord(exercise) || !Array.isArray(exercise.sets)) {
      return exercise;
    }
    const exerciseTemplateId = getExerciseTemplateId(exercise);
    const loggedWeights = exerciseTemplateId
      ? loggedWeightsByExercise.get(exerciseTemplateId)
      : undefined;
    if (!loggedWeights?.length) {
      return exercise;
    }

    let workingSetIndex = 0;
    let exerciseChanged = false;
    const sets = exercise.sets.map((set) => {
      if (!isRecord(set) || isWarmup(set)) {
        return set;
      }
      const fallbackWeight =
        loggedWeights[Math.min(workingSetIndex, loggedWeights.length - 1)];
      workingSetIndex += 1;
      if (positiveNumber(set.weight_kg) !== null || fallbackWeight === undefined) {
        return set;
      }
      exerciseChanged = true;
      return { ...set, weight_kg: fallbackWeight };
    });

    if (!exerciseChanged) {
      return exercise;
    }
    routineChanged = true;
    return { ...exercise, sets };
  });

  return routineChanged ? { ...routine, exercises } : routine;
}

function getWorkingWeightsByExercise(
  routine: Record<string, unknown>,
): Map<string, number[]> {
  const weightsByExercise = getRoutineWorkingWeightsByExercise(routine);
  for (const [exerciseTemplateId, weights] of weightsByExercise) {
    weightsByExercise.set(
      exerciseTemplateId,
      [...new Set(weights)].sort((left, right) => left - right),
    );
  }
  return weightsByExercise;
}

export function getRoutineExercisesWithChangedWeights(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): string[] {
  const beforeWeights = getWorkingWeightsByExercise(before);
  const afterWeights = getWorkingWeightsByExercise(after);
  const changed: string[] = [];

  for (const [exerciseTemplateId, nextWeights] of afterWeights) {
    if (nextWeights.length === 0) {
      continue;
    }
    const previousWeights = beforeWeights.get(exerciseTemplateId) ?? [];
    if (
      previousWeights.length !== nextWeights.length ||
      nextWeights.some(
        (weight, index) => Math.abs(weight - previousWeights[index]) > 0.05,
      )
    ) {
      changed.push(exerciseTemplateId);
    }
  }

  return changed;
}

export function applyRoutineChange(
  source: Record<string, unknown>,
  exerciseTemplateId: string,
  action: RoutineChangeAction,
): RoutineModificationResult {
  if (!Array.isArray(source.exercises)) {
    return { ok: false, error: "The routine does not contain editable exercises." };
  }

  const matchingExercises = source.exercises.filter(
    (exercise) =>
      isRecord(exercise) &&
      getExerciseTemplateId(exercise) === exerciseTemplateId,
  );
  if (matchingExercises.length === 0) {
    return {
      ok: false,
      error: "That exercise is no longer part of the selected routine.",
    };
  }

  let adjustedSets = 0;
  let removedSets = 0;
  const matchedExercise = matchingExercises[0];
  const equipmentIncrease =
    action !== "deload" && isRecord(matchedExercise)
      ? getEquipmentWeightIncrease(matchedExercise)
      : null;
  const useDumbbellIncrements =
    action !== "deload" &&
    isRecord(matchedExercise) &&
    /dumbbell|\bdb\b/.test(getExerciseEquipmentText(matchedExercise));
  const updatedExercises = source.exercises.map((exercise) => {
    if (
      !isRecord(exercise) ||
      getExerciseTemplateId(exercise) !== exerciseTemplateId ||
      !Array.isArray(exercise.sets)
    ) {
      return exercise;
    }

    const workingSets = exercise.sets
      .map((set, index) => ({ set, index }))
      .filter(({ set }) => isRecord(set) && !isWarmup(set));
    const setsToRemove = new Set<number>();
    if (action === "deload" && workingSets.length > 1) {
      const removeCount = Math.min(
        workingSets.length - 1,
        Math.max(1, Math.round(workingSets.length / 3)),
      );
      for (const { index } of workingSets.slice(-removeCount)) {
        setsToRemove.add(index);
      }
    }

    const updatedSets = exercise.sets.flatMap((set, index) => {
      if (setsToRemove.has(index)) {
        removedSets += 1;
        return [];
      }
      if (!isRecord(set) || isWarmup(set)) {
        return [set];
      }

      const weight = positiveNumber(set.weight_kg);
      if (weight === null) {
        return [set];
      }
      const nextWeight =
        action === "deload"
          ? adjustedWeight(weight, 0.925)
          : useDumbbellIncrements
            ? nextDumbbellWeight(weight)
            : equipmentIncrease !== null
              ? Math.round((weight + equipmentIncrease) * 10) / 10
            : adjustedWeight(weight, 1.025);
      if (nextWeight === weight) {
        return [set];
      }
      adjustedSets += 1;
      return [{ ...set, weight_kg: nextWeight }];
    });

    return { ...exercise, sets: updatedSets };
  });

  if (adjustedSets === 0 && removedSets === 0) {
    return {
      ok: false,
      error: "No working sets with a load were available to update.",
    };
  }

  return {
    ok: true,
    routine: { ...source, exercises: updatedExercises },
    exerciseName: getExerciseName(matchedExercise) ?? "exercise",
    adjustedSets,
    removedSets,
  };
}

export function applyRoutineChanges(
  source: Record<string, unknown>,
  changes: RoutineChange[],
) {
  if (changes.length === 0) {
    return { ok: false as const, error: "No routine changes were provided." };
  }

  const seenExerciseIds = new Set<string>();
  let routine = source;
  let adjustedSets = 0;
  let removedSets = 0;
  const modifications: {
    exerciseTemplateId: string;
    exerciseName: string;
    action: RoutineChangeAction;
    adjustedSets: number;
    removedSets: number;
  }[] = [];

  for (const change of changes) {
    if (seenExerciseIds.has(change.exerciseTemplateId)) {
      return {
        ok: false as const,
        error: "A routine change lists the same exercise more than once.",
      };
    }
    seenExerciseIds.add(change.exerciseTemplateId);

    const result = applyRoutineChange(
      routine,
      change.exerciseTemplateId,
      change.action,
    );
    if (!result.ok) {
      return result;
    }
    routine = result.routine;
    adjustedSets += result.adjustedSets;
    removedSets += result.removedSets;
    modifications.push({
      exerciseTemplateId: change.exerciseTemplateId,
      exerciseName: result.exerciseName,
      action: change.action,
      adjustedSets: result.adjustedSets,
      removedSets: result.removedSets,
    });
  }

  return {
    ok: true as const,
    routine,
    adjustedSets,
    removedSets,
    modifications,
  };
}

function pickFields(
  source: Record<string, unknown>,
  keys: string[],
): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in source) {
      picked[key] = source[key];
    }
  }
  return picked;
}

export type HevyRoutineUpdateResult =
  | { ok: true; body: { routine: Record<string, unknown> } }
  | { ok: false; error: string };

export function toHevyRoutineUpdate(
  routine: Record<string, unknown>,
): HevyRoutineUpdateResult {
  if (!Array.isArray(routine.exercises)) {
    return { ok: false, error: "The routine exercise list is invalid." };
  }

  const writableRoutine = pickFields(routine, ["title", "folder_id", "notes"]);
  const writableExercises: Record<string, unknown>[] = [];
  for (const exercise of routine.exercises) {
    if (!isRecord(exercise) || !Array.isArray(exercise.sets)) {
      return {
        ok: false,
        error: "An exercise in the routine has invalid set data.",
      };
    }

    const exerciseTemplateId = getExerciseTemplateId(exercise);
    if (!exerciseTemplateId) {
      return {
        ok: false,
        error: "An exercise in the routine is missing its template ID.",
      };
    }

    const writableExercise = pickFields(exercise, [
      "superset_id",
      "rest_seconds",
    ]);
    writableExercise.exercise_template_id = exerciseTemplateId;
    if (Array.isArray(exercise.pinned_notes)) {
      const pinnedNotes: { content: string }[] = [];
      for (const note of exercise.pinned_notes) {
        if (!isRecord(note) || typeof note.content !== "string") {
          return {
            ok: false,
            error: "An exercise note in the routine is invalid.",
          };
        }
        pinnedNotes.push({ content: note.content });
      }
      writableExercise.pinned_notes = pinnedNotes;
    } else if ("notes" in exercise) {
      writableExercise.notes = exercise.notes;
    }

    const writableSets: Record<string, unknown>[] = [];
    for (const set of exercise.sets) {
      if (!isRecord(set)) {
        return {
          ok: false,
          error: "A set in the routine is invalid.",
        };
      }
      const writableSet = pickFields(set, [
        "type",
        "weight_kg",
        "reps",
        "distance_meters",
        "duration_seconds",
        "custom_metric",
      ]);
      if ("rep_range" in set) {
        if (set.rep_range === null) {
          writableSet.rep_range = null;
        } else if (isRecord(set.rep_range)) {
          writableSet.rep_range = pickFields(set.rep_range, ["start", "end"]);
        } else {
          return {
            ok: false,
            error: "A set rep range in the routine is invalid.",
          };
        }
      }
      writableSets.push(writableSet);
    }

    writableExercise.sets = writableSets;
    writableExercises.push(writableExercise);
  }

  writableRoutine.exercises = writableExercises;
  return { ok: true, body: { routine: writableRoutine } };
}
