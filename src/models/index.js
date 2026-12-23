
import mongoose from "mongoose";

const opts = { timestamps: true };

// ===============================
// USER
// ===============================
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  phone: String,
  passwordHash: { type: String, required: true, select: false },
  role: {
    type: String,
    enum: ["PATIENT", "DOCTOR", "ADMIN"],
    default: "PATIENT"
  },
  status: {
    type: String,
    enum: ["ACTIVE", "BLOCKED"],
    default: "ACTIVE"
  },
  gender: String,
  dateOfBirth: Date,
  avatar: String
}, opts);

// ===============================
// DOCTOR PROFILE
// ===============================
const doctorSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    unique: true
  },
  specialization: { type: String, required: true },
  qualification: String,
  experienceYears: { type: Number, min: 0, default: 0 },
  licenseNumber: { type: String, required: true },
  fee: { type: Number, min: 0, default: 0 },
  bio: String,
  imageUrl: String,

  chamberName: String,
  chamberAddress: String,
  district: String,
  division: String,

  verificationStatus: {
    type: String,
    enum: ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"],
    default: "PENDING"
  },

  active: { type: Boolean, default: true }
}, opts);

// ===============================
// APPOINTMENT
// ===============================
const appointmentSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  startsAt: { type: Date, required: true },
  durationMinutes: { type: Number, default: 30 },
  reason: { type: String, maxlength: 1000 },

  status: {
    type: String,
    enum: [
      "PENDING",
      "CONFIRMED",
      "COMPLETED",
      "CANCELLED",
      "DECLINED"
    ],
    default: "PENDING"
  },

  declineReason: String,
  fee: { type: Number, min: 0, default: 0 },

  paymentStatus: {
    type: String,
    enum: ["PENDING", "PAID", "DEMO_PAID", "FAILED", "CANCELLED", "REFUNDED"],
    default: "PENDING"
  }
}, opts);

appointmentSchema.index({ doctor: 1, startsAt: 1, status: 1 });
appointmentSchema.index({ patient: 1, startsAt: -1 });

// ===============================
// PAYMENT
// ===============================
const paymentSchema = new mongoose.Schema({
  appointment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Appointment",
    required: true
  },
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  amount: { type: Number, min: 0 },
  currency: { type: String, default: "BDT" },

  status: {
    type: String,
    enum: ["PENDING", "PAID", "DEMO_PAID", "FAILED", "CANCELLED", "REFUNDED"],
    default: "PENDING"
  },

  transactionId: String,
  gatewayPageURL: String,
  gatewaySessionKey: String,
  gateway: { type: String, default: "SSLCOMMERZ_SANDBOX" },

  refundAmount: { type: Number, min: 0, default: 0 },
  refundTransactionId: String,
  refundReason: String,
  refundedAt: Date
}, opts);

paymentSchema.index({ patient: 1, createdAt: -1 });
paymentSchema.index({ transactionId: 1 });

// ===============================
// DOCTOR AVAILABILITY
// ===============================
const availabilitySchema = new mongoose.Schema({
  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  weekday: { type: Number, min: 0, max: 6, required: true },
  startTime: String,
  endTime: String,
  slotMinutes: { type: Number, default: 30 },
  active: { type: Boolean, default: true }
}, opts);

// ===============================
// NOTIFICATION
// ===============================
const notificationSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  title: String,
  message: String,
  readAt: Date,
  type: String,
  link: String
}, opts);

// ===============================
// HEALTH RECORD / LAB REPORT
// ===============================
const recordSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User"
  },

  title: { type: String, required: true },
  category: {
    type: String,
    enum: [
      "LAB_REPORT",
      "MEDICAL_REPORT",
      "SCAN",
      "PRESCRIPTION",
      "OTHER"
    ],
    default: "OTHER"
  },

  fileName: String,
  fileType: String,
  fileSize: Number,

  // Store a private storage key, not a public file URL.
  privateStorageKey: String,

  notes: String,
  reportDate: Date
}, opts);

recordSchema.index({ patient: 1, createdAt: -1 });

// ===============================
// DIGITAL PRESCRIPTION
// ===============================
const prescriptionSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  appointment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Appointment"
  },

  diagnosis: String,

  medicines: [{
    name: { type: String, required: true },
    dosage: String,
    frequency: String,
    duration: String,
    instructions: String
  }],

  advice: String,
  testsRecommended: [String],
  followUpDate: Date,

  issuedAt: { type: Date, default: Date.now },

  status: {
    type: String,
    enum: ["ACTIVE", "REVISED", "CANCELLED"],
    default: "ACTIVE"
  }
}, opts);

prescriptionSchema.index({ patient: 1, issuedAt: -1 });
prescriptionSchema.index({ doctor: 1, issuedAt: -1 });

// ===============================
// MEDICINE REMINDER
// ===============================
const medicineReminderSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  prescription: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Prescription"
  },

  medicineName: { type: String, required: true },
  dosage: String,

  times: [{
    type: String
  }],

  startDate: { type: Date, required: true },
  endDate: Date,

  active: { type: Boolean, default: true },

  notes: String,

  lastNotifiedAt: Date
}, opts);

medicineReminderSchema.index({ patient: 1, active: 1 });

// ===============================
// FAVORITE DOCTOR
// ===============================
const favoriteDoctorSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  }
}, opts);

favoriteDoctorSchema.index(
  { patient: 1, doctor: 1 },
  { unique: true }
);

// ===============================
// CONSULTATION HISTORY
// ===============================
const consultationSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  appointment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Appointment"
  },

  prescription: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Prescription"
  },

  consultationDate: { type: Date, default: Date.now },

  notes: String,
  diagnosis: String,
  followUpRequired: { type: Boolean, default: false }
}, opts);

consultationSchema.index({ patient: 1, consultationDate: -1 });
consultationSchema.index({ doctor: 1, consultationDate: -1 });

// ===============================
// PATIENT FOLLOW-UP
// ===============================
const followUpSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  appointment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Appointment"
  },

  scheduledAt: { type: Date, required: true },

  reason: String,

  status: {
    type: String,
    enum: ["PENDING", "SCHEDULED", "COMPLETED", "CANCELLED"],
    default: "PENDING"
  },

  reminderSent: { type: Boolean, default: false }
}, opts);

followUpSchema.index({ doctor: 1, scheduledAt: 1 });
followUpSchema.index({ patient: 1, scheduledAt: 1 });

// ===============================
// SPECIALIZATION MANAGEMENT
// ===============================
const specializationSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, unique: true },
  description: String,
  active: { type: Boolean, default: true }
}, opts);

// ===============================
// REVIEW & RATING
// ===============================
const reviewSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  appointment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Appointment"
  },

  rating: { type: Number, min: 1, max: 5 },
  comment: String,

  moderationStatus: {
    type: String,
    enum: ["PENDING", "APPROVED", "REJECTED"],
    default: "PENDING"
  },

  moderatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User"
  },

  moderatedAt: Date,
  moderationNote: String
}, opts);

reviewSchema.index({ doctor: 1, moderationStatus: 1 });

// ===============================
// AI CONVERSATION
// ===============================
const conversationSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  title: String,

  messages: [{
    role: String,
    content: String,
    createdAt: { type: Date, default: Date.now }
  }]
}, opts);

// ===============================
// EXPORT MODELS
// ===============================
export const User =
  mongoose.models.User || mongoose.model("User", userSchema);

export const DoctorProfile =
  mongoose.models.DoctorProfile ||
  mongoose.model("DoctorProfile", doctorSchema);

export const Appointment =
  mongoose.models.Appointment ||
  mongoose.model("Appointment", appointmentSchema);

export const Payment =
  mongoose.models.Payment ||
  mongoose.model("Payment", paymentSchema);

export const Availability =
  mongoose.models.Availability ||
  mongoose.model("Availability", availabilitySchema);

export const Notification =
  mongoose.models.Notification ||
  mongoose.model("Notification", notificationSchema);

export const HealthRecord =
  mongoose.models.HealthRecord ||
  mongoose.model("HealthRecord", recordSchema);

export const Prescription =
  mongoose.models.Prescription ||
  mongoose.model("Prescription", prescriptionSchema);

export const MedicineReminder =
  mongoose.models.MedicineReminder ||
  mongoose.model("MedicineReminder", medicineReminderSchema);

export const FavoriteDoctor =
  mongoose.models.FavoriteDoctor ||
  mongoose.model("FavoriteDoctor", favoriteDoctorSchema);

export const Consultation =
  mongoose.models.Consultation ||
  mongoose.model("Consultation", consultationSchema);

export const FollowUp =
  mongoose.models.FollowUp ||
  mongoose.model("FollowUp", followUpSchema);

export const Specialization =
  mongoose.models.Specialization ||
  mongoose.model("Specialization", specializationSchema);

export const Review =
  mongoose.models.Review ||
  mongoose.model("Review", reviewSchema);

export const AIConversation =
  mongoose.models.AIConversation ||
  mongoose.model("AIConversation", conversationSchema);
