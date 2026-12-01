import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import appointmentModel from "../models/appointmentModel.js";
import doctorModel from "../models/doctorModel.js";
import {
  cancelAppointmentSafely,
  recoverPendingSlotOperations,
  releaseDoctorSlotReservation,
  reserveDoctorSlot,
} from "../utils/appointmentLifecycle.js";

const integrationEnabled = process.env.RUN_MONGODB_INTEGRATION === "1";

export const validateMongoTestUri = (value) => {
  if (!value) throw new Error("MONGODB_TEST_URI mungon; asnjë lidhje me MongoDB nuk u hap.");
  if (value.includes(",")) throw new Error("MONGODB_TEST_URI duhet të ketë vetëm një host lokal.");

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("MONGODB_TEST_URI nuk është URI e vlefshme MongoDB.");
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const localHosts = new Set(["127.0.0.1", "localhost", "::1"]);
  const databasePath = parsed.pathname;
  if (parsed.protocol !== "mongodb:") throw new Error("Lejohet vetëm skema lokale mongodb://.");
  if (!localHosts.has(hostname)) throw new Error("MONGODB_TEST_URI duhet të përdorë host lokal.");
  if (parsed.port !== "27017") throw new Error("MONGODB_TEST_URI duhet të përdorë portën 27017.");
  if (databasePath !== "/kujdesi_test") throw new Error("Databaza e lejuar për testim është vetëm kujdesi_test.");
  if (parsed.username || parsed.password) throw new Error("URI me kredenciale nuk lejohet për këtë test lokal.");
  if (parsed.search || parsed.hash) throw new Error("Parametrat dhe fragmentet në MONGODB_TEST_URI nuk lejohen.");
  return value;
};

const uri = integrationEnabled ? validateMongoTestUri(process.env.MONGODB_TEST_URI) : null;

test("URI guard accepts only the dedicated local test database", async (t) => {
  for (const host of ["127.0.0.1", "localhost", "[::1]"]) {
    await t.test(`accepts ${host}`, () => {
      assert.equal(validateMongoTestUri(`mongodb://${host}:27017/kujdesi_test`), `mongodb://${host}:27017/kujdesi_test`);
    });
  }
  for (const unsafeUri of [
    undefined,
    "mongodb://example.com:27017/kujdesi_test",
    "mongodb://127.0.0.1:27018/kujdesi_test",
    "mongodb://127.0.0.1:27017/application",
    "mongodb://127.0.0.1:27017/kujdesi_test?replicaSet=remote",
    "mongodb://127.0.0.1:27017,example.com:27017/kujdesi_test",
    "mongodb://user:password@127.0.0.1:27017/kujdesi_test",
  ]) {
    await t.test("rejects unsafe or ambiguous URI", () => {
      assert.throws(() => validateMongoTestUri(unsafeUri), /MONGODB_TEST_URI|Lejohet|Databaza|Parametrat|kredenciale/);
    });
  }
});

const SLOT_DATE = "25_10_2030";
const SLOT_TIME = "10:00";

const makeDoctorData = (overrides = {}) => ({
  name: "Mjek testues",
  email: `doctor-${randomUUID()}@example.test`,
  password: "not-a-real-password",
  image: "test-image",
  speciality: "General physician",
  degree: "Test degree",
  experience: "1 year",
  about: "Test only",
  available: true,
  fees: 0,
  slots_booked: {},
  slot_reservations: {},
  address: { line1: "Test", line2: "Test" },
  date: Date.now(),
  ...overrides,
});

const makeAppointmentData = ({ docId, reservationId, overrides = {} }) => ({
  userId: `patient-${randomUUID()}`,
  docId: String(docId),
  slotDate: SLOT_DATE,
  slotTime: SLOT_TIME,
  userData: { name: "Pacient testues", email: "patient@example.test" },
  docData: { name: "Mjek testues", speciality: "General physician" },
  amount: 0,
  reservationId,
  date: Date.now(),
  ...overrides,
});

const createMongoFixture = async (t) => {
  const connection = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 5000 }).asPromise();
  const suffix = randomUUID().replaceAll("-", "");
  const names = {
    doctors: `kujdesi_test_doctors_${suffix}`,
    appointments: `kujdesi_test_appointments_${suffix}`,
  };
  const Doctor = connection.model(`KujdesiTestDoctor_${suffix}`, doctorModel.schema.clone(), names.doctors);
  const Appointment = connection.model(`KujdesiTestAppointment_${suffix}`, appointmentModel.schema.clone(), names.appointments);

  t.after(async () => {
    const cleanupErrors = [];
    for (const collectionName of Object.values(names)) {
      try {
        const exists = await connection.db.listCollections({ name: collectionName }, { nameOnly: true }).hasNext();
        if (exists) await connection.dropCollection(collectionName);
      } catch (error) {
        cleanupErrors.push(`${collectionName}: ${error.message}`);
      }
    }
    try {
      await connection.close();
    } catch (error) {
      cleanupErrors.push(`mbyllja e lidhjes: ${error.message}`);
    }
    if (cleanupErrors.length) throw new Error(`Pastrimi i testit MongoDB dështoi: ${cleanupErrors.join("; ")}`);
  });

  await Promise.all([Doctor.createIndexes(), Appointment.createIndexes()]);
  return { Doctor, Appointment };
};

test("MongoDB local integration tests", { skip: !integrationEnabled && "Vendos RUN_MONGODB_INTEGRATION=1 për testet që shkruajnë vetëm në kujdesi_test lokale." }, async (suite) => {
  await suite.test("indeksi unik dhe dy rezervime paralele lejojnë vetëm një fitues", async (t) => {
    const { Doctor, Appointment } = await createMongoFixture(t);
    const doctor = await Doctor.create(makeDoctorData());
    const ids = [randomUUID(), randomUUID()];
    const attempts = await Promise.all(ids.map(async (reservationId) => {
      const reserved = await reserveDoctorSlot({
        doctorModel: Doctor,
        docId: doctor._id,
        slotDate: SLOT_DATE,
        slotTime: SLOT_TIME,
        reservationId,
      });
      if (!reserved) return { reserved: false };
      try {
        await Appointment.create(makeAppointmentData({ docId: doctor._id, reservationId }));
        return { reserved: true };
      } catch (error) {
        return { reserved: true, error };
      }
    }));

    assert.equal(attempts.filter((item) => item.reserved && !item.error).length, 1);
    assert.equal(attempts.filter((item) => !item.reserved).length, 1);
    assert.equal(await Appointment.countDocuments({ docId: String(doctor._id), cancelled: { $ne: true } }), 1);
    assert.equal(await Appointment.countDocuments({ docId: String(doctor._id) }), 1);
    await assert.rejects(
      Appointment.create(makeAppointmentData({ docId: doctor._id, reservationId: randomUUID() })),
      (error) => error.code === 11000
    );
  });

  await suite.test("anulimi liron slotin për një rezervim të ri", async (t) => {
    const { Doctor, Appointment } = await createMongoFixture(t);
    const doctor = await Doctor.create(makeDoctorData());
    const oldId = randomUUID();
    assert.equal(await reserveDoctorSlot({ doctorModel: Doctor, docId: doctor._id, slotDate: SLOT_DATE, slotTime: SLOT_TIME, reservationId: oldId }), true);
    const oldAppointment = await Appointment.create(makeAppointmentData({ docId: doctor._id, reservationId: oldId }));

    const cancelled = await cancelAppointmentSafely({ appointmentModel: Appointment, doctorModel: Doctor, appointmentId: oldAppointment._id });
    assert.equal(cancelled.status, "cancelled");
    const newId = randomUUID();
    assert.equal(await reserveDoctorSlot({ doctorModel: Doctor, docId: doctor._id, slotDate: SLOT_DATE, slotTime: SLOT_TIME, reservationId: newId }), true);
    await Appointment.create(makeAppointmentData({ docId: doctor._id, reservationId: newId }));
    assert.equal(await Appointment.countDocuments({ docId: String(doctor._id), cancelled: { $ne: true } }), 1);
  });

  await suite.test("dy anulime paralele nuk lirojnë dy herë pronësinë e slotit", async (t) => {
    const { Doctor, Appointment } = await createMongoFixture(t);
    const doctor = await Doctor.create(makeDoctorData());
    const reservationId = randomUUID();
    await reserveDoctorSlot({ doctorModel: Doctor, docId: doctor._id, slotDate: SLOT_DATE, slotTime: SLOT_TIME, reservationId });
    const appointment = await Appointment.create(makeAppointmentData({ docId: doctor._id, reservationId }));

    const results = await Promise.all([1, 2].map(() => cancelAppointmentSafely({
      appointmentModel: Appointment,
      doctorModel: Doctor,
      appointmentId: appointment._id,
    })));
    assert.ok(results.every(({ status }) => status === "cancelled"));
    const storedDoctor = await Doctor.findById(doctor._id).lean();
    assert.deepEqual(storedDoctor.slots_booked[SLOT_DATE] || [], []);
    assert.deepEqual(storedDoctor.slot_reservations[SLOT_DATE] || [], []);
  });

  await suite.test("rikuperimi pret 15 minuta për pending orphan dhe pastaj e liron", async (t) => {
    const { Doctor, Appointment } = await createMongoFixture(t);
    const doctor = await Doctor.create(makeDoctorData());
    const recentId = randomUUID();
    await reserveDoctorSlot({ doctorModel: Doctor, docId: doctor._id, slotDate: SLOT_DATE, slotTime: SLOT_TIME, reservationId: recentId, now: new Date(Date.now() - 5 * 60 * 1000) });

    const beforeCutoff = await recoverPendingSlotOperations({ appointmentModel: Appointment, doctorModel: Doctor });
    assert.equal(beforeCutoff.released, 0);
    assert.equal(beforeCutoff.pending, 0);
    assert.deepEqual((await Doctor.findById(doctor._id).lean()).slots_booked[SLOT_DATE], [SLOT_TIME]);

    await Doctor.updateOne(
      { _id: doctor._id, [`slot_reservations.${SLOT_DATE}.reservationId`]: recentId },
      { $set: { [`slot_reservations.${SLOT_DATE}.$.createdAt`]: new Date(Date.now() - 20 * 60 * 1000) } }
    );
    const afterCutoff = await recoverPendingSlotOperations({ appointmentModel: Appointment, doctorModel: Doctor });
    assert.equal(afterCutoff.released, 1);
    assert.deepEqual((await Doctor.findById(doctor._id).lean()).slots_booked[SLOT_DATE] || [], []);
  });

  await suite.test("rikuperimi nuk prek slotin që tashmë i përket rezervimit të ri", async (t) => {
    const { Doctor, Appointment } = await createMongoFixture(t);
    const doctor = await Doctor.create(makeDoctorData());
    const oldId = randomUUID();
    await reserveDoctorSlot({ doctorModel: Doctor, docId: doctor._id, slotDate: SLOT_DATE, slotTime: SLOT_TIME, reservationId: oldId });
    const oldAppointment = await Appointment.create(makeAppointmentData({ docId: doctor._id, reservationId: oldId, overrides: { cancelled: true, cancellationState: "pending" } }));
    await releaseDoctorSlotReservation({ doctorModel: Doctor, docId: doctor._id, slotDate: SLOT_DATE, slotTime: SLOT_TIME, reservationId: oldId });
    const newId = randomUUID();
    await reserveDoctorSlot({ doctorModel: Doctor, docId: doctor._id, slotDate: SLOT_DATE, slotTime: SLOT_TIME, reservationId: newId });
    await Appointment.create(makeAppointmentData({ docId: doctor._id, reservationId: newId }));

    const recovered = await recoverPendingSlotOperations({ appointmentModel: Appointment, doctorModel: Doctor });
    assert.equal(recovered.released, 1);
    assert.equal((await Appointment.findById(oldAppointment._id)).cancellationState, "completed");
    const storedDoctor = await Doctor.findById(doctor._id).lean();
    assert.deepEqual(storedDoctor.slot_reservations[SLOT_DATE].map(({ reservationId }) => reservationId), [newId]);
    assert.deepEqual(storedDoctor.slots_booked[SLOT_DATE], [SLOT_TIME]);
  });
});
