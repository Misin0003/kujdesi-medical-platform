import express from "express"
import cors from 'cors'
import 'dotenv/config'
import connectDB from "./config/mongodb.js"
import connectCloudinary from "./config/cloudinary.js"
import { createCorsOptions } from "./config/cors.js"
import appointmentModel from "./models/appointmentModel.js"
import userRouter from "./routes/userRoute.js"
import doctorRouter from "./routes/doctorRoute.js"
import adminRouter from "./routes/adminRoute.js"

// app config
const app = express()
const port = process.env.PORT || 4000
// middlewares
app.use(express.json())
app.use(cors(createCorsOptions()))

// api endpoints
app.use("/api/user", userRouter)
app.use("/api/admin", adminRouter)
app.use("/api/doctor", doctorRouter)

app.get("/", (req, res) => {
  res.send("API Working")
});

const startServer = async () => {
  await connectDB();
  const appointmentsWithoutBooleanCancellationStatus = await appointmentModel.countDocuments({ cancelled: { $not: { $type: "bool" } } });
  if (appointmentsWithoutBooleanCancellationStatus > 0) {
    throw new Error("Legacy appointments need reviewed boolean cancellation statuses before the active-slot index can be enabled.");
  }
  // Do not accept bookings until the unique active-slot index exists.
  await appointmentModel.createIndexes();
  await connectCloudinary();
  app.listen(port, () => console.log(`Server started on PORT:${port}`));
};

startServer().catch((error) => {
  console.error("Server startup failed; booking protection could not be initialized:", error.message);
  process.exitCode = 1;
});
