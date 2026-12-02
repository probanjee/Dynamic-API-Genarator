import type {
  AuditLog,
  Endpoint,
  GeneratedArtifact,
  MiddlewareConfig,
  Project,
  ProjectMember,
  SchemaEntity,
  SecurityScan,
} from "@shared/schema";

export interface DemoProjectBundle {
  project: Project;
  endpoints: Endpoint[];
  schemas: SchemaEntity[];
  middleware: MiddlewareConfig[];
  latestScan: SecurityScan | null;
  artifacts: GeneratedArtifact[];
  members: ProjectMember[];
  auditLogs: AuditLog[];
}

export function createInitialDemoBundle(): DemoProjectBundle {
  const now = new Date();
  const projectId = "demo-ledgerpay";

  const reqSchemaId = "demo-schema-charge-req";
  const resSchemaId = "demo-schema-charge-res";

  return {
    project: {
      id: projectId,
      userId: "demo-user",
      name: "LedgerPay API",
      slug: "ledgerpay-api",
      description:
        "Payment intents, charge capture, and idempotent settlement endpoints",
      version: "2.4.0",
      baseUrl: "https://api.ledgerpay.dev",
      tags: ["Payments", "REST"],
      createdAt: now,
      updatedAt: now,
    },
    schemas: [
      {
        id: reqSchemaId,
        projectId,
        name: "ChargeRequest",
        description: "Validated payload for creating a payment charge",
        definition: {
          type: "object",
          required: ["amount_cents", "currency", "customer_id"],
          properties: {
            amount_cents: { type: "integer", example: 4200 },
            currency: { type: "string", example: "USD" },
            customer_id: { type: "string", example: "cus_01J9K4X2M8" },
            idempotency_key: { type: "string", example: "idem_89241" },
          },
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: resSchemaId,
        projectId,
        name: "ChargeResponse",
        description: "Canonical charge resource returned by capture routes",
        definition: {
          type: "object",
          required: ["id", "status", "amount_cents"],
          properties: {
            id: { type: "string", example: "ch_01J9K4X2M8" },
            status: { type: "string", example: "captured" },
            amount_cents: { type: "integer", example: 4200 },
            currency: { type: "string", example: "USD" },
          },
        },
        createdAt: now,
        updatedAt: now,
      },
    ],
    endpoints: [
      {
        id: "demo-ep-1",
        projectId,
        method: "GET",
        path: "/api/v1/charges",
        summary: "List recent charges with cursor pagination",
        description: "",
        parameters: [
          { name: "limit", in: "query", required: false, type: "integer" },
        ],
        requestBodySchemaId: null,
        responseSchemaId: resSchemaId,
        responseStatusCode: 200,
        authentication: "jwt",
        middleware: ["validation", "rate_limit", "logging"],
        rateLimit: "100/min",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-ep-2",
        projectId,
        method: "POST",
        path: "/api/v1/charges",
        summary: "Create and capture an idempotent charge",
        description: "",
        parameters: [],
        requestBodySchemaId: reqSchemaId,
        responseSchemaId: resSchemaId,
        responseStatusCode: 201,
        authentication: "jwt",
        middleware: ["validation", "rate_limit", "logging"],
        rateLimit: "60/min",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-ep-3",
        projectId,
        method: "GET",
        path: "/api/v1/charges/{id}",
        summary: "Fetch charge details by ID",
        description: "",
        parameters: [{ name: "id", in: "path", required: true, type: "string" }],
        requestBodySchemaId: null,
        responseSchemaId: resSchemaId,
        responseStatusCode: 200,
        authentication: "api_key",
        middleware: ["validation", "logging"],
        rateLimit: "120/min",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-ep-4",
        projectId,
        method: "POST",
        path: "/api/v1/refunds",
        summary: "Issue full or partial refund for a captured charge",
        description: "",
        parameters: [],
        requestBodySchemaId: null,
        responseSchemaId: resSchemaId,
        responseStatusCode: 201,
        authentication: "jwt",
        middleware: ["validation", "rate_limit"],
        rateLimit: "30/min",
        createdAt: now,
        updatedAt: now,
      },
    ],
    middleware: [
      {
        id: "demo-mw-1",
        projectId,
        name: "JWT Authentication",
        type: "auth",
        enabled: 1,
        config: { header: "Authorization", scheme: "Bearer", issuer: "ledgerpay" },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-mw-2",
        projectId,
        name: "Global Rate Limiter",
        type: "rate_limit",
        enabled: 1,
        config: { limit: 100, window: "60s", key: "ip_or_api_key" },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-mw-3",
        projectId,
        name: "Strict CORS Policy",
        type: "cors",
        enabled: 1,
        config: {
          origins: ["https://dashboard.ledgerpay.dev"],
          methods: ["GET", "POST", "PATCH"],
        },
        createdAt: now,
        updatedAt: now,
      },
    ],
    latestScan: {
      id: "demo-scan-1",
      projectId,
      score: 90,
      findings: [
        {
          title: "Missing request schema: POST /api/v1/refunds",
          severity: "MEDIUM",
          endpointPath: "/api/v1/refunds",
          description:
            "Write endpoint accepts unvalidated payloads without a linked JSON schema.",
          recommendation:
            "Attach a JSON schema to enforce strict field types and required keys.",
        },
      ],
      createdAt: now,
    },
    artifacts: [],
    members: [
      {
        id: "demo-mem-1",
        projectId,
        email: "maya@ledgerpay.dev",
        role: "OWNER",
        createdAt: now,
      },
      {
        id: "demo-mem-2",
        projectId,
        email: "devon@ledgerpay.dev",
        role: "DEVELOPER",
        createdAt: now,
      },
    ],
    auditLogs: [
      {
        id: "demo-log-1",
        projectId,
        userId: "demo-user",
        action: "security.scanned",
        details: "Security score 90/100 (1 item)",
        createdAt: now,
      },
      {
        id: "demo-log-2",
        projectId,
        userId: "demo-user",
        action: "endpoint.created",
        details: "POST /api/v1/charges",
        createdAt: now,
      },
    ],
  };
}
