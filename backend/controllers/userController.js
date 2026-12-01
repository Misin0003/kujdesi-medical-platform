import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import validator from "validator";
import userModel from "../models/userModel.js";
import appointmentModel from "../models/appointmentModel.js";
import { v2 as cloudinary } from "cloudinary";
import doctorModel from "../models/doctorModel.js";
import { buildFreeAppointmentData, getDoctorAvailableSlots } from "../utils/appointmentSlots.js";
import { notifyBooking } from "../utils/bookingNotifications.js";
import { getDoctorsWithAvailableSlots, getSymptomRecommendation } from "../utils/chatbotService.js";
import { randomUUID } from "node:crypto";
import {
  cancelAppointmentSafely,
  confirmDoctorSlotReservation,
  reconcileAppointmentSaveFailure,
  releaseDoctorSlotReservation,
  reserveDoctorSlot,
} from "../utils/appointmentLifecycle.js";

const chatbot = async (req, res) => {
  try {
    const message = String(req.body.message || "").trim();
    if (!message) return res.status(400).json({ success: false, message: "Shkruani simptomat tuaja." });
    const recommendation = await getSymptomRecommendation(message);
    const doctors = await getDoctorsWithAvailableSlots({ doctorModel, appointmentModel, speciality: recommendation.speciality });
    const alternatives = doctors.length ? [] : await getDoctorsWithAvailableSlots({
      doctorModel,
      appointmentModel,
      excludeSpeciality: recommendation.speciality,
    });
    res.json({ success: true, ...recommendation, doctors, alternatives });
  } catch (error) { res.status(500).json({ success: false, message: error.message }); }
};

const availableDoctorSlots = async (req, res) => {
  try {
    const doctor = await doctorModel.findById(req.params.docId).select("available slots_booked slot_reservations");
    if (!doctor) return res.status(404).json({ success: false, message: "Mjeku nuk u gjet." });
    const appointments = await appointmentModel.find({
      docId: String(doctor._id), cancelled: { $ne: true },
    }).select("slotDate slotTime cancelled isCompleted");
    const days = getDoctorAvailableSlots(doctor, new Date(), appointments).filter((day) => day.slots.length > 0);
    res.json({ success: true, days });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// API për regjistrimin e përdoruesit


const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // kontrollo nëse të dhënat janë të plota
    if (!name || !email || !password) {
      return res.json({ success: false, message: "Mungojnë të dhënat" });
    }

    // validimi i formatit të email-it
    if (!validator.isEmail(email)) {
      return res.json({
        success: false,
        message: "Ju lutem shkruani një email të vlefshëm",
      });
    }

    // validimi i fjalëkalimit (të jetë i fortë)
    if (password.length < 8) {
      return res.json({
        success: false,
        message: "Ju lutem shkruani një fjalëkalim të fortë",
      });
    }

    // enkriptimi i fjalëkalimit
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const userData = {
      name,
      email,
      password: hashedPassword,
    };

    const newUser = new userModel(userData);
    const user = await newUser.save();
    const token = jwt.sign({ id: user._id, role: "patient" }, process.env.JWT_SECRET, { expiresIn: "8h" });

    res.json({ success: true, token });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për kyçjen e përdoruesit
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await userModel.findOne({ email });

    if (!user) {
      return res.json({ success: false, message: "Përdoruesi nuk ekziston" });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (isMatch) {
      const token = jwt.sign({ id: user._id, role: "patient" }, process.env.JWT_SECRET, { expiresIn: "8h" });
      res.json({ success: true, token });
    } else {
      res.json({ success: false, message: "Kredenciale të pavlefshme" });
    }
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për marrjen e të dhënave të profilit të përdoruesit
const getProfile = async (req, res) => {
  try {
    const { userId } = req.body;
    const userData = await userModel.findById(userId).select("-password");

    res.json({ success: true, userData });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për përditësimin e profilit të përdoruesit
const updateProfile = async (req, res) => {
  try {
    const { userId, name, phone, address, dob, gender } = req.body;
    const imageFile = req.file;

    if (!name || !phone || !dob || !gender) {
      return res.json({ success: false, message: "Mungojnë të dhënat" });
    }

    await userModel.findByIdAndUpdate(userId, {
      name,
      phone,
      address: JSON.parse(address),
      dob,
      gender,
    });

    if (imageFile) {
      // ngarkimi i fotos në Cloudinary
      const imageUpload = await cloudinary.uploader.upload(imageFile.path, {
        resource_type: "image",
      });
      const imageURL = imageUpload.secure_url;

      await userModel.findByIdAndUpdate(userId, { image: imageURL });
    }

    res.json({ success: true, message: "Profili u përditësua" });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për rezervimin e terminit
const bookAppointment = async (req, res) => {
  let reservedSlot = false;
  let saveAttempted = false;
  let cleanupAttempted = false;
  let appointmentSaved = false;
  const { userId, docId, slotDate, slotTime } = req.body;
  const reservationId = randomUUID();
  try {
    const docData = await doctorModel.findById(docId).select("-password");
    if (!docData || !docData.available) {
      return res.json({ success: false, message: "Mjeku nuk është i disponueshëm" });
    }
    const existingAppointments = await appointmentModel.find({
      docId: String(docData._id), cancelled: { $ne: true },
    }).select("slotDate slotTime cancelled isCompleted");
    const selectedDay = getDoctorAvailableSlots(docData, new Date(), existingAppointments).find((day) => day.dateKey === slotDate);
    if (!selectedDay?.slots.some((slot) => slot.time === slotTime)) {
      return res.json({ success: false, message: "Ky orar nuk është më i lirë. Zgjidhni një slot tjetër." });
    }
    const reserved = await reserveDoctorSlot({ doctorModel, docId, slotDate, slotTime, reservationId });
    if (!reserved) {
      return res.json({ success: false, message: "Ky orar sapo u rezervua. Zgjidhni një slot tjetër." });
    }
    reservedSlot = true;
    const userData = await userModel.findById(userId).select("-password");
    if (!userData) {
      cleanupAttempted = true;
      await releaseDoctorSlotReservation({ doctorModel, docId, slotDate, slotTime, reservationId });
      reservedSlot = false;
      return res.json({ success: false, message: "Pacienti nuk u gjet." });
    }
    const doctorSnapshot = docData.toObject();
    delete doctorSnapshot.slots_booked;
    delete doctorSnapshot.slot_reservations;
    const newAppointment = new appointmentModel(buildFreeAppointmentData({
      userId, docId, userData, docData: doctorSnapshot, slotDate, slotTime,
    }));
    newAppointment.reservationId = reservationId;
    saveAttempted = true;
    try {
      await newAppointment.save();
    } catch (saveError) {
      // MongoDB may have committed the write even when this request timed out.
      const reconciliation = await reconcileAppointmentSaveFailure({ appointmentModel, reservationId });
      if (reconciliation.status !== "persisted") {
        return res.status(503).json({ success: false, message: "Rezervimi është në verifikim. Kontrolloni terminet para se të provoni përsëri." });
      }
      console.warn("Appointment save returned an error after persistence:", saveError.message);
    }
    appointmentSaved = true;
    await confirmDoctorSlotReservation({ doctorModel, docId, slotDate, slotTime, reservationId })
      .catch((confirmError) => console.error("Slot confirmation deferred to recovery:", confirmError.message));
    await notifyBooking({
      event: "booked",
      patientEmail: userData.email,
      doctorName: docData.name,
      speciality: docData.speciality,
      slotDate,
      slotTime,
    });
    res.json({ success: true, message: "Termini u rezervua" });
  } catch (error) {
    if (reservedSlot && !saveAttempted && !cleanupAttempted && !appointmentSaved) {
      try {
        await releaseDoctorSlotReservation({ doctorModel, docId, slotDate, slotTime, reservationId });
      } catch (releaseError) {
        console.error("Slot release left for recovery:", releaseError.message);
        return res.status(503).json({ success: false, message: "Orari mbetet i bllokuar gjatë verifikimit. Ju lutemi provoni më vonë." });
      }
    }
    if (reservedSlot && cleanupAttempted && !appointmentSaved) {
      console.error("Slot cleanup outcome is uncertain; reservation token retained:", error.message);
      return res.status(503).json({ success: false, message: "Orari mbetet i bllokuar gjatë verifikimit. Ju lutemi provoni më vonë." });
    }
    console.error("Appointment operation failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

const cancelAppointment = async (req, res) => {
  try {
    const { userId, appointmentId } = req.body;
    const result = await cancelAppointmentSafely({
      appointmentModel,
      doctorModel,
      appointmentId,
      appointmentFilter: { userId },
    });
    if (result.status === "not-active") {
      const existing = await appointmentModel.findById(appointmentId);
      if (!existing || existing.userId !== userId) {
        return res.json({ success: false, message: "Veprim i paautorizuar" });
      }
      return res.json({ success: false, message: "Termini nuk mund të anulohet ose është anuluar tashmë." });
    }
    if (result.status !== "cancelled") {
      console.error("Appointment cancellation recovery required:", result.error?.message);
      return res.status(503).json({ success: false, message: "Anulimi nuk u përfundua plotësisht. Kontaktoni administratorin." });
    }
    const appointmentData = result.appointment;
    const { slotDate, slotTime } = appointmentData;
    await notifyBooking({
      event: "cancelled",
      patientEmail: appointmentData.userData?.email,
      doctorName: appointmentData.docData?.name,
      speciality: appointmentData.docData?.speciality,
      slotDate,
      slotTime,
    });
    res.json({ success: true, message: "Termini u anulua" });
  } catch (error) {
    console.error("Appointment operation failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

const listAppointment = async (req, res) => {
  try {
    const { userId } = req.body;
    const appointments = await appointmentModel.find({ userId });

    res.json({ success: true, appointments });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

export {
  loginUser,
  registerUser,
  getProfile,
  updateProfile,
  bookAppointment,
  listAppointment,
  cancelAppointment,
  chatbot,
  availableDoctorSlots,
};
