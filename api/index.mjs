// server/_core/app.ts
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";

// server/db.ts
import crypto2 from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";

// server/_core/env.ts
var mongoFromDbUrl = process.env.DATABASE_URL && (process.env.DATABASE_URL.startsWith("mongodb://") || process.env.DATABASE_URL.startsWith("mongodb+srv://")) ? process.env.DATABASE_URL : "";
var ENV = {
  appId: process.env.VITE_APP_ID || "apiforge",
  cookieSecret: process.env.JWT_SECRET || (process.env.NODE_ENV === "production" ? "" : "apiforge-dev-secret-change-me"),
  mongoUri: process.env.MONGODB_URI || mongoFromDbUrl,
  mongoDbName: process.env.MONGODB_DB_NAME || "apiforge",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY || process.env.OPENAI_API_KEY || "",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  githubClientId: process.env.GITHUB_CLIENT_ID ?? "",
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
  microsoftClientId: process.env.MICROSOFT_CLIENT_ID ?? "",
  microsoftClientSecret: process.env.MICROSOFT_CLIENT_SECRET ?? "",
  microsoftTenantId: process.env.MICROSOFT_TENANT_ID || "common",
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  resendFromEmail: process.env.RESEND_FROM_EMAIL || "APIForge <onboarding@resend.dev>",
  smtpHost: process.env.SMTP_HOST || "smtp.gmail.com",
  smtpPort: Number(process.env.SMTP_PORT || 465),
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  smtpFrom: process.env.SMTP_FROM ?? ""
};

// server/db.ts
var globalMongo = globalThis;
var isTestEnv = process.env.VITEST === "true" || process.env.NODE_ENV === "test";
var memoryStore = {
  users: [],
  signupOtps: [],
  deleteOtps: [],
  projects: [],
  projectMembers: [],
  endpoints: [],
  schemas: [],
  middlewareConfigs: [],
  securityScans: [],
  generatedArtifacts: [],
  auditLogs: []
};
function newId() {
  return new ObjectId().toHexString();
}
function toObjectId(id) {
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}
function mapMongoDoc(doc) {
  const { _id, ...rest } = doc;
  return { ...rest, id: _id.toHexString() };
}
function toPublicUser(user) {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}
function hashPassword(password) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const hash = crypto2.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}
function verifyPassword(password, stored) {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = crypto2.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto2.timingSafeEqual(expected, actual);
}
function isMongoConfigured() {
  return Boolean(ENV.mongoUri);
}
function useMemoryStore() {
  return isTestEnv && process.env.USE_LIVE_MONGODB_IN_TESTS !== "true";
}
async function ensureIndexes(db) {
  if (globalMongo.__apiforgeMongoIndexed) return;
  await Promise.all([
    db.collection("users").createIndex({ openId: 1 }, { unique: true }),
    db.collection("users").createIndex({ email: 1 }, { unique: true, sparse: true }),
    db.collection("signup_otps").createIndex({ email: 1 }, { unique: true }),
    db.collection("signup_otps").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("delete_otps").createIndex({ userId: 1 }, { unique: true }),
    db.collection("delete_otps").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("projects").createIndex({ userId: 1, updatedAt: -1 }),
    db.collection("project_members").createIndex({ projectId: 1 }),
    db.collection("endpoints").createIndex({ projectId: 1, path: 1 }),
    db.collection("schemas").createIndex({ projectId: 1 }),
    db.collection("middleware_configs").createIndex({ projectId: 1 }),
    db.collection("security_scans").createIndex({ projectId: 1, createdAt: -1 }),
    db.collection("generated_artifacts").createIndex({ projectId: 1, createdAt: -1 }),
    db.collection("audit_logs").createIndex({ projectId: 1, createdAt: -1 })
  ]);
  globalMongo.__apiforgeMongoIndexed = true;
}
async function getMongoDb() {
  if (!ENV.mongoUri) return null;
  try {
    if (!globalMongo.__apiforgeMongoClientPromise) {
      const client2 = new MongoClient(ENV.mongoUri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5e3
      });
      globalMongo.__apiforgeMongoClientPromise = client2.connect();
    }
    const client = await globalMongo.__apiforgeMongoClientPromise;
    const db = client.db(ENV.mongoDbName);
    await ensureIndexes(db);
    return db;
  } catch (error) {
    console.warn("[MongoDB] Connection failed:", error);
    globalMongo.__apiforgeMongoClientPromise = void 0;
    return null;
  }
}
async function requireMongoDb() {
  const db = await getMongoDb();
  if (!db) {
    throw new Error(
      "MongoDB is not connected. Set MONGODB_URI in your environment."
    );
  }
  return db;
}
function col(db, name) {
  return db.collection(name);
}
async function getDbStatus() {
  if (useMemoryStore()) {
    return { provider: "mongodb", configured: true, connected: true };
  }
  const configured = isMongoConfigured();
  if (!configured) {
    return { provider: "mongodb", configured: false, connected: false };
  }
  const db = await getMongoDb();
  return { provider: "mongodb", configured: true, connected: Boolean(db) };
}
async function upsertUser(user) {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  const now = /* @__PURE__ */ new Date();
  const normalizedEmail = typeof user.email === "string" && user.email.trim() ? user.email.trim().toLowerCase() : user.email === null ? null : void 0;
  const role = user.role ?? (user.openId === ENV.ownerOpenId ? "admin" : "user");
  if (useMemoryStore()) {
    let idx = memoryStore.users.findIndex((u) => u.openId === user.openId);
    if (idx < 0 && normalizedEmail) {
      idx = memoryStore.users.findIndex(
        (u) => u.email?.toLowerCase() === normalizedEmail
      );
    }
    if (idx >= 0) {
      const current = memoryStore.users[idx];
      const updated = {
        ...current,
        ...user.name !== void 0 ? { name: user.name } : {},
        ...normalizedEmail !== void 0 ? { email: normalizedEmail } : {},
        ...user.passwordHash !== void 0 ? { passwordHash: user.passwordHash } : {},
        ...user.loginMethod !== void 0 && !current.passwordHash ? { loginMethod: user.loginMethod } : {},
        ...user.role !== void 0 ? { role: user.role } : {},
        lastSignedIn: user.lastSignedIn ?? now,
        updatedAt: now
      };
      memoryStore.users[idx] = updated;
      return updated;
    }
    const created = {
      id: newId(),
      openId: user.openId,
      name: user.name ?? null,
      email: normalizedEmail ?? null,
      passwordHash: user.passwordHash ?? null,
      loginMethod: user.loginMethod ?? null,
      role,
      createdAt: now,
      updatedAt: now,
      lastSignedIn: user.lastSignedIn ?? now
    };
    memoryStore.users.push(created);
    return created;
  }
  const db = await getMongoDb();
  if (!db) {
    console.warn("[MongoDB] Cannot upsert user: database not available");
    return null;
  }
  const usersCol = col(db, "users");
  const existingByOpenId = await usersCol.findOne({ openId: user.openId });
  const existingByEmail = !existingByOpenId && normalizedEmail ? await usersCol.findOne({ email: normalizedEmail }) : null;
  const targetUser = existingByOpenId ?? existingByEmail;
  const setFields = {
    updatedAt: now,
    lastSignedIn: user.lastSignedIn ?? now
  };
  if (user.name !== void 0) setFields.name = user.name;
  if (normalizedEmail !== void 0) setFields.email = normalizedEmail;
  if (user.passwordHash !== void 0) {
    setFields.passwordHash = user.passwordHash;
  }
  if (user.loginMethod !== void 0 && !targetUser?.passwordHash) {
    setFields.loginMethod = user.loginMethod;
  }
  if (user.role !== void 0) setFields.role = user.role;
  if (targetUser) {
    const doc2 = await usersCol.findOneAndUpdate(
      { _id: targetUser._id },
      { $set: setFields },
      { returnDocument: "after" }
    );
    return doc2 ? mapMongoDoc(doc2) : mapMongoDoc(targetUser);
  }
  const doc = await usersCol.findOneAndUpdate(
    { openId: user.openId },
    {
      $set: setFields,
      $setOnInsert: {
        _id: new ObjectId(),
        openId: user.openId,
        role,
        createdAt: now
      }
    },
    { upsert: true, returnDocument: "after" }
  );
  return doc ? mapMongoDoc(doc) : null;
}
async function touchUserSignIn(openId, signedInAt) {
  if (useMemoryStore()) {
    const user = memoryStore.users.find((u) => u.openId === openId);
    if (user) {
      user.lastSignedIn = signedInAt;
      user.updatedAt = signedInAt;
    }
    return;
  }
  const db = await getMongoDb();
  if (!db) return;
  await col(db, "users").updateOne(
    { openId },
    { $set: { lastSignedIn: signedInAt, updatedAt: signedInAt } }
  );
}
async function getUserByOpenId(openId) {
  if (useMemoryStore()) {
    return memoryStore.users.find((u) => u.openId === openId);
  }
  const db = await getMongoDb();
  if (!db) return void 0;
  const doc = await col(db, "users").findOne({ openId });
  return doc ? mapMongoDoc(doc) : void 0;
}
async function getUserByEmail(email) {
  const normalized = email.trim().toLowerCase();
  if (useMemoryStore()) {
    return memoryStore.users.find(
      (u) => u.email?.toLowerCase() === normalized
    );
  }
  const db = await getMongoDb();
  if (!db) return void 0;
  const doc = await col(db, "users").findOne({ email: normalized });
  return doc ? mapMongoDoc(doc) : void 0;
}
async function createUserWithPasswordHash(input) {
  const email = input.email.trim().toLowerCase();
  const existing = await getUserByEmail(email);
  if (existing) {
    throw new Error("An account with this email already exists");
  }
  const now = /* @__PURE__ */ new Date();
  const openId = `local_${crypto2.randomUUID()}`;
  if (useMemoryStore()) {
    const created = {
      id: newId(),
      openId,
      name: input.name.trim(),
      email,
      passwordHash: input.passwordHash,
      loginMethod: "password",
      role: "user",
      createdAt: now,
      updatedAt: now,
      lastSignedIn: now
    };
    memoryStore.users.push(created);
    return created;
  }
  const db = await requireMongoDb();
  const _id = new ObjectId();
  const doc = {
    _id,
    openId,
    name: input.name.trim(),
    email,
    passwordHash: input.passwordHash,
    loginMethod: "password",
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now
  };
  await col(db, "users").insertOne(doc);
  return mapMongoDoc(doc);
}
async function registerLocalUser(input) {
  return await createUserWithPasswordHash({
    name: input.name,
    email: input.email,
    passwordHash: hashPassword(input.password)
  });
}
async function saveSignupOtp(input) {
  const email = input.email.trim().toLowerCase();
  const now = /* @__PURE__ */ new Date();
  if (useMemoryStore()) {
    const idx = memoryStore.signupOtps.findIndex((item) => item.email === email);
    const next = {
      email,
      name: input.name.trim(),
      passwordHash: input.passwordHash,
      otpHash: input.otpHash,
      attempts: 0,
      expiresAt: input.expiresAt,
      createdAt: idx >= 0 ? memoryStore.signupOtps[idx].createdAt : now,
      updatedAt: now
    };
    if (idx >= 0) {
      memoryStore.signupOtps[idx] = next;
    } else {
      memoryStore.signupOtps.push(next);
    }
    return;
  }
  const db = await requireMongoDb();
  await db.collection("signup_otps").updateOne(
    { email },
    {
      $set: {
        email,
        name: input.name.trim(),
        passwordHash: input.passwordHash,
        otpHash: input.otpHash,
        attempts: 0,
        expiresAt: input.expiresAt,
        updatedAt: now
      },
      $setOnInsert: {
        createdAt: now
      }
    },
    { upsert: true }
  );
}
async function getSignupOtp(email) {
  const normalized = email.trim().toLowerCase();
  if (useMemoryStore()) {
    return memoryStore.signupOtps.find((item) => item.email === normalized) ?? null;
  }
  const db = await requireMongoDb();
  const doc = await db.collection("signup_otps").findOne({ email: normalized });
  if (!doc) return null;
  return {
    email: doc.email,
    name: doc.name,
    passwordHash: doc.passwordHash,
    otpHash: doc.otpHash,
    attempts: doc.attempts ?? 0,
    expiresAt: new Date(doc.expiresAt),
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt)
  };
}
async function incrementSignupOtpAttempts(email) {
  const normalized = email.trim().toLowerCase();
  if (useMemoryStore()) {
    const item = memoryStore.signupOtps.find((r) => r.email === normalized);
    if (!item) return 0;
    item.attempts += 1;
    item.updatedAt = /* @__PURE__ */ new Date();
    return item.attempts;
  }
  const db = await requireMongoDb();
  const updated = await db.collection("signup_otps").findOneAndUpdate(
    { email: normalized },
    { $inc: { attempts: 1 }, $set: { updatedAt: /* @__PURE__ */ new Date() } },
    { returnDocument: "after" }
  );
  return updated?.attempts ?? 0;
}
async function deleteSignupOtp(email) {
  const normalized = email.trim().toLowerCase();
  if (useMemoryStore()) {
    memoryStore.signupOtps = memoryStore.signupOtps.filter(
      (item) => item.email !== normalized
    );
    return;
  }
  const db = await requireMongoDb();
  await db.collection("signup_otps").deleteOne({ email: normalized });
}
async function saveDeleteOtp(input) {
  const email = input.email.trim().toLowerCase();
  const now = /* @__PURE__ */ new Date();
  if (useMemoryStore()) {
    const idx = memoryStore.deleteOtps.findIndex(
      (item) => item.userId === input.userId
    );
    const next = {
      userId: input.userId,
      email,
      name: input.name.trim(),
      otpHash: input.otpHash,
      attempts: 0,
      expiresAt: input.expiresAt,
      createdAt: idx >= 0 ? memoryStore.deleteOtps[idx].createdAt : now,
      updatedAt: now
    };
    if (idx >= 0) {
      memoryStore.deleteOtps[idx] = next;
    } else {
      memoryStore.deleteOtps.push(next);
    }
    return;
  }
  const db = await requireMongoDb();
  await db.collection("delete_otps").updateOne(
    { userId: input.userId },
    {
      $set: {
        userId: input.userId,
        email,
        name: input.name.trim(),
        otpHash: input.otpHash,
        attempts: 0,
        expiresAt: input.expiresAt,
        updatedAt: now
      },
      $setOnInsert: {
        createdAt: now
      }
    },
    { upsert: true }
  );
}
async function getDeleteOtp(userId) {
  if (useMemoryStore()) {
    return memoryStore.deleteOtps.find((item) => item.userId === userId) ?? null;
  }
  const db = await requireMongoDb();
  const doc = await db.collection("delete_otps").findOne({ userId });
  if (!doc) return null;
  return {
    userId: doc.userId,
    email: doc.email,
    name: doc.name,
    otpHash: doc.otpHash,
    attempts: doc.attempts ?? 0,
    expiresAt: new Date(doc.expiresAt),
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt)
  };
}
async function incrementDeleteOtpAttempts(userId) {
  if (useMemoryStore()) {
    const item = memoryStore.deleteOtps.find((r) => r.userId === userId);
    if (!item) return 0;
    item.attempts += 1;
    item.updatedAt = /* @__PURE__ */ new Date();
    return item.attempts;
  }
  const db = await requireMongoDb();
  const updated = await db.collection("delete_otps").findOneAndUpdate(
    { userId },
    { $inc: { attempts: 1 }, $set: { updatedAt: /* @__PURE__ */ new Date() } },
    { returnDocument: "after" }
  );
  return updated?.attempts ?? 0;
}
async function deleteDeleteOtp(userId) {
  if (useMemoryStore()) {
    memoryStore.deleteOtps = memoryStore.deleteOtps.filter(
      (item) => item.userId !== userId
    );
    return;
  }
  const db = await requireMongoDb();
  await db.collection("delete_otps").deleteOne({ userId });
}
async function listProjectsByUser(userId) {
  if (useMemoryStore()) {
    return memoryStore.projects.filter((p) => p.userId === userId).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col(db, "projects").find({ userId }).sort({ updatedAt: -1 }).toArray();
  return docs.map(mapMongoDoc);
}
async function getProjectById(id, userId) {
  if (useMemoryStore()) {
    return memoryStore.projects.find(
      (p) => p.id === id && (!userId || p.userId === userId)
    ) ?? null;
  }
  const oid = toObjectId(id);
  if (!oid) return null;
  const db = await requireMongoDb();
  const filter = { _id: oid };
  if (userId) filter.userId = userId;
  const doc = await col(db, "projects").findOne(filter);
  return doc ? mapMongoDoc(doc) : null;
}
async function createProject(input) {
  const now = /* @__PURE__ */ new Date();
  const projectData = {
    userId: input.userId,
    name: input.name,
    slug: input.slug,
    description: input.description ?? "",
    version: input.version ?? "1.0.0",
    baseUrl: input.baseUrl ?? "https://api.example.com",
    tags: input.tags ?? ["Core", "REST"],
    createdAt: now,
    updatedAt: now
  };
  let created;
  if (useMemoryStore()) {
    created = { id: newId(), ...projectData };
    memoryStore.projects.push(created);
  } else {
    const db = await requireMongoDb();
    const _id = new ObjectId();
    const doc = { _id, ...projectData };
    await col(db, "projects").insertOne(doc);
    created = mapMongoDoc(doc);
  }
  await saveMiddleware({
    projectId: created.id,
    name: "JWT Authentication",
    type: "auth",
    enabled: 1,
    config: { header: "Authorization", scheme: "Bearer" }
  });
  await saveMiddleware({
    projectId: created.id,
    name: "Global Rate Limiter",
    type: "rate_limit",
    enabled: 1,
    config: { limit: 100, window: "60s" }
  });
  return created;
}
async function updateProject(id, userId, patch) {
  const now = /* @__PURE__ */ new Date();
  if (useMemoryStore()) {
    const idx = memoryStore.projects.findIndex(
      (p) => p.id === id && p.userId === userId
    );
    if (idx < 0) return false;
    memoryStore.projects[idx] = {
      ...memoryStore.projects[idx],
      ...patch,
      updatedAt: now
    };
    return true;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const res = await col(db, "projects").updateOne(
    { _id: oid, userId },
    { $set: { ...patch, updatedAt: now } }
  );
  return res.matchedCount > 0;
}
function cascadeDeleteProjectsInMemory(projectIds) {
  if (projectIds.size === 0) return;
  memoryStore.endpoints = memoryStore.endpoints.filter(
    (e) => !projectIds.has(e.projectId)
  );
  memoryStore.schemas = memoryStore.schemas.filter(
    (s) => !projectIds.has(s.projectId)
  );
  memoryStore.middlewareConfigs = memoryStore.middlewareConfigs.filter(
    (m) => !projectIds.has(m.projectId)
  );
  memoryStore.securityScans = memoryStore.securityScans.filter(
    (s) => !projectIds.has(s.projectId)
  );
  memoryStore.generatedArtifacts = memoryStore.generatedArtifacts.filter(
    (a) => !projectIds.has(a.projectId)
  );
  memoryStore.projectMembers = memoryStore.projectMembers.filter(
    (m) => !projectIds.has(m.projectId)
  );
  memoryStore.auditLogs = memoryStore.auditLogs.filter(
    (l) => !(l.projectId && projectIds.has(l.projectId))
  );
}
async function cascadeDeleteProjectsMongo(db, projectIds) {
  if (projectIds.length === 0) return;
  const filter = { projectId: { $in: projectIds } };
  await Promise.all([
    db.collection("endpoints").deleteMany(filter),
    db.collection("schemas").deleteMany(filter),
    db.collection("middleware_configs").deleteMany(filter),
    db.collection("security_scans").deleteMany(filter),
    db.collection("generated_artifacts").deleteMany(filter),
    db.collection("project_members").deleteMany(filter),
    db.collection("audit_logs").deleteMany(filter)
  ]);
}
async function deleteProject(id, userId) {
  if (useMemoryStore()) {
    const before = memoryStore.projects.length;
    memoryStore.projects = memoryStore.projects.filter(
      (p) => !(p.id === id && p.userId === userId)
    );
    if (memoryStore.projects.length === before) return false;
    cascadeDeleteProjectsInMemory(/* @__PURE__ */ new Set([id]));
    return true;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const res = await col(db, "projects").deleteOne({
    _id: oid,
    userId
  });
  if (res.deletedCount === 0) return false;
  await cascadeDeleteProjectsMongo(db, [id]);
  return true;
}
async function deleteUserAccount(userId) {
  if (useMemoryStore()) {
    const targetUser2 = memoryStore.users.find((u) => u.id === userId);
    if (!targetUser2) return false;
    const ownedIds = new Set(
      memoryStore.projects.filter((p) => p.userId === userId).map((p) => p.id)
    );
    memoryStore.projects = memoryStore.projects.filter(
      (p) => p.userId !== userId
    );
    cascadeDeleteProjectsInMemory(ownedIds);
    memoryStore.auditLogs = memoryStore.auditLogs.filter(
      (l) => l.userId !== userId
    );
    if (targetUser2.email) {
      const normalized = targetUser2.email.trim().toLowerCase();
      memoryStore.signupOtps = memoryStore.signupOtps.filter(
        (o) => o.email !== normalized
      );
    }
    memoryStore.users = memoryStore.users.filter((u) => u.id !== userId);
    return true;
  }
  const oid = toObjectId(userId);
  if (!oid) return false;
  const db = await requireMongoDb();
  const usersCol = col(db, "users");
  const targetUser = await usersCol.findOne({ _id: oid });
  if (!targetUser) return false;
  const ownedProjects = await col(db, "projects").find({ userId }, { projection: { _id: 1 } }).toArray();
  const projectIds = ownedProjects.map((p) => p._id.toHexString());
  await cascadeDeleteProjectsMongo(db, projectIds);
  await Promise.all([
    col(db, "projects").deleteMany({ userId }),
    db.collection("audit_logs").deleteMany({ userId })
  ]);
  if (targetUser.email) {
    await db.collection("signup_otps").deleteOne({ email: targetUser.email.trim().toLowerCase() });
  }
  const delRes = await usersCol.deleteOne({ _id: oid });
  return delRes.deletedCount > 0;
}
async function listProjectMembers(projectId) {
  if (useMemoryStore()) {
    return memoryStore.projectMembers.filter((m) => m.projectId === projectId);
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col(db, "project_members").find({ projectId }).sort({ createdAt: -1 }).toArray();
  return docs.map(mapMongoDoc);
}
async function addProjectMember(input) {
  const now = /* @__PURE__ */ new Date();
  if (useMemoryStore()) {
    const member = { id: newId(), ...input, createdAt: now };
    memoryStore.projectMembers.push(member);
    return member;
  }
  const db = await requireMongoDb();
  const _id = new ObjectId();
  const doc = { _id, ...input, createdAt: now };
  await col(db, "project_members").insertOne(doc);
  return mapMongoDoc(doc);
}
async function removeProjectMember(id, projectId) {
  if (useMemoryStore()) {
    const before = memoryStore.projectMembers.length;
    memoryStore.projectMembers = memoryStore.projectMembers.filter(
      (m) => !(m.id === id && (!projectId || m.projectId === projectId))
    );
    return memoryStore.projectMembers.length < before;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const filter = { _id: oid };
  if (projectId) filter.projectId = projectId;
  const res = await col(db, "project_members").deleteOne(filter);
  return res.deletedCount > 0;
}
async function listEndpoints(projectId) {
  if (useMemoryStore()) {
    return memoryStore.endpoints.filter((e) => e.projectId === projectId).sort((a, b) => a.path.localeCompare(b.path));
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col(db, "endpoints").find({ projectId }).sort({ path: 1 }).toArray();
  return docs.map(mapMongoDoc);
}
async function saveEndpoint(input) {
  const now = /* @__PURE__ */ new Date();
  const payload = {
    projectId: input.projectId,
    method: input.method,
    path: input.path,
    summary: input.summary ?? "",
    description: input.description ?? "",
    parameters: input.parameters ?? [],
    requestBodySchemaId: input.requestBodySchemaId ?? null,
    responseSchemaId: input.responseSchemaId ?? null,
    responseStatusCode: input.responseStatusCode ?? 200,
    authentication: input.authentication ?? "jwt",
    middleware: input.middleware ?? ["validation", "rate_limit", "logging"],
    rateLimit: input.rateLimit ?? "100/min"
  };
  if (useMemoryStore()) {
    if (input.id) {
      const idx = memoryStore.endpoints.findIndex((e) => e.id === input.id);
      if (idx >= 0) {
        const updated = { ...memoryStore.endpoints[idx], ...payload, updatedAt: now };
        memoryStore.endpoints[idx] = updated;
        return updated;
      }
    }
    const created = {
      id: newId(),
      ...payload,
      createdAt: now,
      updatedAt: now
    };
    memoryStore.endpoints.push(created);
    return created;
  }
  const db = await requireMongoDb();
  if (input.id) {
    const oid = toObjectId(input.id);
    if (oid) {
      const updated = await col(db, "endpoints").findOneAndUpdate(
        { _id: oid, projectId: input.projectId },
        { $set: { ...payload, updatedAt: now } },
        { returnDocument: "after" }
      );
      if (updated) return mapMongoDoc(updated);
    }
  }
  const _id = new ObjectId();
  const doc = {
    _id,
    ...payload,
    createdAt: now,
    updatedAt: now
  };
  await col(db, "endpoints").insertOne(doc);
  return mapMongoDoc(doc);
}
async function deleteEndpoint(id) {
  if (useMemoryStore()) {
    const before = memoryStore.endpoints.length;
    memoryStore.endpoints = memoryStore.endpoints.filter((e) => e.id !== id);
    return memoryStore.endpoints.length < before;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const res = await col(db, "endpoints").deleteOne({ _id: oid });
  return res.deletedCount > 0;
}
async function listSchemas(projectId) {
  if (useMemoryStore()) {
    return memoryStore.schemas.filter((s) => s.projectId === projectId);
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col(db, "schemas").find({ projectId }).sort({ createdAt: -1 }).toArray();
  return docs.map(mapMongoDoc);
}
async function saveSchema(input) {
  const now = /* @__PURE__ */ new Date();
  const payload = {
    projectId: input.projectId,
    name: input.name,
    description: input.description ?? "",
    definition: input.definition ?? { type: "object", properties: {} }
  };
  if (useMemoryStore()) {
    if (input.id) {
      const idx = memoryStore.schemas.findIndex((s) => s.id === input.id);
      if (idx >= 0) {
        const updated = { ...memoryStore.schemas[idx], ...payload, updatedAt: now };
        memoryStore.schemas[idx] = updated;
        return updated;
      }
    }
    const created = {
      id: newId(),
      ...payload,
      createdAt: now,
      updatedAt: now
    };
    memoryStore.schemas.push(created);
    return created;
  }
  const db = await requireMongoDb();
  if (input.id) {
    const oid = toObjectId(input.id);
    if (oid) {
      const updated = await col(db, "schemas").findOneAndUpdate(
        { _id: oid, projectId: input.projectId },
        { $set: { ...payload, updatedAt: now } },
        { returnDocument: "after" }
      );
      if (updated) return mapMongoDoc(updated);
    }
  }
  const _id = new ObjectId();
  const doc = {
    _id,
    ...payload,
    createdAt: now,
    updatedAt: now
  };
  await col(db, "schemas").insertOne(doc);
  return mapMongoDoc(doc);
}
async function deleteSchema(id) {
  if (useMemoryStore()) {
    const before = memoryStore.schemas.length;
    memoryStore.schemas = memoryStore.schemas.filter((s) => s.id !== id);
    return memoryStore.schemas.length < before;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const res = await col(db, "schemas").deleteOne({ _id: oid });
  return res.deletedCount > 0;
}
async function listMiddleware(projectId) {
  if (useMemoryStore()) {
    return memoryStore.middlewareConfigs.filter((m) => m.projectId === projectId);
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col(db, "middleware_configs").find({ projectId }).toArray();
  return docs.map(mapMongoDoc);
}
async function saveMiddleware(input) {
  const now = /* @__PURE__ */ new Date();
  const payload = {
    projectId: input.projectId,
    name: input.name,
    type: input.type,
    enabled: input.enabled ?? 1,
    config: input.config ?? {}
  };
  if (useMemoryStore()) {
    if (input.id) {
      const idx = memoryStore.middlewareConfigs.findIndex(
        (m) => m.id === input.id
      );
      if (idx >= 0) {
        const updated = {
          ...memoryStore.middlewareConfigs[idx],
          ...payload,
          updatedAt: now
        };
        memoryStore.middlewareConfigs[idx] = updated;
        return updated;
      }
    }
    const created = {
      id: newId(),
      ...payload,
      createdAt: now,
      updatedAt: now
    };
    memoryStore.middlewareConfigs.push(created);
    return created;
  }
  const db = await requireMongoDb();
  if (input.id) {
    const oid = toObjectId(input.id);
    if (oid) {
      const updated = await col(
        db,
        "middleware_configs"
      ).findOneAndUpdate(
        { _id: oid, projectId: input.projectId },
        { $set: { ...payload, updatedAt: now } },
        { returnDocument: "after" }
      );
      if (updated) return mapMongoDoc(updated);
    }
  }
  const _id = new ObjectId();
  const doc = {
    _id,
    ...payload,
    createdAt: now,
    updatedAt: now
  };
  await col(db, "middleware_configs").insertOne(doc);
  return mapMongoDoc(doc);
}
async function deleteMiddleware(id) {
  if (useMemoryStore()) {
    const before = memoryStore.middlewareConfigs.length;
    memoryStore.middlewareConfigs = memoryStore.middlewareConfigs.filter(
      (m) => m.id !== id
    );
    return memoryStore.middlewareConfigs.length < before;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const res = await col(db, "middleware_configs").deleteOne({
    _id: oid
  });
  return res.deletedCount > 0;
}
async function createSecurityScan(input) {
  const now = /* @__PURE__ */ new Date();
  if (useMemoryStore()) {
    const scan = { id: newId(), ...input, createdAt: now };
    memoryStore.securityScans.push(scan);
    return scan;
  }
  const db = await requireMongoDb();
  const _id = new ObjectId();
  const doc = { _id, ...input, createdAt: now };
  await col(db, "security_scans").insertOne(doc);
  return mapMongoDoc(doc);
}
async function getLatestSecurityScan(projectId) {
  if (useMemoryStore()) {
    const scans = memoryStore.securityScans.filter((s) => s.projectId === projectId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return scans[0] ?? null;
  }
  const db = await getMongoDb();
  if (!db) return null;
  const doc = await col(db, "security_scans").find({ projectId }).sort({ createdAt: -1 }).limit(1).next();
  return doc ? mapMongoDoc(doc) : null;
}
async function createGeneratedArtifact(input) {
  const now = /* @__PURE__ */ new Date();
  const id = newId();
  const fileUrl = input.fileUrl || `/api/artifacts/${id}`;
  if (useMemoryStore()) {
    const artifact = {
      id,
      ...input,
      fileUrl,
      createdAt: now
    };
    memoryStore.generatedArtifacts.push(artifact);
    return artifact;
  }
  const db = await requireMongoDb();
  const _id = new ObjectId(id);
  const doc = {
    _id,
    ...input,
    fileUrl,
    createdAt: now
  };
  await col(db, "generated_artifacts").insertOne(doc);
  return mapMongoDoc(doc);
}
async function getGeneratedArtifactById(id) {
  if (useMemoryStore()) {
    return memoryStore.generatedArtifacts.find((a) => a.id === id) ?? null;
  }
  const oid = toObjectId(id);
  if (!oid) return null;
  const db = await getMongoDb();
  if (!db) return null;
  const doc = await col(db, "generated_artifacts").findOne({
    _id: oid
  });
  return doc ? mapMongoDoc(doc) : null;
}
async function listGeneratedArtifacts(projectId) {
  if (useMemoryStore()) {
    return memoryStore.generatedArtifacts.filter((a) => a.projectId === projectId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col(db, "generated_artifacts").find({ projectId }).sort({ createdAt: -1 }).toArray();
  return docs.map(mapMongoDoc);
}
async function recordAuditLog(input) {
  const now = /* @__PURE__ */ new Date();
  const entry = {
    projectId: input.projectId ?? null,
    userId: input.userId ?? null,
    action: input.action,
    details: input.details ?? null,
    createdAt: now
  };
  if (useMemoryStore()) {
    memoryStore.auditLogs.push({ id: newId(), ...entry });
    return;
  }
  const db = await getMongoDb();
  if (!db) return;
  await col(db, "audit_logs").insertOne({
    _id: new ObjectId(),
    ...entry
  });
}
async function listAuditLogs(projectId, limit = 20) {
  if (useMemoryStore()) {
    return memoryStore.auditLogs.filter((l) => l.projectId === projectId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit);
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col(db, "audit_logs").find({ projectId }).sort({ createdAt: -1 }).limit(limit).toArray();
  return docs.map(mapMongoDoc);
}

// server/routers.ts
import crypto4 from "node:crypto";
import { TRPCError as TRPCError3 } from "@trpc/server";
import { z as z2 } from "zod";

// shared/codegen.ts
function formatYamlScalar(value) {
  if (value === null || value === void 0) return "null";
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  const str = String(value);
  if (str === "") return '""';
  if (/^(true|false|null|yes|no|on|off)$/i.test(str) || /^[-+]?\d+(\.\d+)?$/.test(str) || /[:#\[\]{},&*!|>'"%@`\n]/.test(str) || str.startsWith(" ") || str.endsWith(" ")) {
    return JSON.stringify(str);
  }
  return str;
}
function toYaml(value, indent = 0) {
  const pad = "  ".repeat(indent);
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return value.map((item) => {
      if (item !== null && typeof item === "object") {
        const nested = toYaml(item, indent + 1);
        const lines = nested.split("\n");
        return `${pad}- ${lines[0].trimStart()}
${lines.slice(1).join("\n")}`.trimEnd();
      }
      return `${pad}- ${formatYamlScalar(item)}`;
    }).join("\n");
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).filter(
      ([, v]) => v !== void 0
    );
    if (entries.length === 0) return "{}";
    return entries.map(([key, val]) => {
      const safeKey = /^[a-zA-Z0-9_.-]+$/.test(key) ? key : JSON.stringify(key);
      if (val !== null && typeof val === "object") {
        if (Array.isArray(val) && val.length === 0) {
          return `${pad}${safeKey}: []`;
        }
        if (!Array.isArray(val) && Object.keys(val).length === 0) {
          return `${pad}${safeKey}: {}`;
        }
        return `${pad}${safeKey}:
${toYaml(val, indent + 1)}`;
      }
      return `${pad}${safeKey}: ${formatYamlScalar(val)}`;
    }).join("\n");
  }
  return `${pad}${formatYamlScalar(value)}`;
}
function buildOpenApiSpec(project, projectEndpoints, projectSchemas) {
  const schemaById = {};
  for (const schema of projectSchemas) {
    schemaById[schema.id] = schema;
  }
  const paths = {};
  for (const ep of projectEndpoints) {
    if (!paths[ep.path]) paths[ep.path] = {};
    const methodKey = ep.method.toLowerCase();
    const reqSchema = ep.requestBodySchemaId && schemaById[ep.requestBodySchemaId] ? { $ref: `#/components/schemas/${schemaById[ep.requestBodySchemaId].name}` } : { type: "object", properties: {} };
    const resSchema = ep.responseSchemaId && schemaById[ep.responseSchemaId] ? { $ref: `#/components/schemas/${schemaById[ep.responseSchemaId].name}` } : {
      type: "object",
      properties: {
        success: { type: "boolean" }
      }
    };
    const securitySchemeName = ep.authentication === "api_key" ? "apiKeyAuth" : ep.authentication === "oauth2" ? "oauth2Auth" : "bearerAuth";
    paths[ep.path][methodKey] = {
      summary: ep.summary || `${ep.method} ${ep.path}`,
      description: ep.description || "",
      parameters: (ep.parameters || []).map((p) => ({
        name: p.name,
        in: p.in || "query",
        required: Boolean(p.required),
        schema: { type: p.type || "string" }
      })),
      requestBody: ["POST", "PUT", "PATCH"].includes(ep.method) ? {
        required: true,
        content: {
          "application/json": {
            schema: reqSchema
          }
        }
      } : void 0,
      responses: {
        [String(ep.responseStatusCode || 200)]: {
          description: "Successful response",
          content: {
            "application/json": {
              schema: resSchema
            }
          }
        }
      },
      security: ep.authentication !== "none" ? [{ [securitySchemeName]: [] }] : []
    };
  }
  return {
    openapi: "3.0.3",
    info: {
      title: project.name || "APIForge Project",
      version: project.version || "1.0.0",
      description: project.description || "Generated by APIForge"
    },
    servers: [{ url: project.baseUrl || "https://api.example.com" }],
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT"
        },
        apiKeyAuth: {
          type: "apiKey",
          in: "header",
          name: "X-API-Key"
        },
        oauth2Auth: {
          type: "oauth2",
          flows: {
            clientCredentials: {
              tokenUrl: `${project.baseUrl || "https://api.example.com"}/oauth/token`,
              scopes: {}
            }
          }
        }
      },
      schemas: Object.fromEntries(
        projectSchemas.map((s) => [s.name, s.definition])
      )
    }
  };
}
function mapPythonType(jsonType) {
  switch (jsonType) {
    case "number":
      return "float";
    case "integer":
      return "int";
    case "boolean":
      return "bool";
    case "array":
      return "List[Any]";
    case "object":
      return "Dict[str, Any]";
    default:
      return "str";
  }
}
function safeIdentifier(value) {
  const cleaned = value.replace(/[^a-zA-Z0-9_]/g, "_").replace(/_+/g, "_");
  return cleaned.replace(/^_+|_+$/g, "") || "handler";
}
function generateBackendCode(runtime, project, projectEndpoints, projectSchemas, middlewareList = []) {
  const activeMiddleware = middlewareList.filter((m) => m.enabled === 1).map((m) => m.name);
  if (runtime === "fastapi") {
    const schemaClasses = projectSchemas.map((schema) => {
      const props = schema.definition?.properties || {};
      const requiredSet = new Set(
        Array.isArray(schema.definition?.required) ? schema.definition.required : []
      );
      const lines = Object.entries(props).map(([key, prop]) => {
        const pyType = mapPythonType(prop?.type);
        return requiredSet.has(key) ? `    ${safeIdentifier(key)}: ${pyType}` : `    ${safeIdentifier(key)}: Optional[${pyType}] = None`;
      });
      return `class ${safeIdentifier(schema.name)}(BaseModel):
${lines.length > 0 ? lines.join("\n") : "    id: Optional[str] = None"}`;
    }).join("\n\n");
    const routeHandlers = projectEndpoints.map((ep) => {
      const fnName = `${ep.method.toLowerCase()}_${safeIdentifier(ep.path)}`;
      const reqSchema = projectSchemas.find(
        (s) => s.id === ep.requestBodySchemaId
      );
      const hasBody = ["POST", "PUT", "PATCH"].includes(ep.method);
      const bodyArg = hasBody ? `payload: ${reqSchema ? safeIdentifier(reqSchema.name) : "Dict[str, Any]"}` : "";
      const authDep = ep.authentication !== "none" ? `${hasBody ? ", " : ""}token: HTTPAuthorizationCredentials = Depends(security)` : "";
      return `@app.${ep.method.toLowerCase()}("${ep.path}", status_code=${ep.responseStatusCode || 200})
async def ${fnName}(${bodyArg}${authDep}):
    """${ep.summary || `${ep.method} ${ep.path}`}"""
    return {"status": "ok", "endpoint": "${ep.path}"}`;
    }).join("\n\n");
    return `"""
Generated by APIForge for FastAPI
Project: ${project.name} (v${project.version})
Endpoints: ${projectEndpoints.length}
Middleware: ${activeMiddleware.join(", ") || "None"}
"""

from typing import Any, Dict, List, Optional
from fastapi import Depends, FastAPI
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

app = FastAPI(title=${JSON.stringify(project.name)}, version=${JSON.stringify(project.version)})
security = HTTPBearer()

${schemaClasses || "# Define schemas in APIForge to emit Pydantic models"}

${routeHandlers || "# Define endpoints in APIForge to emit FastAPI routes"}
`;
  }
  const expressRoutes = projectEndpoints.map((ep) => {
    const expPath = ep.path.replace(/{([^}]+)}/g, ":$1");
    const authGuard = ep.authentication !== "none" ? "requireAuth, " : "";
    return `app.${ep.method.toLowerCase()}(${JSON.stringify(expPath)}, ${authGuard}async (req, res) => {
  try {
    res.status(${ep.responseStatusCode || 200}).json({
      status: "ok",
      endpoint: ${JSON.stringify(ep.path)},
      data: req.body ?? null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});`;
  }).join("\n\n");
  return `/*
 * Generated by APIForge for Express.js
 * Project: ${project.name} (v${project.version})
 * Endpoints: ${projectEndpoints.length}
 * Middleware: ${activeMiddleware.join(", ") || "None"}
 */

import express from "express";

const app = express();
app.use(express.json());

function requireAuth(req, res, next) {
  const header = req.headers.authorization || req.headers["x-api-key"];
  if (!header) {
    return res.status(401).json({ error: "Authentication required" });
  }
  return next();
}

app.use((req, _res, next) => {
  console.log(\`[\${new Date().toISOString()}] \${req.method} \${req.url}\`);
  next();
});

${expressRoutes || "// Define endpoints in APIForge to emit Express handlers"}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(\`Server listening on port \${PORT}\`));
`;
}
function analyzeSecurityPosture(projectEndpoints, middlewareConfigs) {
  const findings = [];
  let score = 100;
  const rateLimiter = middlewareConfigs.find((m) => m.type === "rate_limit");
  if (rateLimiter && rateLimiter.enabled === 0) {
    findings.push({
      title: "Global rate limiter disabled",
      severity: "MEDIUM",
      description: "Rate limiting middleware is configured on this project but currently disabled.",
      recommendation: "Enable the Global Rate Limiter in Middleware to protect against burst abuse."
    });
    score -= 10;
  }
  for (const ep of projectEndpoints) {
    if (!ep.authentication || ep.authentication === "none") {
      findings.push({
        title: `Unauthenticated endpoint: ${ep.method} ${ep.path}`,
        severity: "HIGH",
        endpointPath: ep.path,
        description: "Route does not enforce JWT, API Key, or OAuth2 authentication.",
        recommendation: "Assign JWT or API Key authentication unless this route is intentionally public."
      });
      score -= 15;
    }
    if ((ep.method === "POST" || ep.method === "PUT" || ep.method === "PATCH") && !ep.requestBodySchemaId) {
      findings.push({
        title: `Missing request schema: ${ep.method} ${ep.path}`,
        severity: "MEDIUM",
        endpointPath: ep.path,
        description: "Write endpoint accepts unvalidated payloads without a linked JSON schema.",
        recommendation: "Attach a JSON schema to enforce strict field types and required keys."
      });
      score -= 10;
    }
    if (!ep.responseSchemaId) {
      findings.push({
        title: `Undocumented response contract: ${ep.method} ${ep.path}`,
        severity: "LOW",
        endpointPath: ep.path,
        description: "Endpoint has no response schema attached, which can hide accidental field leaks.",
        recommendation: "Link a response schema to keep OpenAPI exports and client types deterministic."
      });
      score -= 5;
    }
  }
  if (findings.length === 0) {
    findings.push({
      title: "All configured checks passed",
      severity: "LOW",
      description: "All endpoints define authentication, request validation, and response contracts.",
      recommendation: "Review CORS origins and token lifetimes before production release."
    });
  }
  return {
    score: Math.max(20, Math.min(100, score)),
    findings
  };
}
function synthesizeSampleFromSchema(schema) {
  if (!schema) return null;
  const props = schema.definition?.properties;
  if (!props || typeof props !== "object") return null;
  const result = {};
  for (const [key, prop] of Object.entries(props)) {
    if (prop?.example !== void 0) {
      result[key] = prop.example;
    } else if (prop?.type === "number" || prop?.type === "integer") {
      result[key] = key.includes("amount") ? 4200 : 1;
    } else if (prop?.type === "boolean") {
      result[key] = true;
    } else if (prop?.type === "array") {
      result[key] = [];
    } else if (prop?.type === "object") {
      result[key] = {};
    } else if (key.includes("email")) {
      result[key] = "maya@ledgerpay.dev";
    } else if (key.includes("currency")) {
      result[key] = "USD";
    } else if (key.includes("id")) {
      result[key] = "ch_01J9K4X2M8";
    } else {
      result[key] = `sample_${key}`;
    }
  }
  return result;
}

// shared/const.ts
var COOKIE_NAME = "app_session_id";
var ONE_YEAR_MS = 1e3 * 60 * 60 * 24 * 365;
var AXIOS_TIMEOUT_MS = 3e4;
var UNAUTHED_ERR_MSG = "Please login (10001)";
var NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";
var OAUTH_STATE_COOKIE = "__Host-oauth_state";
var decodeOAuthState = (state) => {
  let decoded;
  try {
    decoded = atob(state);
  } catch {
    return { redirectUri: "" };
  }
  try {
    const parsed = JSON.parse(decoded);
    if (parsed && typeof parsed.redirectUri === "string") return parsed;
  } catch {
  }
  return { redirectUri: decoded };
};

// server/_core/cookies.ts
function isSecureRequest(req) {
  if (req.protocol === "https") return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  if (!forwardedProto) return false;
  const protoList = Array.isArray(forwardedProto) ? forwardedProto : forwardedProto.split(",");
  return protoList.some((proto) => proto.trim().toLowerCase() === "https");
}
function getSessionCookieOptions(req) {
  const secure = isSecureRequest(req);
  return {
    httpOnly: true,
    path: "/",
    sameSite: secure ? "none" : "lax",
    secure
  };
}

// server/_core/email.ts
import nodemailer from "nodemailer";
var isTestEnv2 = process.env.VITEST === "true" || process.env.NODE_ENV === "test";
var testOutbox = [];
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function wrapEmailHtml(input) {
  return `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:32px 16px;background:#f5f7fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:24px 28px;background:#0b0d14;color:#ffffff;border-bottom:3px solid #dc2626;">
          <div style="font-size:16px;font-weight:600;letter-spacing:-0.01em;">
            API<span style="color:#ef4444;">Forge</span>
          </div>
          <div style="margin-top:4px;font-size:13px;color:#9ca3af;">${escapeHtml(input.subtitle)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          ${input.bodyHtml}
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();
}
function buildOtpEmailContent(input) {
  const safeName = escapeHtml(input.name || "Developer");
  const safeCode = escapeHtml(input.code);
  const spacedDigits = safeCode.split("").join(" ");
  const isDelete = input.purpose === "delete";
  const subject = isDelete ? `${input.code} is your APIForge account deletion code` : `${input.code} is your APIForge verification code`;
  const subtitle = isDelete ? "Confirm account deletion" : "Verify your email address";
  const promptText = isDelete ? "Enter the 4-digit security code below to permanently delete your APIForge account and all saved projects:" : "Enter the 4-digit verification code below to confirm your APIForge account:";
  const ignoreNote = isDelete ? "This code expires in 10 minutes. If you did not request account deletion, change your password right away." : "This code expires in 10 minutes. If you did not request an APIForge account, you can safely ignore this email.";
  const html = wrapEmailHtml({
    subtitle,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">
        Hi ${safeName},
      </p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#374151;">
        ${promptText}
      </p>
      <div style="padding:18px 20px;background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;text-align:center;">
        <span style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:0.35em;color:#111827;">
          ${spacedDigits}
        </span>
      </div>
      <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#6b7280;">
        ${ignoreNote}
      </p>`
  });
  const text = [
    `Hi ${input.name || "Developer"},`,
    "",
    isDelete ? `Your APIForge account deletion verification code is: ${input.code}` : `Your APIForge verification code is: ${input.code}`,
    "",
    "This code expires in 10 minutes."
  ].join("\n");
  return { subject, html, text };
}
function buildStatusEmailContent(input) {
  const safeName = escapeHtml(input.name || "Developer");
  const safeEmail = escapeHtml(input.email);
  const isDeleted = input.kind === "deleted";
  const subject = isDeleted ? "Your APIForge account has been deleted" : "Welcome to APIForge \u2014 your account has been created";
  const subtitle = isDeleted ? "Account deletion confirmed" : "Account confirmation";
  const badgeStyle = isDeleted ? "background:#fee2e2;color:#b91c1c;" : "background:#dcfce7;color:#15803d;";
  const badgeText = isDeleted ? "Account permanently deleted" : "Verified &amp; active";
  const headline = isDeleted ? `Your APIForge account (<strong style="color:#111827;">${safeEmail}</strong>) has been permanently deleted.` : `Your APIForge account (<strong style="color:#111827;">${safeEmail}</strong>) has been verified and created successfully.`;
  const detailBox = isDeleted ? "All saved API projects, endpoints, JSON schemas, middleware policies, security scans, generated files, and audit logs linked to this account have been removed." : "You can now model REST endpoints and JSON schemas, run security scans, test mock routes, and export OpenAPI 3.0, FastAPI, or Express backends.";
  const footer = isDeleted ? "Keep this email for your records. You can create a new account anytime if you return." : "Keep this email as confirmation of your registration. If you didn&apos;t create this account, please contact support right away.";
  const html = wrapEmailHtml({
    subtitle,
    bodyHtml: `
      <div style="display:inline-block;padding:4px 10px;margin-bottom:16px;border-radius:999px;${badgeStyle}font-size:12px;font-weight:600;">
        ${badgeText}
      </div>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">
        Hi ${safeName},
      </p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#374151;">
        ${headline}
      </p>
      <div style="padding:14px 16px;background:#f8fafc;border:1px solid #e5e7eb;border-radius:10px;font-size:13px;line-height:1.6;color:#4b5563;">
        ${detailBox}
      </div>
      <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#6b7280;">
        ${footer}
      </p>`
  });
  const text = [
    `Hi ${input.name || "Developer"},`,
    "",
    isDeleted ? `Your APIForge account (${input.email}) and all associated project data have been permanently deleted.` : `Your APIForge account (${input.email}) has been verified and created successfully.`
  ].join("\n");
  return { subject, html, text };
}
async function sendViaSmtp(input) {
  const transporter = nodemailer.createTransport({
    host: ENV.smtpHost,
    port: ENV.smtpPort,
    secure: ENV.smtpPort === 465,
    auth: {
      user: ENV.smtpUser.trim(),
      pass: ENV.smtpPass.replace(/\s+/g, "")
    }
  });
  const from = ENV.smtpFrom.trim() || `APIForge <${ENV.smtpUser.trim()}>`;
  await transporter.sendMail({
    from,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text
  });
}
async function sendViaResend(input) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ENV.resendApiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: ENV.resendFromEmail,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text
    })
  });
  if (!response.ok) {
    const raw = await response.text();
    let detail = raw;
    try {
      const parsed = JSON.parse(raw);
      detail = parsed.message || parsed.error || raw;
    } catch {
    }
    throw new Error(`Could not deliver verification email: ${detail}`);
  }
}
async function deliverEmail(input) {
  if (ENV.smtpUser.trim() && ENV.smtpPass.trim()) {
    try {
      await sendViaSmtp(input);
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "SMTP delivery failed";
      throw new Error(`Could not deliver email via SMTP: ${msg}`);
    }
  }
  if (ENV.resendApiKey.trim()) {
    await sendViaResend(input);
    return;
  }
  throw new Error(
    "Email delivery requires SMTP_USER and SMTP_PASS (Gmail App Password) or RESEND_API_KEY in environment variables."
  );
}
async function sendSignupOtpEmail(input) {
  if (isTestEnv2 && process.env.USE_LIVE_RESEND_IN_TESTS !== "true") {
    testOutbox.push({
      kind: "otp",
      to: input.to,
      name: input.name,
      code: input.code,
      sentAt: /* @__PURE__ */ new Date()
    });
    return;
  }
  const content = buildOtpEmailContent({
    purpose: "signup",
    name: input.name,
    code: input.code
  });
  await deliverEmail({ to: input.to, ...content });
}
async function sendDeleteAccountOtpEmail(input) {
  if (isTestEnv2 && process.env.USE_LIVE_RESEND_IN_TESTS !== "true") {
    testOutbox.push({
      kind: "delete_otp",
      to: input.to,
      name: input.name,
      code: input.code,
      sentAt: /* @__PURE__ */ new Date()
    });
    return;
  }
  const content = buildOtpEmailContent({
    purpose: "delete",
    name: input.name,
    code: input.code
  });
  await deliverEmail({ to: input.to, ...content });
}
async function sendAccountCreatedEmail(input) {
  if (isTestEnv2 && process.env.USE_LIVE_RESEND_IN_TESTS !== "true") {
    testOutbox.push({
      kind: "welcome",
      to: input.to,
      name: input.name,
      sentAt: /* @__PURE__ */ new Date()
    });
    return;
  }
  const content = buildStatusEmailContent({
    kind: "welcome",
    name: input.name,
    email: input.to
  });
  await deliverEmail({ to: input.to, ...content });
}
async function sendAccountDeletedEmail(input) {
  if (isTestEnv2 && process.env.USE_LIVE_RESEND_IN_TESTS !== "true") {
    testOutbox.push({
      kind: "deleted",
      to: input.to,
      name: input.name,
      sentAt: /* @__PURE__ */ new Date()
    });
    return;
  }
  const content = buildStatusEmailContent({
    kind: "deleted",
    name: input.name,
    email: input.to
  });
  await deliverEmail({ to: input.to, ...content });
}

// server/_core/llm.ts
var ensureArray = (value) => Array.isArray(value) ? value : [value];
var normalizeContentPart = (part) => {
  if (typeof part === "string") {
    return { type: "text", text: part };
  }
  if (part.type === "text") {
    return part;
  }
  if (part.type === "image_url") {
    return part;
  }
  if (part.type === "file_url") {
    return part;
  }
  throw new Error("Unsupported message content part");
};
var normalizeMessage = (message) => {
  const { role, name, tool_call_id } = message;
  if (role === "tool" || role === "function") {
    const content = ensureArray(message.content).map((part) => typeof part === "string" ? part : JSON.stringify(part)).join("\n");
    return {
      role,
      name,
      tool_call_id,
      content
    };
  }
  const contentParts = ensureArray(message.content).map(normalizeContentPart);
  if (contentParts.length === 1 && contentParts[0].type === "text") {
    return {
      role,
      name,
      content: contentParts[0].text
    };
  }
  return {
    role,
    name,
    content: contentParts
  };
};
var normalizeToolChoice = (toolChoice, tools) => {
  if (!toolChoice) return void 0;
  if (toolChoice === "none" || toolChoice === "auto") {
    return toolChoice;
  }
  if (toolChoice === "required") {
    if (!tools || tools.length === 0) {
      throw new Error(
        "tool_choice 'required' was provided but no tools were configured"
      );
    }
    if (tools.length > 1) {
      throw new Error(
        "tool_choice 'required' needs a single tool or specify the tool name explicitly"
      );
    }
    return {
      type: "function",
      function: { name: tools[0].function.name }
    };
  }
  if ("name" in toolChoice) {
    return {
      type: "function",
      function: { name: toolChoice.name }
    };
  }
  return toolChoice;
};
var resolveApiUrl = () => ENV.forgeApiUrl && ENV.forgeApiUrl.trim().length > 0 ? `${ENV.forgeApiUrl.replace(/\/$/, "")}/v1/chat/completions` : "https://api.openai.com/v1/chat/completions";
var assertApiKey = () => {
  if (!ENV.forgeApiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }
};
var normalizeResponseFormat = ({
  responseFormat,
  response_format,
  outputSchema,
  output_schema
}) => {
  const explicitFormat = responseFormat || response_format;
  if (explicitFormat) {
    if (explicitFormat.type === "json_schema" && !explicitFormat.json_schema?.schema) {
      throw new Error(
        "responseFormat json_schema requires a defined schema object"
      );
    }
    return explicitFormat;
  }
  const schema = outputSchema || output_schema;
  if (!schema) return void 0;
  if (!schema.name || !schema.schema) {
    throw new Error("outputSchema requires both name and schema");
  }
  return {
    type: "json_schema",
    json_schema: {
      name: schema.name,
      schema: schema.schema,
      ...typeof schema.strict === "boolean" ? { strict: schema.strict } : {}
    }
  };
};
var RETRY_MAX_RETRIES = 4;
var RETRY_BASE_DELAY_MS = 500;
var RETRY_MAX_DELAY_MS = 3e4;
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
var parseRetryAfter = (value) => {
  if (!value) return void 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1e3);
  const at = Date.parse(value);
  return Number.isNaN(at) ? void 0 : Math.max(0, at - Date.now());
};
var computeBackoffDelay = (attempt, retryAfterMs) => {
  const cap = Math.min(RETRY_BASE_DELAY_MS * 2 ** attempt, RETRY_MAX_DELAY_MS);
  const jittered = cap / 2 + Math.random() * (cap / 2);
  return Math.min(Math.max(jittered, retryAfterMs ?? 0), RETRY_MAX_DELAY_MS);
};
var fetchWithBackoff = async (url, init) => {
  let lastError;
  for (let attempt = 0; attempt <= RETRY_MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(url, init);
      if (response.ok || attempt === RETRY_MAX_RETRIES) {
        return response;
      }
      const retryAfterMs = parseRetryAfter(
        response.headers.get("retry-after")
      );
      try {
        await response.body?.cancel();
      } catch {
      }
      console.warn(
        `LLM request retry ${attempt + 1}/${RETRY_MAX_RETRIES} after status ${response.status}`
      );
      await sleep(computeBackoffDelay(attempt, retryAfterMs));
    } catch (error) {
      lastError = error;
      if (attempt === RETRY_MAX_RETRIES) throw error;
      console.warn(
        `LLM request retry ${attempt + 1}/${RETRY_MAX_RETRIES} after network error`
      );
      await sleep(computeBackoffDelay(attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("LLM request failed after exhausting retries");
};
async function invokeLLM(params) {
  assertApiKey();
  const {
    messages,
    tools,
    toolChoice,
    tool_choice,
    outputSchema,
    output_schema,
    responseFormat,
    response_format,
    model,
    thinking,
    reasoning,
    maxTokens,
    max_tokens
  } = params;
  const payload = {
    messages: messages.map(normalizeMessage)
  };
  if (model) {
    payload.model = model;
  }
  if (tools && tools.length > 0) {
    payload.tools = tools;
  }
  const normalizedToolChoice = normalizeToolChoice(
    toolChoice || tool_choice,
    tools
  );
  if (normalizedToolChoice) {
    payload.tool_choice = normalizedToolChoice;
  }
  const resolvedMaxTokens = max_tokens ?? maxTokens;
  if (typeof resolvedMaxTokens === "number") {
    payload.max_tokens = resolvedMaxTokens;
  }
  if (thinking) {
    payload.thinking = thinking;
  }
  if (reasoning) {
    payload.reasoning = reasoning;
  }
  const normalizedResponseFormat = normalizeResponseFormat({
    responseFormat,
    response_format,
    outputSchema,
    output_schema
  });
  if (normalizedResponseFormat) {
    payload.response_format = normalizedResponseFormat;
  }
  const response = await fetchWithBackoff(resolveApiUrl(), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${ENV.forgeApiKey}`
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `LLM invoke failed: ${response.status} ${response.statusText} \u2013 ${errorText}`
    );
  }
  return await response.json();
}

// server/_core/oauth.ts
import crypto3 from "node:crypto";
import { parse as parseCookieHeader2 } from "cookie";

// shared/_core/errors.ts
var HttpError = class extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.name = "HttpError";
  }
};
var ForbiddenError = (msg) => new HttpError(403, msg);

// server/_core/sdk.ts
import axios from "axios";
import { parse as parseCookieHeader } from "cookie";
import { SignJWT, jwtVerify } from "jose";
var isNonEmptyString = (value) => typeof value === "string" && value.length > 0;
var EXCHANGE_TOKEN_PATH = `/webdev.v1.WebDevAuthPublicService/ExchangeToken`;
var GET_USER_INFO_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfo`;
var GET_USER_INFO_WITH_JWT_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt`;
var OAuthService = class {
  constructor(client) {
    this.client = client;
    if (!ENV.oAuthServerUrl && ENV.isProduction) {
      console.info("[OAuth] External OAuth portal disabled; using MongoDB auth.");
    }
  }
  decodeState(state) {
    return decodeOAuthState(state).redirectUri;
  }
  async getTokenByCode(code, state) {
    const payload = {
      clientId: ENV.appId,
      grantType: "authorization_code",
      code,
      redirectUri: this.decodeState(state)
    };
    const { data } = await this.client.post(
      EXCHANGE_TOKEN_PATH,
      payload
    );
    return data;
  }
  async getUserInfoByToken(token) {
    const { data } = await this.client.post(
      GET_USER_INFO_PATH,
      {
        accessToken: token.accessToken
      }
    );
    return data;
  }
};
var createOAuthHttpClient = () => axios.create({
  baseURL: ENV.oAuthServerUrl,
  timeout: AXIOS_TIMEOUT_MS
});
var SDKServer = class {
  client;
  oauthService;
  constructor(client = createOAuthHttpClient()) {
    this.client = client;
    this.oauthService = new OAuthService(this.client);
  }
  deriveLoginMethod(platforms, fallback) {
    if (fallback && fallback.length > 0) return fallback;
    if (!Array.isArray(platforms) || platforms.length === 0) return null;
    const set = new Set(
      platforms.filter((p) => typeof p === "string")
    );
    if (set.has("REGISTERED_PLATFORM_EMAIL")) return "email";
    if (set.has("REGISTERED_PLATFORM_GOOGLE")) return "google";
    if (set.has("REGISTERED_PLATFORM_APPLE")) return "apple";
    if (set.has("REGISTERED_PLATFORM_MICROSOFT") || set.has("REGISTERED_PLATFORM_AZURE")) {
      return "microsoft";
    }
    if (set.has("REGISTERED_PLATFORM_GITHUB")) return "github";
    const first = Array.from(set)[0];
    return first ? first.toLowerCase() : null;
  }
  async exchangeCodeForToken(code, state) {
    return this.oauthService.getTokenByCode(code, state);
  }
  async getUserInfo(accessToken) {
    const data = await this.oauthService.getUserInfoByToken({
      accessToken
    });
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  parseCookies(cookieHeader) {
    if (!cookieHeader) {
      return /* @__PURE__ */ new Map();
    }
    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }
  getSessionSecret() {
    const secret = ENV.cookieSecret;
    if (!secret) {
      throw new Error("JWT_SECRET must be configured in production");
    }
    return new TextEncoder().encode(secret);
  }
  async createSessionToken(openId, options = {}) {
    return this.signSession(
      {
        openId,
        appId: ENV.appId || "apiforge",
        name: options.name || ""
      },
      options
    );
  }
  async signSession(payload, options = {}) {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1e3);
    const secretKey = this.getSessionSecret();
    return new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      name: payload.name
    }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setExpirationTime(expirationSeconds).sign(secretKey);
  }
  async verifySession(cookieValue) {
    if (!cookieValue) {
      return null;
    }
    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"]
      });
      const { openId, appId, name } = payload;
      if (!isNonEmptyString(openId) || !isNonEmptyString(appId)) {
        return null;
      }
      return {
        openId,
        appId,
        name: typeof name === "string" ? name : ""
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed", String(error));
      return null;
    }
  }
  async getUserInfoWithJwt(jwtToken) {
    const payload = {
      jwtToken,
      projectId: ENV.appId
    };
    const { data } = await this.client.post(
      GET_USER_INFO_WITH_JWT_PATH,
      payload
    );
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  async authenticateRequest(req) {
    const cookies = this.parseCookies(req.headers.cookie);
    let sessionToken = cookies.get(COOKIE_NAME);
    if (!sessionToken) {
      const authHeader = req.headers.authorization;
      if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        sessionToken = authHeader.slice(7);
      }
    }
    const session = await this.verifySession(sessionToken);
    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }
    if (session.openId.startsWith(CRON_OPEN_ID_PREFIX)) {
      const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
      const taskUid = userInfo.taskUid ?? null;
      if (!taskUid) {
        throw ForbiddenError("Cron session missing task_uid");
      }
      return buildCronUser(userInfo);
    }
    const sessionUserId = session.openId;
    const signedInAt = /* @__PURE__ */ new Date();
    let user = await getUserByOpenId(sessionUserId);
    if (!user && ENV.oAuthServerUrl) {
      try {
        const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
        await upsertUser({
          openId: userInfo.openId,
          name: userInfo.name || null,
          email: userInfo.email ?? null,
          loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
          lastSignedIn: signedInAt
        });
        user = await getUserByOpenId(userInfo.openId);
      } catch (error) {
        console.error("[Auth] Failed to sync user from OAuth:", error);
        throw ForbiddenError("Failed to sync user info");
      }
    }
    if (!user) {
      throw ForbiddenError("User not found");
    }
    await touchUserSignIn(user.openId, signedInAt);
    return toPublicUser(user);
  }
};
var CRON_OPEN_ID_PREFIX = "cron_";
function buildCronUser(userInfo) {
  const now = /* @__PURE__ */ new Date();
  return {
    id: "cron",
    openId: userInfo.openId,
    name: userInfo.name || "API Forge Scheduled Task",
    email: null,
    loginMethod: null,
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
    taskUid: userInfo.taskUid ?? void 0,
    isCron: true
  };
}
var sdk = new SDKServer();

// server/_core/oauth.ts
function getQueryParam(req, key) {
  const value = req.query[key];
  return typeof value === "string" ? value : void 0;
}
function getBaseUrl(req) {
  const protoHeader = req.headers["x-forwarded-proto"];
  const proto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader?.split(",")[0] || req.protocol || "http";
  const host = req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}
function getConfiguredOAuthProviders() {
  return {
    google: Boolean(ENV.googleClientId && ENV.googleClientSecret),
    github: Boolean(ENV.githubClientId && ENV.githubClientSecret),
    microsoft: Boolean(ENV.microsoftClientId && ENV.microsoftClientSecret),
    portal: Boolean(ENV.oAuthServerUrl)
  };
}
async function completeSocialLogin(req, res, profile) {
  const providerOpenId = `${profile.provider}_${profile.providerId}`;
  const verifiedEmail = profile.email && profile.emailVerified !== false ? profile.email.trim().toLowerCase() : null;
  let existing = await getUserByOpenId(providerOpenId);
  if (!existing && verifiedEmail) {
    existing = await getUserByEmail(verifiedEmail);
  }
  const savedUser = await upsertUser({
    openId: existing?.openId ?? providerOpenId,
    name: profile.name || verifiedEmail || existing?.name || "Developer",
    email: verifiedEmail ?? existing?.email ?? null,
    loginMethod: existing?.loginMethod ?? profile.provider,
    lastSignedIn: /* @__PURE__ */ new Date()
  });
  if (!savedUser) {
    throw new Error(
      "MongoDB failed to connect while finishing OAuth sign-in."
    );
  }
  const sessionToken = await sdk.createSessionToken(savedUser.openId, {
    name: savedUser.name || verifiedEmail || "Developer",
    expiresInMs: ONE_YEAR_MS
  });
  const cookieOptions = getSessionCookieOptions(req);
  res.cookie(COOKIE_NAME, sessionToken, {
    ...cookieOptions,
    maxAge: ONE_YEAR_MS
  });
  res.redirect(302, "/");
}
function registerOAuthRoutes(app2) {
  app2.get("/api/oauth/callback", async (req, res) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    const { nonce } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader2(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce) {
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, {
      path: "/",
      secure: true,
      sameSite: "none"
    });
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }
      await upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: /* @__PURE__ */ new Date()
      });
      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS
      });
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, {
        ...cookieOptions,
        maxAge: ONE_YEAR_MS
      });
      res.redirect(302, "/");
    } catch (error) {
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
  app2.get("/api/oauth/:provider", (req, res) => {
    const provider = req.params.provider;
    const baseUrl = getBaseUrl(req);
    const callbackUrl = `${baseUrl}/api/oauth/${provider}/callback`;
    const state = crypto3.randomBytes(24).toString("hex");
    const cookieOpts = getSessionCookieOptions(req);
    res.cookie("apiforge_oauth_state", state, {
      httpOnly: true,
      path: "/",
      secure: cookieOpts.secure,
      sameSite: "lax",
      maxAge: 10 * 60 * 1e3
    });
    if (provider === "google" && ENV.googleClientId && ENV.googleClientSecret) {
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.searchParams.set("client_id", ENV.googleClientId);
      url.searchParams.set("redirect_uri", callbackUrl);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", "openid email profile");
      url.searchParams.set("state", state);
      res.redirect(302, url.toString());
      return;
    }
    if (provider === "github" && ENV.githubClientId && ENV.githubClientSecret) {
      const url = new URL("https://github.com/login/oauth/authorize");
      url.searchParams.set("client_id", ENV.githubClientId);
      url.searchParams.set("redirect_uri", callbackUrl);
      url.searchParams.set("scope", "read:user user:email");
      url.searchParams.set("state", state);
      res.redirect(302, url.toString());
      return;
    }
    if (provider === "microsoft" && ENV.microsoftClientId && ENV.microsoftClientSecret) {
      const url = new URL(
        `https://login.microsoftonline.com/${ENV.microsoftTenantId}/oauth2/v2.0/authorize`
      );
      url.searchParams.set("client_id", ENV.microsoftClientId);
      url.searchParams.set("redirect_uri", callbackUrl);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", "openid email profile User.Read");
      url.searchParams.set("state", state);
      res.redirect(302, url.toString());
      return;
    }
    const label = provider === "google" ? "Google" : provider === "github" ? "GitHub" : String(provider);
    res.redirect(
      302,
      `/?auth_error=${encodeURIComponent(`${label} OAuth is not configured on the server.`)}`
    );
  });
  app2.get("/api/oauth/:provider/callback", async (req, res) => {
    const provider = req.params.provider;
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    const oauthError = getQueryParam(req, "error");
    const expectedState = parseCookieHeader2(req.headers.cookie ?? "")["apiforge_oauth_state"];
    if (oauthError) {
      res.redirect(
        302,
        `/?auth_error=${encodeURIComponent(`OAuth sign-in cancelled or blocked: ${oauthError}`)}`
      );
      return;
    }
    if (!code || !state || !expectedState || state !== expectedState) {
      res.redirect(
        302,
        `/?auth_error=${encodeURIComponent("OAuth session state expired or blocked. Please try signing in again.")}`
      );
      return;
    }
    res.clearCookie("apiforge_oauth_state", { path: "/" });
    const baseUrl = getBaseUrl(req);
    const callbackUrl = `${baseUrl}/api/oauth/${provider}/callback`;
    try {
      if (provider === "google") {
        const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: ENV.googleClientId,
            client_secret: ENV.googleClientSecret,
            redirect_uri: callbackUrl,
            grant_type: "authorization_code"
          })
        });
        const tokenJson = await tokenResp.json();
        if (!tokenJson.access_token) throw new Error("Missing Google token");
        const userResp = await fetch(
          "https://www.googleapis.com/oauth2/v3/userinfo",
          {
            headers: { Authorization: `Bearer ${tokenJson.access_token}` }
          }
        );
        const profile = await userResp.json();
        if (!profile.sub) throw new Error("Missing Google subject ID");
        await completeSocialLogin(req, res, {
          provider: "google",
          providerId: profile.sub,
          name: profile.name ?? null,
          email: profile.email && profile.email_verified !== false ? profile.email : null,
          emailVerified: profile.email_verified !== false
        });
        return;
      }
      if (provider === "github") {
        const tokenResp = await fetch(
          "https://github.com/login/oauth/access_token",
          {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/x-www-form-urlencoded"
            },
            body: new URLSearchParams({
              client_id: ENV.githubClientId,
              client_secret: ENV.githubClientSecret,
              code,
              redirect_uri: callbackUrl
            })
          }
        );
        const tokenJson = await tokenResp.json();
        if (!tokenJson.access_token) throw new Error("Missing GitHub token");
        const headers = {
          Authorization: `Bearer ${tokenJson.access_token}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "APIForge"
        };
        const userResp = await fetch("https://api.github.com/user", { headers });
        const user = await userResp.json();
        let verifiedEmail = null;
        const emailsResp = await fetch("https://api.github.com/user/emails", {
          headers
        });
        if (emailsResp.ok) {
          const emails = await emailsResp.json();
          verifiedEmail = emails.find((e) => e.primary && e.verified)?.email ?? emails.find((e) => e.verified)?.email ?? null;
        }
        if (!user.id) throw new Error("Missing GitHub user ID");
        await completeSocialLogin(req, res, {
          provider: "github",
          providerId: String(user.id),
          name: user.name ?? user.login ?? null,
          email: verifiedEmail,
          emailVerified: Boolean(verifiedEmail)
        });
        return;
      }
      if (provider === "microsoft") {
        const tokenResp = await fetch(
          `https://login.microsoftonline.com/${ENV.microsoftTenantId}/oauth2/v2.0/token`,
          {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: ENV.microsoftClientId,
              client_secret: ENV.microsoftClientSecret,
              code,
              redirect_uri: callbackUrl,
              grant_type: "authorization_code"
            })
          }
        );
        const tokenJson = await tokenResp.json();
        if (!tokenJson.access_token) throw new Error("Missing Microsoft token");
        const userResp = await fetch("https://graph.microsoft.com/v1.0/me", {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` }
        });
        const profile = await userResp.json();
        if (!profile.id) throw new Error("Missing Microsoft user ID");
        await completeSocialLogin(req, res, {
          provider: "microsoft",
          providerId: profile.id,
          name: profile.displayName ?? null,
          email: profile.mail ?? profile.userPrincipalName ?? null
        });
        return;
      }
      res.redirect(
        302,
        `/?auth_error=${encodeURIComponent("Unknown OAuth provider.")}`
      );
    } catch (error) {
      console.error(`[OAuth:${provider}] Callback failed`, error);
      const rawMsg = error instanceof Error ? error.message : "OAuth authentication failed";
      const friendly = rawMsg.toLowerCase().includes("mongodb") ? "MongoDB failed to connect while finishing OAuth sign-in. Update your Atlas Database User password in MONGODB_URI." : `OAuth sign-in failed: ${rawMsg}`;
      res.redirect(302, `/?auth_error=${encodeURIComponent(friendly)}`);
    }
  });
}

// server/_core/systemRouter.ts
import { z } from "zod";

// server/_core/notification.ts
import { TRPCError } from "@trpc/server";
var TITLE_MAX_LENGTH = 1200;
var CONTENT_MAX_LENGTH = 2e4;
var trimValue = (value) => value.trim();
var isNonEmptyString2 = (value) => typeof value === "string" && value.trim().length > 0;
var buildEndpointUrl = (baseUrl) => {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL(
    "webdevtoken.v1.WebDevService/SendNotification",
    normalizedBase
  ).toString();
};
var validatePayload = (input) => {
  if (!isNonEmptyString2(input.title)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification title is required."
    });
  }
  if (!isNonEmptyString2(input.content)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification content is required."
    });
  }
  const title = trimValue(input.title);
  const content = trimValue(input.content);
  if (title.length > TITLE_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification title must be at most ${TITLE_MAX_LENGTH} characters.`
    });
  }
  if (content.length > CONTENT_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification content must be at most ${CONTENT_MAX_LENGTH} characters.`
    });
  }
  return { title, content };
};
async function notifyOwner(payload) {
  const { title, content } = validatePayload(payload);
  if (!ENV.forgeApiUrl) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service URL is not configured."
    });
  }
  if (!ENV.forgeApiKey) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service API key is not configured."
    });
  }
  const endpoint = buildEndpointUrl(ENV.forgeApiUrl);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${ENV.forgeApiKey}`,
        "content-type": "application/json",
        "connect-protocol-version": "1"
      },
      body: JSON.stringify({ title, content })
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(
        `[Notification] Failed to notify owner (${response.status} ${response.statusText})${detail ? `: ${detail}` : ""}`
      );
      return false;
    }
    return true;
  } catch (error) {
    console.warn("[Notification] Error calling notification service:", error);
    return false;
  }
}

// server/_core/trpc.ts
import { initTRPC, TRPCError as TRPCError2 } from "@trpc/server";
import superjson from "superjson";
var t = initTRPC.context().create({
  transformer: superjson
});
var router = t.router;
var publicProcedure = t.procedure;
var requireUser = t.middleware(async (opts) => {
  const { ctx, next } = opts;
  if (!ctx.user) {
    throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  return next({
    ctx: {
      ...ctx,
      user: ctx.user
    }
  });
});
var protectedProcedure = t.procedure.use(requireUser);
var adminProcedure = t.procedure.use(
  t.middleware(async (opts) => {
    const { ctx, next } = opts;
    if (!ctx.user || ctx.user.role !== "admin") {
      throw new TRPCError2({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }
    return next({
      ctx: {
        ...ctx,
        user: ctx.user
      }
    });
  })
);

// server/_core/systemRouter.ts
var systemRouter = router({
  health: publicProcedure.input(
    z.object({
      timestamp: z.number().min(0, "timestamp cannot be negative")
    })
  ).query(() => ({
    ok: true
  })),
  notifyOwner: adminProcedure.input(
    z.object({
      title: z.string().min(1, "title is required"),
      content: z.string().min(1, "content is required")
    })
  ).mutation(async ({ input }) => {
    const delivered = await notifyOwner(input);
    return {
      success: delivered
    };
  })
});

// server/storage.ts
function getForgeConfig() {
  const forgeUrl = ENV.forgeApiUrl;
  const forgeKey = ENV.forgeApiKey;
  if (!forgeUrl || !forgeKey) {
    throw new Error(
      "Storage config missing: set BUILT_IN_FORGE_API_URL and BUILT_IN_FORGE_API_KEY"
    );
  }
  return { forgeUrl: forgeUrl.replace(/\/+$/, ""), forgeKey };
}
function normalizeKey(relKey) {
  return relKey.replace(/^\/+/, "");
}
function appendHashSuffix(relKey) {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}
async function storagePut(relKey, data, contentType = "application/octet-stream") {
  const { forgeUrl, forgeKey } = getForgeConfig();
  const key = appendHashSuffix(normalizeKey(relKey));
  const presignUrl = new URL("v1/storage/presign/put", forgeUrl + "/");
  presignUrl.searchParams.set("path", key);
  const presignResp = await fetch(presignUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` }
  });
  if (!presignResp.ok) {
    const msg = await presignResp.text().catch(() => presignResp.statusText);
    throw new Error(`Storage presign failed (${presignResp.status}): ${msg}`);
  }
  const { url: s3Url } = await presignResp.json();
  if (!s3Url) throw new Error("Forge returned empty presign URL");
  const blob = typeof data === "string" ? new Blob([data], { type: contentType }) : new Blob([data], { type: contentType });
  const uploadResp = await fetch(s3Url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob
  });
  if (!uploadResp.ok) {
    throw new Error(`Storage upload to S3 failed (${uploadResp.status})`);
  }
  return { key, url: `/storage/${key}` };
}

// server/routers.ts
var MAX_OTP_ATTEMPTS = 5;
var OTP_TTL_MS = 10 * 60 * 1e3;
function hashOtpCode(email, code) {
  const secret = ENV.cookieSecret || "apiforge-otp-secret";
  return crypto4.createHmac("sha256", secret).update(`${email.trim().toLowerCase()}:${code}`).digest("hex");
}
function verifyOtpHash(email, code, expectedHex) {
  const actual = Buffer.from(hashOtpCode(email, code), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto4.timingSafeEqual(actual, expected);
}
async function ensureDatabaseConnected() {
  const status = await getDbStatus();
  if (!status.connected) {
    throw new TRPCError3({
      code: "PRECONDITION_FAILED",
      message: status.configured ? "MongoDB failed to connect. Verify your Atlas Database User password in MONGODB_URI and Network Access." : "MongoDB is not configured. Set MONGODB_URI or open the demo workspace."
    });
  }
}
async function issueUserSession(ctx, user) {
  const sessionToken = await sdk.createSessionToken(user.openId, {
    name: user.name || user.email || "Developer",
    expiresInMs: ONE_YEAR_MS
  });
  const cookieOptions = getSessionCookieOptions(ctx.req);
  ctx.res.cookie(COOKIE_NAME, sessionToken, {
    ...cookieOptions,
    maxAge: ONE_YEAR_MS
  });
  return {
    user: toPublicUser(user),
    sessionToken
  };
}
async function requireOwnedProject(projectId, userId) {
  const project = await getProjectById(projectId, userId);
  if (!project) {
    throw new TRPCError3({ code: "NOT_FOUND", message: "Project not found" });
  }
  return project;
}
var appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    status: publicProcedure.query(async () => {
      return await getDbStatus();
    }),
    providers: publicProcedure.query(() => {
      return getConfiguredOAuthProviders();
    }),
    requestSignupOtp: publicProcedure.input(
      z2.object({
        name: z2.string().trim().min(1, "Name is required").max(80),
        email: z2.string().trim().email("Valid email is required"),
        password: z2.string().min(8, "Password must be at least 8 characters").max(128)
      })
    ).mutation(async ({ input }) => {
      await ensureDatabaseConnected();
      const email = input.email.trim().toLowerCase();
      const existing = await getUserByEmail(email);
      if (existing) {
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: "An account with this email already exists"
        });
      }
      const code = String(crypto4.randomInt(0, 1e4)).padStart(4, "0");
      await saveSignupOtp({
        email,
        name: input.name.trim(),
        passwordHash: hashPassword(input.password),
        otpHash: hashOtpCode(email, code),
        expiresAt: new Date(Date.now() + OTP_TTL_MS)
      });
      try {
        await sendSignupOtpEmail({
          to: email,
          name: input.name.trim(),
          code
        });
      } catch (err) {
        await deleteSignupOtp(email);
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: err instanceof Error ? err.message : "Failed to deliver verification code"
        });
      }
      return {
        sent: true,
        email,
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1e3),
        resendAfterSeconds: 60
      };
    }),
    verifySignupOtp: publicProcedure.input(
      z2.object({
        email: z2.string().trim().email("Valid email is required"),
        code: z2.string().trim().regex(/^\d{4}$/, "Enter the 4-digit verification code")
      })
    ).mutation(async ({ ctx, input }) => {
      await ensureDatabaseConnected();
      const email = input.email.trim().toLowerCase();
      const record = await getSignupOtp(email);
      if (!record) {
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: "Verification session expired or not found. Request a new code."
        });
      }
      if (record.expiresAt.getTime() < Date.now()) {
        await deleteSignupOtp(email);
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: "Verification code expired. Click Resend for a new code."
        });
      }
      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        await deleteSignupOtp(email);
        throw new TRPCError3({
          code: "TOO_MANY_REQUESTS",
          message: "Too many incorrect attempts. Request a new code."
        });
      }
      if (!verifyOtpHash(email, input.code, record.otpHash)) {
        const attempts = await incrementSignupOtpAttempts(email);
        const remaining = Math.max(0, MAX_OTP_ATTEMPTS - attempts);
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: remaining > 0 ? `Invalid verification code (${remaining} attempts remaining)` : "Too many incorrect attempts. Request a new code."
        });
      }
      try {
        const user = await createUserWithPasswordHash({
          name: record.name,
          email: record.email,
          passwordHash: record.passwordHash
        });
        await deleteSignupOtp(email);
        try {
          await sendAccountCreatedEmail({
            to: user.email || email,
            name: user.name || record.name
          });
        } catch (mailErr) {
          console.warn("[Email] Account creation confirmation failed:", mailErr);
        }
        return await issueUserSession(ctx, user);
      } catch (err) {
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: err instanceof Error ? err.message : "Account creation failed"
        });
      }
    }),
    register: publicProcedure.input(
      z2.object({
        name: z2.string().trim().min(1, "Name is required").max(80),
        email: z2.string().trim().email("Valid email is required"),
        password: z2.string().min(8, "Password must be at least 8 characters").max(128)
      })
    ).mutation(async ({ ctx, input }) => {
      try {
        const user = await registerLocalUser(input);
        return await issueUserSession(ctx, user);
      } catch (err) {
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: err instanceof Error ? err.message : "Registration failed"
        });
      }
    }),
    login: publicProcedure.input(
      z2.object({
        email: z2.string().trim().email("Valid email is required"),
        password: z2.string().min(1, "Password is required")
      })
    ).mutation(async ({ ctx, input }) => {
      await ensureDatabaseConnected();
      const user = await getUserByEmail(input.email);
      if (!user || !user.passwordHash || !verifyPassword(input.password, user.passwordHash)) {
        throw new TRPCError3({
          code: "UNAUTHORIZED",
          message: "Invalid email or password"
        });
      }
      await touchUserSignIn(user.openId, /* @__PURE__ */ new Date());
      return await issueUserSession(ctx, user);
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true };
    }),
    requestDeleteOtp: protectedProcedure.mutation(async ({ ctx }) => {
      await ensureDatabaseConnected();
      const targetEmail = ctx.user.email?.trim().toLowerCase();
      if (!targetEmail) {
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: "No verified email address is linked to this account."
        });
      }
      const code = String(crypto4.randomInt(0, 1e4)).padStart(4, "0");
      const displayName = ctx.user.name || targetEmail;
      await saveDeleteOtp({
        userId: ctx.user.id,
        email: targetEmail,
        name: displayName,
        otpHash: hashOtpCode(`delete:${ctx.user.id}`, code),
        expiresAt: new Date(Date.now() + OTP_TTL_MS)
      });
      try {
        await sendDeleteAccountOtpEmail({
          to: targetEmail,
          name: displayName,
          code
        });
      } catch (err) {
        await deleteDeleteOtp(ctx.user.id);
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: err instanceof Error ? err.message : "Failed to deliver deletion verification code"
        });
      }
      return {
        sent: true,
        email: targetEmail,
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1e3),
        resendAfterSeconds: 60
      };
    }),
    confirmDeleteAccount: protectedProcedure.input(
      z2.object({
        code: z2.string().trim().regex(/^\d{4}$/, "Enter the 4-digit verification code")
      })
    ).mutation(async ({ ctx, input }) => {
      await ensureDatabaseConnected();
      const record = await getDeleteOtp(ctx.user.id);
      if (!record) {
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: "Verification session expired or not found. Request a new code."
        });
      }
      if (record.expiresAt.getTime() < Date.now()) {
        await deleteDeleteOtp(ctx.user.id);
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: "Verification code expired. Click Resend for a new code."
        });
      }
      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        await deleteDeleteOtp(ctx.user.id);
        throw new TRPCError3({
          code: "TOO_MANY_REQUESTS",
          message: "Too many incorrect attempts. Request a new code."
        });
      }
      if (!verifyOtpHash(
        `delete:${ctx.user.id}`,
        input.code,
        record.otpHash
      )) {
        const attempts = await incrementDeleteOtpAttempts(ctx.user.id);
        const remaining = Math.max(0, MAX_OTP_ATTEMPTS - attempts);
        throw new TRPCError3({
          code: "BAD_REQUEST",
          message: remaining > 0 ? `Invalid verification code (${remaining} attempts remaining)` : "Too many incorrect attempts. Request a new code."
        });
      }
      const deleted = await deleteUserAccount(ctx.user.id);
      await deleteDeleteOtp(ctx.user.id);
      if (!deleted) {
        throw new TRPCError3({
          code: "NOT_FOUND",
          message: "Account not found"
        });
      }
      try {
        await sendAccountDeletedEmail({
          to: record.email,
          name: record.name
        });
      } catch (mailErr) {
        console.warn(
          "[Email] Account deletion confirmation failed:",
          mailErr
        );
      }
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true };
    }),
    deleteAccount: protectedProcedure.input(
      z2.object({
        confirmation: z2.string().trim().refine(
          (val) => val.toUpperCase() === "DELETE",
          'Type "DELETE" to permanently delete your account'
        )
      })
    ).mutation(async ({ ctx }) => {
      await ensureDatabaseConnected();
      const deleted = await deleteUserAccount(ctx.user.id);
      if (!deleted) {
        throw new TRPCError3({
          code: "NOT_FOUND",
          message: "Account not found"
        });
      }
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true };
    })
  }),
  projects: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      return await listProjectsByUser(ctx.user.id);
    }),
    get: protectedProcedure.input(z2.object({ id: z2.string().min(1) })).query(async ({ ctx, input }) => {
      return await requireOwnedProject(input.id, ctx.user.id);
    }),
    create: protectedProcedure.input(
      z2.object({
        name: z2.string().trim().min(1, "Project name is required"),
        description: z2.string().optional(),
        version: z2.string().default("1.0.0"),
        baseUrl: z2.string().default("https://api.example.com"),
        tags: z2.array(z2.string()).optional()
      })
    ).mutation(async ({ ctx, input }) => {
      const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "api-project";
      const created = await createProject({
        userId: ctx.user.id,
        name: input.name,
        slug,
        description: input.description || "",
        version: input.version,
        baseUrl: input.baseUrl,
        tags: input.tags || ["Core", "REST"]
      });
      await recordAuditLog({
        projectId: created.id,
        userId: ctx.user.id,
        action: "project.created",
        details: `Created project ${created.name} (v${created.version})`
      });
      return { id: created.id, success: true };
    }),
    update: protectedProcedure.input(
      z2.object({
        id: z2.string().min(1),
        name: z2.string().trim().min(1),
        description: z2.string().optional(),
        version: z2.string(),
        baseUrl: z2.string(),
        tags: z2.array(z2.string()).optional()
      })
    ).mutation(async ({ ctx, input }) => {
      const updated = await updateProject(input.id, ctx.user.id, {
        name: input.name,
        description: input.description ?? "",
        version: input.version,
        baseUrl: input.baseUrl,
        tags: input.tags
      });
      if (!updated) {
        throw new TRPCError3({ code: "NOT_FOUND", message: "Project not found" });
      }
      return { success: true };
    }),
    delete: protectedProcedure.input(z2.object({ id: z2.string().min(1) })).mutation(async ({ ctx, input }) => {
      const deleted = await deleteProject(input.id, ctx.user.id);
      if (!deleted) {
        throw new TRPCError3({ code: "NOT_FOUND", message: "Project not found" });
      }
      return { success: true };
    })
  }),
  team: router({
    list: protectedProcedure.input(z2.object({ projectId: z2.string().min(1) })).query(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      return await listProjectMembers(input.projectId);
    }),
    invite: protectedProcedure.input(
      z2.object({
        projectId: z2.string().min(1),
        email: z2.string().email(),
        role: z2.enum(["OWNER", "ADMIN", "DEVELOPER", "VIEWER"])
      })
    ).mutation(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      await addProjectMember({
        projectId: input.projectId,
        email: input.email.toLowerCase(),
        role: input.role
      });
      await recordAuditLog({
        projectId: input.projectId,
        userId: ctx.user.id,
        action: "team.invited",
        details: `Invited ${input.email} as ${input.role}`
      });
      return { success: true };
    }),
    remove: protectedProcedure.input(
      z2.object({
        id: z2.string().min(1),
        projectId: z2.string().min(1).optional()
      })
    ).mutation(async ({ ctx, input }) => {
      if (input.projectId) {
        await requireOwnedProject(input.projectId, ctx.user.id);
      }
      await removeProjectMember(input.id, input.projectId);
      return { success: true };
    })
  }),
  mock: router({
    test: protectedProcedure.input(
      z2.object({
        projectId: z2.string().min(1).optional(),
        method: z2.string(),
        path: z2.string(),
        headers: z2.record(z2.string(), z2.string()).optional(),
        body: z2.unknown().optional()
      })
    ).mutation(async ({ ctx, input }) => {
      const started = Date.now();
      let matchedEndpoint;
      let samplePayload = null;
      if (input.projectId) {
        await requireOwnedProject(input.projectId, ctx.user.id);
        const [projEndpoints, projSchemas] = await Promise.all([
          listEndpoints(input.projectId),
          listSchemas(input.projectId)
        ]);
        matchedEndpoint = projEndpoints.find(
          (ep) => ep.method === input.method.toUpperCase() && ep.path === input.path
        );
        if (matchedEndpoint?.responseSchemaId) {
          const schema = projSchemas.find(
            (s) => s.id === matchedEndpoint?.responseSchemaId
          );
          samplePayload = synthesizeSampleFromSchema(schema);
        }
      }
      const latency = Math.max(12, Date.now() - started + 18);
      const status = matchedEndpoint?.responseStatusCode ?? (input.method.toUpperCase() === "POST" ? 201 : 200);
      return {
        status,
        latencyMs: latency,
        headers: {
          "content-type": "application/json",
          "x-apiforge-mock": "true",
          "x-request-id": `req_${Math.random().toString(36).slice(2, 10)}`
        },
        data: samplePayload ?? {
          success: true,
          method: input.method.toUpperCase(),
          path: input.path,
          receivedBody: input.body ?? null,
          matchedRoute: Boolean(matchedEndpoint)
        }
      };
    })
  }),
  endpoints: router({
    list: protectedProcedure.input(z2.object({ projectId: z2.string().min(1) })).query(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      return await listEndpoints(input.projectId);
    }),
    save: protectedProcedure.input(
      z2.object({
        id: z2.string().min(1).optional(),
        projectId: z2.string().min(1),
        method: z2.enum(["GET", "POST", "PUT", "DELETE", "PATCH"]),
        path: z2.string().min(1),
        summary: z2.string().optional(),
        description: z2.string().optional(),
        parameters: z2.array(
          z2.object({
            name: z2.string(),
            in: z2.enum(["query", "path", "header", "cookie"]),
            required: z2.boolean().optional(),
            type: z2.string().optional(),
            description: z2.string().optional()
          })
        ).optional(),
        requestBodySchemaId: z2.string().nullable().optional(),
        responseSchemaId: z2.string().nullable().optional(),
        responseStatusCode: z2.number().default(200),
        authentication: z2.string().default("jwt"),
        middleware: z2.array(z2.string()).optional(),
        rateLimit: z2.string().default("100/min")
      })
    ).mutation(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      const saved = await saveEndpoint(input);
      await recordAuditLog({
        projectId: input.projectId,
        userId: ctx.user.id,
        action: input.id ? "endpoint.updated" : "endpoint.created",
        details: `${saved.method} ${saved.path}`
      });
      return { id: saved.id, success: true };
    }),
    delete: protectedProcedure.input(
      z2.object({
        id: z2.string().min(1),
        projectId: z2.string().min(1).optional()
      })
    ).mutation(async ({ ctx, input }) => {
      if (input.projectId) {
        await requireOwnedProject(input.projectId, ctx.user.id);
      }
      await deleteEndpoint(input.id);
      return { success: true };
    })
  }),
  schemas: router({
    list: protectedProcedure.input(z2.object({ projectId: z2.string().min(1) })).query(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      return await listSchemas(input.projectId);
    }),
    save: protectedProcedure.input(
      z2.object({
        id: z2.string().min(1).optional(),
        projectId: z2.string().min(1),
        name: z2.string().trim().min(1).default("NewSchema"),
        description: z2.string().optional(),
        definition: z2.record(z2.string(), z2.unknown())
      })
    ).mutation(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      const saved = await saveSchema(input);
      await recordAuditLog({
        projectId: input.projectId,
        userId: ctx.user.id,
        action: input.id ? "schema.updated" : "schema.created",
        details: saved.name
      });
      return { id: saved.id, success: true };
    }),
    delete: protectedProcedure.input(
      z2.object({
        id: z2.string().min(1),
        projectId: z2.string().min(1).optional()
      })
    ).mutation(async ({ ctx, input }) => {
      if (input.projectId) {
        await requireOwnedProject(input.projectId, ctx.user.id);
      }
      await deleteSchema(input.id);
      return { success: true };
    })
  }),
  middleware: router({
    list: protectedProcedure.input(z2.object({ projectId: z2.string().min(1) })).query(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      return await listMiddleware(input.projectId);
    }),
    save: protectedProcedure.input(
      z2.object({
        id: z2.string().min(1).optional(),
        projectId: z2.string().min(1),
        name: z2.string().min(1),
        type: z2.string().min(1),
        enabled: z2.number(),
        config: z2.record(z2.string(), z2.unknown())
      })
    ).mutation(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      const saved = await saveMiddleware(input);
      return { id: saved.id, success: true };
    }),
    delete: protectedProcedure.input(
      z2.object({
        id: z2.string().min(1),
        projectId: z2.string().min(1).optional()
      })
    ).mutation(async ({ ctx, input }) => {
      if (input.projectId) {
        await requireOwnedProject(input.projectId, ctx.user.id);
      }
      await deleteMiddleware(input.id);
      return { success: true };
    })
  }),
  security: router({
    scan: protectedProcedure.input(z2.object({ projectId: z2.string().min(1) })).mutation(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      const [projEndpoints, projMiddleware] = await Promise.all([
        listEndpoints(input.projectId),
        listMiddleware(input.projectId)
      ]);
      const { score, findings } = analyzeSecurityPosture(
        projEndpoints,
        projMiddleware
      );
      await createSecurityScan({
        projectId: input.projectId,
        score,
        findings
      });
      await recordAuditLog({
        projectId: input.projectId,
        userId: ctx.user.id,
        action: "security.scanned",
        details: `Security score ${score}/100 (${findings.length} items)`
      });
      return { score, findings };
    }),
    latest: protectedProcedure.input(z2.object({ projectId: z2.string().min(1) })).query(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      return await getLatestSecurityScan(input.projectId);
    })
  }),
  generator: router({
    exportOpenAPI: protectedProcedure.input(
      z2.object({
        projectId: z2.string().min(1),
        format: z2.enum(["json", "yaml"])
      })
    ).mutation(async ({ ctx, input }) => {
      const proj = await requireOwnedProject(input.projectId, ctx.user.id);
      const [projEndpoints, projSchemas] = await Promise.all([
        listEndpoints(input.projectId),
        listSchemas(input.projectId)
      ]);
      const openApiSpec = buildOpenApiSpec(proj, projEndpoints, projSchemas);
      const content = input.format === "yaml" ? toYaml(openApiSpec) : JSON.stringify(openApiSpec, null, 2);
      const ext = input.format === "yaml" ? "yaml" : "json";
      const contentType = input.format === "yaml" ? "application/yaml" : "application/json";
      const filename = `${proj.slug || "api"}-openapi.${ext}`;
      let fileUrl = "";
      if (ENV.forgeApiUrl && ENV.forgeApiKey) {
        const uploaded = await storagePut(
          `exports/${filename}`,
          Buffer.from(content),
          contentType
        );
        fileUrl = uploaded.url;
      }
      const artifact = await createGeneratedArtifact({
        projectId: input.projectId,
        runtime: "openapi",
        fileKey: `exports/${filename}`,
        fileUrl,
        format: ext,
        content
      });
      await recordAuditLog({
        projectId: input.projectId,
        userId: ctx.user.id,
        action: "generator.openapi",
        details: `Exported ${filename}`
      });
      return {
        url: artifact.fileUrl,
        filename,
        content,
        spec: openApiSpec
      };
    }),
    generateCode: protectedProcedure.input(
      z2.object({
        projectId: z2.string().min(1),
        runtime: z2.enum(["fastapi", "express"])
      })
    ).mutation(async ({ ctx, input }) => {
      const proj = await requireOwnedProject(input.projectId, ctx.user.id);
      const [projEndpoints, projSchemas, projMiddleware] = await Promise.all([
        listEndpoints(input.projectId),
        listSchemas(input.projectId),
        listMiddleware(input.projectId)
      ]);
      const codeContent = generateBackendCode(
        input.runtime,
        proj,
        projEndpoints,
        projSchemas,
        projMiddleware
      );
      const ext = input.runtime === "fastapi" ? "py" : "mjs";
      const filename = `${proj.slug || "api"}-${input.runtime}.${ext}`;
      let fileUrl = "";
      if (ENV.forgeApiUrl && ENV.forgeApiKey) {
        const uploaded = await storagePut(
          `code/${filename}`,
          Buffer.from(codeContent),
          "text/plain"
        );
        fileUrl = uploaded.url;
      }
      const artifact = await createGeneratedArtifact({
        projectId: input.projectId,
        runtime: input.runtime,
        fileKey: `code/${filename}`,
        fileUrl,
        format: ext,
        content: codeContent
      });
      await recordAuditLog({
        projectId: input.projectId,
        userId: ctx.user.id,
        action: "generator.scaffold",
        details: `Generated ${filename}`
      });
      return { url: artifact.fileUrl, filename, code: codeContent };
    }),
    listArtifacts: protectedProcedure.input(z2.object({ projectId: z2.string().min(1) })).query(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      return await listGeneratedArtifacts(input.projectId);
    })
  }),
  audit: router({
    list: protectedProcedure.input(z2.object({ projectId: z2.string().min(1) })).query(async ({ ctx, input }) => {
      await requireOwnedProject(input.projectId, ctx.user.id);
      return await listAuditLogs(input.projectId, 20);
    })
  }),
  ai: router({
    copilot: protectedProcedure.input(
      z2.object({
        prompt: z2.string().min(1),
        projectId: z2.string().min(1).optional()
      })
    ).mutation(async ({ ctx, input }) => {
      let projectContext = "";
      let endpoints = [];
      let schemas = [];
      if (input.projectId) {
        const proj = await requireOwnedProject(input.projectId, ctx.user.id);
        [endpoints, schemas] = await Promise.all([
          listEndpoints(input.projectId),
          listSchemas(input.projectId)
        ]);
        projectContext = `
Project: ${proj.name} (v${proj.version}), ${endpoints.length} endpoints, ${schemas.length} schemas.`;
      }
      if (!ENV.forgeApiKey) {
        const routeSummary = endpoints.length > 0 ? endpoints.slice(0, 6).map((e) => `- \`${e.method} ${e.path}\` (${e.authentication})`).join("\n") : "- No endpoints defined yet";
        return {
          response: [
            `### Architecture guidance${projectContext ? ` \u2014 ${projectContext.trim()}` : ""}`,
            "",
            `Prompt reviewed: **${input.prompt}**`,
            "",
            "Recommended contract structure:",
            "- Authenticate write routes (`POST`, `PUT`, `PATCH`, `DELETE`) with bearer JWT or scoped API keys.",
            "- Attach a dedicated request JSON schema with `required` fields and strict `additionalProperties: false`.",
            "- Apply idempotency keys on payment/mutation routes and return explicit `201` / `400` / `409` status codes.",
            "",
            "Current routes in workspace:",
            routeSummary,
            "",
            "_Configure `OPENAI_API_KEY` or `BUILT_IN_FORGE_API_KEY` on the server to enable live LLM generation._"
          ].join("\n")
        };
      }
      const response = await invokeLLM({
        messages: [
          {
            role: "system",
            content: `You are the APIForge architecture assistant. Give concise, actionable API design, JSON schema, middleware, and security recommendations in Markdown.${projectContext}`
          },
          { role: "user", content: input.prompt }
        ]
      });
      return {
        response: response.choices[0]?.message.content || "No suggestion returned by the model."
      };
    })
  })
});

// server/_core/context.ts
async function createContext(opts) {
  let user = null;
  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch {
    user = null;
  }
  return {
    req: opts.req,
    res: opts.res,
    user
  };
}

// server/_core/storageProxy.ts
function registerStorageProxy(app2) {
  app2.get("/storage/*", async (req, res) => {
    const key = req.params[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }
    if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
      res.status(500).send("Storage proxy not configured");
      return;
    }
    try {
      const forgeUrl = new URL(
        "v1/storage/presign/get",
        ENV.forgeApiUrl.replace(/\/+$/, "") + "/"
      );
      forgeUrl.searchParams.set("path", key);
      const forgeResp = await fetch(forgeUrl, {
        headers: { Authorization: `Bearer ${ENV.forgeApiKey}` }
      });
      if (!forgeResp.ok) {
        const body = await forgeResp.text().catch(() => "");
        console.error(`[StorageProxy] forge error: ${forgeResp.status} ${body}`);
        res.status(502).send("Storage backend error");
        return;
      }
      const { url } = await forgeResp.json();
      if (!url) {
        res.status(502).send("Empty signed URL from backend");
        return;
      }
      res.set("Cache-Control", "no-store");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}

// server/_core/app.ts
function createApp() {
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use(express.json({ limit: "50mb" }));
  app2.use(express.urlencoded({ limit: "50mb", extended: true }));
  app2.get("/api/artifacts/:id", async (req, res) => {
    const artifact = await getGeneratedArtifactById(req.params.id);
    if (!artifact || !artifact.content) {
      res.status(404).send("Artifact not found");
      return;
    }
    const filename = artifact.fileKey.split("/").pop() || `artifact.${artifact.format}`;
    const contentType = artifact.format === "json" ? "application/json; charset=utf-8" : artifact.format === "yaml" ? "application/yaml; charset=utf-8" : "text/plain; charset=utf-8";
    res.setHeader("Content-Type", contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename.replace(/"/g, "")}"`
    );
    res.send(artifact.content);
  });
  registerStorageProxy(app2);
  registerOAuthRoutes(app2);
  app2.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext
    })
  );
  return app2;
}

// server/vercel.ts
var app = createApp();
function handler(req, res) {
  return app(
    req,
    res
  );
}
export {
  handler as default
};
