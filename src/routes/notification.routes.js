
import { Router } from "express";
import { auth } from "../middleware/auth.js";
import { Notification } from "../models/index.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(auth);

// Get all notifications
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const userId = req.user._id;

    const notifications = await Notification.find({
      user: userId,
    }).sort({ createdAt: -1 });

    const unreadCount = await Notification.countDocuments({
      user: userId,
      readAt: null,
    });

    res.json({
      notifications,
      unreadCount,
    });
  })
);

// Create notification
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const { userId, title, message, type } = req.body;

    if (!userId || !title || !message) {
      return res.status(400).json({
        message: "User, title and message are required.",
      });
    }

    const notification = await Notification.create({
      user: userId,
      title,
      message,
      type: type || "GENERAL",
    });

    res.status(201).json({
      notification,
      message: "Notification created.",
    });
  })
);

// Mark one as read
router.patch(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const notification = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.user._id,
      },
      {
        readAt: new Date(),
      },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({
        message: "Notification not found.",
      });
    }

    res.json({
      notification,
      message: "Notification marked as read.",
    });
  })
);

// Mark all as read
router.patch(
  "/read-all",
  asyncHandler(async (req, res) => {
    await Notification.updateMany(
      {
        user: req.user._id,
        readAt: null,
      },
      {
        readAt: new Date(),
      }
    );

    res.json({
      message: "All notifications marked as read.",
    });
  })
);

// Delete notification
router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const result = await Notification.deleteOne({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!result.deletedCount) {
      return res.status(404).json({
        message: "Notification not found.",
      });
    }

    res.json({
      message: "Notification deleted.",
    });
  })
);

export default router;
