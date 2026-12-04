import crypto from "node:crypto";
import { Collection, Db, MongoClient, ObjectId } from "mongodb";
import type {
  AuditLog,
  Endpoint,
  GeneratedArtifact,
  InsertAuditLog,
  InsertEndpoint,
  InsertGeneratedArtifact,
  InsertMiddlewareConfig,
  InsertProject,
  InsertProjectMember,
  InsertSchemaEntity,
  InsertSecurityScan,
  InsertUser,
  MiddlewareConfig,
  Project,
  ProjectMember,
  PublicUser,
  SchemaEntity,
  SecurityScan,
  User,
} from "../shared/schema";
import { ENV } from "./_core/env";

type MongoDoc<T extends { id: string }> = Omit<T, "id"> & { _id: ObjectId };

const globalMongo = globalThis as typeof globalThis & {
  __apiforgeMongoClientPromise?: Promise<MongoClient>;
  __apiforgeMongoIndexed?: boolean;
};

const isTestEnv =
  process.env.VITEST === "true" || process.env.NODE_ENV === "test";

export interface SignupOtpRecord {
  email: string;
  name: string;
  passwordHash: string;
  otpHash: string;
  attempts: number;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface DeleteOtpRecord {
  userId: string;
  email: string;
  name: string;
  otpHash: string;
  attempts: number;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

interface MemoryStore {
  users: User[];
  signupOtps: SignupOtpRecord[];
  deleteOtps: DeleteOtpRecord[];
  projects: Project[];
  projectMembers: ProjectMember[];
  endpoints: Endpoint[];
  schemas: SchemaEntity[];
  middlewareConfigs: MiddlewareConfig[];
  securityScans: SecurityScan[];
  generatedArtifacts: GeneratedArtifact[];
  auditLogs: AuditLog[];
}

const memoryStore: MemoryStore = {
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
  auditLogs: [],
};

function newId(): string {
  return new ObjectId().toHexString();
}

function toObjectId(id: string): ObjectId | null {
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}

function mapMongoDoc<D extends { _id: ObjectId }>(
  doc: D
): Omit<D, "_id"> & { id: string } {
  const { _id, ...rest } = doc;
  return { ...rest, id: _id.toHexString() };
}

export function toPublicUser(user: User): PublicUser {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function isMongoConfigured(): boolean {
  return Boolean(ENV.mongoUri);
}

function useMemoryStore(): boolean {
  return isTestEnv && process.env.USE_LIVE_MONGODB_IN_TESTS !== "true";
}

export function resetMemoryStoreForTests(): void {
  memoryStore.users = [];
  memoryStore.signupOtps = [];
  memoryStore.deleteOtps = [];
  memoryStore.projects = [];
  memoryStore.projectMembers = [];
  memoryStore.endpoints = [];
  memoryStore.schemas = [];
  memoryStore.middlewareConfigs = [];
  memoryStore.securityScans = [];
  memoryStore.generatedArtifacts = [];
  memoryStore.auditLogs = [];
}

async function ensureIndexes(db: Db): Promise<void> {
  if (globalMongo.__apiforgeMongoIndexed) return;
  await Promise.all([
    db.collection("users").createIndex({ openId: 1 }, { unique: true }),
    db
      .collection("users")
      .createIndex({ email: 1 }, { unique: true, sparse: true }),
    db.collection("signup_otps").createIndex({ email: 1 }, { unique: true }),
    db
      .collection("signup_otps")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("delete_otps").createIndex({ userId: 1 }, { unique: true }),
    db
      .collection("delete_otps")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection("projects")
      .createIndex({ userId: 1, updatedAt: -1 }),
    db.collection("project_members").createIndex({ projectId: 1 }),
    db.collection("endpoints").createIndex({ projectId: 1, path: 1 }),
    db.collection("schemas").createIndex({ projectId: 1 }),
    db.collection("middleware_configs").createIndex({ projectId: 1 }),
    db
      .collection("security_scans")
      .createIndex({ projectId: 1, createdAt: -1 }),
    db
      .collection("generated_artifacts")
      .createIndex({ projectId: 1, createdAt: -1 }),
    db.collection("audit_logs").createIndex({ projectId: 1, createdAt: -1 }),
  ]);
  globalMongo.__apiforgeMongoIndexed = true;
}

export async function getMongoDb(): Promise<Db | null> {
  if (!ENV.mongoUri) return null;

  try {
    if (!globalMongo.__apiforgeMongoClientPromise) {
      const client = new MongoClient(ENV.mongoUri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
      });
      globalMongo.__apiforgeMongoClientPromise = client.connect();
    }
    const client = await globalMongo.__apiforgeMongoClientPromise;
    const db = client.db(ENV.mongoDbName);
    await ensureIndexes(db);
    return db;
  } catch (error) {
    console.warn("[MongoDB] Connection failed:", error);
    globalMongo.__apiforgeMongoClientPromise = undefined;
    return null;
  }
}

async function requireMongoDb(): Promise<Db> {
  const db = await getMongoDb();
  if (!db) {
    throw new Error(
      "MongoDB is not connected. Set MONGODB_URI in your environment."
    );
  }
  return db;
}

function col<T extends { id: string }>(
  db: Db,
  name: string
): Collection<MongoDoc<T>> {
  return db.collection<MongoDoc<T>>(name);
}

export async function getDbStatus(): Promise<{
  provider: "mongodb";
  configured: boolean;
  connected: boolean;
}> {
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

/* -------------------------------------------------------------------------- */
/* Users                                                                      */
/* -------------------------------------------------------------------------- */

export async function upsertUser(user: InsertUser): Promise<User | null> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const now = new Date();
  const normalizedEmail =
    typeof user.email === "string" && user.email.trim()
      ? user.email.trim().toLowerCase()
      : user.email === null
        ? null
        : undefined;
  const role =
    user.role ?? (user.openId === ENV.ownerOpenId ? "admin" : "user");

  if (useMemoryStore()) {
    let idx = memoryStore.users.findIndex(u => u.openId === user.openId);
    if (idx < 0 && normalizedEmail) {
      idx = memoryStore.users.findIndex(
        u => u.email?.toLowerCase() === normalizedEmail
      );
    }
    if (idx >= 0) {
      const current = memoryStore.users[idx];
      const updated: User = {
        ...current,
        ...(user.name !== undefined ? { name: user.name } : {}),
        ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
        ...(user.passwordHash !== undefined
          ? { passwordHash: user.passwordHash }
          : {}),
        ...(user.loginMethod !== undefined && !current.passwordHash
          ? { loginMethod: user.loginMethod }
          : {}),
        ...(user.role !== undefined ? { role: user.role } : {}),
        lastSignedIn: user.lastSignedIn ?? now,
        updatedAt: now,
      };
      memoryStore.users[idx] = updated;
      return updated;
    }
    const created: User = {
      id: newId(),
      openId: user.openId,
      name: user.name ?? null,
      email: normalizedEmail ?? null,
      passwordHash: user.passwordHash ?? null,
      loginMethod: user.loginMethod ?? null,
      role,
      createdAt: now,
      updatedAt: now,
      lastSignedIn: user.lastSignedIn ?? now,
    };
    memoryStore.users.push(created);
    return created;
  }

  const db = await getMongoDb();
  if (!db) {
    console.warn("[MongoDB] Cannot upsert user: database not available");
    return null;
  }

  const usersCol = col<User>(db, "users");
  const existingByOpenId = await usersCol.findOne({ openId: user.openId });
  const existingByEmail =
    !existingByOpenId && normalizedEmail
      ? await usersCol.findOne({ email: normalizedEmail })
      : null;
  const targetUser = existingByOpenId ?? existingByEmail;

  const setFields: Partial<MongoDoc<User>> = {
    updatedAt: now,
    lastSignedIn: user.lastSignedIn ?? now,
  };
  if (user.name !== undefined) setFields.name = user.name;
  if (normalizedEmail !== undefined) setFields.email = normalizedEmail;
  if (user.passwordHash !== undefined) {
    setFields.passwordHash = user.passwordHash;
  }
  if (user.loginMethod !== undefined && !targetUser?.passwordHash) {
    setFields.loginMethod = user.loginMethod;
  }
  if (user.role !== undefined) setFields.role = user.role;

  if (targetUser) {
    const doc = await usersCol.findOneAndUpdate(
      { _id: targetUser._id },
      { $set: setFields },
      { returnDocument: "after" }
    );
    return doc ? mapMongoDoc(doc) : mapMongoDoc(targetUser);
  }

  const doc = await usersCol.findOneAndUpdate(
    { openId: user.openId },
    {
      $set: setFields,
      $setOnInsert: {
        _id: new ObjectId(),
        openId: user.openId,
        role,
        createdAt: now,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  return doc ? mapMongoDoc(doc) : null;
}

export async function touchUserSignIn(
  openId: string,
  signedInAt: Date
): Promise<void> {
  if (useMemoryStore()) {
    const user = memoryStore.users.find(u => u.openId === openId);
    if (user) {
      user.lastSignedIn = signedInAt;
      user.updatedAt = signedInAt;
    }
    return;
  }

  const db = await getMongoDb();
  if (!db) return;
  await col<User>(db, "users").updateOne(
    { openId },
    { $set: { lastSignedIn: signedInAt, updatedAt: signedInAt } }
  );
}

export async function getUserByOpenId(
  openId: string
): Promise<User | undefined> {
  if (useMemoryStore()) {
    return memoryStore.users.find(u => u.openId === openId);
  }
  const db = await getMongoDb();
  if (!db) return undefined;
  const doc = await col<User>(db, "users").findOne({ openId });
  return doc ? mapMongoDoc(doc) : undefined;
}

export async function getUserByEmail(email: string): Promise<User | undefined> {
  const normalized = email.trim().toLowerCase();
  if (useMemoryStore()) {
    return memoryStore.users.find(
      u => u.email?.toLowerCase() === normalized
    );
  }
  const db = await getMongoDb();
  if (!db) return undefined;
  const doc = await col<User>(db, "users").findOne({ email: normalized });
  return doc ? mapMongoDoc(doc) : undefined;
}

export async function createUserWithPasswordHash(input: {
  name: string;
  email: string;
  passwordHash: string;
}): Promise<User> {
  const email = input.email.trim().toLowerCase();
  const existing = await getUserByEmail(email);
  if (existing) {
    throw new Error("An account with this email already exists");
  }

  const now = new Date();
  const openId = `local_${crypto.randomUUID()}`;

  if (useMemoryStore()) {
    const created: User = {
      id: newId(),
      openId,
      name: input.name.trim(),
      email,
      passwordHash: input.passwordHash,
      loginMethod: "password",
      role: "user",
      createdAt: now,
      updatedAt: now,
      lastSignedIn: now,
    };
    memoryStore.users.push(created);
    return created;
  }

  const db = await requireMongoDb();
  const _id = new ObjectId();
  const doc: MongoDoc<User> = {
    _id,
    openId,
    name: input.name.trim(),
    email,
    passwordHash: input.passwordHash,
    loginMethod: "password",
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  };
  await col<User>(db, "users").insertOne(doc);
  return mapMongoDoc(doc);
}

export async function registerLocalUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<User> {
  return await createUserWithPasswordHash({
    name: input.name,
    email: input.email,
    passwordHash: hashPassword(input.password),
  });
}

export async function saveSignupOtp(input: {
  email: string;
  name: string;
  passwordHash: string;
  otpHash: string;
  expiresAt: Date;
}): Promise<void> {
  const email = input.email.trim().toLowerCase();
  const now = new Date();
  if (useMemoryStore()) {
    const idx = memoryStore.signupOtps.findIndex(item => item.email === email);
    const next: SignupOtpRecord = {
      email,
      name: input.name.trim(),
      passwordHash: input.passwordHash,
      otpHash: input.otpHash,
      attempts: 0,
      expiresAt: input.expiresAt,
      createdAt: idx >= 0 ? memoryStore.signupOtps[idx].createdAt : now,
      updatedAt: now,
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
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true }
  );
}

export async function getSignupOtp(
  email: string
): Promise<SignupOtpRecord | null> {
  const normalized = email.trim().toLowerCase();
  if (useMemoryStore()) {
    return memoryStore.signupOtps.find(item => item.email === normalized) ?? null;
  }
  const db = await requireMongoDb();
  const doc = await db
    .collection<SignupOtpRecord & { _id: ObjectId }>("signup_otps")
    .findOne({ email: normalized });
  if (!doc) return null;
  return {
    email: doc.email,
    name: doc.name,
    passwordHash: doc.passwordHash,
    otpHash: doc.otpHash,
    attempts: doc.attempts ?? 0,
    expiresAt: new Date(doc.expiresAt),
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
  };
}

export async function incrementSignupOtpAttempts(
  email: string
): Promise<number> {
  const normalized = email.trim().toLowerCase();
  if (useMemoryStore()) {
    const item = memoryStore.signupOtps.find(r => r.email === normalized);
    if (!item) return 0;
    item.attempts += 1;
    item.updatedAt = new Date();
    return item.attempts;
  }
  const db = await requireMongoDb();
  const updated = await db
    .collection<SignupOtpRecord>("signup_otps")
    .findOneAndUpdate(
      { email: normalized },
      { $inc: { attempts: 1 }, $set: { updatedAt: new Date() } },
      { returnDocument: "after" }
    );
  return updated?.attempts ?? 0;
}

export async function deleteSignupOtp(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (useMemoryStore()) {
    memoryStore.signupOtps = memoryStore.signupOtps.filter(
      item => item.email !== normalized
    );
    return;
  }
  const db = await requireMongoDb();
  await db.collection("signup_otps").deleteOne({ email: normalized });
}

export async function saveDeleteOtp(input: {
  userId: string;
  email: string;
  name: string;
  otpHash: string;
  expiresAt: Date;
}): Promise<void> {
  const email = input.email.trim().toLowerCase();
  const now = new Date();
  if (useMemoryStore()) {
    const idx = memoryStore.deleteOtps.findIndex(
      item => item.userId === input.userId
    );
    const next: DeleteOtpRecord = {
      userId: input.userId,
      email,
      name: input.name.trim(),
      otpHash: input.otpHash,
      attempts: 0,
      expiresAt: input.expiresAt,
      createdAt: idx >= 0 ? memoryStore.deleteOtps[idx].createdAt : now,
      updatedAt: now,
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
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true }
  );
}

export async function getDeleteOtp(
  userId: string
): Promise<DeleteOtpRecord | null> {
  if (useMemoryStore()) {
    return memoryStore.deleteOtps.find(item => item.userId === userId) ?? null;
  }
  const db = await requireMongoDb();
  const doc = await db
    .collection<DeleteOtpRecord & { _id: ObjectId }>("delete_otps")
    .findOne({ userId });
  if (!doc) return null;
  return {
    userId: doc.userId,
    email: doc.email,
    name: doc.name,
    otpHash: doc.otpHash,
    attempts: doc.attempts ?? 0,
    expiresAt: new Date(doc.expiresAt),
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
  };
}

export async function incrementDeleteOtpAttempts(
  userId: string
): Promise<number> {
  if (useMemoryStore()) {
    const item = memoryStore.deleteOtps.find(r => r.userId === userId);
    if (!item) return 0;
    item.attempts += 1;
    item.updatedAt = new Date();
    return item.attempts;
  }
  const db = await requireMongoDb();
  const updated = await db
    .collection<DeleteOtpRecord>("delete_otps")
    .findOneAndUpdate(
      { userId },
      { $inc: { attempts: 1 }, $set: { updatedAt: new Date() } },
      { returnDocument: "after" }
    );
  return updated?.attempts ?? 0;
}

export async function deleteDeleteOtp(userId: string): Promise<void> {
  if (useMemoryStore()) {
    memoryStore.deleteOtps = memoryStore.deleteOtps.filter(
      item => item.userId !== userId
    );
    return;
  }
  const db = await requireMongoDb();
  await db.collection("delete_otps").deleteOne({ userId });
}

/* -------------------------------------------------------------------------- */
/* Projects                                                                   */
/* -------------------------------------------------------------------------- */

export async function listProjectsByUser(userId: string): Promise<Project[]> {
  if (useMemoryStore()) {
    return memoryStore.projects
      .filter(p => p.userId === userId)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col<Project>(db, "projects")
    .find({ userId })
    .sort({ updatedAt: -1 })
    .toArray();
  return docs.map(mapMongoDoc);
}

export async function getProjectById(
  id: string,
  userId?: string
): Promise<Project | null> {
  if (useMemoryStore()) {
    return (
      memoryStore.projects.find(
        p => p.id === id && (!userId || p.userId === userId)
      ) ?? null
    );
  }
  const oid = toObjectId(id);
  if (!oid) return null;
  const db = await requireMongoDb();
  const filter: Record<string, unknown> = { _id: oid };
  if (userId) filter.userId = userId;
  const doc = await col<Project>(db, "projects").findOne(filter);
  return doc ? mapMongoDoc(doc) : null;
}

export async function createProject(input: InsertProject): Promise<Project> {
  const now = new Date();
  const projectData = {
    userId: input.userId,
    name: input.name,
    slug: input.slug,
    description: input.description ?? "",
    version: input.version ?? "1.0.0",
    baseUrl: input.baseUrl ?? "https://api.example.com",
    tags: input.tags ?? ["Core", "REST"],
    createdAt: now,
    updatedAt: now,
  };

  let created: Project;
  if (useMemoryStore()) {
    created = { id: newId(), ...projectData };
    memoryStore.projects.push(created);
  } else {
    const db = await requireMongoDb();
    const _id = new ObjectId();
    const doc: MongoDoc<Project> = { _id, ...projectData };
    await col<Project>(db, "projects").insertOne(doc);
    created = mapMongoDoc(doc);
  }

  await saveMiddleware({
    projectId: created.id,
    name: "JWT Authentication",
    type: "auth",
    enabled: 1,
    config: { header: "Authorization", scheme: "Bearer" },
  });
  await saveMiddleware({
    projectId: created.id,
    name: "Global Rate Limiter",
    type: "rate_limit",
    enabled: 1,
    config: { limit: 100, window: "60s" },
  });

  return created;
}

export async function updateProject(
  id: string,
  userId: string,
  patch: Partial<Pick<Project, "name" | "description" | "version" | "baseUrl" | "tags">>
): Promise<boolean> {
  const now = new Date();
  if (useMemoryStore()) {
    const idx = memoryStore.projects.findIndex(
      p => p.id === id && p.userId === userId
    );
    if (idx < 0) return false;
    memoryStore.projects[idx] = {
      ...memoryStore.projects[idx],
      ...patch,
      updatedAt: now,
    };
    return true;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const res = await col<Project>(db, "projects").updateOne(
    { _id: oid, userId },
    { $set: { ...patch, updatedAt: now } }
  );
  return res.matchedCount > 0;
}

function cascadeDeleteProjectsInMemory(projectIds: Set<string>): void {
  if (projectIds.size === 0) return;
  memoryStore.endpoints = memoryStore.endpoints.filter(
    e => !projectIds.has(e.projectId)
  );
  memoryStore.schemas = memoryStore.schemas.filter(
    s => !projectIds.has(s.projectId)
  );
  memoryStore.middlewareConfigs = memoryStore.middlewareConfigs.filter(
    m => !projectIds.has(m.projectId)
  );
  memoryStore.securityScans = memoryStore.securityScans.filter(
    s => !projectIds.has(s.projectId)
  );
  memoryStore.generatedArtifacts = memoryStore.generatedArtifacts.filter(
    a => !projectIds.has(a.projectId)
  );
  memoryStore.projectMembers = memoryStore.projectMembers.filter(
    m => !projectIds.has(m.projectId)
  );
  memoryStore.auditLogs = memoryStore.auditLogs.filter(
    l => !(l.projectId && projectIds.has(l.projectId))
  );
}

async function cascadeDeleteProjectsMongo(
  db: Db,
  projectIds: string[]
): Promise<void> {
  if (projectIds.length === 0) return;
  const filter = { projectId: { $in: projectIds } };
  await Promise.all([
    db.collection("endpoints").deleteMany(filter),
    db.collection("schemas").deleteMany(filter),
    db.collection("middleware_configs").deleteMany(filter),
    db.collection("security_scans").deleteMany(filter),
    db.collection("generated_artifacts").deleteMany(filter),
    db.collection("project_members").deleteMany(filter),
    db.collection("audit_logs").deleteMany(filter),
  ]);
}

export async function deleteProject(
  id: string,
  userId: string
): Promise<boolean> {
  if (useMemoryStore()) {
    const before = memoryStore.projects.length;
    memoryStore.projects = memoryStore.projects.filter(
      p => !(p.id === id && p.userId === userId)
    );
    if (memoryStore.projects.length === before) return false;
    cascadeDeleteProjectsInMemory(new Set([id]));
    return true;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const res = await col<Project>(db, "projects").deleteOne({
    _id: oid,
    userId,
  });
  if (res.deletedCount === 0) return false;

  await cascadeDeleteProjectsMongo(db, [id]);
  return true;
}

export async function deleteUserAccount(userId: string): Promise<boolean> {
  if (useMemoryStore()) {
    const targetUser = memoryStore.users.find(u => u.id === userId);
    if (!targetUser) return false;
    const ownedIds = new Set(
      memoryStore.projects.filter(p => p.userId === userId).map(p => p.id)
    );
    memoryStore.projects = memoryStore.projects.filter(
      p => p.userId !== userId
    );
    cascadeDeleteProjectsInMemory(ownedIds);
    memoryStore.auditLogs = memoryStore.auditLogs.filter(
      l => l.userId !== userId
    );
    if (targetUser.email) {
      const normalized = targetUser.email.trim().toLowerCase();
      memoryStore.signupOtps = memoryStore.signupOtps.filter(
        o => o.email !== normalized
      );
    }
    memoryStore.users = memoryStore.users.filter(u => u.id !== userId);
    return true;
  }

  const oid = toObjectId(userId);
  if (!oid) return false;
  const db = await requireMongoDb();
  const usersCol = col<User>(db, "users");
  const targetUser = await usersCol.findOne({ _id: oid });
  if (!targetUser) return false;

  const ownedProjects = await col<Project>(db, "projects")
    .find({ userId }, { projection: { _id: 1 } })
    .toArray();
  const projectIds = ownedProjects.map(p => p._id.toHexString());

  await cascadeDeleteProjectsMongo(db, projectIds);
  await Promise.all([
    col<Project>(db, "projects").deleteMany({ userId }),
    db.collection("audit_logs").deleteMany({ userId }),
  ]);
  if (targetUser.email) {
    await db
      .collection("signup_otps")
      .deleteOne({ email: targetUser.email.trim().toLowerCase() });
  }
  const delRes = await usersCol.deleteOne({ _id: oid });
  return delRes.deletedCount > 0;
}

/* -------------------------------------------------------------------------- */
/* Team Members                                                               */
/* -------------------------------------------------------------------------- */

export async function listProjectMembers(
  projectId: string
): Promise<ProjectMember[]> {
  if (useMemoryStore()) {
    return memoryStore.projectMembers.filter(m => m.projectId === projectId);
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col<ProjectMember>(db, "project_members")
    .find({ projectId })
    .sort({ createdAt: -1 })
    .toArray();
  return docs.map(mapMongoDoc);
}

export async function addProjectMember(
  input: InsertProjectMember
): Promise<ProjectMember> {
  const now = new Date();
  if (useMemoryStore()) {
    const member: ProjectMember = { id: newId(), ...input, createdAt: now };
    memoryStore.projectMembers.push(member);
    return member;
  }
  const db = await requireMongoDb();
  const _id = new ObjectId();
  const doc: MongoDoc<ProjectMember> = { _id, ...input, createdAt: now };
  await col<ProjectMember>(db, "project_members").insertOne(doc);
  return mapMongoDoc(doc);
}

export async function removeProjectMember(
  id: string,
  projectId?: string
): Promise<boolean> {
  if (useMemoryStore()) {
    const before = memoryStore.projectMembers.length;
    memoryStore.projectMembers = memoryStore.projectMembers.filter(
      m => !(m.id === id && (!projectId || m.projectId === projectId))
    );
    return memoryStore.projectMembers.length < before;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const filter: Record<string, unknown> = { _id: oid };
  if (projectId) filter.projectId = projectId;
  const res = await col<ProjectMember>(db, "project_members").deleteOne(filter);
  return res.deletedCount > 0;
}

/* -------------------------------------------------------------------------- */
/* Endpoints                                                                  */
/* -------------------------------------------------------------------------- */

export async function listEndpoints(projectId: string): Promise<Endpoint[]> {
  if (useMemoryStore()) {
    return memoryStore.endpoints
      .filter(e => e.projectId === projectId)
      .sort((a, b) => a.path.localeCompare(b.path));
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col<Endpoint>(db, "endpoints")
    .find({ projectId })
    .sort({ path: 1 })
    .toArray();
  return docs.map(mapMongoDoc);
}

export async function saveEndpoint(
  input: InsertEndpoint & { id?: string }
): Promise<Endpoint> {
  const now = new Date();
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
    rateLimit: input.rateLimit ?? "100/min",
  };

  if (useMemoryStore()) {
    if (input.id) {
      const idx = memoryStore.endpoints.findIndex(e => e.id === input.id);
      if (idx >= 0) {
        const updated = { ...memoryStore.endpoints[idx], ...payload, updatedAt: now };
        memoryStore.endpoints[idx] = updated;
        return updated;
      }
    }
    const created: Endpoint = {
      id: newId(),
      ...payload,
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.endpoints.push(created);
    return created;
  }

  const db = await requireMongoDb();
  if (input.id) {
    const oid = toObjectId(input.id);
    if (oid) {
      const updated = await col<Endpoint>(db, "endpoints").findOneAndUpdate(
        { _id: oid, projectId: input.projectId },
        { $set: { ...payload, updatedAt: now } },
        { returnDocument: "after" }
      );
      if (updated) return mapMongoDoc(updated);
    }
  }

  const _id = new ObjectId();
  const doc: MongoDoc<Endpoint> = {
    _id,
    ...payload,
    createdAt: now,
    updatedAt: now,
  };
  await col<Endpoint>(db, "endpoints").insertOne(doc);
  return mapMongoDoc(doc);
}

export async function deleteEndpoint(id: string): Promise<boolean> {
  if (useMemoryStore()) {
    const before = memoryStore.endpoints.length;
    memoryStore.endpoints = memoryStore.endpoints.filter(e => e.id !== id);
    return memoryStore.endpoints.length < before;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const res = await col<Endpoint>(db, "endpoints").deleteOne({ _id: oid });
  return res.deletedCount > 0;
}

/* -------------------------------------------------------------------------- */
/* Schemas                                                                    */
/* -------------------------------------------------------------------------- */

export async function listSchemas(projectId: string): Promise<SchemaEntity[]> {
  if (useMemoryStore()) {
    return memoryStore.schemas.filter(s => s.projectId === projectId);
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col<SchemaEntity>(db, "schemas")
    .find({ projectId })
    .sort({ createdAt: -1 })
    .toArray();
  return docs.map(mapMongoDoc);
}

export async function saveSchema(
  input: InsertSchemaEntity & { id?: string }
): Promise<SchemaEntity> {
  const now = new Date();
  const payload = {
    projectId: input.projectId,
    name: input.name,
    description: input.description ?? "",
    definition: input.definition ?? { type: "object", properties: {} },
  };

  if (useMemoryStore()) {
    if (input.id) {
      const idx = memoryStore.schemas.findIndex(s => s.id === input.id);
      if (idx >= 0) {
        const updated = { ...memoryStore.schemas[idx], ...payload, updatedAt: now };
        memoryStore.schemas[idx] = updated;
        return updated;
      }
    }
    const created: SchemaEntity = {
      id: newId(),
      ...payload,
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.schemas.push(created);
    return created;
  }

  const db = await requireMongoDb();
  if (input.id) {
    const oid = toObjectId(input.id);
    if (oid) {
      const updated = await col<SchemaEntity>(db, "schemas").findOneAndUpdate(
        { _id: oid, projectId: input.projectId },
        { $set: { ...payload, updatedAt: now } },
        { returnDocument: "after" }
      );
      if (updated) return mapMongoDoc(updated);
    }
  }

  const _id = new ObjectId();
  const doc: MongoDoc<SchemaEntity> = {
    _id,
    ...payload,
    createdAt: now,
    updatedAt: now,
  };
  await col<SchemaEntity>(db, "schemas").insertOne(doc);
  return mapMongoDoc(doc);
}

export async function deleteSchema(id: string): Promise<boolean> {
  if (useMemoryStore()) {
    const before = memoryStore.schemas.length;
    memoryStore.schemas = memoryStore.schemas.filter(s => s.id !== id);
    return memoryStore.schemas.length < before;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const res = await col<SchemaEntity>(db, "schemas").deleteOne({ _id: oid });
  return res.deletedCount > 0;
}

/* -------------------------------------------------------------------------- */
/* Middleware                                                                 */
/* -------------------------------------------------------------------------- */

export async function listMiddleware(
  projectId: string
): Promise<MiddlewareConfig[]> {
  if (useMemoryStore()) {
    return memoryStore.middlewareConfigs.filter(m => m.projectId === projectId);
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col<MiddlewareConfig>(db, "middleware_configs")
    .find({ projectId })
    .toArray();
  return docs.map(mapMongoDoc);
}

export async function saveMiddleware(
  input: InsertMiddlewareConfig & { id?: string }
): Promise<MiddlewareConfig> {
  const now = new Date();
  const payload = {
    projectId: input.projectId,
    name: input.name,
    type: input.type,
    enabled: input.enabled ?? 1,
    config: input.config ?? {},
  };

  if (useMemoryStore()) {
    if (input.id) {
      const idx = memoryStore.middlewareConfigs.findIndex(
        m => m.id === input.id
      );
      if (idx >= 0) {
        const updated = {
          ...memoryStore.middlewareConfigs[idx],
          ...payload,
          updatedAt: now,
        };
        memoryStore.middlewareConfigs[idx] = updated;
        return updated;
      }
    }
    const created: MiddlewareConfig = {
      id: newId(),
      ...payload,
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.middlewareConfigs.push(created);
    return created;
  }

  const db = await requireMongoDb();
  if (input.id) {
    const oid = toObjectId(input.id);
    if (oid) {
      const updated = await col<MiddlewareConfig>(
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
  const doc: MongoDoc<MiddlewareConfig> = {
    _id,
    ...payload,
    createdAt: now,
    updatedAt: now,
  };
  await col<MiddlewareConfig>(db, "middleware_configs").insertOne(doc);
  return mapMongoDoc(doc);
}

export async function deleteMiddleware(id: string): Promise<boolean> {
  if (useMemoryStore()) {
    const before = memoryStore.middlewareConfigs.length;
    memoryStore.middlewareConfigs = memoryStore.middlewareConfigs.filter(
      m => m.id !== id
    );
    return memoryStore.middlewareConfigs.length < before;
  }
  const oid = toObjectId(id);
  if (!oid) return false;
  const db = await requireMongoDb();
  const res = await col<MiddlewareConfig>(db, "middleware_configs").deleteOne({
    _id: oid,
  });
  return res.deletedCount > 0;
}

/* -------------------------------------------------------------------------- */
/* Security Scans & Artifacts & Audit Logs                                    */
/* -------------------------------------------------------------------------- */

export async function createSecurityScan(
  input: InsertSecurityScan
): Promise<SecurityScan> {
  const now = new Date();
  if (useMemoryStore()) {
    const scan: SecurityScan = { id: newId(), ...input, createdAt: now };
    memoryStore.securityScans.push(scan);
    return scan;
  }
  const db = await requireMongoDb();
  const _id = new ObjectId();
  const doc: MongoDoc<SecurityScan> = { _id, ...input, createdAt: now };
  await col<SecurityScan>(db, "security_scans").insertOne(doc);
  return mapMongoDoc(doc);
}

export async function getLatestSecurityScan(
  projectId: string
): Promise<SecurityScan | null> {
  if (useMemoryStore()) {
    const scans = memoryStore.securityScans
      .filter(s => s.projectId === projectId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return scans[0] ?? null;
  }
  const db = await getMongoDb();
  if (!db) return null;
  const doc = await col<SecurityScan>(db, "security_scans")
    .find({ projectId })
    .sort({ createdAt: -1 })
    .limit(1)
    .next();
  return doc ? mapMongoDoc(doc) : null;
}

export async function createGeneratedArtifact(
  input: InsertGeneratedArtifact
): Promise<GeneratedArtifact> {
  const now = new Date();
  const id = newId();
  const fileUrl = input.fileUrl || `/api/artifacts/${id}`;
  if (useMemoryStore()) {
    const artifact: GeneratedArtifact = {
      id,
      ...input,
      fileUrl,
      createdAt: now,
    };
    memoryStore.generatedArtifacts.push(artifact);
    return artifact;
  }
  const db = await requireMongoDb();
  const _id = new ObjectId(id);
  const doc: MongoDoc<GeneratedArtifact> = {
    _id,
    ...input,
    fileUrl,
    createdAt: now,
  };
  await col<GeneratedArtifact>(db, "generated_artifacts").insertOne(doc);
  return mapMongoDoc(doc);
}

export async function getGeneratedArtifactById(
  id: string
): Promise<GeneratedArtifact | null> {
  if (useMemoryStore()) {
    return memoryStore.generatedArtifacts.find(a => a.id === id) ?? null;
  }
  const oid = toObjectId(id);
  if (!oid) return null;
  const db = await getMongoDb();
  if (!db) return null;
  const doc = await col<GeneratedArtifact>(db, "generated_artifacts").findOne({
    _id: oid,
  });
  return doc ? mapMongoDoc(doc) : null;
}

export async function listGeneratedArtifacts(
  projectId: string
): Promise<GeneratedArtifact[]> {
  if (useMemoryStore()) {
    return memoryStore.generatedArtifacts
      .filter(a => a.projectId === projectId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col<GeneratedArtifact>(db, "generated_artifacts")
    .find({ projectId })
    .sort({ createdAt: -1 })
    .toArray();
  return docs.map(mapMongoDoc);
}

export async function recordAuditLog(input: InsertAuditLog): Promise<void> {
  const now = new Date();
  const entry = {
    projectId: input.projectId ?? null,
    userId: input.userId ?? null,
    action: input.action,
    details: input.details ?? null,
    createdAt: now,
  };
  if (useMemoryStore()) {
    memoryStore.auditLogs.push({ id: newId(), ...entry });
    return;
  }
  const db = await getMongoDb();
  if (!db) return;
  await col<AuditLog>(db, "audit_logs").insertOne({
    _id: new ObjectId(),
    ...entry,
  });
}

export async function listAuditLogs(
  projectId: string,
  limit = 20
): Promise<AuditLog[]> {
  if (useMemoryStore()) {
    return memoryStore.auditLogs
      .filter(l => l.projectId === projectId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }
  const db = await getMongoDb();
  if (!db) return [];
  const docs = await col<AuditLog>(db, "audit_logs")
    .find({ projectId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
  return docs.map(mapMongoDoc);
}
