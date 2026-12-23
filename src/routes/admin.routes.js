
import { Router } from "express";
import bcrypt from "bcryptjs";

import { auth, allow } from "../middleware/auth.js";
import {
  User,
  DoctorProfile,
  Availability,
  Payment,
  Appointment,
  Specialization,
  Review
} from "../models/index.js";

import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(auth, allow("ADMIN"));

// ========================================
// DOCTOR VERIFICATION
// ========================================

router.get("/doctors/pending", asyncHandler(async (req, res) => {
  const doctors = await DoctorProfile.find({
    verificationStatus: "PENDING"
  })
    .populate("user", "name email phone avatar")
    .sort({ createdAt: 1 });

  res.json({ doctors });
}));

// ========================================
// ADD DOCTOR
// ========================================

router.post("/doctors", asyncHandler(async (req, res) => {
  const {
    name, email, phone, password,
    specialization, qualification,
    experienceYears, licenseNumber,
    fee, bio, imageUrl,
    chamberName, chamberAddress,
    district, division, availability
  } = req.body;

  if (!name || !email || !password || !specialization || !licenseNumber) {
    return res.status(400).json({
      message: "Name, email, password, specialization and license number are required."
    });
  }

  if (String(password).length < 8) {
    return res.status(400).json({
      message: "Password must contain at least 8 characters."
    });
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  if (await User.findOne({ email: normalizedEmail })) {
    return res.status(409).json({
      message: "An account with this email already exists."
    });
  }

  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    phone,
    passwordHash: await bcrypt.hash(password, 12),
    role: "DOCTOR"
  });

  try {
    const profile = await DoctorProfile.create({
      user: user._id,
      specialization,
      qualification,
      experienceYears,
      licenseNumber,
      fee,
      bio,
      imageUrl,
      chamberName,
      chamberAddress,
      district,
      division,
      verificationStatus: "APPROVED",
      active: true
    });

    const rows = Array.isArray(availability)
      ? availability
          .filter(slot => slot.active)
          .flatMap(slot =>
            [
              [slot.startTime, slot.endTime],
              [slot.startTime2, slot.endTime2]
            ]
              .filter(([start, end]) => start && end && start < end)
              .map(([startTime, endTime]) => ({
                doctor: user._id,
                weekday: Number(slot.weekday),
                startTime,
                endTime,
                slotMinutes: Number(slot.slotMinutes) || 30,
                active: true
              }))
          )
      : [];

    if (rows.length) {
      await Availability.insertMany(rows);
    }

    const result = await DoctorProfile.findById(profile._id)
      .populate("user", "name email phone avatar");

    res.status(201).json({
      message: "Doctor added successfully.",
      doctor: result
    });
  } catch (error) {
    await DoctorProfile.deleteOne({ user: user._id });
    await Availability.deleteMany({ doctor: user._id });
    await User.deleteOne({ _id: user._id });
    throw error;
  }
}));

// ========================================
// UPDATE DOCTOR VERIFICATION
// ========================================

router.patch("/doctors/:id/verification", asyncHandler(async (req, res) => {
  const { status } = req.body;

  if (!["APPROVED", "REJECTED", "SUSPENDED"].includes(status)) {
    return res.status(400).json({
      message: "Invalid verification status."
    });
  }

  const profile = await DoctorProfile.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        verificationStatus: status,
        active: status === "APPROVED"
      }
    },
    { new: true, runValidators: true }
  ).populate("user", "name email phone");

  if (!profile) {
    return res.status(404).json({
      message: "Doctor application not found."
    });
  }

  res.json({
    message: "Doctor verification updated.",
    profile
  });
}));

// ========================================
// USER MANAGEMENT
// ========================================

router.get("/users", asyncHandler(async (req, res) => {
  const filter = {};

  if (req.query.role) {
    filter.role = req.query.role;
  }

  const users = await User.find(filter)
    .select("name email phone role status createdAt")
    .sort({ createdAt: -1 })
    .limit(200);

  res.json({ users });
}));

router.patch("/users/:id/status", asyncHandler(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) {
    return res.status(400).json({
      message: "You cannot block your own admin account."
    });
  }

  const { status } = req.body;

  if (!["ACTIVE", "BLOCKED"].includes(status)) {
    return res.status(400).json({
      message: "Invalid status."
    });
  }

  const user = await User.findByIdAndUpdate(
    req.params.id,
    { $set: { status } },
    { new: true, runValidators: true }
  ).select("name email phone role status");

  if (!user) {
    return res.status(404).json({
      message: "User not found."
    });
  }

  res.json({
    message: "User status updated.",
    user
  });
}));

// ========================================
// PAYMENT MANAGEMENT
// ========================================

router.get("/payments", asyncHandler(async (req, res) => {
  const payments = await Payment.find()
    .populate("patient", "name email")
    .populate({
      path: "appointment",
      select: "startsAt status doctor",
      populate: {
        path: "doctor",
        select: "name email"
      }
    })
    .sort({ createdAt: -1 })
    .limit(300);

  res.json({ payments });
}));

router.patch("/payments/:id/status", asyncHandler(async (req, res) => {
  const { status, refundAmount, refundReason } = req.body;

  if (status === "PAID") {
    return res.status(403).json({
      message: "Payment can only be marked PAID after SSLCommerz server-side verification."
    });
  }

  if (!["FAILED", "CANCELLED", "REFUNDED"].includes(status)) {
    return res.status(400).json({
      message: "Invalid payment status."
    });
  }

  const payment = await Payment.findById(req.params.id);

  if (!payment) {
    return res.status(404).json({
      message: "Payment not found."
    });
  }

  if (status === "REFUNDED") {
    if (payment.status !== "PAID") {
      return res.status(400).json({
        message: "Only paid transactions can be marked refunded."
      });
    }

    const amount = Number(refundAmount);

    if (!Number.isFinite(amount) || amount <= 0 || amount > Number(payment.amount)) {
      return res.status(400).json({
        message: "Invalid refund amount."
      });
    }

    payment.refundAmount = amount;
    payment.refundReason = String(refundReason || "Admin processed refund").slice(0, 500);
  }

  payment.status = status;
  await payment.save();

  res.json({
    message: "Payment record updated.",
    payment
  });
}));

// ========================================
// SPECIALIZATION MANAGEMENT
// ========================================

router.get("/specializations", asyncHandler(async (req, res) => {
  const specializations = await Specialization.find()
    .sort({ name: 1 });

  res.json({ specializations });
}));

router.post("/specializations", asyncHandler(async (req, res) => {
  const name = String(req.body.name || "").trim();
  const description = String(req.body.description || "").trim();

  if (!name) {
    return res.status(400).json({
      message: "Specialization name is required."
    });
  }

  const existing = await Specialization.findOne({
    name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" }
  });

  if (existing) {
    return res.status(409).json({
      message: "Specialization already exists."
    });
  }

  const specialization = await Specialization.create({
    name,
    description,
    active: true
  });

  res.status(201).json({
    message: "Specialization created.",
    specialization
  });
}));

router.patch("/specializations/:id", asyncHandler(async (req, res) => {
  const updates = {};

  if (req.body.name !== undefined) {
    const name = String(req.body.name).trim();

    if (!name) {
      return res.status(400).json({
        message: "Name cannot be empty."
      });
    }

    updates.name = name;
  }

  if (req.body.description !== undefined) {
    updates.description = String(req.body.description).trim();
  }

  if (req.body.active !== undefined) {
    updates.active = Boolean(req.body.active);
  }

  const specialization = await Specialization.findByIdAndUpdate(
    req.params.id,
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!specialization) {
    return res.status(404).json({
      message: "Specialization not found."
    });
  }

  res.json({
    message: "Specialization updated.",
    specialization
  });
}));

router.delete("/specializations/:id", asyncHandler(async (req, res) => {
  const specialization = await Specialization.findByIdAndDelete(req.params.id);

  if (!specialization) {
    return res.status(404).json({
      message: "Specialization not found."
    });
  }

  res.json({
    message: "Specialization deleted."
  });
}));

// ========================================
// REVIEW & RATING MANAGEMENT
// ========================================

router.get("/reviews", asyncHandler(async (req, res) => {
  const filter = {};

  if (req.query.status) {
    filter.moderationStatus = req.query.status;
  }

  const reviews = await Review.find(filter)
    .populate("patient", "name email")
    .populate("doctor", "name email")
    .populate("appointment", "startsAt")
    .sort({ createdAt: -1 })
    .limit(300);

  res.json({ reviews });
}));

router.patch("/reviews/:id/moderation", asyncHandler(async (req, res) => {
  const { status, note } = req.body;

  if (!["APPROVED", "REJECTED", "PENDING"].includes(status)) {
    return res.status(400).json({
      message: "Invalid moderation status."
    });
  }

  const review = await Review.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        moderationStatus: status,
        moderatedBy: req.user._id,
        moderatedAt: new Date(),
        moderationNote: String(note || "").slice(0, 500)
      }
    },
    { new: true, runValidators: true }
  );

  if (!review) {
    return res.status(404).json({
      message: "Review not found."
    });
  }

  res.json({
    message: "Review moderation updated.",
    review
  });
}));

// ========================================
// REPORTS & ANALYTICS
// ========================================

router.get("/analytics", asyncHandler(async (req, res) => {
  const [
    totalUsers,
    totalPatients,
    totalDoctors,
    totalAppointments,
    completedAppointments,
    pendingAppointments,
    payments
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: "PATIENT" }),
    User.countDocuments({ role: "DOCTOR" }),
    Appointment.countDocuments(),
    Appointment.countDocuments({ status: "COMPLETED" }),
    Appointment.countDocuments({ status: "PENDING" }),
    Payment.find({ status: "PAID" }).select("amount")
  ]);

  const totalRevenue = payments.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  res.json({
    analytics: {
      totalUsers,
      totalPatients,
      totalDoctors,
      totalAppointments,
      completedAppointments,
      pendingAppointments,
      totalPaidTransactions: payments.length,
      totalRevenue,
      currency: "BDT"
    }
  });
}));
// =====================================
// ADMIN APPOINTMENT MANAGEMENT
// =====================================

router.get("/appointments", async (req, res) => {
  try {
    const appointments = await Appointment.find()
      .populate("patient", "name email phone")
      .populate("doctor", "name email phone")
      .sort({ createdAt: -1 })
      .limit(300);

    res.json({
      success: true,
      appointments
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to load appointments",
      error: error.message
    });
  }
});

router.patch("/appointments/:id/status", async (req, res) => {
  try {
    const allowedStatuses = [
      "CONFIRMED",
      "DECLINED",
      "COMPLETED",
      "CANCELLED"
    ];

    const { status } = req.body;

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        message: "Invalid appointment status"
      });
    }

    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({
        message: "Appointment not found"
      });
    }

    if (
      status === "CONFIRMED" &&
      appointment.paymentStatus !== "PAID" &&
      !(
        appointment.paymentStatus === "DEMO_PAID" &&
        String(process.env.DEMO_PAYMENTS_ENABLED).toLowerCase() === "true"
      )
    ) {
      return res.status(400).json({
        message: "Payment must be completed before confirming this appointment."
      });
    }

    appointment.status = status;
    await appointment.save();

    res.json({
      success: true,
      message: "Appointment status updated",
      appointment
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to update appointment",
      error: error.message
    });
  }
});
export default router;
