import express from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { requireAuth } from "../middleware/auth.js";
import {
  ALLOWED_LOCATION_TYPES,
  classifyComplaintWithGemini,
  scoreToPriority,
} from "../utils/complaintHelpers.js";

const router = express.Router();

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || ipKeyGenerator(req.ip),
  message: { error: "Too many AI analysis requests. Please wait a minute and try again." },
});

router.post("/generate", requireAuth, aiLimiter, express.json({ limit: "16kb" }), async (req, res) => {
  try {
    if (typeof req.body?.description !== "string") {
      return res.status(400).json({ error: "Complaint description is required." });
    }

    const description = req.body.description.trim();
    if (!description || description.length > 5000) {
      return res.status(400).json({ error: "Description must be between 1 and 5000 characters." });
    }

    let locationType = "Building";
    if (req.body?.locationType !== undefined) {
      if (typeof req.body.locationType !== "string" || req.body.locationType.trim().length > 100) {
        return res.status(400).json({ error: "Invalid locationType." });
      }
      const trimmedLocation = req.body.locationType.trim();
      locationType = ALLOWED_LOCATION_TYPES.has(trimmedLocation) ? trimmedLocation : "Unknown";
    }

    const { category, score } = await classifyComplaintWithGemini(description, locationType);
    const priority = scoreToPriority(score);

    return res.json({ category, score, priority });
  } catch (err) {
    console.error("AI generation route failed:", err.message);
    return res.status(502).json({ error: "Complaint analysis is temporarily unavailable." });
  }
});

export default router;
