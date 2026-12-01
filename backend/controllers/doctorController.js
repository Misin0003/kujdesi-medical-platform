import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import doctorModel from "../models/doctorModel.js";
import appointmentModel from "../models/appointmentModel.js";
import { cancelAppointmentSafely, completeAppointmentSafely } from "../utils/appointmentLifecycle.js";
import { notifyBooking } from "../utils/bookingNotifications.js";

// API për hyrjen e mjekut
const loginDoctor = async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await doctorModel.findOne({ email });

    if (!user) {
      return res.json({ success: false, message: "Kredenciale të pavlefshme" });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (isMatch) {
      const token = jwt.sign({ id: user._id, role: "doctor" }, process.env.JWT_SECRET, { expiresIn: "8h" });
      res.json({ success: true, token });
    } else {
      res.json({ success: false, message: "Kredenciale të pavlefshme" });
    }
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për marrjen e termineve të mjekut (paneli i mjekut)
const appointmentsDoctor = async (req, res) => {
  try {
    const { docId } = req.body;
    const appointments = await appointmentModel.find({ docId });

    res.json({ success: true, appointments });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për anulimin e terminit nga mjeku
const appointmentCancel = async (req, res) => {
  try {
    const { docId, appointmentId } = req.body;
    const result = await cancelAppointmentSafely({
      appointmentModel,
      doctorModel,
      appointmentId,
      appointmentFilter: { docId },
    });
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
      return res.status(503).json({ success: false, message: "Anulimi nuk u përfundua plotësisht. Kontaktoni administratorin." });
    }
    const existing = await appointmentModel.findOne({ _id: appointmentId, docId });
    if (existing) return res.json({ success: false, message: "Termini nuk mund të anulohet ose është anuluar tashmë." });
    res.json({ success: false, message: "Nuk lejohet anulimi i terminit" });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për shënimin e terminit si të përfunduar (paneli i mjekut)
const appointmentComplete = async (req, res) => {
  try {
    const { docId, appointmentId } = req.body;
    const result = await completeAppointmentSafely({ appointmentModel, appointmentId, docId });
    if (result.status === "completed") {
      return res.json({ success: true, message: "Termini u përfundua" });
    }
    if (result.status === "already-completed") {
      return res.json({ success: true, message: "Termini ishte përfunduar më parë" });
    }
    if (result.status === "cancelled") {
      return res.json({ success: false, message: "Termini i anuluar nuk mund të përfundohet" });
    }
    res.json({ success: false, message: "Veprimi nuk u lejua" });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për marrjen e listës së mjekëve (Frontend)
const doctorList = async (req, res) => {
  try {
    const doctors = await doctorModel.find({}).select(["-password", "-email", "-slot_reservations"]);
    res.json({ success: true, doctors });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për ndryshimin e disponueshmërisë së mjekut (Admin & Doctor)
const changeAvailablity = async (req, res) => {
  try {
    const { docId } = req.body;

    const docData = await doctorModel.findById(docId);
    await doctorModel.findByIdAndUpdate(docId, {
      available: !docData.available,
    });

    res.json({ success: true, message: "Disponueshmëria u ndryshua" });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për marrjen e profilit të mjekut (paneli i mjekut)
const doctorProfile = async (req, res) => {
  try {
    const { docId } = req.body;
    const profileData = await doctorModel.findById(docId).select("-password -slot_reservations");

    res.json({ success: true, profileData });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për përditësimin e profilit të mjekut
const updateDoctorProfile = async (req, res) => {
  try {
    const { docId, address, available } = req.body;

    await doctorModel.findByIdAndUpdate(docId, { address, available });

    res.json({ success: true, message: "Profili u përditësua me sukses" });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

// API për të dhënat e dashboard-it të mjekut
const doctorDashboard = async (req, res) => {
  try {
    const { docId } = req.body;

    const appointments = await appointmentModel.find({ docId });

    let patients = [];

    appointments.map((item) => {
      if (!patients.includes(item.userId)) {
        patients.push(item.userId);
      }
    });

    const dashData = {
      appointments: appointments.length,
      patients: patients.length,
      latestAppointments: appointments.reverse(),
    };

    res.json({ success: true, dashData });
  } catch (error) {
    console.error("Controller request failed:", error.name);
    res.json({ success: false, message: error.message });
  }
};

export {
  loginDoctor,
  appointmentsDoctor,
  appointmentCancel,
  doctorList,
  changeAvailablity,
  appointmentComplete,
  doctorDashboard,
  doctorProfile,
  updateDoctorProfile,
};
