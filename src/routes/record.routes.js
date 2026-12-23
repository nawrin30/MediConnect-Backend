
import { Router } from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

import { auth, allow } from "../middleware/auth.js";
import { HealthRecord } from "../models/index.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(auth, allow("PATIENT"));

const uploadDir = path.join("/tmp", "mediconnect-private-uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),

  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = {
      "application/pdf": [".pdf"],
      "image/jpeg": [".jpg", ".jpeg"],
      "image/png": [".png"]
    };

    const ext = path.extname(file.originalname).toLowerCase();
    const valid = allowed[file.mimetype]?.includes(ext);

    if (!valid) {
      return cb(new Error("Only PDF, JPG and PNG files are allowed."));
    }

    cb(null, true);
  }
});

// List patient reports
router.get("/", asyncHandler(async (req, res) => {
  const records = await HealthRecord.find({
    patient: req.user._id
  })
    .select("-privateStorageKey")
    .sort({ createdAt: -1 });

  res.json({ records });
}));

// Upload lab report
router.post(
  "/",
  upload.single("file"),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        message: "Please select a report file."
      });
    }

    const { title, notes, category } = req.body;

    if (!title?.trim()) {
      fs.unlinkSync(req.file.path);

      return res.status(400).json({
        message: "Report title is required."
      });
    }

    const record = await HealthRecord.create({
      patient: req.user._id,
      uploadedBy: req.user._id,
      title: title.trim(),
      category: category === "MEDICAL_REPORT" ? "MEDICAL_REPORT" : "LAB_REPORT",
      notes,
      fileName: path.basename(req.file.originalname),
      fileType: req.file.mimetype,
      fileSize: req.file.size,
      privateStorageKey: req.file.filename,
      reportDate: new Date()
    });

    res.status(201).json({
      message: "Report uploaded successfully.",
      record: {
        id: record._id,
        title: record.title,
        category: record.category,
        fileName: record.fileName,
        createdAt: record.createdAt
      }
    });
  })
);

// Secure report download
router.get("/:id/download", asyncHandler(async (req, res) => {
  const record = await HealthRecord.findOne({
    _id: req.params.id,
    patient: req.user._id
  });

  if (!record || !record.privateStorageKey) {
    return res.status(404).json({
      message: "Report not found."
    });
  }

  const filename = path.basename(record.privateStorageKey);
  const filePath = path.join(uploadDir, filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({
      message: "Report file is unavailable."
    });
  }

  res.download(filePath, record.fileName || "medical-report");
}));

// Delete report
router.delete("/:id", asyncHandler(async (req, res) => {
  const record = await HealthRecord.findOne({
    _id: req.params.id,
    patient: req.user._id
  });

  if (!record) {
    return res.status(404).json({
      message: "Report not found."
    });
  }

  if (record.privateStorageKey) {
    const filePath = path.join(
      uploadDir,
      path.basename(record.privateStorageKey)
    );

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  await record.deleteOne();

  res.json({ message: "Report deleted successfully." });
}));

export default router;
