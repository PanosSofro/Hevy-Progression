export interface LoggedTargetWeightSet {
  workoutId: string;
  loggedAt: number;
  weightKg: number;
}

export const REQUIRED_NEW_WEIGHT_WORKOUTS = 2;

export function countTargetWeightWorkouts(
  sets: LoggedTargetWeightSet[],
  changedAt: number,
  targetWeightsKg: number[],
): number {
  const workoutIds = new Set<string>();

  for (const set of sets) {
    if (
      set.loggedAt < changedAt ||
      !Number.isFinite(set.weightKg) ||
      set.weightKg <= 0
    ) {
      continue;
    }

    const matchesTarget = targetWeightsKg.some((targetWeight) => {
      if (!Number.isFinite(targetWeight) || targetWeight <= 0) {
        return false;
      }
      const tolerance = Math.max(0.1, targetWeight * 0.005);
      return Math.abs(set.weightKg - targetWeight) <= tolerance;
    });

    if (matchesTarget) {
      workoutIds.add(set.workoutId);
    }
  }

  return workoutIds.size;
}
