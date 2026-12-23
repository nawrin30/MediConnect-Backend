
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

import dotenv from "dotenv";
dotenv.config();

import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import rateLimit from "express-rate-limit";

// Route imports
import authRoutes from "./routes/auth.routes.js";
import doctorRoutes from "./routes/doctor.routes.js";
import appointmentRoutes from "./routes/appointment.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import aiRoutes from "./routes/ai.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import recordRoutes from "./routes/record.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import prescriptionRoutes from "./routes/prescription.routes.js";
import favoriteRoutes from "./routes/favorite.routes.js";
import reminderRoutes from "./routes/reminder.routes.js";
import doctorManagementRoutes from "./routes/doctor-management.routes.js";
import paymentRoutes from "./routes/payment.routes.js";



const app = express();

// Security middleware

app.use("/api/payments", paymentRoutes);
app.use(helmet());

app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000",
  credentials: true
}));

// Request middleware
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(morgan("dev"));

// API rate limiter
app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300
}));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "MediConnect API"
  });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/records", recordRoutes);
app.use("/api/admin", adminRoutes);

app.use("/api/prescriptions", prescriptionRoutes);
app.use("/api/favorites", favoriteRoutes);
app.use("/api/reminders", reminderRoutes);
app.use("/api/doctor-management", doctorManagementRoutes);

// Error handler
app.use((err, _req, res, _next) => {
  console.error(err);

  res.status(err.status || 500).json({
    message: err.message || "Internal server error"
  });
});

// Start server
const port = process.env.PORT || 5000;

mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    app.listen(port, () => {
      console.log(`MediConnect API running on ${port}`);
    });
  })
  .catch(err => {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  });
