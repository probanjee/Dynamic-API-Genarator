export type UserRole = "user" | "admin";

export interface User {
  id: string;
  openId: string;
  name: string | null;
  email: string | null;
  passwordHash?: string | null;
  loginMethod: string | null;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
  lastSignedIn: Date;
}

export type PublicUser = Omit<User, "passwordHash">;

export interface InsertUser {
  openId: string;
  name?: string | null;
  email?: string | null;
  passwordHash?: string | null;
  loginMethod?: string | null;
  role?: UserRole;
  lastSignedIn?: Date;
}

export interface Project {
  id: string;
  userId: string;
  name: string;
  slug: string;
  description: string | null;
  version: string;
  baseUrl: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface InsertProject {
  userId: string;
  name: string;
  slug: string;
  description?: string | null;
  version?: string;
  baseUrl?: string;
  tags?: string[];
}

export type ProjectMemberRole = "OWNER" | "ADMIN" | "DEVELOPER" | "VIEWER";

export interface ProjectMember {
  id: string;
  projectId: string;
  email: string;
  role: ProjectMemberRole;
  createdAt: Date;
}

export interface InsertProjectMember {
  projectId: string;
  email: string;
  role: ProjectMemberRole;
}

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

export interface EndpointParameter {
  name: string;
  in: "query" | "path" | "header" | "cookie";
  required?: boolean;
  type?: string;
  description?: string;
}

export interface Endpoint {
  id: string;
  projectId: string;
  method: HttpMethod;
  path: string;
  summary: string | null;
  description: string | null;
  parameters: EndpointParameter[];
  requestBodySchemaId: string | null;
  responseSchemaId: string | null;
  responseStatusCode: number;
  authentication: string;
  middleware: string[];
  rateLimit: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface InsertEndpoint {
  projectId: string;
  method: HttpMethod;
  path: string;
  summary?: string | null;
  description?: string | null;
  parameters?: EndpointParameter[];
  requestBodySchemaId?: string | null;
  responseSchemaId?: string | null;
  responseStatusCode?: number;
  authentication?: string;
  middleware?: string[];
  rateLimit?: string;
}

export interface SchemaEntity {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  definition: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface InsertSchemaEntity {
  projectId: string;
  name: string;
  description?: string | null;
  definition: Record<string, unknown>;
}

export interface MiddlewareConfig {
  id: string;
  projectId: string;
  name: string;
  type: string;
  enabled: number;
  config: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface InsertMiddlewareConfig {
  projectId: string;
  name: string;
  type: string;
  enabled?: number;
  config: Record<string, unknown>;
}

export interface SecurityFinding {
  title: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  description: string;
  recommendation: string;
  endpointPath?: string;
}

export interface SecurityScan {
  id: string;
  projectId: string;
  score: number;
  findings: SecurityFinding[];
  createdAt: Date;
}

export interface InsertSecurityScan {
  projectId: string;
  score: number;
  findings: SecurityFinding[];
}

export interface GeneratedArtifact {
  id: string;
  projectId: string;
  runtime: string;
  fileKey: string;
  fileUrl: string;
  format: string;
  content?: string;
  createdAt: Date;
}

export interface InsertGeneratedArtifact {
  projectId: string;
  runtime: string;
  fileKey: string;
  fileUrl: string;
  format: string;
  content?: string;
}

export interface AuditLog {
  id: string;
  projectId: string | null;
  userId: string | null;
  action: string;
  details: string | null;
  createdAt: Date;
}

export interface InsertAuditLog {
  projectId?: string | null;
  userId?: string | null;
  action: string;
  details?: string | null;
}
