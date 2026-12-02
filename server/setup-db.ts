import "dotenv/config";
import { ENV } from "./_core/env";
import { getMongoDb, isMongoConfigured } from "./db";

const REQUIRED_COLLECTIONS = [
  "users",
  "projects",
  "project_members",
  "endpoints",
  "schemas",
  "middleware_configs",
  "security_scans",
  "generated_artifacts",
  "audit_logs",
];

async function main() {
  if (!isMongoConfigured()) {
    console.error(
      "MONGODB_URI is not set. Add your MongoDB Atlas connection string to .env and re-run `pnpm run db:setup`."
    );
    process.exit(1);
  }

  console.log(`Connecting to MongoDB database "${ENV.mongoDbName}"...`);
  const db = await getMongoDb();
  if (!db) {
    console.error(
      "Failed to connect to MongoDB. Verify MONGODB_URI, username/password encoding, and Atlas Network Access IP allowlist."
    );
    process.exit(1);
  }

  const ping = await db.admin().ping();
  console.log("MongoDB ping:", ping);

  const existing = new Set(
    (await db.listCollections().toArray()).map(c => c.name)
  );

  for (const name of REQUIRED_COLLECTIONS) {
    if (!existing.has(name)) {
      await db.createCollection(name);
      console.log(`Created collection: ${name}`);
    } else {
      console.log(`Verified collection: ${name}`);
    }
  }

  console.log("All MongoDB collections and indexes are ready.");
  process.exit(0);
}

main().catch(err => {
  console.error("MongoDB setup failed:", err);
  process.exit(1);
});
