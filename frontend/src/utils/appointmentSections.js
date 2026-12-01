const timezoneParts = (date) => Object.fromEntries(
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Belgrade", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date).filter(({ type }) => type !== "literal").map(({ type, value }) => [type, Number(value)])
);

const parseMinutes = (value = "") => {
  const match = value.trim().replace(/[\u00a0\u202f]/g, " ").match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (minute > 59 || hour > 23) return null;
  if (match[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = match[3].toUpperCase() === "AM" ? hour % 12 : (hour % 12) + 12;
  }
  return hour * 60 + minute;
};

const isFuture = (appointment, now) => {
  const [day, month, year] = (appointment.slotDate || "").split("_").map(Number);
  const minutes = parseMinutes(appointment.slotTime);
  if (!day || !month || !year || minutes === null) return false;
  const current = timezoneParts(now);
  const appointmentOrder = [year, month, day, minutes];
  const currentOrder = [current.year, current.month, current.day, current.hour * 60 + current.minute];
  for (let index = 0; index < appointmentOrder.length; index += 1) {
    if (appointmentOrder[index] !== currentOrder[index]) return appointmentOrder[index] > currentOrder[index];
  }
  return false;
};

export const groupAppointments = (appointments = [], now = new Date()) => appointments.reduce((sections, appointment) => {
  if (appointment.cancelled) sections.cancelled.push(appointment);
  else if (appointment.isCompleted) sections.completed.push(appointment);
  else if (isFuture(appointment, now)) sections.upcoming.push(appointment);
  else sections.pending.push(appointment);
  return sections;
}, { upcoming: [], pending: [], cancelled: [], completed: [] });
