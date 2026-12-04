import { beforeEach, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { clearTestOutbox, testOutbox } from "./_core/email";
import { resetMemoryStoreForTests, upsertUser } from "./db";
import type { TrpcContext } from "./_core/context";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createTestContext(userId = "507f1f77bcf86cd799439011"): {
  ctx: TrpcContext;
  setCookies: Array<{ name: string; value: string }>;
} {
  const setCookies: Array<{ name: string; value: string }> = [];

  const user: AuthenticatedUser = {
    id: userId,
    openId: `test-user-${userId}`,
    email: "test@apiforge.dev",
    name: "Test Architect",
    loginMethod: "password",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  const ctx: TrpcContext = {
    user,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      cookie: (name: string, value: string) => {
        setCookies.push({ name, value });
      },
      clearCookie: () => {},
    } as unknown as TrpcContext["res"],
  };

  return { ctx, setCookies };
}

describe("APIForge MongoDB Backend Tests", () => {
  beforeEach(() => {
    resetMemoryStoreForTests();
    clearTestOutbox();
  });

  it("registers and logs in a user against MongoDB repository", async () => {
    const setCookies: Array<{ name: string; value: string }> = [];
    const publicCtx: TrpcContext = {
      user: null,
      req: { protocol: "https", headers: {} } as TrpcContext["req"],
      res: {
        cookie: (name: string, value: string) => {
          setCookies.push({ name, value });
        },
        clearCookie: () => {},
      } as unknown as TrpcContext["res"],
    };

    const caller = appRouter.createCaller(publicCtx);
    const registered = await caller.auth.register({
      name: "Maya Lin",
      email: "maya@ledgerpay.dev",
      password: "strong-password-123",
    });

    expect(registered.user.email).toBe("maya@ledgerpay.dev");
    expect(registered.sessionToken).toBeTruthy();
    expect(setCookies.length).toBe(1);

    const loggedIn = await caller.auth.login({
      email: "maya@ledgerpay.dev",
      password: "strong-password-123",
    });
    expect(loggedIn.user.id).toBe(registered.user.id);
  });

  it("creates, lists, and scopes API projects per user", async () => {
    const { ctx } = createTestContext("user-a");
    const caller = appRouter.createCaller(ctx);

    const createRes = await caller.projects.create({
      name: "Payment Service",
      description: "Handles secure transactions",
      version: "1.0.0",
      baseUrl: "https://api.payments.com",
      tags: ["Finance", "Core"],
    });

    expect(createRes.success).toBe(true);
    expect(typeof createRes.id).toBe("string");

    const projects = await caller.projects.list();
    expect(projects.length).toBe(1);
    expect(projects[0]?.name).toBe("Payment Service");

    const otherCaller = appRouter.createCaller(createTestContext("user-b").ctx);
    await expect(
      otherCaller.projects.get({ id: createRes.id })
    ).rejects.toThrow("Project not found");
  });

  it("exports OpenAPI 3.0 in both JSON and YAML formats", async () => {
    const { ctx } = createTestContext();
    const caller = appRouter.createCaller(ctx);

    const createRes = await caller.projects.create({
      name: "User Service",
      version: "2.0.0",
      baseUrl: "https://api.users.com",
    });

    await caller.endpoints.save({
      projectId: createRes.id,
      method: "GET",
      path: "/api/v1/users",
      summary: "List users",
      authentication: "jwt",
    });

    const jsonExport = await caller.generator.exportOpenAPI({
      projectId: createRes.id,
      format: "json",
    });
    expect(jsonExport.spec.openapi).toBe("3.0.3");
    expect(jsonExport.spec.info.title).toBe("User Service");
    expect(jsonExport.filename).toBe("user-service-openapi.json");

    const yamlExport = await caller.generator.exportOpenAPI({
      projectId: createRes.id,
      format: "yaml",
    });
    expect(yamlExport.filename).toBe("user-service-openapi.yaml");
    expect(yamlExport.content).toContain("openapi: 3.0.3");
    expect(yamlExport.content).toContain('"/api/v1/users":');
  });

  it("generates FastAPI backend scaffold and runs security scan", async () => {
    const { ctx } = createTestContext();
    const caller = appRouter.createCaller(ctx);

    const createRes = await caller.projects.create({
      name: "Order Service",
      version: "1.0.0",
    });

    await caller.endpoints.save({
      projectId: createRes.id,
      method: "POST",
      path: "/api/v1/orders",
      authentication: "none",
    });

    const genRes = await caller.generator.generateCode({
      projectId: createRes.id,
      runtime: "fastapi",
    });

    expect(genRes.url).toContain("/api/artifacts/");
    expect(genRes.code).toContain("from fastapi import");
    expect(genRes.code).toContain("Order Service");

    const scanRes = await caller.security.scan({ projectId: createRes.id });
    expect(scanRes.score).toBeLessThan(100);
    expect(scanRes.findings.some(f => f.severity === "HIGH")).toBe(true);
  });

  it("links OAuth logins that share the same verified email without duplicate user errors", async () => {
    const first = await upsertUser({
      openId: "google_123",
      name: "Dev User",
      email: "Prosun@Example.com",
      loginMethod: "google",
    });
    expect(first?.email).toBe("prosun@example.com");

    const second = await upsertUser({
      openId: "github_456",
      name: "Dev User GitHub",
      email: "prosun@example.com",
      loginMethod: "github",
    });

    expect(second?.id).toBe(first?.id);
    expect(second?.openId).toBe("google_123");
    expect(second?.email).toBe("prosun@example.com");
  });

  it("requires 4-digit OTP confirmation before creating a verified signup account", async () => {
    const setCookies: Array<{ name: string; value: string }> = [];
    const publicCtx: TrpcContext = {
      user: null,
      req: { protocol: "https", headers: {} } as TrpcContext["req"],
      res: {
        cookie: (name: string, value: string) => {
          setCookies.push({ name, value });
        },
        clearCookie: () => {},
      } as unknown as TrpcContext["res"],
    };

    const caller = appRouter.createCaller(publicCtx);
    const otpReq = await caller.auth.requestSignupOtp({
      name: "OTP Tester",
      email: "otp-user@apiforge.dev",
      password: "strong-password-123",
    });

    expect(otpReq.sent).toBe(true);
    expect(otpReq.email).toBe("otp-user@apiforge.dev");
    expect(testOutbox).toHaveLength(1);
    expect(testOutbox[0]?.kind).toBe("otp");
    const deliveredCode = testOutbox[0]?.code;
    expect(deliveredCode).toMatch(/^\d{4}$/);

    const wrongCode = deliveredCode === "0000" ? "1111" : "0000";
    await expect(
      caller.auth.verifySignupOtp({
        email: "otp-user@apiforge.dev",
        code: wrongCode,
      })
    ).rejects.toThrow("Invalid verification code");

    const verified = await caller.auth.verifySignupOtp({
      email: "otp-user@apiforge.dev",
      code: deliveredCode!,
    });

    expect(verified.user.email).toBe("otp-user@apiforge.dev");
    expect(verified.sessionToken).toBeTruthy();
    expect(setCookies).toHaveLength(1);
    expect(testOutbox).toHaveLength(2);
    expect(testOutbox[1]?.kind).toBe("welcome");
    expect(testOutbox[1]?.to).toBe("otp-user@apiforge.dev");

    const loggedIn = await caller.auth.login({
      email: "otp-user@apiforge.dev",
      password: "strong-password-123",
    });
    expect(loggedIn.user.id).toBe(verified.user.id);
  });

  it("requires 4-digit OTP confirmation to delete an account and sends deletion confirmation mail", async () => {
    const clearCalls: Array<{ name: string }> = [];
    const userCtx: TrpcContext = {
      user: null,
      req: { protocol: "https", headers: {} } as TrpcContext["req"],
      res: {
        cookie: () => {},
        clearCookie: (name: string) => {
          clearCalls.push({ name });
        },
      } as unknown as TrpcContext["res"],
    };

    const publicCaller = appRouter.createCaller(userCtx);
    const created = await publicCaller.auth.register({
      name: "Delete Me",
      email: "deleteme@apiforge.dev",
      password: "strong-password-123",
    });

    const authedCtx: TrpcContext = {
      ...userCtx,
      user: created.user,
    };
    const authedCaller = appRouter.createCaller(authedCtx);
    const proj = await authedCaller.projects.create({
      name: "Temp API",
      version: "1.0.0",
    });
    expect(proj.id).toBeTruthy();

    const otpRes = await authedCaller.auth.requestDeleteOtp();
    expect(otpRes.sent).toBe(true);
    expect(otpRes.email).toBe("deleteme@apiforge.dev");
    const otpMail = testOutbox.find(m => m.kind === "delete_otp");
    expect(otpMail?.code).toMatch(/^\d{4}$/);

    const wrongCode = otpMail?.code === "0000" ? "1111" : "0000";
    await expect(
      authedCaller.auth.confirmDeleteAccount({ code: wrongCode })
    ).rejects.toThrow("Invalid verification code");

    const delRes = await authedCaller.auth.confirmDeleteAccount({
      code: otpMail!.code!,
    });
    expect(delRes.success).toBe(true);
    expect(clearCalls.length).toBe(1);
    expect(
      testOutbox.some(
        m => m.kind === "deleted" && m.to === "deleteme@apiforge.dev"
      )
    ).toBe(true);

    await expect(
      publicCaller.auth.login({
        email: "deleteme@apiforge.dev",
        password: "strong-password-123",
      })
    ).rejects.toThrow("Invalid email or password");
  });
});
