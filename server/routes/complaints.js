import express from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { ObjectId } from "mongodb";
import { getDb } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  ALLOWED_LOCATION_TYPES,
  canStaffAccessComplaint,
  classifyComplaintWithGemini,
  deriveBuilding,
  isValidComplaintMedia,
  scoreToPriority,
  serializeComplaint,
} from "../utils/complaintHelpers.js";

const router = express.Router();

const createComplaintLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || ipKeyGenerator(req.ip),
  message: { error: "Too many complaint submissions. Please wait a minute and try again." },
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildRoleFilter(user) {
  if (user.role === "admin") return {};
  if (user.role === "student") return { createdByUserId: user.id };
  if (user.role === "faculty") {
    return {
      category: { $ne: "Hostel" },
      locationType: { $not: /hostel/i },
      building: { $not: /hostel/i },
    };
  }
  if (user.role === "warden") {
    const hostel = String(user.hostel || "").trim();
    if (!hostel) return { _id: null };
    const exactHostel = new RegExp(`^${escapeRegex(hostel)}$`, "i");
    return {
      $or: [{ building: exactHostel }, { locationType: exactHostel }],
    };
  }
  return { _id: null };
}

router.use(requireAuth);

router.get("/", async (req, res) => {
  try {
    const db = await getDb();
    const filter = buildRoleFilter(req.user);
    const docs = await db
      .collection("complaints")
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();
    return res.json({ complaints: docs.map(serializeComplaint) });
  } catch (err) {
    console.error("Failed to fetch complaints:", err.message);
    return res.status(500).json({ error: "Unable to load complaints." });
  }
});

router.post("/", requireRole("student"), createComplaintLimiter, async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim();
    const description = String(req.body?.description || "").trim();
    const rawLocationType = String(req.body?.locationType || "Building").trim();
    const locationType = ALLOWED_LOCATION_TYPES.has(rawLocationType) ? rawLocationType : "Building";
    const specificLocation = String(req.body?.specificLocation || "").trim();
    const image = req.body?.image ? String(req.body.image) : "";

    if (!title || title.length > 200) {
      return res.status(400).json({ error: "Title must be between 1 and 200 characters." });
    }
    if (!description || description.length > 5000) {
      return res.status(400).json({ error: "Description must be between 1 and 5000 characters." });
    }
    if (!specificLocation || specificLocation.length > 200) {
      return res.status(400).json({ error: "Specific location must be between 1 and 200 characters." });
    }
    if (!isValidComplaintMedia(image)) {
      return res.status(400).json({ error: "Invalid or oversized image payload. Only PNG, JPEG, WEBP, or GIF up to 2 MB is allowed." });
    }

    const { category, score } = await classifyComplaintWithGemini(description, locationType);
    const priority = scoreToPriority(score);
    const nowMs = Date.now();

    const doc = {
      title,
      description,
      category,
      locationType,
      specificLocation,
      building: deriveBuilding(locationType, specificLocation),
      priority,
      priorityScore: score,
      status: "Submitted",
      escalated: false,
      assignedTo: "",
      createdBy: req.user.name || "Student",
      createdByEmail: req.user.email,
      createdByUserId: req.user.id,
      timeline: [{ label: "Submitted", at: nowMs }],
      image,
      resolutionProof: "",
      createdAt: new Date(nowMs).toISOString(),
    };

    const db = await getDb();
    const result = await db.collection("complaints").insertOne(doc);
    return res.status(201).json({
      complaint: serializeComplaint({ ...doc, _id: result.insertedId }),
    });
  } catch (err) {
    console.error("Complaint submission failed:", err.message);
    return res.status(500).json({ error: "Unable to submit complaint." });
  }
});

async function loadScopedComplaint(req, res) {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: "Invalid complaint ID." });
    return null;
  }

  const db = await getDb();
  const complaint = await db.collection("complaints").findOne({ _id: new ObjectId(req.params.id) });
  if (!complaint) {
    res.status(404).json({ error: "Complaint not found." });
    return null;
  }

  if (!canStaffAccessComplaint(req.user, complaint)) {
    res.status(403).json({ error: "You do not have access to modify this complaint." });
    return null;
  }

  return { db, complaint };
}

router.patch("/:id/assign", requireRole("faculty", "warden", "admin"), async (req, res) => {
  try {
    const loaded = await loadScopedComplaint(req, res);
    if (!loaded) return;
    const { db, complaint } = loaded;

    if (req.user.role !== "admin" && ["Closed", "Escalated"].includes(complaint.status)) {
      return res.status(403).json({ error: "Closed or escalated complaints can only be modified by admins." });
    }
    if (req.user.role !== "admin" && complaint.assignedTo) {
      return res.status(403).json({ error: "Already assigned complaints cannot be reassigned by non-admins." });
    }

    const assignee = req.user.role === "admin" && req.body?.assignedTo
      ? String(req.body.assignedTo).trim().slice(0, 120)
      : (req.user.name || req.user.email || req.user.role);

    const nextStatus = complaint.status === "Submitted" ? "Assigned" : complaint.status;
    const timelineEntry = { label: "Assigned", at: Date.now() };

    const updated = await db.collection("complaints").findOneAndUpdate(
      { _id: complaint._id },
      {
        $set: { assignedTo: assignee, status: nextStatus },
        $push: { timeline: timelineEntry },
      },
      { returnDocument: "after" }
    );

    return res.json({ complaint: serializeComplaint(updated) });
  } catch (err) {
    console.error("Failed to assign complaint:", err.message);
    return res.status(500).json({ error: "Unable to assign complaint." });
  }
});

router.patch("/:id/status", requireRole("faculty", "warden", "admin"), async (req, res) => {
  try {
    const loaded = await loadScopedComplaint(req, res);
    if (!loaded) return;
    const { db, complaint } = loaded;

    const status = String(req.body?.status || "").trim();
    const staffAllowed = ["Submitted", "Assigned", "In Progress", "Resolved"];
    const adminAllowed = [...staffAllowed, "Escalated", "Closed"];
    const allowed = req.user.role === "admin" ? adminAllowed : staffAllowed;

    if (!allowed.includes(status)) {
      return res.status(403).json({ error: "You are not permitted to set that status." });
    }
    if (req.user.role !== "admin" && ["Closed", "Escalated"].includes(complaint.status)) {
      return res.status(403).json({ error: "Closed or escalated complaints can only be modified by admins." });
    }

    const updated = await db.collection("complaints").findOneAndUpdate(
      { _id: complaint._id },
      {
        $set: { status, ...(status === "Escalated" ? { escalated: true } : {}) },
        $push: { timeline: { label: status, at: Date.now() } },
      },
      { returnDocument: "after" }
    );

    return res.json({ complaint: serializeComplaint(updated) });
  } catch (err) {
    console.error("Failed to update status:", err.message);
    return res.status(500).json({ error: "Unable to update complaint status." });
  }
});

router.patch("/:id/proof", requireRole("faculty", "warden", "admin"), async (req, res) => {
  try {
    const loaded = await loadScopedComplaint(req, res);
    if (!loaded) return;
    const { db, complaint } = loaded;

    if (req.user.role !== "admin" && ["Closed", "Escalated"].includes(complaint.status)) {
      return res.status(403).json({ error: "Closed or escalated complaints can only be modified by admins." });
    }

    const resolutionProof = req.body?.resolutionProof ? String(req.body.resolutionProof) : "";
    if (!isValidComplaintMedia(resolutionProof)) {
      return res.status(400).json({ error: "Invalid or oversized resolution proof image." });
    }

    const updated = await db.collection("complaints").findOneAndUpdate(
      { _id: complaint._id },
      { $set: { resolutionProof } },
      { returnDocument: "after" }
    );

    return res.json({ complaint: serializeComplaint(updated) });
  } catch (err) {
    console.error("Failed to update resolution proof:", err.message);
    return res.status(500).json({ error: "Unable to update resolution proof." });
  }
});

router.patch("/:id/escalate", requireRole("admin"), async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid complaint ID." });
    }

    const db = await getDb();
    const complaint = await db.collection("complaints").findOne({ _id: new ObjectId(req.params.id) });
    if (!complaint) {
      return res.status(404).json({ error: "Complaint not found." });
    }
    if (complaint.escalated || complaint.status === "Closed") {
      return res.json({ complaint: serializeComplaint(complaint) });
    }

    const updated = await db.collection("complaints").findOneAndUpdate(
      { _id: complaint._id },
      {
        $set: { status: "Escalated", escalated: true },
        $push: { timeline: { label: "Escalated", at: Date.now() } },
      },
      { returnDocument: "after" }
    );

    return res.json({ complaint: serializeComplaint(updated) });
  } catch (err) {
    console.error("Failed to escalate complaint:", err.message);
    return res.status(500).json({ error: "Unable to escalate complaint." });
  }
});

router.patch("/:id/close", requireRole("admin"), async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid complaint ID." });
    }

    const db = await getDb();
    const complaint = await db.collection("complaints").findOne({ _id: new ObjectId(req.params.id) });
    if (!complaint) {
      return res.status(404).json({ error: "Complaint not found." });
    }
    if (complaint.status === "Closed") {
      return res.json({ complaint: serializeComplaint(complaint) });
    }

    const updated = await db.collection("complaints").findOneAndUpdate(
      { _id: complaint._id },
      {
        $set: { status: "Closed" },
        $push: { timeline: { label: "Closed", at: Date.now() } },
      },
      { returnDocument: "after" }
    );

    return res.json({ complaint: serializeComplaint(updated) });
  } catch (err) {
    console.error("Failed to close complaint:", err.message);
    return res.status(500).json({ error: "Unable to close complaint." });
  }
});

export default router;
