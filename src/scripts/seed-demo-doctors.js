
import dns from "node:dns";
dns.setServers(["8.8.8.8", "8.8.4.4"]);

import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

import {
  User,
  DoctorProfile,
  Availability,
} from "../models/index.js";

const doctors = [
  ["Dr. Arafat Hossain", "Cardiology", "Dhaka", "Dhaka", "Saturday"],
  ["Dr. Nusrat Jahan", "Dermatology", "Dhaka", "Dhaka", "Friday"],
  ["Dr. Tanvir Ahmed", "Neurology", "Gazipur", "Dhaka", "Sunday"],
  ["Dr. Samira Rahman", "Gynecology", "Chattogram", "Chattogram", "Monday"],
  ["Dr. Mahmud Hasan", "General Medicine", "Narayanganj", "Dhaka", "Tuesday"],
  ["Dr. Farzana Akter", "Pediatrics", "Sylhet", "Sylhet", "Wednesday"],
  ["Dr. Rafiul Islam", "Orthopedics", "Manikganj", "Dhaka", "Thursday"],
  ["Dr. Tasnim Sultana", "Dentistry", "Rajshahi", "Rajshahi", "Friday"],
  ["Dr. Saif Rahman", "ENT", "Cumilla", "Chattogram", "Saturday"],
  ["Dr. Mehedi Hasan", "Ophthalmology", "Khulna", "Khulna", "Sunday"],
  ["Dr. Sadia Afrin", "Psychiatry", "Mymensingh", "Mymensingh", "Monday"],
  ["Dr. Imran Kabir", "Urology", "Bogura", "Rajshahi", "Tuesday"],
  ["Dr. Lamia Chowdhury", "Oncology", "Rangpur", "Rangpur", "Wednesday"],
  ["Dr. Fahim Ahmed", "Gastroenterology", "Savar", "Dhaka", "Thursday"],
  ["Dr. Nusrat Saba", "Endocrinology", "Barishal", "Barishal", "Friday"],
  ["Dr. Arman Hossain", "General Surgery", "Cox's Bazar", "Chattogram", "Saturday"],
  ["Dr. Jannatul Ferdous", "Endocrinology", "Jashore", "Khulna", "Sunday"],
  ["Dr. Shakib Rahman", "Pulmonology", "Tangail", "Dhaka", "Monday"],
  ["Dr. Maliha Islam", "General Medicine", "Pabna", "Rajshahi", "Tuesday"],
  ["Dr. Rashed Karim", "General Surgery", "Dinajpur", "Rangpur", "Wednesday"],

  ["Dr. Anika Rahman", "Cardiology", "Khulna", "Khulna", "Thursday"],
  ["Dr. Samiul Haque", "Dermatology", "Sylhet", "Sylhet", "Friday"],
  ["Dr. Rukaiya Islam", "Pediatrics", "Cumilla", "Chattogram", "Saturday"],
  ["Dr. Adnan Karim", "Neurology", "Dhaka", "Dhaka", "Sunday"],
  ["Dr. Mahira Chowdhury", "Gynecology", "Rajshahi", "Rajshahi", "Monday"],
  ["Dr. Zubair Ahmed", "Orthopedics", "Rangpur", "Rangpur", "Tuesday"],
  ["Dr. Tanjila Noor", "Dentistry", "Barishal", "Barishal", "Wednesday"],
  ["Dr. Fahad Rahman", "ENT", "Mymensingh", "Mymensingh", "Thursday"],
  ["Dr. Ishrat Jahan", "Ophthalmology", "Narayanganj", "Dhaka", "Friday"],
  ["Dr. Nabil Hasan", "General Medicine", "Bogura", "Rajshahi", "Saturday"],
];

const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

async function seedDoctors() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected.");

    for (let i = 0; i < doctors.length; i++) {
      const [name, specialization, district, division, offDay] =
        doctors[i];

      const email = `demo.doctor${i + 1}@mediconnect.test`;

      // Reserved fictional demo contact number
      const phone = `555${String(i + 1).padStart(7, "0")}`;

      let user = await User.findOne({ email });

      if (!user) {
        user = await User.create({
          name,
          email,
          phone,
          passwordHash: await bcrypt.hash(
            randomBytes(32).toString("hex"),
            12
          ),
          role: "DOCTOR",
          status: "ACTIVE",
          avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=e0e7ff&color=3730a3&size=256`,
        });
      } else {
        user.name = name;
        user.phone = phone;
        await user.save();
      }

      await DoctorProfile.findOneAndUpdate(
        { user: user._id },
        {
          $set: {
            specialization,
            qualification: "Demo Medical Profile",
           experienceYears: (i % 4) + 1,
            licenseNumber: `DEMO-NOT-VALID-${String(i + 1).padStart(3, "0")}`,
            fee: 500,
            bio: "Sample profile for MediConnect platform demonstration only. Not a real medical professional.",
            imageUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=e0e7ff&color=3730a3&size=256`,
            chamberName: "Demo location — not a real clinic",
            chamberAddress: `Demo address, ${district}`,
            district,
            division,
            verificationStatus: "APPROVED",
            active: true,
          },
        },
        { upsert: true, new: true, runValidators: true }
      );

      // Replace previous demo availability
      await Availability.deleteMany({ doctor: user._id });

      const schedule = weekdays
        .map((day, weekday) => {
          if (day === offDay) return null;

          return {
            doctor: user._id,
            weekday,
            startTime: "09:00",
            endTime: "13:00",
            slotMinutes: 30,
            active: true,
          };
        })
        .filter(Boolean);

      await Availability.insertMany(schedule);

      console.log(
        `Updated: ${name} | ${district} | ${phone} | Off: ${offDay}`
      );
    }

    console.log("\n30 Demo Doctor profiles updated successfully.");
  } catch (error) {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedDoctors();
