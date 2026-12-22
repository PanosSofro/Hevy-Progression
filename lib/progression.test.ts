import assert from "node:assert/strict";
import test from "node:test";
import { analyzeProgression } from "./progression";

function observations(values: number[]) {
  return values.map((estimated1RmKg, index) => ({
    date: `2026-01-${String(index + 1).padStart(2, "0")}T10:00:00Z`,
    estimated1RmKg,
    topLoadKg: estimated1RmKg,
    reps: 5,
  }));
}

test("classifies a sustained rise in estimated 1RM as progress", () => {
  const result = analyzeProgression(observations([100, 101, 105]));

  assert.equal(result.status, "progressing");
  assert.equal(result.changePercent, 5);
});

test("classifies three flat exposures as a plateau, not a deload", () => {
  const result = analyzeProgression(observations([100, 100, 100, 100]));

  assert.equal(result.status, "plateau");
});

test("recommends a deload only after two consecutive drops of at least five percent", () => {
  const result = analyzeProgression(observations([100, 94, 88]));

  assert.equal(result.status, "deload");
});

test("does not recommend a deload from a single five percent drop", () => {
  const result = analyzeProgression(observations([100, 94, 93.5]));

  assert.equal(result.status, "plateau");
});

test("requires three exposures before making a recommendation", () => {
  const result = analyzeProgression(observations([100, 105]));

  assert.equal(result.status, "insufficient_data");
  assert.equal(result.changePercent, null);
});
