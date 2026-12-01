const activeAppointmentFilter = { cancelled: { $ne: true }, isCompleted: { $ne: true } };
const slotPathFor = (field, date) => `${field}.${date}`;

export const reserveDoctorSlot = async ({ doctorModel, docId, slotDate, slotTime, reservationId, now = new Date() }) => {
  const legacyPath = slotPathFor("slots_booked", slotDate);
  const reservationsPath = slotPathFor("slot_reservations", slotDate);
  const result = await doctorModel.updateOne(
    {
      _id: docId,
      available: true,
      [legacyPath]: { $ne: slotTime },
      [reservationsPath]: { $not: { $elemMatch: { time: slotTime } } },
    },
    {
      $addToSet: {
        [legacyPath]: slotTime,
        [reservationsPath]: { time: slotTime, reservationId, createdAt: now, state: "pending" },
      },
    }
  );
  return Boolean(result.modifiedCount);
};

// One atomic doctor-document update owns both the legacy slot marker and its token.
// A stale cleanup can only remove the marker while its exact token still owns it.
export const releaseDoctorSlotReservation = async ({
  doctorModel, docId, slotDate, slotTime, reservationId,
}) => {
  const legacyPath = slotPathFor("slots_booked", slotDate);
  const reservationsPath = slotPathFor("slot_reservations", slotDate);
  const result = await doctorModel.updateOne(
    {
      _id: docId,
      [reservationsPath]: { $elemMatch: { time: slotTime, reservationId } },
    },
    {
      $pull: {
        [legacyPath]: slotTime,
        [reservationsPath]: { time: slotTime, reservationId },
      },
    }
  );
  return result.matchedCount > 0 ? "released" : "not-owner";
};

export const confirmDoctorSlotReservation = async ({ doctorModel, docId, slotDate, slotTime, reservationId }) => {
  const reservationsPath = slotPathFor("slot_reservations", slotDate);
  return doctorModel.updateOne(
    { _id: docId, [reservationsPath]: { $elemMatch: { time: slotTime, reservationId } } },
    { $set: { [`${reservationsPath}.$.state`]: "confirmed" } }
  );
};

export const reconcileAppointmentSaveFailure = async ({ appointmentModel, reservationId }) => {
  try {
    const appointment = await appointmentModel.findOne({ reservationId });
    return appointment ? { status: "persisted", appointment } : { status: "pending" };
  } catch (error) {
    return { status: "pending", error };
  }
};

const claimLegacySlot = async ({ doctorModel, docId, slotDate, slotTime, reservationId, now }) => {
  const legacyPath = slotPathFor("slots_booked", slotDate);
  const reservationsPath = slotPathFor("slot_reservations", slotDate);
  const claim = await doctorModel.updateOne(
    {
      _id: docId,
      [legacyPath]: slotTime,
      [reservationsPath]: { $not: { $elemMatch: { time: slotTime } } },
    },
    {
      $addToSet: {
        [reservationsPath]: { time: slotTime, reservationId, createdAt: now, legacy: true },
      },
    }
  );
  return Boolean(claim.modifiedCount);
};

const slotOwnershipAfterMiss = async ({ doctorModel, docId, slotDate, slotTime, reservationId }) => {
  const doctor = await doctorModel.findById(docId).select("slots_booked slot_reservations");
  if (!doctor) return "missing-doctor";
  const reservations = doctor.slot_reservations?.[slotDate] || [];
  const owner = reservations.find((reservation) => reservation.time === slotTime);
  if (owner) return owner.reservationId === reservationId ? "still-owned" : "owned-by-another";
  const booked = (doctor.slots_booked?.[slotDate] || []).includes(slotTime);
  return booked ? "legacy-unclaimed" : "free";
};

const releaseForAppointment = async ({ appointmentModel, doctorModel, appointment }) => {
  const reservationId = appointment.reservationId || `legacy-${appointment._id}`;
  if (!appointment.reservationId) {
    const claimed = await claimLegacySlot({
      doctorModel,
      docId: appointment.docId,
      slotDate: appointment.slotDate,
      slotTime: appointment.slotTime,
      reservationId,
      now: new Date(),
    });
    if (!claimed) {
      const state = await slotOwnershipAfterMiss({
        doctorModel, docId: appointment.docId, slotDate: appointment.slotDate,
        slotTime: appointment.slotTime, reservationId,
      });
      if (state === "legacy-unclaimed" || state === "missing-doctor") return "recovery-required";
      if (state === "still-owned") {
        // A previous cancellation attempt already claimed this legacy slot.
      } else {
        // An absent legacy marker or a different token means we must not touch that slot.
        return "already-released";
      }
    }
  }

  const state = await releaseDoctorSlotReservation({
    doctorModel,
    docId: appointment.docId,
    slotDate: appointment.slotDate,
    slotTime: appointment.slotTime,
    reservationId,
  });
  if (state === "released") return "released";

  const ownership = await slotOwnershipAfterMiss({
    doctorModel, docId: appointment.docId, slotDate: appointment.slotDate,
    slotTime: appointment.slotTime, reservationId,
  });
  if (ownership === "still-owned" || ownership === "legacy-unclaimed" || ownership === "missing-doctor") {
    return "recovery-required";
  }
  return "already-released";
};

export const cancelAppointmentSafely = async ({
  appointmentModel,
  doctorModel,
  appointmentId,
  appointmentFilter = {},
}) => {
  let appointment = await appointmentModel.findOneAndUpdate(
    { _id: appointmentId, ...appointmentFilter, ...activeAppointmentFilter },
    { $set: { cancelled: true, cancellationState: "pending" } },
    { new: true }
  );

  if (!appointment) {
    appointment = await appointmentModel.findOne({
      _id: appointmentId,
      ...appointmentFilter,
      cancelled: true,
      isCompleted: false,
      cancellationState: "pending",
    });
    if (!appointment) return { status: "not-active" };
  }

  try {
    const releaseState = await releaseForAppointment({ appointmentModel, doctorModel, appointment });
    if (releaseState === "recovery-required") return { status: "recovery-required", appointment };
    await appointmentModel.updateOne(
      { _id: appointmentId, ...appointmentFilter, cancelled: true, cancellationState: "pending" },
      { $set: { cancellationState: "completed" } }
    );
    return { status: "cancelled", appointment };
  } catch (error) {
    // Keep the durable pending state. Recovery uses the reservation token and never
    // pulls a slot now owned by a later booking.
    return { status: "recovery-required", appointment, error };
  }
};

export const recoverPendingSlotOperations = async ({
  appointmentModel,
  doctorModel,
  olderThan = new Date(Date.now() - 15 * 60 * 1000),
}) => {
  const doctors = await doctorModel.find({}).select("slots_booked slot_reservations");
  const recovered = { confirmed: 0, released: 0, pending: 0 };

  for (const doctor of doctors) {
    for (const [slotDate, entries] of Object.entries(doctor.slot_reservations || {})) {
      for (const reservation of entries || []) {
        if ((reservation.state !== "pending" && reservation.legacy !== true)
          || !reservation.createdAt || new Date(reservation.createdAt) > olderThan) continue;
        try {
          const appointment = await appointmentModel.findOne({ reservationId: reservation.reservationId });
          if (!appointment) {
            await releaseDoctorSlotReservation({
              doctorModel, docId: doctor._id, slotDate, slotTime: reservation.time,
              reservationId: reservation.reservationId,
            });
            recovered.released += 1;
            continue;
          }
          if (appointment.cancelled) {
            const result = await releaseForAppointment({ appointmentModel, doctorModel, appointment });
            if (result === "recovery-required") {
              recovered.pending += 1;
              continue;
            }
            await appointmentModel.updateOne(
              { _id: appointment._id, cancelled: true, cancellationState: "pending" },
              { $set: { cancellationState: "completed" } }
            );
            recovered.released += 1;
          } else {
            await confirmDoctorSlotReservation({
              doctorModel, docId: doctor._id, slotDate, slotTime: reservation.time,
              reservationId: reservation.reservationId,
            });
            recovered.confirmed += 1;
          }
        } catch {
          recovered.pending += 1;
        }
      }
    }
  }

  // Legacy appointments do not yet carry reservation tokens. Resume only explicit
  // cancellation operations; the helper first claims the old slot before releasing it.
  const pendingCancellations = await appointmentModel.find({
    cancelled: true,
    isCompleted: false,
    cancellationState: "pending",
  });
  for (const appointment of pendingCancellations) {
    try {
      const state = await releaseForAppointment({ appointmentModel, doctorModel, appointment });
      if (state === "recovery-required") {
        recovered.pending += 1;
        continue;
      }
      await appointmentModel.updateOne(
        { _id: appointment._id, cancelled: true, cancellationState: "pending" },
        { $set: { cancellationState: "completed" } }
      );
      recovered.released += 1;
    } catch {
      recovered.pending += 1;
    }
  }

  return recovered;
};

export const completeAppointmentSafely = async ({ appointmentModel, appointmentId, docId }) => {
  const filter = { _id: appointmentId, docId, ...activeAppointmentFilter };
  const completed = await appointmentModel.findOneAndUpdate(
    filter,
    { $set: { isCompleted: true } },
    { new: true }
  );
  if (completed) return { status: "completed", appointment: completed };

  const existing = await appointmentModel.findOne({ _id: appointmentId, docId });
  if (!existing) return { status: "not-authorized" };
  if (existing.cancelled) return { status: "cancelled" };
  if (existing.isCompleted) return { status: "already-completed", appointment: existing };
  return { status: "not-active" };
};
