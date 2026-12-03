import crypto from "node:crypto";
import {
  COOKIE_NAME,
  ONE_YEAR_MS,
  OAUTH_STATE_COOKIE,
  decodeOAuthState,
} from "../../shared/const";
import { parse as parseCookieHeader } from "cookie";
import type { Express, Request, Response } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { ENV } from "./env";
import { sdk } from "./sdk";

type SocialProvider = "google" | "github" | "microsoft";

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

function getBaseUrl(req: Request): string {
  const protoHeader = req.headers["x-forwarded-proto"];
  const proto = Array.isArray(protoHeader)
    ? protoHeader[0]
    : protoHeader?.split(",")[0] || req.protocol || "http";
  const host = req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export function getConfiguredOAuthProviders() {
  return {
    google: Boolean(ENV.googleClientId && ENV.googleClientSecret),
    github: Boolean(ENV.githubClientId && ENV.githubClientSecret),
    microsoft: Boolean(ENV.microsoftClientId && ENV.microsoftClientSecret),
    portal: Boolean(ENV.oAuthServerUrl),
  };
}

async function completeSocialLogin(
  req: Request,
  res: Response,
  profile: {
    provider: SocialProvider;
    providerId: string;
    name: string | null;
    email: string | null;
    emailVerified?: boolean;
  }
) {
  const providerOpenId = `${profile.provider}_${profile.providerId}`;
  const verifiedEmail =
    profile.email && profile.emailVerified !== false
      ? profile.email.trim().toLowerCase()
      : null;

  let existing = await db.getUserByOpenId(providerOpenId);
  if (!existing && verifiedEmail) {
    existing = await db.getUserByEmail(verifiedEmail);
  }

  const savedUser = await db.upsertUser({
    openId: existing?.openId ?? providerOpenId,
    name: profile.name || verifiedEmail || existing?.name || "Developer",
    email: verifiedEmail ?? existing?.email ?? null,
    loginMethod: existing?.loginMethod ?? profile.provider,
    lastSignedIn: new Date(),
  });

  if (!savedUser) {
    throw new Error(
      "MongoDB failed to connect while finishing OAuth sign-in."
    );
  }

  const sessionToken = await sdk.createSessionToken(savedUser.openId, {
    name: savedUser.name || verifiedEmail || "Developer",
    expiresInMs: ONE_YEAR_MS,
  });

  const cookieOptions = getSessionCookieOptions(req);
  res.cookie(COOKIE_NAME, sessionToken, {
    ...cookieOptions,
    maxAge: ONE_YEAR_MS,
  });
  res.redirect(302, "/");
}

export function registerOAuthRoutes(app: Express) {
  // Legacy / external portal OAuth callback
  app.get("/api/oauth/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");

    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }

    const { nonce } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader(req.headers.cookie ?? "")[
      OAUTH_STATE_COOKIE
    ];
    if (!nonce || nonce !== expectedNonce) {
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, {
      path: "/",
      secure: true,
      sameSite: "none",
    });

    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);

      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }

      await db.upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: new Date(),
      });

      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS,
      });

      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, {
        ...cookieOptions,
        maxAge: ONE_YEAR_MS,
      });

      res.redirect(302, "/");
    } catch (error) {
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });

  // Social OAuth start: Google, GitHub, Microsoft
  app.get("/api/oauth/:provider", (req: Request, res: Response) => {
    const provider = req.params.provider as SocialProvider;
    const baseUrl = getBaseUrl(req);
    const callbackUrl = `${baseUrl}/api/oauth/${provider}/callback`;
    const state = crypto.randomBytes(24).toString("hex");
    const cookieOpts = getSessionCookieOptions(req);
    res.cookie("apiforge_oauth_state", state, {
      httpOnly: true,
      path: "/",
      secure: cookieOpts.secure,
      sameSite: "lax",
      maxAge: 10 * 60 * 1000,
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

    if (
      provider === "microsoft" &&
      ENV.microsoftClientId &&
      ENV.microsoftClientSecret
    ) {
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

    const label =
      provider === "google"
        ? "Google"
        : provider === "github"
          ? "GitHub"
          : String(provider);
    res.redirect(
      302,
      `/?auth_error=${encodeURIComponent(`${label} OAuth is not configured on the server.`)}`
    );
  });

  // Social OAuth callbacks
  app.get("/api/oauth/:provider/callback", async (req: Request, res: Response) => {
    const provider = req.params.provider as SocialProvider;
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    const oauthError = getQueryParam(req, "error");
    const expectedState = parseCookieHeader(req.headers.cookie ?? "")[
      "apiforge_oauth_state"
    ];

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
            grant_type: "authorization_code",
          }),
        });
        const tokenJson = (await tokenResp.json()) as { access_token?: string };
        if (!tokenJson.access_token) throw new Error("Missing Google token");

        const userResp = await fetch(
          "https://www.googleapis.com/oauth2/v3/userinfo",
          {
            headers: { Authorization: `Bearer ${tokenJson.access_token}` },
          }
        );
        const profile = (await userResp.json()) as {
          sub?: string;
          name?: string;
          email?: string;
          email_verified?: boolean;
        };
        if (!profile.sub) throw new Error("Missing Google subject ID");
        await completeSocialLogin(req, res, {
          provider: "google",
          providerId: profile.sub,
          name: profile.name ?? null,
          email: profile.email && profile.email_verified !== false ? profile.email : null,
          emailVerified: profile.email_verified !== false,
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
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
              client_id: ENV.githubClientId,
              client_secret: ENV.githubClientSecret,
              code,
              redirect_uri: callbackUrl,
            }),
          }
        );
        const tokenJson = (await tokenResp.json()) as { access_token?: string };
        if (!tokenJson.access_token) throw new Error("Missing GitHub token");

        const headers = {
          Authorization: `Bearer ${tokenJson.access_token}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "APIForge",
        };
        const userResp = await fetch("https://api.github.com/user", { headers });
        const user = (await userResp.json()) as {
          id?: number;
          name?: string;
          login?: string;
          email?: string | null;
        };
        let verifiedEmail: string | null = null;
        const emailsResp = await fetch("https://api.github.com/user/emails", {
          headers,
        });
        if (emailsResp.ok) {
          const emails = (await emailsResp.json()) as Array<{
            email: string;
            primary: boolean;
            verified: boolean;
          }>;
          verifiedEmail =
            emails.find(e => e.primary && e.verified)?.email ??
            emails.find(e => e.verified)?.email ??
            null;
        }
        if (!user.id) throw new Error("Missing GitHub user ID");
        await completeSocialLogin(req, res, {
          provider: "github",
          providerId: String(user.id),
          name: user.name ?? user.login ?? null,
          email: verifiedEmail,
          emailVerified: Boolean(verifiedEmail),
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
              grant_type: "authorization_code",
            }),
          }
        );
        const tokenJson = (await tokenResp.json()) as { access_token?: string };
        if (!tokenJson.access_token) throw new Error("Missing Microsoft token");

        const userResp = await fetch("https://graph.microsoft.com/v1.0/me", {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        });
        const profile = (await userResp.json()) as {
          id?: string;
          displayName?: string;
          mail?: string;
          userPrincipalName?: string;
        };
        if (!profile.id) throw new Error("Missing Microsoft user ID");
        await completeSocialLogin(req, res, {
          provider: "microsoft",
          providerId: profile.id,
          name: profile.displayName ?? null,
          email: profile.mail ?? profile.userPrincipalName ?? null,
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
      const friendly = rawMsg.toLowerCase().includes("mongodb")
        ? "MongoDB failed to connect while finishing OAuth sign-in. Update your Atlas Database User password in MONGODB_URI."
        : `OAuth sign-in failed: ${rawMsg}`;
      res.redirect(302, `/?auth_error=${encodeURIComponent(friendly)}`);
    }
  });
}
