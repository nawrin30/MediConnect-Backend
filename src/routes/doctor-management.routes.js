
import { Router } from "express";
import {
  User,
  Appointment,
  Payment,
  Consultation,
  FollowUp
} from "../models/index.js";

import { auth, allow } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(auth, allow("DOCTOR"));

// =====================================
// 1. PATIENT MANAGEMENT
// =====================================

// Get doctor's patients
router.get("/patients", asyncHandler(async (req, res) => {
  const patientIds = await Appointment.distinct("patient", {
    doctor: req.user._id
  });

  const patients = await User.find({
    _id: { $in: patientIds },
    role: "PATIENT",
    status: "ACTIVE"
  }).select("name email phone gender dateOfBirth avatar");

  const result = await Promise.all(
    patients.map(async (patient) => {
      const [totalAppointments, completedAppointments, lastAppointment] =
        await Promise.all([
          Appointment.countDocuments({
            doctor: req.user._id,
            patient: patient._id
          }),
          Appointment.countDocuments({
            doctor: req.user._id,
            patient: patient._id,
            status: "COMPLETED"
          }),
          Appointment.findOne({
            doctor: req.user._id,
            patient: patient._id
          }).sort({ startsAt: -1 })
        ]);

      return {
        ...patient.toObject(),
        totalAppointments,
        completedAppointments,
        lastAppointment
      };
    })
  );

  res.json({ patients: result });
}));

// Get one patient's details
router.get("/patients/:patientId", asyncHandler(async (req, res) => {
  const hasAppointment = await Appointment.exists({
    doctor: req.user._id,
    patient: req.params.patientId
  });

  if (!hasAppointment) {
    return res.status(404).json({
      message: "Patient not found."
    });
  }

  const patient = await User.findOne({
    _id: req.params.patientId,
    role: "PATIENT",
    status: "ACTIVE"
  }).select("name email phone gender dateOfBirth avatar");

  if (!patient) {
    return res.status(404).json({
      message: "Patient not found."
    });
  }

  const appointments = await Appointment.find({
    doctor: req.user._id,
    patient: patient._id
  }).sort({ startsAt: -1 });

  const consultations = await Consultation.find({
    doctor: req.user._id,
    patient: patient._id
  }).sort({ consultationDate: -1 });

  res.json({
    patient,
    appointments,
    consultations
  });
}));

// =====================================
// 2. CONSULTATION HISTORY
// =====================================

// Get doctor's consultation history
router.get("/consultations", asyncHandler(async (req, res) => {
  const consultations = await Consultation.find({
    doctor: req.user._id
  })
    .populate("patient", "name email")
    .populate("appointment", "startsAt status")
    .populate("prescription")
    .sort({ consultationDate: -1 });

  res.json({ consultations });
}));

// Create consultation record
router.post("/consultations", asyncHandler(async (req, res) => {
  const {
    patientId,
    appointmentId,
    notes,
    diagnosis,
    followUpRequired
  } = req.body;

  if (!patientId || !appointmentId) {
    return res.status(400).json({
      message: "Patient and appointment are required."
    });
  }

  const appointment = await Appointment.findOne({
    _id: appointmentId,
    doctor: req.user._id,
    patient: patientId,
    status: "COMPLETED"
  });

  if (!appointment) {
    return res.status(403).json({
      message: "A completed appointment with this patient is required."
    });
  }

  const existing = await Consultation.findOne({
    doctor: req.user._id,
    appointment: appointmentId
  });

  if (existing) {
    return res.status(409).json({
      message: "Consultation record already exists."
    });
  }

  const consultation = await Consultation.create({
    doctor: req.user._id,
    patient: patientId,
    appointment: appointmentId,
    notes,
    diagnosis,
    followUpRequired: Boolean(followUpRequired)
  });

  res.status(201).json({
    message: "Consultation record created.",
    consultation
  });
}));

// =====================================
// 3. PATIENT FOLLOW-UP
// =====================================

// Get follow-up records
router.get("/follow-ups", asyncHandler(async (req, res) => {
  const followUps = await FollowUp.find({
    doctor: req.user._id
  })
    .populate("patient", "name email phone")
    .populate("appointment", "startsAt status")
    .sort({ scheduledAt: 1 });

  res.json({ followUps });
}));

// Create follow-up
router.post("/follow-ups", asyncHandler(async (req, res) => {
  const {
    patientId,
    appointmentId,
    scheduledAt,
    reason
  } = req.body;

  const date = new Date(scheduledAt);

  if (!patientId || !appointmentId || !Number.isFinite(date.getTime()) || date <= new Date()) {
    return res.status(400).json({
      message: "Valid patient, appointment and future follow-up date are required."
    });
  }

  const appointment = await Appointment.findOne({
    _id: appointmentId,
    doctor: req.user._id,
    patient: patientId,
    status: "COMPLETED"
  });

  if (!appointment) {
    return res.status(403).json({
      message: "A completed appointment with this patient is required."
    });
  }

  const followUp = await FollowUp.create({
    doctor: req.user._id,
    patient: patientId,
    appointment: appointmentId,
    scheduledAt: date,
    reason,
    status: "SCHEDULED"
  });

  res.status(201).json({
    message: "Follow-up scheduled.",
    followUp
  });
}));

// Update follow-up status
router.patch("/follow-ups/:id", asyncHandler(async (req, res) => {
  const allowedStatuses = [
    "SCHEDULED",
    "COMPLETED",
    "CANCELLED"
  ];

  const { status } = req.body;

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({
      message: "Invalid follow-up status."
    });
  }

  const followUp = await FollowUp.findOneAndUpdate(
    {
      _id: req.params.id,
      doctor: req.user._id
    },
    { $set: { status } },
    { new: true, runValidators: true }
  );

  if (!followUp) {
    return res.status(404).json({
      message: "Follow-up not found."
    });
  }

  res.json({
    message: "Follow-up updated.",
    followUp
  });
}));

// =====================================
// 4. EARNINGS & PAYMENT HISTORY
// =====================================

router.get("/earnings", asyncHandler(async (req, res) => {
  const payments = await Payment.aggregate([
    {
      $match: {
        status: "PAID"
      }
    },
    {
      $lookup: {
        from: "appointments",
        localField: "appointment",
        foreignField: "_id",
        as: "appointmentData"
      }
    },
    {
      $unwind: "$appointmentData"
    },
    {
      $match: {
        "appointmentData.doctor": req.user._id
      }
    },
    {
      $sort: {
        createdAt: -1
      }
    },
    {
      $project: {
        amount: 1,
        currency: 1,
        status: 1,
        transactionId: 1,
        gateway: 1,
        createdAt: 1,
        patient: 1,
        appointment: "$appointmentData"
      }
    }
  ]);

  const totalEarnings = payments.reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0
  );

  res.json({
    totalEarnings,
    totalTransactions: payments.length,
    currency: "BDT",
    payments
  });
}));

export default router;
