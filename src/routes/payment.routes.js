import { Router } from "express";
import { randomBytes } from "node:crypto";
import {
  Payment,
  Appointment,
  User,
  DoctorProfile
} from "../models/index.js";
import { auth, allow } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

const SANDBOX_INIT_URL =
  "https://sandbox.sslcommerz.com/gwprocess/v4/api.php";

const SANDBOX_VALIDATE_URL =
  "https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php";

const frontendUrl = () =>
  (process.env.FRONTEND_URL || "").replace(/\/+$/, "");

const backendUrl = () => {
  const value = (process.env.BACKEND_URL || "").replace(/\/+$/, "");
  if (!value || !value.startsWith("https://")) {
    throw new Error("BACKEND_URL must be configured with the HTTPS backend URL.");
  }
  return value;
};

const getGatewayCredentials = () => {
  if (String(process.env.SSLCOMMERZ_IS_LIVE).toLowerCase() === "true") {
    throw new Error("Live payments are disabled. Use SSLCommerz Sandbox only.");
  }

  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD;

  if (!storeId || !storePassword) {
    throw new Error("SSLCommerz Sandbox credentials are not configured.");
  }

  return { storeId, storePassword };
};

const redirectResult = (res, result) => {
  const base = frontendUrl();
  if (!base) {
    return res.status(500).send("Frontend URL is not configured.");
  }
  return res.redirect(303, `${base}/appointments?payment=${result}`);
};

// Validate with SSLCommerz server before marking payment PAID.
async function validateAndMarkPaid(payload) {
  const tranId = String(payload?.tran_id || "").trim();
  const valId = String(payload?.val_id || "").trim();

  if (!tranId || !valId) {
    throw new Error("Missing transaction validation information.");
  }

  const payment = await Payment.findOne({ transactionId: tranId });
  if (!payment) {
    throw new Error("Payment transaction was not found.");
  }

  if (payment.status !== "PENDING" && payment.status !== "PAID") {
    throw new Error("This payment is not eligible for gateway verification.");
  }

  if (payment.status === "REFUNDED") {
    throw new Error("This payment has already been refunded.");
  }

  const { storeId, storePassword } = getGatewayCredentials();

  const query = new URLSearchParams({
    val_id: valId,
    store_id: storeId,
    store_passwd: storePassword,
    v: "1",
    format: "json"
  });

  const response = await fetch(
    `${SANDBOX_VALIDATE_URL}?${query.toString()}`
  );

  if (!response.ok) {
    throw new Error("SSLCommerz validation service is unavailable.");
  }

  const result = await response.json();

  const validStatus = ["VALID", "VALIDATED"].includes(
    String(result.status || "").toUpperCase()
  );

  const amountMatches =
    Math.round(Number(result.amount) * 100) ===
    Math.round(Number(payment.amount) * 100);

  const transactionMatches =
    String(result.tran_id || "") === tranId;

  const currencyMatches =
    String(result.currency || "").toUpperCase() === "BDT";

  const safeRisk =
    String(result.risk_level ?? "") === "0";

  if (
    !validStatus ||
    !amountMatches ||
    !transactionMatches ||
    !currencyMatches ||
    !safeRisk
  ) {
    throw new Error("SSLCommerz payment validation failed.");
  }

  // Idempotent update: repeated callbacks cannot create another payment.
  if (payment.status !== "PAID") {
    payment.status = "PAID";
    await payment.save();

    await Appointment.findByIdAndUpdate(
      payment.appointment,
      { paymentStatus: "PAID" }
    );
  }

  return payment;
}

// Public callbacks must remain BEFORE router.use(auth).
router.post("/success", asyncHandler(async (req, res) => {
  try {
    await validateAndMarkPaid(req.body);
    return redirectResult(res, "success");
  } catch {
    return redirectResult(res, "verification-pending");
  }
}));

router.post("/fail", asyncHandler(async (req, res) => {
  const tranId = String(req.body?.tran_id || "").trim();

  if (tranId) {
    const payment = await Payment.findOne({
      transactionId: tranId,
      status: "PENDING"
    });

    if (payment) {
      payment.status = "FAILED";
      await payment.save();

      await Appointment.findByIdAndUpdate(
        payment.appointment,
        { paymentStatus: "FAILED" }
      );
    }
  }

  return redirectResult(res, "failed");
}));

router.post("/cancel", asyncHandler(async (req, res) => {
  const tranId = String(req.body?.tran_id || "").trim();

  if (tranId) {
    const payment = await Payment.findOne({
      transactionId: tranId,
      status: "PENDING"
    });

    if (payment) {
      payment.status = "CANCELLED";
      await payment.save();

      await Appointment.findByIdAndUpdate(
        payment.appointment,
        { paymentStatus: "CANCELLED" }
      );
    }
  }

  return redirectResult(res, "cancelled");
}));

// Server-to-server IPN listener.
router.post("/ipn", asyncHandler(async (req, res) => {
  const status = String(req.body?.status || "").toUpperCase();

  if (status === "VALID" && req.body?.val_id && req.body?.tran_id) {
    await validateAndMarkPaid(req.body);
  }

  return res.status(200).json({ received: true });
}));

// All routes below this point require patient authentication.
router.use(auth);

// Demo-only payment simulation. No financial details are accepted.
router.post("/:id/demo", allow("PATIENT"), asyncHandler(async (req, res) => {
  if (String(process.env.DEMO_PAYMENTS_ENABLED).toLowerCase() !== "true") {
    return res.status(403).json({ message: "Demo payments are disabled." });
  }

  const payment = await Payment.findOne({
    _id: req.params.id,
    patient: req.user._id
  });

  if (!payment) {
    return res.status(404).json({ message: "Payment not found." });
  }

  if (payment.status !== "PENDING") {
    return res.status(400).json({ message: "Only pending payments can use Demo Payment." });
  }

  const appointment = await Appointment.findById(payment.appointment);

  if (!appointment || String(appointment.patient) !== String(req.user._id)) {
    return res.status(404).json({ message: "Appointment not found." });
  }

  if (["CANCELLED", "DECLINED", "COMPLETED"].includes(appointment.status)) {
    return res.status(400).json({ message: "Demo payment is unavailable for this appointment." });
  }

  payment.status = "DEMO_PAID";
  payment.gateway = "DEMO_ONLY";
  payment.transactionId = `DEMO-${Date.now()}`;
  payment.gatewayPageURL = undefined;
  payment.gatewaySessionKey = undefined;
  await payment.save();

  appointment.paymentStatus = "DEMO_PAID";
  await appointment.save();

  return res.json({
    success: true,
    demo: true,
    message: "Demo payment recorded. No money was charged."
  });
}));

// Patient payment history
router.get("/my", allow("PATIENT"), asyncHandler(async (req, res) => {
  const payments = await Payment.find({
    patient: req.user._id
  })
    .populate({
      path: "appointment",
      populate: {
        path: "doctor",
        select: "name email"
      }
    })
    .sort({ createdAt: -1 });

  res.json({ success: true, payments });
}));

// Start or resume Sandbox checkout.
router.post("/:id/checkout", allow("PATIENT"), asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({
    _id: req.params.id,
    patient: req.user._id
  });

  if (!payment) {
    return res.status(404).json({ message: "Payment not found." });
  }

  if (payment.status === "PAID") {
    return res.status(400).json({ message: "This payment is already completed." });
  }

  if (["REFUNDED"].includes(payment.status)) {
    return res.status(400).json({ message: "This payment cannot be processed." });
  }

  const appointment = await Appointment.findById(payment.appointment);

  if (!appointment || String(appointment.patient) !== String(req.user._id)) {
    return res.status(404).json({ message: "Appointment not found." });
  }

  if (["CANCELLED", "DECLINED", "COMPLETED"].includes(appointment.status)) {
    return res.status(400).json({
      message: "Payment is unavailable for this appointment."
    });
  }

  // Preserve the booked fee. Recover only legacy appointments
  // whose fee was saved as zero.
  let amount = Number(appointment.fee);

  if (!Number.isFinite(amount) || amount <= 0) {
    const doctorProfile = await DoctorProfile.findOne({
      user: appointment.doctor,
      verificationStatus: "APPROVED",
      active: true
    }).select("fee");

    const currentFee = Number(doctorProfile?.fee);

    if (Number.isFinite(currentFee) && currentFee >= 10 && currentFee <= 500000) {
      appointment.fee = currentFee;
      await appointment.save();
      amount = currentFee;
    }
  }

  if (!Number.isFinite(amount) || amount < 10 || amount > 500000) {
    return res.status(400).json({
      message: "Appointment fee must be between BDT 10 and BDT 500,000 for Sandbox checkout."
    });
  }

  if (payment.status !== "PENDING") {
    return res.status(400).json({
      message: "Only pending payments can start Sandbox checkout."
    });
  }

  // Refresh stale payment amount and invalidate any old gateway session.
  if (
    Number(payment.amount) !== amount ||
    payment.gatewayPageURL
  ) {
    payment.amount = amount;
    payment.gatewayPageURL = undefined;
    payment.gatewaySessionKey = undefined;
    payment.transactionId = undefined;
    await payment.save();
  }

  const patient = await User.findById(req.user._id)
    .select("name email phone");

  if (!patient?.phone) {
    return res.status(400).json({
      message: "Please add your phone number to your profile before checkout."
    });
  }

  const { storeId, storePassword } = getGatewayCredentials();
  const apiBase = backendUrl();

  const tranId = `MC${Date.now().toString(36)}${randomBytes(5).toString("hex")}`
    .slice(0, 30);

  payment.transactionId = tranId;
  payment.gateway = "SSLCOMMERZ_SANDBOX";
  payment.status = "PENDING";
  payment.gatewayPageURL = undefined;
  payment.gatewaySessionKey = undefined;
  await payment.save();

  const form = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePassword,
    total_amount: amount.toFixed(2),
    currency: "BDT",
    tran_id: tranId,

    success_url: `${apiBase}/api/payments/success`,
    fail_url: `${apiBase}/api/payments/fail`,
    cancel_url: `${apiBase}/api/payments/cancel`,
    ipn_url: `${apiBase}/api/payments/ipn`,

    cus_name: patient.name || "MediConnect Patient",
    cus_email: patient.email,
    cus_phone: patient.phone,

    // The current User schema does not collect a postal address.
    // These fields explicitly indicate that the address was not provided.
    cus_add1: "N/A",
    cus_add2: "N/A",
    cus_city: "N/A",
    cus_postcode: "0000",
    cus_country: "Bangladesh",

    shipping_method: "NO",
    num_of_item: "1",
    product_name: "MediConnect Appointment",
    product_category: "healthcare",
    product_profile: "general",
    emi_option: "0"
  });

  const gatewayResponse = await fetch(SANDBOX_INIT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: form
  });

  if (!gatewayResponse.ok) {
    payment.status = "FAILED";
    await payment.save();
    throw new Error("SSLCommerz Sandbox could not start checkout.");
  }

  const gatewayData = await gatewayResponse.json();

  if (
    gatewayData.status !== "SUCCESS" ||
    !gatewayData.GatewayPageURL
  ) {
    payment.status = "FAILED";
    await payment.save();
    throw new Error(
      gatewayData.failedreason || "SSLCommerz Sandbox checkout initialization failed."
    );
  }

  const gatewayUrl = new URL(gatewayData.GatewayPageURL);

  if (
    gatewayUrl.protocol !== "https:" ||
    !gatewayUrl.hostname.endsWith("sslcommerz.com") ||
    !gatewayUrl.hostname.includes("sandbox")
  ) {
    payment.status = "FAILED";
    await payment.save();
    throw new Error("Unexpected Sandbox gateway URL.");
  }

  payment.gatewayPageURL = gatewayData.GatewayPageURL;
  payment.gatewaySessionKey = gatewayData.sessionkey || "";
  await payment.save();

  return res.json({
    success: true,
    GatewayPageURL: gatewayData.GatewayPageURL
  });
}));

// Get payment details
router.get("/:id", allow("PATIENT"), asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({
    _id: req.params.id,
    patient: req.user._id
  }).populate({
    path: "appointment",
    populate: {
      path: "doctor",
      select: "name email"
    }
  });

  if (!payment) {
    return res.status(404).json({ message: "Payment not found." });
  }

  res.json({ payment });
}));

export default router;
