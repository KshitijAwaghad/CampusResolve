import { MongoClient } from "mongodb";
import "./env.js";

let indexesPromise = null;

function getClientPromise() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not configured.");
  }

  if (!globalThis.__campusResolveMongoPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    globalThis.__campusResolveMongoPromise = client.connect().catch((err) => {
      globalThis.__campusResolveMongoPromise = null;
      throw err;
    });
  }

  return globalThis.__campusResolveMongoPromise;
}

export async function getDb() {
  const client = await getClientPromise();
  const dbName = process.env.MONGODB_DB_NAME || "campus_resolve";
  const db = client.db(dbName);

  if (!indexesPromise) {
    indexesPromise = Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true }),
      db.collection("complaints").createIndex({ createdByUserId: 1 }),
      db.collection("complaints").createIndex({ createdAt: -1 }),
      db.collection("complaints").createIndex({ building: 1 }),
    ]).catch((err) => {
      indexesPromise = null;
      console.error("Failed to create MongoDB indexes:", err.message);
    });
  }

  await indexesPromise;
  return db;
}
