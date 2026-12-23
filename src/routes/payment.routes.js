
import { Router } from "express";
import { Payment } from "../models/index.js";
import { auth, allow } from "../middleware/auth.js";

const router = Router();

router.use(auth);

// Patient payment history
router.get("/my", allow("PATIENT"), async (req, res) => {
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

  res.json({
    success: true,
    payments
  });
});

export default router;
