
import { Router } from "express";

import { auth, allow } from "../middleware/auth.js";
import {
  Prescription,
  Appointment,
  User
} from "../models/index.js";

import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

// Doctor creates a prescription
router.post(
  "/",
  auth,
  allow("DOCTOR"),
  asyncHandler(async (req, res) => {
    const {
      patientId,
      appointmentId,
      diagnosis,
      medicines,
      advice,
      testsRecommended,
      followUpDate
    } = req.body;

    if (!patientId || !diagnosis || !Array.isArray(medicines) || medicines.length === 0) {
      return res.status(400).json({
        message: "Patient, diagnosis and medicines are required."
      });
    }

    const patient = await User.findOne({
      _id: patientId,
      role: "PATIENT",
      status: "ACTIVE"
    });

    if (!patient) {
      return res.status(404).json({
        message: "Patient not found."
      });
    }

    if (appointmentId) {
      const appointment = await Appointment.findOne({
        _id: appointmentId,
        doctor: req.user._id,
        patient: patientId,
        status: { $in: ["CONFIRMED", "COMPLETED"] }
      });

      if (!appointment) {
        return res.status(403).json({
          message: "No matching confirmed appointment found."
        });
      }
    }

    const prescription = await Prescription.create({
      patient: patientId,
      doctor: req.user._id,
      appointment: appointmentId || undefined,
      diagnosis,
      medicines,
      advice,
      testsRecommended,
      followUpDate
    });

    res.status(201).json({
      message: "Prescription issued successfully.",
      prescription
    });
  })
);

// Patient views prescription history
router.get(
  "/my",
  auth,
  allow("PATIENT"),
  asyncHandler(async (req, res) => {
    const prescriptions = await Prescription.find({
      patient: req.user._id,
      status: "ACTIVE"
    })
      .populate("doctor", "name email")
      .populate("appointment", "startsAt")
      .sort({ issuedAt: -1 });

    res.json({ prescriptions });
  })
);

// Doctor views prescriptions they issued
router.get(
  "/doctor",
  auth,
  allow("DOCTOR"),
  asyncHandler(async (req, res) => {
    const prescriptions = await Prescription.find({
      doctor: req.user._id
    })
      .populate("patient", "name email")
      .sort({ issuedAt: -1 });

    res.json({ prescriptions });
  })
);

// Doctor views one of their prescriptions
router.get(
  "/:id",
  auth,
  allow("DOCTOR", "PATIENT"),
  asyncHandler(async (req, res) => {
    const filter = { _id: req.params.id };

    if (req.user.role === "DOCTOR") {
      filter.doctor = req.user._id;
    } else {
      filter.patient = req.user._id;
    }

    const prescription = await Prescription.findOne(filter)
      .populate("doctor", "name email")
      .populate("patient", "name email");

    if (!prescription) {
      return res.status(404).json({
        message: "Prescription not found."
      });
    }

    res.json({ prescription });
  })
);

export default router;
