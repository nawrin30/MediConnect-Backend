
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";

import {
  User,
  DoctorProfile,
  Availability
} from "../models/index.js";

import { auth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000
};

const base = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(8)
});

// CREATE SESSION
function setSession(user, res) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured.");
  }

  const token = jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d"
    }
  );

  res.cookie("mc_token", token, COOKIE_OPTIONS);
}

// REGISTER
router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const parsed = base.extend({
      role: z.enum(["PATIENT", "DOCTOR", "ADMIN"]).default("PATIENT"),

      specialization: z.string().optional(),
      qualification: z.string().optional(),
      experienceYears: z.coerce.number().optional(),
      licenseNumber: z.string().optional(),
      fee: z.coerce.number().optional(),
      bio: z.string().optional(),

      chamberName: z.string().optional(),
      chamberAddress: z.string().optional(),
      district: z.string().optional(),
      division: z.string().optional(),

      availability: z.array(
        z.object({
          weekday: z.coerce.number().int().min(0).max(6),
          startTime: z.string().optional(),
          endTime: z.string().optional(),
          startTime2: z.string().optional(),
          endTime2: z.string().optional(),
          active: z.coerce.boolean().optional(),
          slotMinutes: z.coerce.number().optional()
        })
      ).optional()
    }).safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Please check the form fields.",
        errors: parsed.error.flatten()
      });
    }

    const d = parsed.data;

    if (
      d.role === "DOCTOR" &&
      (!d.specialization || !d.licenseNumber)
    ) {
      return res.status(400).json({
        message: "Doctor specialization and license number are required."
      });
    }

    const existingUser = await User.findOne({
      email: d.email.toLowerCase()
    });

    if (existingUser) {
      return res.status(409).json({
        message: "An account with this email already exists."
      });
    }

    const user = await User.create({
      name: d.name,
      email: d.email.toLowerCase(),
      phone: d.phone,
      passwordHash: await bcrypt.hash(d.password, 12),
      role: d.role
    });

    if (d.role === "DOCTOR") {
      await DoctorProfile.create({
        user: user._id,
        specialization: d.specialization,
        qualification: d.qualification,
        experienceYears: d.experienceYears,
        licenseNumber: d.licenseNumber,
        fee: d.fee,
        bio: d.bio,
        chamberName: d.chamberName,
        chamberAddress: d.chamberAddress,
        district: d.district,
        division: d.division
      });

      const rows = (d.availability || []).flatMap((x) => {
        if (!x.active) return [];

        return [
          [x.startTime, x.endTime],
          [x.startTime2, x.endTime2]
        ]
          .filter(([a, b]) => a && b && a < b)
          .map(([startTime, endTime]) => ({
            doctor: user._id,
            weekday: x.weekday,
            startTime,
            endTime,
            slotMinutes: x.slotMinutes || 30,
            active: true
          }));
      });

      if (rows.length) {
        await Availability.insertMany(rows);
      }
    }

    setSession(user, res);

    res.status(201).json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      },
      message:
        d.role === "DOCTOR"
          ? "Application submitted for admin verification."
          : "Account created."
    });
  })
);

// LOGIN
router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const { email, password, role } = req.body;

    const user = await User.findOne({
      email: String(email || "").toLowerCase()
    }).select("+passwordHash");

    if (
      !user ||
      !(await bcrypt.compare(password || "", user.passwordHash))
    ) {
      return res.status(401).json({
        message: "Email or password is incorrect."
      });
    }

    if (user.status !== "ACTIVE") {
      return res.status(403).json({
        message: "This account is currently blocked."
      });
    }

    if (role && user.role !== role) {
      return res.status(403).json({
        message: "Selected account type does not match this account."
      });
    }

    setSession(user, res);

    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  })
);

// LOGOUT
router.post("/logout", (_req, res) => {
  res.clearCookie("mc_token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/"
  });

  res.json({
    message: "Logged out."
  });
});

// CURRENT USER
router.get("/me", auth, (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role
    }
  });
});

// UPDATE CURRENT USER PROFILE
router.patch(
  "/me",
  auth,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).optional(),
      phone: z.string().trim().max(20).optional()
    });

    const parsed = schema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Please enter valid profile information.",
        errors: parsed.error.flatten()
      });
    }

    const updates = parsed.data;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "No profile information provided."
      });
    }

    if (updates.name !== undefined) {
      req.user.name = updates.name;
    }

    if (updates.phone !== undefined) {
      req.user.phone = updates.phone;
    }

    await req.user.save();

    res.json({
      message: "Profile updated successfully.",
      user: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        phone: req.user.phone,
        role: req.user.role
      }
    });
  })
);

export default router;
