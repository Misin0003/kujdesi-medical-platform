import test from "node:test";
import assert from "node:assert/strict";
import { notifyBooking } from "./bookingNotifications.js";

for (const event of ["booked", "cancelled"]) {
  test(`${event} notifies the patient and administrator without including unrelated health data`, async () => {
    const messages = [];
    const result = await notifyBooking({
      event,
      patientEmail: "patient@example.test",
      doctorName: "Dr. <Test>",
      speciality: "Neurologist",
      slotDate: "25_10_2026",
      slotTime: "10:00",
      adminEmail: "admin@example.test",
      sendEmail: async (...message) => { messages.push(message); return { sent: true }; },
    });

    assert.equal(messages.length, 2);
    assert.deepEqual(messages.map(([to]) => to).sort(), ["admin@example.test", "patient@example.test"]);
    assert.ok(messages.every(([, subject]) => subject.includes("Kujdesi")));
    assert.ok(messages.every(([, , html]) => html.includes("25_10_2026") && html.includes("10:00")));
    assert.ok(messages.every(([, , html]) => html.includes("&lt;Test&gt;") && !html.includes("<Test>")));
    assert.ok(messages.every(([, , html]) => !html.includes("simptom")));
    assert.equal(result.length, 2);
  });
}

test("notification delivery failures are isolated and do not reject booking flow", async () => {
  const result = await notifyBooking({
    event: "booked",
    patientEmail: "patient@example.test",
    doctorName: "Mjeku Testues",
    slotDate: "25_10_2026",
    slotTime: "10:00",
    adminEmail: "admin@example.test",
    sendEmail: async () => { throw new Error("provider unavailable"); },
  });
  assert.deepEqual(result, [
    { sent: false, reason: "request-error" },
    { sent: false, reason: "request-error" },
  ]);
});
