import test from "node:test";
import assert from "node:assert/strict";
import { getDoctorsWithAvailableSlots, getSymptomRecommendation } from "./chatbotService.js";

test("chatbot uses the rule-based fallback when Groq is not configured", async () => {
  const result = await getSymptomRecommendation("Kam dhimbje koke", { apiKey: "" });
  assert.equal(result.speciality, "Neurologist");
  assert.equal(result.aiAvailable, false);
  assert.match(result.reply, /nuk është i disponueshëm/);
  assert.doesNotMatch(JSON.stringify(result), /GROQ_API_KEY|test-secret/);
});

test("Groq failure falls back safely without returning credentials", async () => {
  let requestOptions;
  const result = await getSymptomRecommendation("Kam temperaturë", {
    apiKey: "private-test-key",
    fetchImpl: async (_url, options) => { requestOptions = options; throw new Error("offline"); },
  });
  assert.equal(result.speciality, "General physician");
  assert.equal(result.aiAvailable, false);
  assert.match(result.reply, /përputhje bazë të fjalëve/);
  assert.match(requestOptions.headers.Authorization, /^Bearer private-test-key$/);
  assert.doesNotMatch(JSON.stringify(result), /private-test-key/);
});

test("known Albanian skin symptoms keep the matching speciality if Groq suggests another one", async () => {
  const result = await getSymptomRecommendation("Kam puçrra dhe kruarje në lëkurë", {
    apiKey: "private-test-key",
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '{"speciality":"General physician"}' } }] }),
    }),
  });
  assert.equal(result.speciality, "Dermatologist");
  assert.equal(result.aiAvailable, true);
});

test("chatbot marks emergency symptoms for urgent care and never diagnoses", async () => {
  const result = await getSymptomRecommendation("Kam dhimbje në gjoks", { apiKey: "" });
  assert.match(result.reply, /ndihmë urgjente/);
  assert.match(result.reply, /nuk vendos diagnoza/);
});

test("doctor suggestions come only from matching database doctors with verified free slots", async () => {
  const fullSchedule = Object.fromEntries(Array.from({ length: 7 }, (_, offset) => {
    const day = new Date(Date.UTC(2026, 10, 2 + offset));
    const key = `${day.getUTCDate()}_${day.getUTCMonth() + 1}_${day.getUTCFullYear()}`;
    const times = Array.from({ length: 22 }, (_unused, index) => {
      const minutes = 10 * 60 + index * 30;
      return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    });
    return [key, times];
  }));
  const doctors = [
    {
      _id: "doctor-free", available: true, speciality: "Neurologist", name: "Mjek nga DB",
      slots_booked: {}, slot_reservations: {}, toObject() { return { ...this }; },
    },
    {
      _id: "doctor-full", available: true, speciality: "Neurologist", name: "Mjek pa slot",
      slots_booked: fullSchedule, slot_reservations: {}, toObject() { return { ...this }; },
    },
  ];
  const doctorModel = { find: () => ({ select: async () => doctors }) };
  const appointmentModel = {
    find: () => ({ select: async () => [{ docId: "doctor-full", slotDate: "3_11_2026", slotTime: "10:00", cancelled: false }] }),
  };
  const suggestions = await getDoctorsWithAvailableSlots({
    doctorModel,
    appointmentModel,
    speciality: "Neurologist",
    now: new Date("2026-11-02T08:00:00Z"),
  });
  assert.deepEqual(suggestions.map(({ _id }) => _id), ["doctor-free"]);
  assert.ok(suggestions[0].availableSlots.some((day) => day.slots.length > 0));
  assert.equal("slots_booked" in suggestions[0], false);
});

test("fallback alternatives are other real doctors with a verified free slot", async () => {
  const records = [
    { _id: "alternative-1", available: true, speciality: "Dermatologist", slots_booked: {}, slot_reservations: {}, toObject() { return { _id: this._id, speciality: this.speciality }; } },
    { _id: "same-speciality", available: true, speciality: "Neurologist", slots_booked: {}, slot_reservations: {}, toObject() { return { _id: this._id, speciality: this.speciality }; } },
    { _id: "not-available", available: false, speciality: "Pediatricians", slots_booked: {}, slot_reservations: {}, toObject() { return { _id: this._id, speciality: this.speciality }; } },
  ];
  const doctorModel = {
    find: (filter) => ({ select: async () => records.filter((doctor) => doctor.available && doctor.speciality !== filter.speciality.$ne) }),
  };
  const appointmentModel = { find: () => ({ select: async () => [] }) };
  const alternatives = await getDoctorsWithAvailableSlots({
    doctorModel,
    appointmentModel,
    excludeSpeciality: "Neurologist",
    now: new Date("2026-11-02T08:00:00Z"),
  });
  assert.deepEqual(alternatives.map(({ _id }) => _id), ["alternative-1"]);
  assert.ok(alternatives[0].availableSlots.some((day) => day.slots.length > 0));
});
