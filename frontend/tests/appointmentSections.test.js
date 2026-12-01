import test from "node:test";
import assert from "node:assert/strict";
import { groupAppointments } from "../src/utils/appointmentSections.js";

test("appointments are separated by status and Kosovo-local appointment time", () => {
  const grouped = groupAppointments([
    { _id: "upcoming", slotDate: "16_1_2025", slotTime: "10:00" },
    { _id: "pending", slotDate: "14_1_2025", slotTime: "10:00" },
    { _id: "cancelled", cancelled: true, slotDate: "14_1_2025", slotTime: "10:00" },
    { _id: "completed", isCompleted: true, slotDate: "14_1_2025", slotTime: "10:00" },
  ], new Date("2025-01-15T08:00:00.000Z"));
  assert.deepEqual(grouped.upcoming.map(({ _id }) => _id), ["upcoming"]);
  assert.deepEqual(grouped.pending.map(({ _id }) => _id), ["pending"]);
  assert.deepEqual(grouped.cancelled.map(({ _id }) => _id), ["cancelled"]);
  assert.deepEqual(grouped.completed.map(({ _id }) => _id), ["completed"]);
});
