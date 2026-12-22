import assert from "node:assert/strict";
import test from "node:test";
import {
  getExerciseTemplateId,
  matchRoutineExerciseId,
} from "./hevy-exercise";

test("reads an exercise template ID nested in an exercise template", () => {
  assert.equal(
    getExerciseTemplateId({ exercise_template: { id: "pec-deck" } }),
    "pec-deck",
  );
});

test("matches workout exercises by normalized name when template IDs differ", () => {
  const id = matchRoutineExerciseId(
    { exercise_template_id: "workout-template", name: "Pec-Deck" },
    [{ id: "routine-template", name: "Pec Deck" }],
  );

  assert.equal(id, "routine-template");
});

test("does not guess when routine exercise names are ambiguous", () => {
  const id = matchRoutineExerciseId(
    { name: "Pec Deck" },
    [
      { id: "routine-template-1", name: "Pec Deck" },
      { id: "routine-template-2", name: "Pec-Deck" },
    ],
  );

  assert.equal(id, null);
});
