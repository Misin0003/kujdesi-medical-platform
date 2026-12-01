import test from "node:test";
import assert from "node:assert/strict";
import {
  cancelAppointmentSafely,
  completeAppointmentSafely,
  recoverPendingSlotOperations,
  reconcileAppointmentSaveFailure,
  releaseDoctorSlotReservation,
  reserveDoctorSlot,
} from "./appointmentLifecycle.js";

const DATE = "25_10_2026";
const TIME = "10:00";
const TOKEN = "reservation-old";
const SLOT_PATH = `slots_booked.${DATE}`;
const RES_PATH = `slot_reservations.${DATE}`;

const readPath = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
const writePath = (object, path, value) => {
  const keys = path.split(".");
  const last = keys.pop();
  const parent = keys.reduce((value, key) => (value[key] ||= {}), object);
  parent[last] = value;
};
const unsetPath = (object, path) => {
  const keys = path.split(".");
  const last = keys.pop();
  const parent = keys.reduce((value, key) => value?.[key], object);
  if (parent) delete parent[last];
};

const matchesValue = (actual, expected) => {
  if (expected && typeof expected === "object" && !Array.isArray(expected)) {
    if ("$ne" in expected) return !(Array.isArray(actual) ? actual.includes(expected.$ne) : actual === expected.$ne);
    if ("$not" in expected) {
      const elem = expected.$not.$elemMatch;
      return !actual?.some((item) => Object.entries(elem).every(([key, val]) => item[key] === val));
    }
    if ("$elemMatch" in expected) {
      return actual?.some((item) => Object.entries(expected.$elemMatch).every(([key, val]) => item[key] === val));
    }
  }
  return Array.isArray(actual) ? actual.includes(expected) : actual === expected;
};
const matches = (document, filter) => Object.entries(filter).every(([key, expected]) => matchesValue(readPath(document, key), expected));

const makeStore = ({ appointments = [], doctors = [], releaseAfterApplyError = null, beforePull = null } = {}) => {
  const stats = { pulls: 0, reserves: 0 };
  let releaseFailure = releaseAfterApplyError;
  const appointmentModel = {
    async findOneAndUpdate(filter, update) {
      const appointment = appointments.find((item) => matches(item, filter));
      if (!appointment) return null;
      Object.assign(appointment, update.$set);
      return { ...appointment };
    },
    async updateOne(filter, update) {
      const appointment = appointments.find((item) => matches(item, filter));
      if (!appointment) return { matchedCount: 0, modifiedCount: 0 };
      Object.assign(appointment, update.$set);
      return { matchedCount: 1, modifiedCount: 1 };
    },
    async findOne(filter) { return appointments.find((item) => matches(item, filter)) || null; },
    async find(filter) {
      return appointments.filter((item) => matches(item, filter));
    },
  };

  const doctorModel = {
    async updateOne(filter, update) {
      const doctor = doctors.find((item) => matches(item, filter));
      if (!doctor) return { matchedCount: 0, modifiedCount: 0 };
      if (beforePull && update.$pull?.[SLOT_PATH]) await beforePull();
      stats.reserves += Number(Boolean(update.$addToSet?.[SLOT_PATH]));
      stats.pulls += Number(Boolean(update.$pull?.[SLOT_PATH]));
      for (const [path, value] of Object.entries(update.$addToSet || {})) {
        const list = readPath(doctor, path) || [];
        const exists = list.some((item) => typeof item === "object" ? item.time === value.time && item.reservationId === value.reservationId : item === value);
        if (!exists) list.push(value);
        writePath(doctor, path, list);
      }
      for (const [path, value] of Object.entries(update.$pull || {})) {
        const list = readPath(doctor, path) || [];
        writePath(doctor, path, list.filter((item) => typeof value === "object"
          ? !Object.entries(value).every(([key, val]) => item[key] === val)
          : item !== value));
      }
      if (releaseFailure && update.$pull?.[SLOT_PATH]) throw releaseFailure;
      for (const [path, value] of Object.entries(update.$set || {})) {
        if (path.endsWith(".$.state")) {
          const base = path.slice(0, -".$.state".length);
          const reservation = (readPath(doctor, base) || []).find((entry) => entry.reservationId === filter[base].$elemMatch.reservationId);
          if (reservation) reservation.state = value;
        } else writePath(doctor, path, value);
      }
      return { matchedCount: 1, modifiedCount: 1 };
    },
    findById(id) {
      return { select: async () => doctors.find((item) => item._id === id) || null };
    },
    find() { return { select: async () => doctors }; },
  };

  return { appointmentModel, doctorModel, appointments, doctors, stats, setReleaseFailure: (error) => { releaseFailure = error; } };
};

const makeAppointment = (overrides = {}) => ({
  _id: "appointment-1", userId: "patient-1", docId: "doctor-1", slotDate: DATE,
  slotTime: TIME, reservationId: TOKEN, cancelled: false, isCompleted: false,
  cancellationState: undefined, ...overrides,
});
const makeDoctor = (overrides = {}) => ({
  _id: "doctor-1", available: true, slots_booked: { [DATE]: [TIME] },
  slot_reservations: { [DATE]: [{ time: TIME, reservationId: TOKEN, state: "confirmed", createdAt: new Date("2026-10-01T00:00:00Z") }] },
  ...overrides,
});
const cancel = (store, appointmentId = "appointment-1", appointmentFilter = {}) => cancelAppointmentSafely({
  ...store, appointmentId, appointmentFilter,
});

test("uncertain release response does not let stale cleanup remove a later owner's slot", async () => {
  const doctor = makeDoctor();
  const store = makeStore({ doctors: [doctor], releaseAfterApplyError: new Error("timeout after write") });
  const result = await releaseDoctorSlotReservation({
    doctorModel: store.doctorModel, docId: doctor._id, slotDate: DATE, slotTime: TIME, reservationId: TOKEN,
  }).catch(() => "uncertain");
  assert.equal(result, "uncertain");

  // A new owner books after the server-side release, before the stale caller retries.
  const newToken = "reservation-new";
  const reserved = await reserveDoctorSlot({
    doctorModel: store.doctorModel, docId: doctor._id, slotDate: DATE, slotTime: TIME, reservationId: newToken,
  });
  assert.equal(reserved, true);
  store.doctorModel.updateOne = store.doctorModel.updateOne.bind(store.doctorModel);
  const stale = await releaseDoctorSlotReservation({
    doctorModel: store.doctorModel, docId: doctor._id, slotDate: DATE, slotTime: TIME, reservationId: TOKEN,
  });
  assert.equal(stale, "not-owner");
  assert.deepEqual(doctor.slot_reservations[DATE].map((item) => item.reservationId), [newToken]);
  assert.deepEqual(doctor.slots_booked[DATE], [TIME]);
});

test("a failed appointment write can release only its own reservation token", async () => {
  const doctor = makeDoctor();
  const store = makeStore({ doctors: [doctor] });
  const newToken = "reservation-new";
  await releaseDoctorSlotReservation({ doctorModel: store.doctorModel, docId: doctor._id, slotDate: DATE, slotTime: TIME, reservationId: TOKEN });
  await reserveDoctorSlot({ doctorModel: store.doctorModel, docId: doctor._id, slotDate: DATE, slotTime: TIME, reservationId: newToken });
  const cleanup = await releaseDoctorSlotReservation({ doctorModel: store.doctorModel, docId: doctor._id, slotDate: DATE, slotTime: TIME, reservationId: TOKEN });
  assert.equal(cleanup, "not-owner");
  assert.deepEqual(doctor.slot_reservations[DATE].map((item) => item.reservationId), [newToken]);
});

test("save timeout with a committed appointment is recognized without releasing its slot", async () => {
  const appointment = makeAppointment();
  const doctor = makeDoctor();
  const store = makeStore({ appointments: [appointment], doctors: [doctor] });
  const result = await reconcileAppointmentSaveFailure({ appointmentModel: store.appointmentModel, reservationId: TOKEN });
  assert.equal(result.status, "persisted");
  assert.deepEqual(doctor.slots_booked[DATE], [TIME]);
});

test("save timeout with no visible appointment leaves a hold for later recovery", async () => {
  const doctor = makeDoctor();
  doctor.slot_reservations[DATE][0].state = "pending";
  const store = makeStore({ doctors: [doctor] });
  assert.equal((await reconcileAppointmentSaveFailure({ appointmentModel: store.appointmentModel, reservationId: TOKEN })).status, "pending");
  assert.deepEqual(doctor.slots_booked[DATE], [TIME]);
  const recovery = await recoverPendingSlotOperations({ appointmentModel: store.appointmentModel, doctorModel: store.doctorModel, olderThan: new Date() });
  assert.equal(recovery.released, 1);
  assert.deepEqual(doctor.slots_booked[DATE], []);
});

test("two concurrent cancellation requests release a reservation only once", async () => {
  const appointment = makeAppointment();
  const doctor = makeDoctor();
  const store = makeStore({ appointments: [appointment], doctors: [doctor] });
  const results = await Promise.all([
    cancel(store, appointment._id, { userId: "patient-1" }),
    cancel(store, appointment._id, { userId: "patient-1" }),
  ]);
  assert.equal(results.filter(({ status }) => status === "cancelled").length, 2);
  assert.equal(store.stats.pulls, 1);
  assert.equal(appointment.cancellationState, "completed");
});

test("booking is rejected until cancellation releases the slot, then stale cancellation preserves the new owner", async () => {
  const appointment = makeAppointment();
  const doctor = makeDoctor();
  let signalEntered;
  let continueRelease;
  const entered = new Promise((resolve) => { signalEntered = resolve; });
  const releaseGate = new Promise((resolve) => { continueRelease = resolve; });
  const store = makeStore({
    appointments: [appointment], doctors: [doctor],
    beforePull: async () => { signalEntered(); await releaseGate; },
  });
  const cancellation = cancel(store, appointment._id, { userId: "patient-1" });
  await entered;
  assert.equal(await reserveDoctorSlot({ doctorModel: store.doctorModel, docId: doctor._id, slotDate: DATE, slotTime: TIME, reservationId: "too-early" }), false);
  continueRelease();
  assert.equal((await cancellation).status, "cancelled");
  const newToken = "reservation-next-patient";
  assert.equal(await reserveDoctorSlot({ doctorModel: store.doctorModel, docId: doctor._id, slotDate: DATE, slotTime: TIME, reservationId: newToken }), true);
  assert.equal((await cancel(store, appointment._id, { userId: "patient-1" })).status, "not-active");
  assert.deepEqual(doctor.slot_reservations[DATE].map((item) => item.reservationId), [newToken]);
  assert.deepEqual(doctor.slots_booked[DATE], [TIME]);
});

test("pending cancellation is retried and completed by the recovery routine", async () => {
  const appointment = makeAppointment({ cancelled: true, cancellationState: "pending" });
  const doctor = makeDoctor();
  const store = makeStore({ appointments: [appointment], doctors: [doctor] });
  const result = await recoverPendingSlotOperations({ appointmentModel: store.appointmentModel, doctorModel: store.doctorModel, olderThan: new Date() });
  assert.equal(result.released, 1);
  assert.equal(appointment.cancellationState, "completed");
  assert.deepEqual(doctor.slots_booked[DATE], []);
});

test("timeout after cancellation release cannot make recovery remove a later booking", async () => {
  const appointment = makeAppointment();
  const doctor = makeDoctor();
  const store = makeStore({
    appointments: [appointment], doctors: [doctor],
    releaseAfterApplyError: new Error("timeout after committed release"),
  });
  assert.equal((await cancel(store, appointment._id, { userId: "patient-1" })).status, "recovery-required");
  assert.equal(appointment.cancellationState, "pending");

  store.setReleaseFailure(null);
  const newToken = "replacement-owner";
  assert.equal(await reserveDoctorSlot({ doctorModel: store.doctorModel, docId: doctor._id, slotDate: DATE, slotTime: TIME, reservationId: newToken }), true);
  store.appointments.push(makeAppointment({ _id: "new-appointment", reservationId: newToken, userId: "patient-2" }));

  const recovery = await recoverPendingSlotOperations({ appointmentModel: store.appointmentModel, doctorModel: store.doctorModel, olderThan: new Date() });
  assert.equal(recovery.released, 1);
  assert.equal(appointment.cancellationState, "completed");
  assert.deepEqual(doctor.slot_reservations[DATE].map((item) => item.reservationId), [newToken]);
  assert.deepEqual(doctor.slots_booked[DATE], [TIME]);
});

test("old orphan reservation is released only after the recovery grace period", async () => {
  const doctor = makeDoctor();
  doctor.slot_reservations[DATE][0].state = "pending";
  const store = makeStore({ doctors: [doctor] });
  const result = await recoverPendingSlotOperations({ appointmentModel: store.appointmentModel, doctorModel: store.doctorModel, olderThan: new Date() });
  assert.equal(result.released, 1);
  assert.deepEqual(doctor.slots_booked[DATE], []);
});

test("patient and doctor cancellation ownership filters are honored", async () => {
  const appointment = makeAppointment();
  const doctor = makeDoctor();
  const store = makeStore({ appointments: [appointment], doctors: [doctor] });
  assert.equal((await cancel(store, appointment._id, { userId: "other-patient" })).status, "not-active");
  assert.equal(store.stats.pulls, 0);
  assert.equal((await cancel(store, appointment._id, { docId: "other-doctor" })).status, "not-active");
  assert.equal(store.stats.pulls, 0);
  assert.equal((await cancel(store, appointment._id)).status, "cancelled"); // admin route supplies authAdmin
});

test("a cancelled appointment cannot be completed and active completion is idempotent", async () => {
  const cancelled = makeAppointment({ cancelled: true, cancellationState: "completed" });
  const doctor = makeDoctor();
  const cancelledStore = makeStore({ appointments: [cancelled], doctors: [doctor] });
  assert.equal((await completeAppointmentSafely({ appointmentModel: cancelledStore.appointmentModel, appointmentId: cancelled._id, docId: doctor._id })).status, "cancelled");
  assert.equal(cancelled.isCompleted, false);

  const active = makeAppointment();
  const activeStore = makeStore({ appointments: [active], doctors: [makeDoctor()] });
  const input = { appointmentModel: activeStore.appointmentModel, appointmentId: active._id, docId: "doctor-1" };
  assert.equal((await completeAppointmentSafely(input)).status, "completed");
  assert.equal((await completeAppointmentSafely(input)).status, "already-completed");
});
