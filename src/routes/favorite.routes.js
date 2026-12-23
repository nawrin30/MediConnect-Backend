
import { Router } from "express";
import { FavoriteDoctor, User, DoctorProfile } from "../models/index.js";
import { auth, allow } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(auth, allow("PATIENT"));

// List favorite doctors
router.get("/", asyncHandler(async (req, res) => {
  const favorites = await FavoriteDoctor.find({
    patient: req.user._id
  }).populate({
    path: "doctor",
    select: "name email avatar status"
  });

  const doctors = favorites
    .filter(item => item.doctor?.status === "ACTIVE")
    .map(item => item.doctor);

  res.json({ doctors });
}));

// Add favorite doctor
router.post("/:doctorId", asyncHandler(async (req, res) => {
  const doctor = await User.findOne({
    _id: req.params.doctorId,
    role: "DOCTOR",
    status: "ACTIVE"
  });

  if (!doctor) {
    return res.status(404).json({
      message: "Doctor not found."
    });
  }

  const profile = await DoctorProfile.findOne({
    user: doctor._id,
    verificationStatus: "APPROVED",
    active: true
  });

  if (!profile) {
    return res.status(404).json({
      message: "Doctor profile is not available."
    });
  }

  const favorite = await FavoriteDoctor.findOneAndUpdate(
    {
      patient: req.user._id,
      doctor: doctor._id
    },
    {
      $setOnInsert: {
        patient: req.user._id,
        doctor: doctor._id
      }
    },
    {
      upsert: true,
      new: true
    }
  );

  res.status(201).json({
    message: "Doctor added to favorites.",
    favorite
  });
}));

// Remove favorite doctor
router.delete("/:doctorId", asyncHandler(async (req, res) => {
  const result = await FavoriteDoctor.deleteOne({
    patient: req.user._id,
    doctor: req.params.doctorId
  });

  if (!result.deletedCount) {
    return res.status(404).json({
      message: "Favorite doctor not found."
    });
  }

  res.json({
    message: "Doctor removed from favorites."
  });
}));

export default router;
