import jwt from "jsonwebtoken";
import appointmentModel from "../models/appointmentModel.js";
import doctorModel from "../models/doctorModel.js";
import bcrypt from "bcrypt";
import validator from "validator";
import { v2 as cloudinary } from "cloudinary";
import userModel from "../models/userModel.js";
import { cancelAppointmentSafely, recoverPendingSlotOperations } from "../utils/appointmentLifecycle.js";
import { notifyBooking } from "../utils/bookingNotifications.js";

// API për hyrjen e administratorit
const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || !process.env.JWT_SECRET) {
      return res.status(503).json({ success: false, message: "Autentifikimi i administratorit nuk është konfiguruar." });
    }

    if (
      email === process.env.ADMIN_EMAIL &&
      password === process.env.ADMIN_PASSWORD
    ) {
      const token = jwt.sign({ role: "admin", sub: email }, process.env.JWT_SECRET, { expiresIn: "8h" });
      res.json({ success: true, token });
    } else {
      res.status(401).json({ success: false, message: "Kredenciale të pavlefshme" });
    }
  } catch (error) {
    console.error("Admin login failed:", error.message);
    res.status(500).json({ success: false, message: "Hyrja nuk mund të përfundohej." });
  }
};

// API për të marrë listën e të gjitha termineve
const appointmentsAdmin = async (req, res) => {
  try {
    const appointments = await appointmentModel.find({});
    res.json({ success: true, appointments });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për anulimin e terminit
const appointmentCancel = async (req, res) => {
  try {
    const { appointmentId } = req.body;
    const result = await cancelAppointmentSafely({ appointmentModel, doctorModel, appointmentId });
    if (result.status === "cancelled") {
      const appointment = result.appointment;
      await notifyBooking({
        event: "cancelled",
        patientEmail: appointment.userData?.email,
        doctorName: appointment.docData?.name,
        speciality: appointment.docData?.speciality,
        slotDate: appointment.slotDate,
        slotTime: appointment.slotTime,
      });
      return res.json({ success: true, message: "Termini u anulua" });
    }
    if (result.status === "recovery-required" || result.status === "release-failed") {
      console.error("Appointment cancellation recovery required:", result.error?.message);
      return res.status(503).json({ success: false, message: "Anulimi nuk u përfundua plotësisht. Provoni përsëri ose kontaktoni administratorin." });
    }
    if (result.status === "not-active") {
      return res.json({ success: false, message: "Termini nuk mund të anulohet." });
    }
    return res.status(503).json({ success: false, message: "Anulimi nuk u konfirmua. Provoni përsëri." });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

const recoverSlotOperations = async (_req, res) => {
  try {
    const result = await recoverPendingSlotOperations({ appointmentModel, doctorModel });
    res.json({ success: true, result });
  } catch (error) {
    console.error("Slot operation recovery failed:", error.message);
    res.status(503).json({ success: false, message: "Rikuperimi nuk mundi të përfundojë." });
  }
};

// API për shtimin e mjekut
const addDoctor = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      speciality,
      degree,
      experience,
      about,
      address,
    } = req.body;
    const imageFile = req.file;

    // kontrollo nëse të dhënat janë të plota
    if (
      !name ||
      !email ||
      !password ||
      !speciality ||
      !degree ||
      !experience ||
      !about ||
      !address
    ) {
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

    // ngarkimi i fotos në Cloudinary
    const imageUpload = await cloudinary.uploader.upload(imageFile.path, {
      resource_type: "image",
    });
    const imageUrl = imageUpload.secure_url;

    const doctorData = {
      name,
      email,
      image: imageUrl,
      password: hashedPassword,
      speciality,
      degree,
      experience,
      about,
      fees: 0,
      address: JSON.parse(address),
      date: Date.now(),
    };

    const newDoctor = new doctorModel(doctorData);
    await newDoctor.save();
    res.json({ success: true, message: "Mjeku u shtua" });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për të marrë listën e të gjithë mjekëve për panelin admin
const allDoctors = async (req, res) => {
  try {
    const doctors = await doctorModel.find({}).select("-password -slot_reservations");
    res.json({ success: true, doctors });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për të marrë të dhënat e dashboard-it për panelin admin
const adminDashboard = async (req, res) => {
  try {
    const doctors = await doctorModel.find({});
    const users = await userModel.find({});
    const appointments = await appointmentModel.find({});

    const dashData = {
      doctors: doctors.length,
      appointments: appointments.length,
      patients: users.length,
      latestAppointments: appointments.reverse(),
    };

    res.json({ success: true, dashData });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

export {
  loginAdmin,
  appointmentsAdmin,
  appointmentCancel,
  recoverSlotOperations,
  addDoctor,
  allDoctors,
  adminDashboard,
};
