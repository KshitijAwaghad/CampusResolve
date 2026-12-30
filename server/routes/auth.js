import express from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { getDb } from "../db.js";
import { clearAuthCookie, requireAuth, requireRole, serializeUser, setAuthCookie } from "../middleware/auth.js";

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many authentication attempts. Please try again later." },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post("/register", authLimiter, async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const department = String(req.body?.department || "").trim();
    const password = String(req.body?.password || "");

    if (!name || name.length > 120) {
      return res.status(400).json({ error: "Name must be between 1 and 120 characters." });
    }
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "A valid email address is required." });
    }
    if (!department || department.length > 120) {
      return res.status(400).json({ error: "Department must be between 1 and 120 characters." });
    }
    if (password.length < 10 || password.length > 128) {
      return res.status(400).json({ error: "Password must be between 10 and 128 characters." });
    }

    const db = await getDb();
    const passwordHash = await bcrypt.hash(password, 12);

    const doc = {
      name,
      email,
      department,
      hostel: "",
      role: "student",
      managedAccount: false,
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    const result = await db.collection("users").insertOne(doc);
    return res.status(201).json({
      user: {
        id: result.insertedId.toString(),
        name,
        email,
        role: "student",
        department,
        hostel: "",
      },
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(400).json({ error: "Unable to complete registration. Verify your details and try again." });
    }
    console.error("Registration failed:", err.message);
    return res.status(500).json({ error: "Registration service is temporarily unavailable." });
  }
});

router.post("/login", authLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ email });
    if (!userDoc || !(await bcrypt.compare(password, userDoc.passwordHash))) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const user = serializeUser(userDoc);
    setAuthCookie(res, user);
    return res.json({ user });
  } catch (err) {
    console.error("Login failed:", err.message);
    return res.status(500).json({ error: "Authentication service is temporarily unavailable." });
  }
});

router.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  return res.json({ ok: true });
});

router.get("/me", requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

router.post("/managed-users", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const role = String(req.body?.role || "").trim().toLowerCase();
    const department = String(req.body?.department || "").trim();
    const hostel = String(req.body?.hostel || "").trim();
    const password = String(req.body?.password || "");

    if (!name || name.length > 120) {
      return res.status(400).json({ error: "Name is required and must be 120 characters or fewer." });
    }
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "A valid email address is required." });
    }
    if (!["faculty", "warden", "admin"].includes(role)) {
      return res.status(400).json({ error: "Role must be faculty, warden, or admin." });
    }
    if (password.length < 10 || password.length > 128) {
      return res.status(400).json({ error: "Password must be between 10 and 128 characters." });
    }
    if (role === "faculty" && (!department || department.length > 120)) {
      return res.status(400).json({ error: "Department is required for faculty accounts." });
    }
    if (role === "warden" && (!hostel || hostel.length > 100 || /[%_]/.test(hostel))) {
      return res.status(400).json({ error: "A valid hostel assignment is required for warden accounts." });
    }

    const db = await getDb();
    const passwordHash = await bcrypt.hash(password, 12);

    const doc = {
      name,
      email,
      role,
      department: role === "faculty" ? department : "",
      hostel: role === "warden" ? hostel : "",
      managedAccount: true,
      createdByAdmin: req.user.id,
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    const result = await db.collection("users").insertOne(doc);
    return res.status(201).json({
      user: {
        id: result.insertedId.toString(),
        name: doc.name,
        email: doc.email,
        role: doc.role,
        department: doc.department,
        hostel: doc.hostel,
      },
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(400).json({ error: "Unable to create user account. Verify the email is valid and not already registered." });
    }
    console.error("Managed user creation failed:", err.message);
    return res.status(500).json({ error: "Unable to create managed user account." });
  }
});

export default router;
