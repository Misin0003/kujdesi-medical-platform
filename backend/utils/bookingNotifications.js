import { sendBookingEmail } from "./sendBookingEmail.js";
import { specialityLabel } from "./specialityLabels.js";

const ADMIN_EMAIL = process.env.ADMIN_NOTIFICATION_EMAIL || process.env.ADMIN_EMAIL;

const escapeHtml = (value = "") => String(value).replace(/[&<>\"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;",
}[character]));

const appointmentDetails = ({ doctorName, speciality, slotDate, slotTime, status }) =>
  `<p>Mjeku: ${escapeHtml(doctorName)}${speciality ? ` (${escapeHtml(specialityLabel(speciality))})` : ""}</p>` +
  `<p>Data dhe ora: ${escapeHtml(slotDate)} në ${escapeHtml(slotTime)}</p>` +
  `<p>Statusi: ${status}</p>`;

export const notifyBooking = async ({
  event,
  patientEmail,
  doctorName,
  speciality,
  slotDate,
  slotTime,
  adminEmail = ADMIN_EMAIL,
  sendEmail = sendBookingEmail,
}) => {
  const isCancellation = event === "cancelled";
  const status = isCancellation ? "I anuluar" : "I rezervuar";
  const title = isCancellation ? "Anulim termini" : "Rezervim i ri";
  const content = appointmentDetails({ doctorName, speciality, slotDate, slotTime, status });
  const patientMessage = isCancellation
    ? `<p>Termini juaj u anulua.</p>${content}`
    : `<p>Termini juaj u rezervua me sukses.</p>${content}<p>Faleminderit që zgjodhët Kujdesi.</p>`;
  const adminMessage = `<p>${isCancellation ? "Një termin u anulua." : "U krijua një rezervim i ri."}</p>${content}`;

  const deliveries = await Promise.allSettled([
    ...(patientEmail ? [sendEmail(patientEmail, `${title} – Kujdesi`, patientMessage)] : []),
    sendEmail(adminEmail, `${title} – Kujdesi`, adminMessage),
  ]);
  return deliveries.map((delivery) => delivery.status === "fulfilled"
    ? delivery.value
    : { sent: false, reason: "request-error" });
};
