import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { getDb } from "../db.js";

const COOKIE_NAME = "cr_token";
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("JWT_SECRET must be set and at least 16 characters long.");
  }
  return secret;
}

function parseCookies(cookieHeader = "") {
  const cookies = {};
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

export function setAuthCookie(res, user) {
  const token = jwt.sign(
    { sub: user.id, role: user.role },
    getJwtSecret(),
    { algorithm: "HS256", expiresIn: TOKEN_TTL_SECONDS }
  );

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: TOKEN_TTL_SECONDS * 1000,
    path: "/",
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export function serializeUser(doc) {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    role: doc.role,
    department: doc.department || "",
    hostel: doc.hostel || "",
  };
}

export async function requireAuth(req, res, next) {
  try {
    const cookies = parseCookies(req.headers.cookie || "");
    const bearer = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7).trim()
      : "";
    const token = cookies[COOKIE_NAME] || bearer;

    if (!token) {
      return res.status(401).json({ error: "Authentication required." });
    }

    const payload = jwt.verify(token, getJwtSecret(), { algorithms: ["HS256"] });
    if (!payload?.sub || !ObjectId.isValid(payload.sub)) {
      return res.status(401).json({ error: "Invalid session." });
    }

    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(payload.sub) });
    if (!userDoc) {
      clearAuthCookie(res);
      return res.status(401).json({ error: "Session expired or account not found." });
    }

    req.user = serializeUser(userDoc);
    return next();
  } catch (err) {
    if (err.message?.includes("JWT_SECRET")) {
      console.error(err.message);
      return res.status(500).json({ error: "Server authentication is not configured." });
    }
    return res.status(401).json({ error: "Invalid or expired session." });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission to perform this action." });
    }
    return next();
  };
}
