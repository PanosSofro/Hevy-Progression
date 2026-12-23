import "server-only";

import { getRoutineChangeGates, type RoutineChangeGate } from "@/lib/database";
import { callHevyApi, HevyApiError } from "@/lib/hevy";
import {
  analyzeProgression,
  type PerformanceObservation,
} from "@/lib/progression";
import {
  getExerciseName,
  getExerciseTemplateId,
  matchRoutineExerciseId,
} from "@/lib/hevy-exercise";
import {
  countTargetWeightWorkouts,
  REQUIRED_NEW_WEIGHT_WORKOUTS,
  type LoggedTargetWeightSet,
} from "@/lib/weight-exposure";
import {
  applyObservedWorkingWeights,
  applyRoutineChange,
  getLatestLoggedWorkingSetWeights,
  getRoutineWorkingSetWeights,
} from "@/lib/routine-modifications";

const WORKOUTS_PAGE_SIZE = 10;
const MAX_WORKOUT_PAGES = 50;

interface RoutineExercise {
  id: string;
  name: string;
  targetWeightsKg: number[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getId(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function isWarmupSet(set: Record<string, unknown>): boolean {
  const type =
    typeof set.type === "string"
      ? set.type
      : typeof set.set_type === "string"
        ? set.set_type
        : "";
  return set.is_warmup === true || type.toLowerCase().includes("warmup");
}

function workoutDate(workout: Record<string, unknown>): string | null {
  const rawDate =
    typeof workout.start_time === "string"
      ? workout.start_time
      : typeof workout.created_at === "string"
        ? workout.created_at
        : null;
  if (!rawDate) {
    return null;
  }

  const timestamp = Date.parse(rawDate);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function getRoutineExercises(payload: unknown): {
  routine: Record<string, unknown>;
  exercises: RoutineExercise[];
} {
  const routine =
    isRecord(payload) && isRecord(payload.routine) ? payload.routine : payload;
  if (!isRecord(routine) || !Array.isArray(routine.exercises)) {
    throw new HevyApiError("Hevy returned an invalid routine", 502);
  }

  const exercises = new Map<string, RoutineExercise>();
  for (const value of routine.exercises) {
    if (!isRecord(value)) {
      continue;
    }
    const id = getExerciseTemplateId(value);
    if (!id) {
      continue;
    }
    const targetWeightsKg = Array.isArray(value.sets)
      ? value.sets.flatMap((set) => {
          if (!isRecord(set) || isWarmupSet(set)) {
            return [];
          }
          const weight = setNumber(set.weight_kg);
          return weight !== null && weight > 0 ? [weight] : [];
        })
      : [];
    const current = exercises.get(id);
    exercises.set(id, {
      id,
      name: getExerciseName(value) ?? `Exercise ${id}`,
      targetWeightsKg: [
        ...new Set([...(current?.targetWeightsKg ?? []), ...targetWeightsKg]),
      ],
    });
  }

  return { routine, exercises: [...exercises.values()] };
}

export async function getRecentWorkouts(
  userId: string,
  cutoff: number,
): Promise<Record<string, unknown>[]> {
  const workouts = new Map<string, Record<string, unknown>>();

  for (let page = 1; page <= MAX_WORKOUT_PAGES; page += 1) {
    const response = await callHevyApi<unknown>(
      userId,
      `workouts?page=${page}&pageSize=${WORKOUTS_PAGE_SIZE}`,
    );
    if (!isRecord(response) || !Array.isArray(response.workouts)) {
      throw new HevyApiError("Hevy returned an invalid workout list", 502);
    }

    const pageWorkouts = response.workouts.filter(isRecord);
    if (pageWorkouts.length === 0) {
      break;
    }

    for (const [index, workout] of pageWorkouts.entries()) {
      const date = workoutDate(workout);
      if (!date || Date.parse(date) < cutoff) {
        continue;
      }

      const id = getId(workout.id) ?? `${page}-${index}`;
      workouts.set(id, workout);
    }

    const pageCount =
      typeof response.page_count === "number"
        ? response.page_count
        : typeof response.page_count === "string"
          ? Number(response.page_count)
          : null;
    if (pageCount !== null && Number.isFinite(pageCount) && page >= pageCount) {
      break;
    }

    const datedWorkouts = pageWorkouts
      .map(workoutDate)
      .filter((date): date is string => date !== null);
    if (
      datedWorkouts.length === pageWorkouts.length &&
      datedWorkouts.every((date) => Date.parse(date) < cutoff)
    ) {
      break;
    }

    if (page === MAX_WORKOUT_PAGES) {
      throw new HevyApiError(
        "Workout history pagination exceeded the supported limit",
        502,
      );
    }
  }

  return [...workouts.values()];
}

function setNumber(value: unknown): number | null {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(number) ? number : null;
}

function withRoutineWeightTargets<T extends { status: string }>(
  routine: Record<string, unknown>,
  exercise: RoutineExercise,
  progression: T,
) {
  const action =
    progression.status === "deload"
      ? "deload"
      : progression.status === "progressing" ||
          progression.status === "plateau"
        ? "progress"
        : null;
  const result = action
    ? applyRoutineChange(routine, exercise.id, action)
    : null;

  return {
    ...progression,
    currentWorkingWeightsKg: getRoutineWorkingSetWeights(routine, exercise.id),
    suggestedWorkingWeightsKg:
      result?.ok === true
        ? getRoutineWorkingSetWeights(result.routine, exercise.id)
        : null,
  };
}

function getBestSet(
  exercise: Record<string, unknown>,
): { estimated1RmKg: number; topLoadKg: number; reps: number } | null {
  if (!Array.isArray(exercise.sets)) {
    return null;
  }

  let best: { estimated1RmKg: number; topLoadKg: number; reps: number } | null =
    null;
  for (const value of exercise.sets) {
    if (!isRecord(value)) {
      continue;
    }
    if (isWarmupSet(value)) {
      continue;
    }

    const weight = setNumber(value.weight_kg);
    const reps = setNumber(value.reps);
    if (weight === null || reps === null || weight <= 0 || reps <= 0) {
      continue;
    }

    const estimate = weight * (1 + reps / 30);
    if (!best || estimate > best.estimated1RmKg) {
      best = { estimated1RmKg: estimate, topLoadKg: weight, reps };
    }
  }

  return best;
}

function getExerciseRecommendations(
  routine: Record<string, unknown>,
  exercises: RoutineExercise[],
  workouts: Record<string, unknown>[],
  cutoff: number,
  gates: RoutineChangeGate[],
) {
  const observationsById = new Map<string, PerformanceObservation[]>();
  const targetWeightLogsById = new Map<string, LoggedTargetWeightSet[]>();
  const gatesById = new Map(
    gates.map((gate) => [gate.exerciseTemplateId, gate]),
  );
  let workoutCount = 0;

  for (const [workoutIndex, workout] of workouts.entries()) {
    const date = workoutDate(workout);
    if (!date) {
      continue;
    }
    const loggedAt = Date.parse(date);
    const isInAnalysisWindow = loggedAt >= cutoff;
    if (isInAnalysisWindow) {
      workoutCount += 1;
    }

    if (!Array.isArray(workout.exercises)) {
      continue;
    }
    const workoutId = getId(workout.id) ?? `${date}-${workoutIndex}`;
    const bestSets = new Map<
      string,
      { estimated1RmKg: number; topLoadKg: number; reps: number }
    >();

    for (const value of workout.exercises) {
      if (!isRecord(value)) {
        continue;
      }
      const id = matchRoutineExerciseId(value, exercises);
      if (!id) {
        continue;
      }

      const gate = gatesById.get(id);
      if (gate && loggedAt >= gate.changedAt) {
        const loggedSets = Array.isArray(value.sets)
          ? value.sets.flatMap((set) => {
              if (!isRecord(set) || isWarmupSet(set)) {
                return [];
              }
              const weight = setNumber(set.weight_kg);
              const reps = setNumber(set.reps);
              return weight !== null && weight > 0 && reps !== null && reps > 0
                ? [{ workoutId, loggedAt, weightKg: weight }]
                : [];
            })
          : [];
        const logs = targetWeightLogsById.get(id) ?? [];
        logs.push(...loggedSets);
        targetWeightLogsById.set(id, logs);
      }

      if (isInAnalysisWindow) {
        const bestSet = getBestSet(value);
        const current = bestSets.get(id);
        if (
          bestSet &&
          (!current || bestSet.estimated1RmKg > current.estimated1RmKg)
        ) {
          bestSets.set(id, bestSet);
        }
      }
    }

    if (!isInAnalysisWindow) {
      continue;
    }

    for (const [id, bestSet] of bestSets) {
      const observations = observationsById.get(id) ?? [];
      observations.push({ date, ...bestSet });
      observationsById.set(id, observations);
    }
  }

  return {
    workoutCount,
    exercises: exercises.map((exercise) => {
      const progression = analyzeProgression(
        observationsById.get(exercise.id) ?? [],
      );
      const gate = gatesById.get(exercise.id);
      if (!gate || exercise.targetWeightsKg.length === 0) {
        return {
          exerciseTemplateId: exercise.id,
          name: exercise.name,
          ...withRoutineWeightTargets(routine, exercise, progression),
        };
      }

      const newWeightWorkoutCount = countTargetWeightWorkouts(
        targetWeightLogsById.get(exercise.id) ?? [],
        gate.changedAt,
        exercise.targetWeightsKg,
      );
      if (newWeightWorkoutCount >= REQUIRED_NEW_WEIGHT_WORKOUTS) {
        return {
          exerciseTemplateId: exercise.id,
          name: exercise.name,
          ...withRoutineWeightTargets(routine, exercise, progression),
        };
      }

      const remaining =
        REQUIRED_NEW_WEIGHT_WORKOUTS - newWeightWorkoutCount;
      return {
        exerciseTemplateId: exercise.id,
        name: exercise.name,
        ...withRoutineWeightTargets(routine, exercise, {
          ...progression,
          status: "awaiting_new_weight" as const,
          recommendation: `Log this exercise at its current working weight in ${remaining} more separate workout${remaining === 1 ? "" : "s"} before another change is suggested.`,
          newWeightWorkoutCount,
          requiredNewWeightWorkouts: REQUIRED_NEW_WEIGHT_WORKOUTS,
        }),
      };
    }),
  };
}

export async function getRoutineAnalysis(
  userId: string,
  routineId: string,
  weeks: number,
  cutoff: number,
  workouts?: Record<string, unknown>[],
) {
  const routineResponse = await callHevyApi<unknown>(
    userId,
    `routines/${encodeURIComponent(routineId)}`,
  );
  const { routine: sourceRoutine } = getRoutineExercises(routineResponse);
  const gates = await getRoutineChangeGates(userId, routineId);
  const earliestGate =
    gates.length > 0
      ? Math.min(...gates.map((gate) => gate.changedAt))
      : cutoff;
  const workoutHistory =
    workouts ?? (await getRecentWorkouts(userId, Math.min(cutoff, earliestGate)));
  const latestLoggedWeights = getLatestLoggedWorkingSetWeights(
    sourceRoutine,
    workoutHistory,
  );
  const routineWithWeights = applyObservedWorkingWeights(
    sourceRoutine,
    latestLoggedWeights,
  );
  const { routine, exercises } = getRoutineExercises(routineWithWeights);
  const analysis = getExerciseRecommendations(
    routine,
    exercises,
    workoutHistory,
    cutoff,
    gates,
  );

  return {
    routine: {
      id: routineId,
      title: typeof routine.title === "string" ? routine.title : "Routine",
    },
    weeks,
    estimated1RmMethod: "Epley",
    unit: "kg",
    ...analysis,
  };
}
