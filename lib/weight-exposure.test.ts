import assert from "node:assert/strict";
import test from "node:test";
import { countTargetWeightWorkouts } from "./weight-exposure";

test("counts distinct workouts at the current target weight after the change", () => {
  const count = countTargetWeightWorkouts(
    [
      { workoutId: "before", loggedAt: 99, weightKg: 41 },
      { workoutId: "first", loggedAt: 101, weightKg: 41 },
      { workoutId: "first", loggedAt: 101, weightKg: 41.1 },
      { workoutId: "wrong-load", loggedAt: 102, weightKg: 40 },
      { workoutId: "second", loggedAt: 103, weightKg: 41.1 },
    ],
    100,
    [41],
  );

  assert.equal(count, 2);
});

test("does not count workouts when no working target weight exists", () => {
  assert.equal(
    countTargetWeightWorkouts(
      [{ workoutId: "one", loggedAt: 101, weightKg: 20 }],
      100,
      [],
    ),
    0,
  );
});
