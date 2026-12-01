import test from "node:test";
import assert from "node:assert/strict";
import { inferSpeciality, validatedSpeciality } from "./symptomRouting.js";

test("rule-based symptom routing works without Groq", () => {
  assert.equal(inferSpeciality("Kam dhimbje koke"), "Neurologist");
  assert.equal(inferSpeciality("Kam kruarje dhe skuqje në lëkurë"), "Dermatologist");
  assert.equal(inferSpeciality("Nuk di cilin mjek të zgjedh"), "General physician");
});

test("AI speciality responses outside the supported list are rejected", () => {
  assert.equal(validatedSpeciality("Invented specialist", "General physician"), "General physician");
  assert.equal(validatedSpeciality("Neurologist", "General physician"), "Neurologist");
});
