export interface RoutineExerciseReference {
  id: string;
  name: string;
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

export function getExerciseTemplateId(value: unknown): string | null {
  if (!isRecord(value)) {
    return null;
  }

  const directId = getId(value.exercise_template_id);
  if (directId) {
    return directId;
  }

  return isRecord(value.exercise_template)
    ? getId(value.exercise_template.id)
    : null;
}

export function getExerciseName(value: unknown): string | null {
  if (!isRecord(value)) {
    return null;
  }

  for (const key of ["title", "name", "exercise_name", "exercise_template_name"]) {
    if (typeof value[key] === "string" && value[key].trim()) {
      return value[key].trim();
    }
  }

  if (isRecord(value.exercise_template)) {
    for (const key of ["title", "name"]) {
      const name = value.exercise_template[key];
      if (typeof name === "string" && name.trim()) {
        return name.trim();
      }
    }
  }

  return null;
}

function normalizeExerciseName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function matchRoutineExerciseId(
  workoutExercise: unknown,
  routineExercises: RoutineExerciseReference[],
): string | null {
  const templateId = getExerciseTemplateId(workoutExercise);
  if (templateId && routineExercises.some((exercise) => exercise.id === templateId)) {
    return templateId;
  }

  const name = getExerciseName(workoutExercise);
  if (!name) {
    return null;
  }

  const normalizedName = normalizeExerciseName(name);
  const matches = routineExercises.filter(
    (exercise) => normalizeExerciseName(exercise.name) === normalizedName,
  );
  return matches.length === 1 ? matches[0].id : null;
}
