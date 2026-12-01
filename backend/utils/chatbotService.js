import { inferSpeciality, matchSymptomSpeciality, symptomSpecialities, validatedSpeciality } from "./symptomRouting.js";
import { getDoctorAvailableSlots } from "./appointmentSlots.js";

const safeReply = (aiAvailable, urgent) => {
  if (urgent) {
    return "Simptomat që përshkruani mund të kërkojnë vlerësim të menjëhershëm. Kërkoni ndihmë urgjente mjekësore. Ky chatbot nuk vendos diagnoza.";
  }
  return aiAvailable
    ? "Ky është orientim i përgjithshëm për të gjetur një mjek, jo diagnozë."
    : "Shërbimi AI nuk është i disponueshëm; sugjerimi bazohet në përputhje bazë të fjalëve dhe nuk është diagnozë.";
};

const urgentSymptoms = /dhimbje.{0,15}gjoks|vështirësi.{0,20}frymëmarr|nuk mund.{0,15}marr.{0,10}frym|humbje.{0,15}vetëdije|gjakderdhje.{0,15}e rëndë|shenja.{0,15}goditje/i;

export const getSymptomRecommendation = async (
  message,
  { apiKey = process.env.GROQ_API_KEY, model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile", fetchImpl = globalThis.fetch, timeoutMs = 8000 } = {}
) => {
  const fallbackSpeciality = inferSpeciality(message);
  const ruleSpeciality = matchSymptomSpeciality(message);
  const urgent = urgentSymptoms.test(message);
  if (!apiKey) {
    return { speciality: fallbackSpeciality, aiAvailable: false, reply: safeReply(false, urgent) };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: `Je asistent orientues shëndetësor në shqip. Mos diagnostiko, mos përshkruaj barna dhe mos sugjero trajtim. Zgjidh vetëm një specialitet nga: ${symptomSpecialities.join(", ")}. Kthe vetëm JSON: {"speciality":"..."}.` },
          { role: "user", content: message },
        ],
      }),
    });
    if (!response.ok) throw new Error("provider-error");
    const raw = (await response.json()).choices?.[0]?.message?.content || "";
    const parsed = JSON.parse(raw.replace(/^```json\s*|```$/g, "").trim());
    const speciality = ruleSpeciality || validatedSpeciality(parsed.speciality, fallbackSpeciality);
    return { speciality, aiAvailable: true, reply: safeReply(true, urgent) };
  } catch {
    return { speciality: fallbackSpeciality, aiAvailable: false, reply: safeReply(false, urgent) };
  } finally {
    clearTimeout(timeout);
  }
};

export const getDoctorsWithAvailableSlots = async ({ doctorModel, appointmentModel, speciality, excludeSpeciality, now = new Date() }) => {
  const filter = { available: true };
  if (speciality) filter.speciality = speciality;
  if (excludeSpeciality) filter.speciality = { $ne: excludeSpeciality };
  const doctors = await doctorModel.find(filter)
    .select("name speciality image slots_booked slot_reservations address available");
  const doctorIds = doctors.map((doctor) => String(doctor._id));
  const appointments = doctorIds.length ? await appointmentModel.find({
    docId: { $in: doctorIds }, cancelled: { $ne: true },
  }).select("docId slotDate slotTime cancelled isCompleted") : [];
  const appointmentsByDoctor = new Map();
  for (const appointment of appointments) {
    const key = String(appointment.docId);
    appointmentsByDoctor.set(key, [...(appointmentsByDoctor.get(key) || []), appointment]);
  }
  return doctors.map((doctor) => {
    const availableSlots = getDoctorAvailableSlots(doctor, now, appointmentsByDoctor.get(String(doctor._id)) || []);
    const publicDoctor = doctor.toObject();
    delete publicDoctor.slots_booked;
    delete publicDoctor.slot_reservations;
    return { ...publicDoctor, availableSlots };
  }).filter((doctor) => doctor.availableSlots.some((day) => day.slots.length > 0));
};
