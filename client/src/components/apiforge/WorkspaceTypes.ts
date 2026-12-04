import type {
  AuditLog,
  Endpoint,
  GeneratedArtifact,
  HttpMethod,
  MiddlewareConfig,
  Project,
  ProjectMember,
  ProjectMemberRole,
  SchemaEntity,
  SecurityScan,
} from "@shared/schema";

export type WorkspaceSection =
  | "overview"
  | "endpoints"
  | "schemas"
  | "middleware"
  | "security"
  | "code"
  | "mock"
  | "team"
  | "assistant"
  | "account";

export interface WorkspaceActions {
  saveEndpoint: (input: {
    id?: string;
    method: HttpMethod;
    path: string;
    summary?: string;
    authentication: string;
    requestBodySchemaId: string | null;
    responseSchemaId: string | null;
    responseStatusCode?: number;
    rateLimit?: string;
  }) => Promise<void>;
  deleteEndpoint: (id: string) => Promise<void>;

  saveSchema: (input: {
    id?: string;
    name: string;
    description?: string;
    definition: Record<string, unknown>;
  }) => Promise<void>;
  deleteSchema: (id: string) => Promise<void>;

  saveMiddleware: (input: {
    id?: string;
    name: string;
    type: string;
    enabled: number;
    config: Record<string, unknown>;
  }) => Promise<void>;
  deleteMiddleware: (id: string) => Promise<void>;

  runSecurityScan: () => Promise<void>;
  scanningSecurity: boolean;

  generateCode: (
    runtime: "fastapi" | "express"
  ) => Promise<{ code: string; filename: string; url: string }>;
  generatingCode: boolean;

  exportOpenAPI: (
    format: "json" | "yaml"
  ) => Promise<{ content: string; filename: string; url: string }>;
  exportingOpenAPI: boolean;

  runMockTest: (input: {
    method: string;
    path: string;
    body?: unknown;
  }) => Promise<{
    status: number;
    latencyMs: number;
    headers: Record<string, string>;
    data: unknown;
  }>;
  runningMock: boolean;

  inviteMember: (input: {
    email: string;
    role: ProjectMemberRole;
  }) => Promise<void>;
  removeMember: (id: string) => Promise<void>;

  askCopilot: (prompt: string) => Promise<string>;
  askingCopilot: boolean;
}

export interface WorkspaceLoadingState {
  projects?: boolean;
  endpoints?: boolean;
  schemas?: boolean;
  middleware?: boolean;
  security?: boolean;
  artifacts?: boolean;
  members?: boolean;
  audit?: boolean;
}

export interface WorkspaceData {
  project: Project;
  endpoints: Endpoint[];
  schemas: SchemaEntity[];
  middleware: MiddlewareConfig[];
  latestScan: SecurityScan | null;
  artifacts: GeneratedArtifact[];
  members: ProjectMember[];
  auditLogs: AuditLog[];
  loading?: WorkspaceLoadingState;
}
