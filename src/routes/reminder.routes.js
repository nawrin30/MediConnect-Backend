
import { Router } from "express";
import { MedicineReminder } from "../models/index.js";
import { auth, allow } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(auth, allow("PATIENT"));

// List reminders
router.get("/", asyncHandler(async (req, res) => {
  const reminders = await MedicineReminder.find({
    patient: req.user._id
  }).sort({ createdAt: -1 });

  res.json({ reminders });
}));

// Create reminder
router.post("/", asyncHandler(async (req, res) => {
  const {
    medicineName,
    dosage,
    times,
    startDate,
    endDate,
    notes
  } = req.body;

  if (
    !medicineName?.trim() ||
    !Array.isArray(times) ||
    times.length === 0 ||
    !startDate
  ) {
    return res.status(400).json({
      message: "Medicine name, reminder times and start date are required."
    });
  }

  const validTimes = times.every(time =>
    typeof time === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  );

  if (!validTimes) {
    return res.status(400).json({
      message: "Reminder times must use HH:mm format."
    });
  }

  const start = new Date(startDate);
  const end = endDate ? new Date(endDate) : null;

  if (
    Number.isNaN(start.getTime()) ||
    (end && Number.isNaN(end.getTime())) ||
    (end && end < start)
  ) {
    return res.status(400).json({
      message: "Please provide valid reminder dates."
    });
  }

  const reminder = await MedicineReminder.create({
    patient: req.user._id,
    medicineName: medicineName.trim(),
    dosage,
    times,
    startDate: start,
    endDate: end,
    notes
  });

  res.status(201).json({
    message: "Medicine reminder created.",
    reminder
  });
}));

// Update reminder
router.patch("/:id", asyncHandler(async (req, res) => {
  const allowed = [
    "medicineName",
    "dosage",
    "times",
    "startDate",
    "endDate",
    "notes",
    "active"
  ];

  const updates = Object.fromEntries(
    Object.entries(req.body).filter(([key]) =>
      allowed.includes(key)
    )
  );

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({
      message: "No valid updates provided."
    });
  }

  if (
    updates.times &&
    (!Array.isArray(updates.times) ||
      updates.times.length === 0 ||
      !updates.times.every(time =>
        typeof time === "string" &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
      ))
  ) {
    return res.status(400).json({
      message: "Invalid reminder times."
    });
  }

  const reminder = await MedicineReminder.findOneAndUpdate(
    {
      _id: req.params.id,
      patient: req.user._id
    },
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!reminder) {
    return res.status(404).json({
      message: "Reminder not found."
    });
  }

  res.json({
    message: "Reminder updated.",
    reminder
  });
}));

// Delete reminder
router.delete("/:id", asyncHandler(async (req, res) => {
  const result = await MedicineReminder.deleteOne({
    _id: req.params.id,
    patient: req.user._id
  });

  if (!result.deletedCount) {
    return res.status(404).json({
      message: "Reminder not found."
    });
  }

  res.json({
    message: "Reminder deleted."
  });
}));

export default router;
