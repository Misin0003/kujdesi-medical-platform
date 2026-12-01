export const APPOINTMENT_TIME_ZONE = "Europe/Belgrade";

const zonedDateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: APPOINTMENT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const getZonedParts = (date) => Object.fromEntries(
  zonedDateTime.formatToParts(date)
    .filter(({ type }) => type !== "literal")
    .map(({ type, value }) => [type, Number(value)])
);

const localTimeToUtc = (year, month, day, minutes) => {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const desiredUtc = Date.UTC(year, month - 1, day, hour, minute);
  const displayed = getZonedParts(new Date(desiredUtc));
  const displayedAsUtc = Date.UTC(
    displayed.year, displayed.month - 1, displayed.day,
    displayed.hour, displayed.minute, displayed.second
  );
  return new Date(desiredUtc + desiredUtc - displayedAsUtc);
};

export const slotTimeToMinutes = (value) => {
  if (typeof value !== "string") return null;
  const match = value.trim().replace(/[\u00a0\u202f]/g, " ").match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (minute > 59 || hour > 23) return null;
  if (match[3]) {
    if (hour < 1 || hour > 12) return null;
    if (match[3].toUpperCase() === "AM") hour %= 12;
    else hour = (hour % 12) + 12;
  }
  return hour * 60 + minute;
};

export const getAvailableSlots = (slotsBooked = {}, now = new Date()) => {
  const today = getZonedParts(now);
  return Array.from({ length: 7 }, (_, offset) => {
    const calendarDate = new Date(Date.UTC(today.year, today.month - 1, today.day + offset));
    const year = calendarDate.getUTCFullYear();
    const month = calendarDate.getUTCMonth() + 1;
    const day = calendarDate.getUTCDate();
    const dateKey = `${day}_${month}_${year}`;
    const bookedMinutes = new Set((slotsBooked[dateKey] || []).map(slotTimeToMinutes).filter(Number.isFinite));

    const currentMinutes = today.hour * 60 + today.minute;
    const firstSlot = offset === 0
      ? Math.max(10 * 60, Math.ceil((currentMinutes + 1) / 30) * 30)
      : 10 * 60;
    const slots = [];

    for (let minutes = firstSlot; minutes < 21 * 60; minutes += 30) {
      if (bookedMinutes.has(minutes)) continue;
      const hour = Math.floor(minutes / 60);
      const minute = minutes % 60;
      const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
      const instant = localTimeToUtc(year, month, day, minutes);
      if (instant <= now) continue;
      slots.push({ time, instant: instant.toISOString() });
    }

    return { dateKey, year, month, day, weekday: calendarDate.getUTCDay(), slots };
  });
};

export const getDoctorAvailableSlots = (doctor, now = new Date(), appointments = []) => {
  if (!doctor?.available) return [];
  const booked = Object.fromEntries(
    Object.entries(doctor.slots_booked || {}).map(([date, times]) => [date, [...times]])
  );
  for (const [date, reservations] of Object.entries(doctor.slot_reservations || {})) {
    booked[date] = [...(booked[date] || []), ...(reservations || []).map(({ time }) => time)];
  }
  for (const appointment of appointments) {
    if (appointment.cancelled === true) continue;
    booked[appointment.slotDate] = [...(booked[appointment.slotDate] || []), appointment.slotTime];
  }
  return getAvailableSlots(booked, now);
};

export const buildFreeAppointmentData = ({ userId, docId, userData, docData, slotDate, slotTime, date = Date.now() }) => ({
  userId,
  docId,
  userData,
  docData,
  amount: 0,
  slotTime,
  slotDate,
  date,
});
