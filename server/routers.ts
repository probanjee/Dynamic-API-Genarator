import crypto from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  analyzeSecurityPosture,
  buildOpenApiSpec,
  generateBackendCode,
  synthesizeSampleFromSchema,
  toYaml,
} from "../shared/codegen";
import { COOKIE_NAME, ONE_YEAR_MS } from "../shared/const";
import type { User } from "../shared/schema";
import { ENV } from "./_core/env";
import { getSessionCookieOptions } from "./_core/cookies";
import {
  sendAccountCreatedEmail,
  sendAccountDeletedEmail,
  sendDeleteAccountOtpEmail,
  sendSignupOtpEmail,
} from "./_core/email";
import { invokeLLM } from "./_core/llm";
import { getConfiguredOAuthProviders } from "./_core/oauth";
import { sdk } from "./_core/sdk";
import { systemRouter } from "./_core/systemRouter";
import type { TrpcContext } from "./_core/context";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import * as db from "./db";
import { storagePut } from "./storage";

const MAX_OTP_ATTEMPTS = 5;
const OTP_TTL_MS = 10 * 60 * 1000;

function hashOtpCode(email: string, code: string): string {
  const secret = ENV.cookieSecret || "apiforge-otp-secret";
  return crypto
    .createHmac("sha256", secret)
    .update(`${email.trim().toLowerCase()}:${code}`)
    .digest("hex");
}

function verifyOtpHash(email: string, code: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashOtpCode(email, code), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

async function ensureDatabaseConnected(): Promise<void> {
  const status = await db.getDbStatus();
  if (!status.connected) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: status.configured
        ? "MongoDB failed to connect. Verify your Atlas Database User password in MONGODB_URI and Network Access."
        : "MongoDB is not configured. Set MONGODB_URI or open the demo workspace.",
    });
  }
}

async function issueUserSession(ctx: TrpcContext, user: User) {
  const sessionToken = await sdk.createSessionToken(user.openId, {
    name: user.name || user.email || "Developer",
    expiresInMs: ONE_YEAR_MS,
  });
  const cookieOptions = getSessionCookieOptions(ctx.req);
  ctx.res.cookie(COOKIE_NAME, sessionToken, {
    ...cookieOptions,
    maxAge: ONE_YEAR_MS,
  });
  return {
    user: db.toPublicUser(user),
    sessionToken,
  };
}

async function requireOwnedProject(projectId: string, userId: string) {
  const project = await db.getProjectById(projectId, userId);
  if (!project) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
  }
  return project;
}

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),

    status: publicProcedure.query(async () => {
      return await db.getDbStatus();
    }),

    providers: publicProcedure.query(() => {
      return getConfiguredOAuthProviders();
    }),

    requestSignupOtp: publicProcedure
      .input(
        z.object({
          name: z.string().trim().min(1, "Name is required").max(80),
          email: z.string().trim().email("Valid email is required"),
          password: z
            .string()
            .min(8, "Password must be at least 8 characters")
            .max(128),
        })
      )
      .mutation(async ({ input }) => {
        await ensureDatabaseConnected();
        const email = input.email.trim().toLowerCase();
        const existing = await db.getUserByEmail(email);
        if (existing) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "An account with this email already exists",
          });
        }

        const code = String(crypto.randomInt(0, 10000)).padStart(4, "0");
        await db.saveSignupOtp({
          email,
          name: input.name.trim(),
          passwordHash: db.hashPassword(input.password),
          otpHash: hashOtpCode(email, code),
          expiresAt: new Date(Date.now() + OTP_TTL_MS),
        });

        try {
          await sendSignupOtpEmail({
            to: email,
            name: input.name.trim(),
            code,
          });
        } catch (err) {
          await db.deleteSignupOtp(email);
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              err instanceof Error
                ? err.message
                : "Failed to deliver verification code",
          });
        }

        return {
          sent: true as const,
          email,
          expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
          resendAfterSeconds: 60,
        };
      }),

    verifySignupOtp: publicProcedure
      .input(
        z.object({
          email: z.string().trim().email("Valid email is required"),
          code: z
            .string()
            .trim()
            .regex(/^\d{4}$/, "Enter the 4-digit verification code"),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await ensureDatabaseConnected();
        const email = input.email.trim().toLowerCase();
        const record = await db.getSignupOtp(email);
        if (!record) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Verification session expired or not found. Request a new code.",
          });
        }

        if (record.expiresAt.getTime() < Date.now()) {
          await db.deleteSignupOtp(email);
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Verification code expired. Click Resend for a new code.",
          });
        }

        if (record.attempts >= MAX_OTP_ATTEMPTS) {
          await db.deleteSignupOtp(email);
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: "Too many incorrect attempts. Request a new code.",
          });
        }

        if (!verifyOtpHash(email, input.code, record.otpHash)) {
          const attempts = await db.incrementSignupOtpAttempts(email);
          const remaining = Math.max(0, MAX_OTP_ATTEMPTS - attempts);
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              remaining > 0
                ? `Invalid verification code (${remaining} attempts remaining)`
                : "Too many incorrect attempts. Request a new code.",
          });
        }

        try {
          const user = await db.createUserWithPasswordHash({
            name: record.name,
            email: record.email,
            passwordHash: record.passwordHash,
          });
          await db.deleteSignupOtp(email);
          try {
            await sendAccountCreatedEmail({
              to: user.email || email,
              name: user.name || record.name,
            });
          } catch (mailErr) {
            console.warn("[Email] Account creation confirmation failed:", mailErr);
          }
          return await issueUserSession(ctx, user);
        } catch (err) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              err instanceof Error ? err.message : "Account creation failed",
          });
        }
      }),

    register: publicProcedure
      .input(
        z.object({
          name: z.string().trim().min(1, "Name is required").max(80),
          email: z.string().trim().email("Valid email is required"),
          password: z
            .string()
            .min(8, "Password must be at least 8 characters")
            .max(128),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          const user = await db.registerLocalUser(input);
          return await issueUserSession(ctx, user);
        } catch (err) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: err instanceof Error ? err.message : "Registration failed",
          });
        }
      }),

    login: publicProcedure
      .input(
        z.object({
          email: z.string().trim().email("Valid email is required"),
          password: z.string().min(1, "Password is required"),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await ensureDatabaseConnected();

        const user = await db.getUserByEmail(input.email);
        if (
          !user ||
          !user.passwordHash ||
          !db.verifyPassword(input.password, user.passwordHash)
        ) {
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "Invalid email or password",
          });
        }

        await db.touchUserSignIn(user.openId, new Date());
        return await issueUserSession(ctx, user);
      }),

    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),

    requestDeleteOtp: protectedProcedure.mutation(async ({ ctx }) => {
      await ensureDatabaseConnected();
      const targetEmail = ctx.user.email?.trim().toLowerCase();
      if (!targetEmail) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No verified email address is linked to this account.",
        });
      }

      const code = String(crypto.randomInt(0, 10000)).padStart(4, "0");
      const displayName = ctx.user.name || targetEmail;
      await db.saveDeleteOtp({
        userId: ctx.user.id,
        email: targetEmail,
        name: displayName,
        otpHash: hashOtpCode(`delete:${ctx.user.id}`, code),
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      });

      try {
        await sendDeleteAccountOtpEmail({
          to: targetEmail,
          name: displayName,
          code,
        });
      } catch (err) {
        await db.deleteDeleteOtp(ctx.user.id);
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            err instanceof Error
              ? err.message
              : "Failed to deliver deletion verification code",
        });
      }

      return {
        sent: true as const,
        email: targetEmail,
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
        resendAfterSeconds: 60,
      };
    }),

    confirmDeleteAccount: protectedProcedure
      .input(
        z.object({
          code: z
            .string()
            .trim()
            .regex(/^\d{4}$/, "Enter the 4-digit verification code"),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await ensureDatabaseConnected();
        const record = await db.getDeleteOtp(ctx.user.id);
        if (!record) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Verification session expired or not found. Request a new code.",
          });
        }

        if (record.expiresAt.getTime() < Date.now()) {
          await db.deleteDeleteOtp(ctx.user.id);
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Verification code expired. Click Resend for a new code.",
          });
        }

        if (record.attempts >= MAX_OTP_ATTEMPTS) {
          await db.deleteDeleteOtp(ctx.user.id);
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: "Too many incorrect attempts. Request a new code.",
          });
        }

        if (
          !verifyOtpHash(
            `delete:${ctx.user.id}`,
            input.code,
            record.otpHash
          )
        ) {
          const attempts = await db.incrementDeleteOtpAttempts(ctx.user.id);
          const remaining = Math.max(0, MAX_OTP_ATTEMPTS - attempts);
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              remaining > 0
                ? `Invalid verification code (${remaining} attempts remaining)`
                : "Too many incorrect attempts. Request a new code.",
          });
        }

        const deleted = await db.deleteUserAccount(ctx.user.id);
        await db.deleteDeleteOtp(ctx.user.id);
        if (!deleted) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Account not found",
          });
        }

        try {
          await sendAccountDeletedEmail({
            to: record.email,
            name: record.name,
          });
        } catch (mailErr) {
          console.warn(
            "[Email] Account deletion confirmation failed:",
            mailErr
          );
        }

        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
        return { success: true } as const;
      }),

    deleteAccount: protectedProcedure
      .input(
        z.object({
          confirmation: z
            .string()
            .trim()
            .refine(
              val => val.toUpperCase() === "DELETE",
              'Type "DELETE" to permanently delete your account'
            ),
        })
      )
      .mutation(async ({ ctx }) => {
        await ensureDatabaseConnected();
        const deleted = await db.deleteUserAccount(ctx.user.id);
        if (!deleted) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Account not found",
          });
        }
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
        return { success: true } as const;
      }),
  }),

  projects: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      return await db.listProjectsByUser(ctx.user.id);
    }),

    get: protectedProcedure
      .input(z.object({ id: z.string().min(1) }))
      .query(async ({ ctx, input }) => {
        return await requireOwnedProject(input.id, ctx.user.id);
      }),

    create: protectedProcedure
      .input(
        z.object({
          name: z.string().trim().min(1, "Project name is required"),
          description: z.string().optional(),
          version: z.string().default("1.0.0"),
          baseUrl: z.string().default("https://api.example.com"),
          tags: z.array(z.string()).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const slug =
          input.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "") || "api-project";

        const created = await db.createProject({
          userId: ctx.user.id,
          name: input.name,
          slug,
          description: input.description || "",
          version: input.version,
          baseUrl: input.baseUrl,
          tags: input.tags || ["Core", "REST"],
        });

        await db.recordAuditLog({
          projectId: created.id,
          userId: ctx.user.id,
          action: "project.created",
          details: `Created project ${created.name} (v${created.version})`,
        });

        return { id: created.id, success: true };
      }),

    update: protectedProcedure
      .input(
        z.object({
          id: z.string().min(1),
          name: z.string().trim().min(1),
          description: z.string().optional(),
          version: z.string(),
          baseUrl: z.string(),
          tags: z.array(z.string()).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const updated = await db.updateProject(input.id, ctx.user.id, {
          name: input.name,
          description: input.description ?? "",
          version: input.version,
          baseUrl: input.baseUrl,
          tags: input.tags,
        });
        if (!updated) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
        }
        return { success: true };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.string().min(1) }))
      .mutation(async ({ ctx, input }) => {
        const deleted = await db.deleteProject(input.id, ctx.user.id);
        if (!deleted) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
        }
        return { success: true };
      }),
  }),

  team: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.string().min(1) }))
      .query(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        return await db.listProjectMembers(input.projectId);
      }),

    invite: protectedProcedure
      .input(
        z.object({
          projectId: z.string().min(1),
          email: z.string().email(),
          role: z.enum(["OWNER", "ADMIN", "DEVELOPER", "VIEWER"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        await db.addProjectMember({
          projectId: input.projectId,
          email: input.email.toLowerCase(),
          role: input.role,
        });
        await db.recordAuditLog({
          projectId: input.projectId,
          userId: ctx.user.id,
          action: "team.invited",
          details: `Invited ${input.email} as ${input.role}`,
        });
        return { success: true };
      }),

    remove: protectedProcedure
      .input(
        z.object({
          id: z.string().min(1),
          projectId: z.string().min(1).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (input.projectId) {
          await requireOwnedProject(input.projectId, ctx.user.id);
        }
        await db.removeProjectMember(input.id, input.projectId);
        return { success: true };
      }),
  }),

  mock: router({
    test: protectedProcedure
      .input(
        z.object({
          projectId: z.string().min(1).optional(),
          method: z.string(),
          path: z.string(),
          headers: z.record(z.string(), z.string()).optional(),
          body: z.unknown().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const started = Date.now();
        let matchedEndpoint: Awaited<ReturnType<typeof db.listEndpoints>>[number] | undefined;
        let samplePayload: Record<string, unknown> | null = null;

        if (input.projectId) {
          await requireOwnedProject(input.projectId, ctx.user.id);
          const [projEndpoints, projSchemas] = await Promise.all([
            db.listEndpoints(input.projectId),
            db.listSchemas(input.projectId),
          ]);
          matchedEndpoint = projEndpoints.find(
            ep =>
              ep.method === input.method.toUpperCase() &&
              ep.path === input.path
          );
          if (matchedEndpoint?.responseSchemaId) {
            const schema = projSchemas.find(
              s => s.id === matchedEndpoint?.responseSchemaId
            );
            samplePayload = synthesizeSampleFromSchema(schema);
          }
        }

        const latency = Math.max(12, Date.now() - started + 18);
        const status =
          matchedEndpoint?.responseStatusCode ??
          (input.method.toUpperCase() === "POST" ? 201 : 200);

        return {
          status,
          latencyMs: latency,
          headers: {
            "content-type": "application/json",
            "x-apiforge-mock": "true",
            "x-request-id": `req_${Math.random().toString(36).slice(2, 10)}`,
          },
          data: samplePayload ?? {
            success: true,
            method: input.method.toUpperCase(),
            path: input.path,
            receivedBody: input.body ?? null,
            matchedRoute: Boolean(matchedEndpoint),
          },
        };
      }),
  }),

  endpoints: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.string().min(1) }))
      .query(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        return await db.listEndpoints(input.projectId);
      }),

    save: protectedProcedure
      .input(
        z.object({
          id: z.string().min(1).optional(),
          projectId: z.string().min(1),
          method: z.enum(["GET", "POST", "PUT", "DELETE", "PATCH"]),
          path: z.string().min(1),
          summary: z.string().optional(),
          description: z.string().optional(),
          parameters: z
            .array(
              z.object({
                name: z.string(),
                in: z.enum(["query", "path", "header", "cookie"]),
                required: z.boolean().optional(),
                type: z.string().optional(),
                description: z.string().optional(),
              })
            )
            .optional(),
          requestBodySchemaId: z.string().nullable().optional(),
          responseSchemaId: z.string().nullable().optional(),
          responseStatusCode: z.number().default(200),
          authentication: z.string().default("jwt"),
          middleware: z.array(z.string()).optional(),
          rateLimit: z.string().default("100/min"),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        const saved = await db.saveEndpoint(input);
        await db.recordAuditLog({
          projectId: input.projectId,
          userId: ctx.user.id,
          action: input.id ? "endpoint.updated" : "endpoint.created",
          details: `${saved.method} ${saved.path}`,
        });
        return { id: saved.id, success: true };
      }),

    delete: protectedProcedure
      .input(
        z.object({
          id: z.string().min(1),
          projectId: z.string().min(1).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (input.projectId) {
          await requireOwnedProject(input.projectId, ctx.user.id);
        }
        await db.deleteEndpoint(input.id);
        return { success: true };
      }),
  }),

  schemas: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.string().min(1) }))
      .query(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        return await db.listSchemas(input.projectId);
      }),

    save: protectedProcedure
      .input(
        z.object({
          id: z.string().min(1).optional(),
          projectId: z.string().min(1),
          name: z.string().trim().min(1).default("NewSchema"),
          description: z.string().optional(),
          definition: z.record(z.string(), z.unknown()),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        const saved = await db.saveSchema(input);
        await db.recordAuditLog({
          projectId: input.projectId,
          userId: ctx.user.id,
          action: input.id ? "schema.updated" : "schema.created",
          details: saved.name,
        });
        return { id: saved.id, success: true };
      }),

    delete: protectedProcedure
      .input(
        z.object({
          id: z.string().min(1),
          projectId: z.string().min(1).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (input.projectId) {
          await requireOwnedProject(input.projectId, ctx.user.id);
        }
        await db.deleteSchema(input.id);
        return { success: true };
      }),
  }),

  middleware: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.string().min(1) }))
      .query(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        return await db.listMiddleware(input.projectId);
      }),

    save: protectedProcedure
      .input(
        z.object({
          id: z.string().min(1).optional(),
          projectId: z.string().min(1),
          name: z.string().min(1),
          type: z.string().min(1),
          enabled: z.number(),
          config: z.record(z.string(), z.unknown()),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        const saved = await db.saveMiddleware(input);
        return { id: saved.id, success: true };
      }),

    delete: protectedProcedure
      .input(
        z.object({
          id: z.string().min(1),
          projectId: z.string().min(1).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (input.projectId) {
          await requireOwnedProject(input.projectId, ctx.user.id);
        }
        await db.deleteMiddleware(input.id);
        return { success: true };
      }),
  }),

  security: router({
    scan: protectedProcedure
      .input(z.object({ projectId: z.string().min(1) }))
      .mutation(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        const [projEndpoints, projMiddleware] = await Promise.all([
          db.listEndpoints(input.projectId),
          db.listMiddleware(input.projectId),
        ]);

        const { score, findings } = analyzeSecurityPosture(
          projEndpoints,
          projMiddleware
        );

        await db.createSecurityScan({
          projectId: input.projectId,
          score,
          findings,
        });
        await db.recordAuditLog({
          projectId: input.projectId,
          userId: ctx.user.id,
          action: "security.scanned",
          details: `Security score ${score}/100 (${findings.length} items)`,
        });

        return { score, findings };
      }),

    latest: protectedProcedure
      .input(z.object({ projectId: z.string().min(1) }))
      .query(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        return await db.getLatestSecurityScan(input.projectId);
      }),
  }),

  generator: router({
    exportOpenAPI: protectedProcedure
      .input(
        z.object({
          projectId: z.string().min(1),
          format: z.enum(["json", "yaml"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const proj = await requireOwnedProject(input.projectId, ctx.user.id);
        const [projEndpoints, projSchemas] = await Promise.all([
          db.listEndpoints(input.projectId),
          db.listSchemas(input.projectId),
        ]);

        const openApiSpec = buildOpenApiSpec(proj, projEndpoints, projSchemas);
        const content =
          input.format === "yaml"
            ? toYaml(openApiSpec)
            : JSON.stringify(openApiSpec, null, 2);
        const ext = input.format === "yaml" ? "yaml" : "json";
        const contentType =
          input.format === "yaml" ? "application/yaml" : "application/json";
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

        const artifact = await db.createGeneratedArtifact({
          projectId: input.projectId,
          runtime: "openapi",
          fileKey: `exports/${filename}`,
          fileUrl,
          format: ext,
          content,
        });

        await db.recordAuditLog({
          projectId: input.projectId,
          userId: ctx.user.id,
          action: "generator.openapi",
          details: `Exported ${filename}`,
        });

        return {
          url: artifact.fileUrl,
          filename,
          content,
          spec: openApiSpec,
        };
      }),

    generateCode: protectedProcedure
      .input(
        z.object({
          projectId: z.string().min(1),
          runtime: z.enum(["fastapi", "express"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const proj = await requireOwnedProject(input.projectId, ctx.user.id);
        const [projEndpoints, projSchemas, projMiddleware] = await Promise.all([
          db.listEndpoints(input.projectId),
          db.listSchemas(input.projectId),
          db.listMiddleware(input.projectId),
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

        const artifact = await db.createGeneratedArtifact({
          projectId: input.projectId,
          runtime: input.runtime,
          fileKey: `code/${filename}`,
          fileUrl,
          format: ext,
          content: codeContent,
        });

        await db.recordAuditLog({
          projectId: input.projectId,
          userId: ctx.user.id,
          action: "generator.scaffold",
          details: `Generated ${filename}`,
        });

        return { url: artifact.fileUrl, filename, code: codeContent };
      }),

    listArtifacts: protectedProcedure
      .input(z.object({ projectId: z.string().min(1) }))
      .query(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        return await db.listGeneratedArtifacts(input.projectId);
      }),
  }),

  audit: router({
    list: protectedProcedure
      .input(z.object({ projectId: z.string().min(1) }))
      .query(async ({ ctx, input }) => {
        await requireOwnedProject(input.projectId, ctx.user.id);
        return await db.listAuditLogs(input.projectId, 20);
      }),
  }),

  ai: router({
    copilot: protectedProcedure
      .input(
        z.object({
          prompt: z.string().min(1),
          projectId: z.string().min(1).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        let projectContext = "";
        let endpoints: Awaited<ReturnType<typeof db.listEndpoints>> = [];
        let schemas: Awaited<ReturnType<typeof db.listSchemas>> = [];

        if (input.projectId) {
          const proj = await requireOwnedProject(input.projectId, ctx.user.id);
          [endpoints, schemas] = await Promise.all([
            db.listEndpoints(input.projectId),
            db.listSchemas(input.projectId),
          ]);
          projectContext = `\nProject: ${proj.name} (v${proj.version}), ${endpoints.length} endpoints, ${schemas.length} schemas.`;
        }

        if (!ENV.forgeApiKey) {
          const routeSummary =
            endpoints.length > 0
              ? endpoints
                  .slice(0, 6)
                  .map(e => `- \`${e.method} ${e.path}\` (${e.authentication})`)
                  .join("\n")
              : "- No endpoints defined yet";
          return {
            response: [
              `### Architecture guidance${projectContext ? ` — ${projectContext.trim()}` : ""}`,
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
              "_Configure `OPENAI_API_KEY` or `BUILT_IN_FORGE_API_KEY` on the server to enable live LLM generation._",
            ].join("\n"),
          };
        }

        const response = await invokeLLM({
          messages: [
            {
              role: "system",
              content: `You are the APIForge architecture assistant. Give concise, actionable API design, JSON schema, middleware, and security recommendations in Markdown.${projectContext}`,
            },
            { role: "user", content: input.prompt },
          ],
        });
        return {
          response:
            response.choices[0]?.message.content ||
            "No suggestion returned by the model.",
        };
      }),
  }),
});

export type AppRouter = typeof appRouter;
