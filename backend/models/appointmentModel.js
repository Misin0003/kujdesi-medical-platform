import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  docId: { type: String, required: true },
  slotDate: { type: String, required: true },
  slotTime: { type: String, required: true },
  userData: { type: Object, required: true },
  docData: { type: Object, required: true },
  amount: { type: Number, required: true, default: 0 },
  reservationId: { type: String, unique: true, sparse: true },
  cancellationState: { type: String, enum: ["pending", "completed"] },
  date: { type: Number, required: true },
  cancelled: { type: Boolean, default: false },
  payment: { type: Boolean, default: false },
  isCompleted: { type: Boolean, default: false },
});

appointmentSchema.index(
  { docId: 1, slotDate: 1, slotTime: 1 },
  {
    unique: true,
    partialFilterExpression: { cancelled: false },
    name: "uniq_active_doctor_slot",
  }
);

const appointmentModel =
  mongoose.models.appointment ||
  mongoose.model("appointment", appointmentSchema);
export default appointmentModel;
