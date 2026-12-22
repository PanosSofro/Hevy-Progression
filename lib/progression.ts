export interface PerformanceObservation {
  date: string;
  estimated1RmKg: number;
  topLoadKg: number;
  reps: number;
}

export type ProgressionStatus =
  | "progressing"
  | "plateau"
  | "deload"
  | "insufficient_data";

export interface ExerciseProgression {
  status: ProgressionStatus;
  exposureCount: number;
  firstEstimated1RmKg: number | null;
  latestEstimated1RmKg: number | null;
  changePercent: number | null;
  latestDate: string | null;
  recommendation: string;
}

function rounded(value: number): number {
  return Math.round(value * 10) / 10;
}

export function analyzeProgression(
  input: PerformanceObservation[],
): ExerciseProgression {
  const observations = [...input].sort(
    (left, right) => Date.parse(left.date) - Date.parse(right.date),
  );
  const exposureCount = observations.length;
  const first = observations[0];
  const latest = observations[exposureCount - 1];

  if (exposureCount < 3) {
    return {
      status: "insufficient_data",
      exposureCount,
      firstEstimated1RmKg: first ? rounded(first.estimated1RmKg) : null,
      latestEstimated1RmKg: latest ? rounded(latest.estimated1RmKg) : null,
      changePercent: null,
      latestDate: latest?.date ?? null,
      recommendation: exposureCount
        ? "Log at least 3 trackable sessions for this exercise before drawing a trend."
        : "No matching weighted sets were found in this time window. Check the selected date range and that the exercise was logged with weight and reps.",
    };
  }

  const previous = observations[exposureCount - 2];
  const beforePrevious = observations[exposureCount - 3];
  const hasTwoFivePercentDeclines =
    previous.estimated1RmKg <= beforePrevious.estimated1RmKg * 0.95 &&
    latest.estimated1RmKg <= previous.estimated1RmKg * 0.95;
  const changePercent =
    ((latest.estimated1RmKg - first.estimated1RmKg) /
      first.estimated1RmKg) *
    100;

  if (hasTwoFivePercentDeclines) {
    return {
      status: "deload",
      exposureCount,
      firstEstimated1RmKg: rounded(first.estimated1RmKg),
      latestEstimated1RmKg: rounded(latest.estimated1RmKg),
      changePercent: rounded(changePercent),
      latestDate: latest.date,
      recommendation:
        "Deload candidate: for one week, reduce working loads by 5–10% and hard sets by about one-third, then build back gradually.",
    };
  }

  const lastThree = observations.slice(-3);
  const recentChange =
    (latest.estimated1RmKg - lastThree[0].estimated1RmKg) /
    lastThree[0].estimated1RmKg;

  if (recentChange >= 0.02) {
    return {
      status: "progressing",
      exposureCount,
      firstEstimated1RmKg: rounded(first.estimated1RmKg),
      latestEstimated1RmKg: rounded(latest.estimated1RmKg),
      changePercent: rounded(changePercent),
      latestDate: latest.date,
      recommendation:
        "Progress is continuing. Prioritize a small load increase of about 2–5% while keeping your current rep targets the same.",
    };
  }

  return {
    status: "plateau",
    exposureCount,
    firstEstimated1RmKg: rounded(first.estimated1RmKg),
    latestEstimated1RmKg: rounded(latest.estimated1RmKg),
    changePercent: rounded(changePercent),
    latestDate: latest.date,
    recommendation:
      "No meaningful gain across the last 3 sessions, but no deload signal yet. Try a small load increase of about 2.5% while keeping your current rep targets the same, then reassess after your next sessions.",
  };
}
