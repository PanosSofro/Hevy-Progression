import assert from "node:assert/strict";
import test from "node:test";
import {
  applyObservedWorkingWeights,
  applyRoutineChange,
  applyRoutineChanges,
  getLatestLoggedWorkingSetWeights,
  getRoutineExercisesWithChangedWeights,
  getRoutineWorkingSetWeights,
  toHevyRoutineUpdate,
} from "./routine-modifications";

const sourceRoutine = {
  title: "Upper body",
  exercises: [
    {
      exercise_template_id: "pec-deck",
      title: "Pec Deck",
      sets: [
        { type: "warmup", reps: 12, weight_kg: 10 },
        { type: "normal", reps: 10, weight_kg: 40 },
        { type: "normal", reps: 10, weight_kg: 40 },
        { type: "normal", reps: 8, weight_kg: 45 },
      ],
    },
    {
      exercise_template_id: "row",
      title: "Row",
      sets: [{ type: "normal", reps: 10, weight_kg: 35 }],
    },
  ],
};

test("progression updates only target working-set loads and preserves source", () => {
  const result = applyRoutineChange(sourceRoutine, "pec-deck", "progress");

  assert.equal(result.ok, true);
  if (!result.ok) return;
  const exercises = result.routine.exercises as {
    exercise_template_id: string;
    sets: Array<Record<string, unknown>>;
  }[];
  assert.equal(exercises[0].sets[0].weight_kg, 10);
  assert.equal(exercises[0].sets[1].weight_kg, 41);
  assert.equal(exercises[1].sets[0].weight_kg, 35);
  assert.equal(sourceRoutine.exercises[0].sets[1].weight_kg, 40);
});

test("plateau increases working-set loads while preserving reps", () => {
  const result = applyRoutineChange(sourceRoutine, "pec-deck", "plateau");

  assert.equal(result.ok, true);
  if (!result.ok) return;
  const exercises = result.routine.exercises as {
    exercise_template_id: string;
    sets: Array<Record<string, unknown>>;
  }[];
  assert.equal(exercises[0].sets[0].reps, 12);
  assert.equal(exercises[0].sets[1].weight_kg, 41);
  assert.equal(exercises[0].sets[1].reps, 10);
  assert.equal(exercises[0].sets[3].weight_kg, 46.1);
  assert.equal(exercises[0].sets[3].reps, 8);
});

test("plateau preserves rep ranges while increasing the working-set load", () => {
  const routine = {
    exercises: [
      {
        exercise_template_id: "pec-deck",
        title: "Pec Deck",
        sets: [
          {
            type: "normal",
            weight_kg: 40,
            rep_range: { start: 8, end: 12 },
          },
        ],
      },
    ],
  };
  const result = applyRoutineChange(routine, "pec-deck", "plateau");

  assert.equal(result.ok, true);
  if (!result.ok) return;
  const exercises = result.routine.exercises as {
    sets: Array<Record<string, unknown>>;
  }[];
  assert.equal(exercises[0].sets[0].weight_kg, 41);
  assert.deepEqual(exercises[0].sets[0].rep_range, { start: 8, end: 12 });
});

test("reports the exact current and suggested working-set weights", () => {
  const result = applyRoutineChange(sourceRoutine, "pec-deck", "progress");

  assert.deepEqual(
    getRoutineWorkingSetWeights(sourceRoutine, "pec-deck"),
    [40, 40, 45],
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(
    getRoutineWorkingSetWeights(result.routine, "pec-deck"),
    [41, 41, 46.1],
  );
});

test("uses the latest logged working weights when routine weights are unset", () => {
  const routine = {
    exercises: [
      {
        exercise_template_id: "pec-deck",
        title: "Pec Deck",
        sets: [
          { type: "warmup", reps: 12, weight_kg: 10 },
          { type: "normal", reps: 10 },
          { type: "normal", reps: 8 },
        ],
      },
    ],
  };
  const workouts = [
    {
      start_time: "2026-01-10T10:00:00Z",
      exercises: [
        {
          exercise_template_id: "pec-deck",
          sets: [
            { type: "normal", reps: 10, weight_kg: 30 },
            { type: "normal", reps: 8, weight_kg: 30 },
          ],
        },
      ],
    },
    {
      start_time: "2026-01-17T10:00:00Z",
      exercises: [
        {
          exercise_template_id: "pec-deck",
          sets: [
            { type: "normal", reps: 10, weight_kg: 40 },
            { type: "normal", reps: 8, weight_kg: 42.5 },
          ],
        },
      ],
    },
  ];
  const loggedWeights = getLatestLoggedWorkingSetWeights(routine, workouts);
  const routineWithWeights = applyObservedWorkingWeights(routine, loggedWeights);
  const changedRoutine = applyRoutineChange(
    routineWithWeights,
    "pec-deck",
    "progress",
  );

  assert.deepEqual(loggedWeights.get("pec-deck"), [40, 42.5]);
  assert.deepEqual(
    getRoutineWorkingSetWeights(routineWithWeights, "pec-deck"),
    [40, 42.5],
  );
  assert.equal(changedRoutine.ok, true);
  if (!changedRoutine.ok) return;
  assert.deepEqual(
    getRoutineWorkingSetWeights(changedRoutine.routine, "pec-deck"),
    [41, 43.6],
  );
});

test("deload reduces loads and working-set count but preserves warmups", () => {
  const result = applyRoutineChange(sourceRoutine, "pec-deck", "deload");

  assert.equal(result.ok, true);
  if (!result.ok) return;
  const exercises = result.routine.exercises as {
    exercise_template_id: string;
    sets: Array<Record<string, unknown>>;
  }[];
  assert.equal(exercises[0].sets.length, 3);
  assert.equal(exercises[0].sets[0].type, "warmup");
  assert.equal(exercises[0].sets[1].weight_kg, 37);
  assert.equal(result.removedSets, 1);
});

test("does not create a modification for an unknown exercise", () => {
  const result = applyRoutineChange(sourceRoutine, "missing", "deload");

  assert.equal(result.ok, false);
});

test("identifies only exercises whose working weights changed", () => {
  const updatedRoutine = {
    ...sourceRoutine,
    exercises: sourceRoutine.exercises.map((exercise) =>
      exercise.exercise_template_id === "pec-deck"
        ? {
            ...exercise,
            sets: exercise.sets.map((set) =>
              set.type === "warmup"
                ? { ...set, weight_kg: 12 }
                : { ...set, weight_kg: Number(set.weight_kg) + 2.5 },
            ),
          }
        : exercise,
    ),
  };

  assert.deepEqual(
    getRoutineExercisesWithChangedWeights(sourceRoutine, updatedRoutine),
    ["pec-deck"],
  );
});

test("applies multiple exercise recommendations to one routine in a single plan", () => {
  const result = applyRoutineChanges(sourceRoutine, [
    { exerciseTemplateId: "pec-deck", action: "progress" },
    { exerciseTemplateId: "row", action: "plateau" },
  ]);

  assert.equal(result.ok, true);
  if (!result.ok) return;
  const exercises = result.routine.exercises as {
    exercise_template_id: string;
    sets: Array<Record<string, unknown>>;
  }[];
  assert.equal(exercises[0].sets[1].weight_kg, 41);
  assert.equal(exercises[1].sets[0].weight_kg, 35.9);
  assert.equal(exercises[1].sets[0].reps, 10);
  assert.equal(result.modifications.length, 2);
});

test("builds a PUT payload with writable routine fields and preserves rep ranges", () => {
  const result = toHevyRoutineUpdate({
    id: "routine-id",
    title: "Upper body",
    updated_at: "2026-01-01",
    folder_id: 42,
    exercises: [
      {
        index: 0,
        exercise_template_id: "pec-deck",
        title: "Pec Deck",
        pinned_notes: [{ id: "note-id", content: "Control the negative" }],
        sets: [
          {
            index: 0,
            type: "normal",
            weight_kg: 40,
            rep_range: { start: 8, end: 12, extra: "discard" },
          },
        ],
      },
    ],
  });

  assert.deepEqual(result, {
    ok: true,
    body: {
      routine: {
        title: "Upper body",
        folder_id: 42,
        exercises: [
          {
            exercise_template_id: "pec-deck",
            pinned_notes: [{ content: "Control the negative" }],
            sets: [
              {
                type: "normal",
                weight_kg: 40,
                rep_range: { start: 8, end: 12 },
              },
            ],
          },
        ],
      },
    },
  });
});

test("rejects malformed routine sets instead of silently omitting them", () => {
  const result = toHevyRoutineUpdate({
    title: "Upper body",
    exercises: [
      {
        exercise_template_id: "pec-deck",
        sets: [null],
      },
    ],
  });

  assert.equal(result.ok, false);
});
