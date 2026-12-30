import bcrypt from "bcryptjs";
import "./env.js";
import { getDb } from "./db.js";

async function seedAdmin() {
  const name = String(process.env.ADMIN_NAME || "Campus Admin").trim();
  const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || "");

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Set ADMIN_EMAIL to a valid email address before running seed:admin.");
  }
  if (password.length < 10 || password.length > 128) {
    throw new Error("Set ADMIN_PASSWORD (10 to 128 characters) before running seed:admin.");
  }

  const db = await getDb();
  const passwordHash = await bcrypt.hash(password, 12);

  await db.collection("users").updateOne(
    { email },
    {
      $set: {
        name,
        email,
        role: "admin",
        department: "",
        hostel: "",
        managedAccount: true,
        passwordHash,
      },
      $setOnInsert: {
        createdAt: new Date().toISOString(),
      },
    },
    { upsert: true }
  );

  console.log(`Admin account ready for ${email}`);
  process.exit(0);
}

seedAdmin().catch((err) => {
  console.error("Failed to seed admin:", err.message);
  process.exit(1);
});
