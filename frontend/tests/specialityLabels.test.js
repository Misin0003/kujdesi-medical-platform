import test from "node:test";
import assert from "node:assert/strict";
import { specialityLabel } from "../src/utils/specialityLabels.js";

test("database speciality identifiers are shown with Albanian labels", () => {
  assert.deepEqual([
    "General physician",
    "Neurologist",
    "Dermatologist",
    "Gynecologist",
    "Pediatricians",
    "Gastroenterologist",
  ].map(specialityLabel), [
    "Mjek i përgjithshëm",
    "Neurolog",
    "Dermatolog",
    "Gjinekolog",
    "Pediatër",
    "Gastroenterolog",
  ]);
});
