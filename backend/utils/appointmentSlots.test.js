import test from "node:test";
import assert from "node:assert/strict";
import { buildFreeAppointmentData, getAvailableSlots, getDoctorAvailableSlots } from "./appointmentSlots.js";

test("slot dates and times use Kosovo time and return canonical 24-hour values", () => {
  const now = new Date("2025-01-15T08:00:00.000Z"); // 09:00 in Pristina
  const [today] = getAvailableSlots({}, now);
  assert.equal(today.dateKey, "15_1_2025");
  assert.equal(today.slots[0].time, "10:00");
  assert.equal(today.slots.at(-1).time, "20:30");
  assert.equal(today.slots.length, 22);
});

test("summer slots follow Kosovo daylight-saving time", () => {
  const [today] = getAvailableSlots({}, new Date("2025-07-15T07:00:00.000Z"));
  assert.equal(today.dateKey, "15_7_2025");
  assert.equal(today.slots[0].time, "10:00");
  assert.equal(today.slots[0].instant, "2025-07-15T08:00:00.000Z");
});

test("availability removes matching legacy and canonical booked slots", () => {
  const [today] = getAvailableSlots({ "15_1_2025": ["10:00 AM", "10:30"] }, new Date("2025-01-15T08:00:00.000Z"));
  assert.equal(today.slots[0].time, "11:00");
  assert.equal(today.slots.length, 20);
});

test("availability also blocks appointment records and pending slot ownership tokens", () => {
  const now = new Date("2025-01-15T08:00:00.000Z");
  const [today] = getDoctorAvailableSlots({
    available: true,
    slots_booked: {},
    slot_reservations: { "15_1_2025": [{ time: "10:00", reservationId: "pending" }] },
  }, now, [
    { slotDate: "15_1_2025", slotTime: "10:30", cancelled: false, isCompleted: false },
    { slotDate: "15_1_2025", slotTime: "11:00", cancelled: true, isCompleted: false },
    { slotDate: "15_1_2025", slotTime: "11:30", cancelled: false, isCompleted: true },
  ]);
  assert.equal(today.slots[0].time, "11:00");
  assert.equal(today.slots.some(({ time }) => time === "11:30"), false);
});

test("today has no past slots and unavailable doctors have no slots", () => {
  const [today] = getAvailableSlots({}, new Date("2025-01-15T20:30:00.000Z"));
  assert.equal(today.slots.length, 0);
  assert.deepEqual(getDoctorAvailableSlots({ available: false, slots_booked: {} }), []);
});

test("new appointment data is always stored with a zero amount", () => {
  const appointment = buildFreeAppointmentData({ userId: "u1", docId: "d1", userData: {}, docData: {}, slotDate: "15_1_2025", slotTime: "10:00", date: 1 });
  assert.equal(appointment.amount, 0);
  assert.equal(appointment.slotTime, "10:00");
});
