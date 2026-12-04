const mongoFromDbUrl =
  process.env.DATABASE_URL &&
  (process.env.DATABASE_URL.startsWith("mongodb://") ||
    process.env.DATABASE_URL.startsWith("mongodb+srv://"))
    ? process.env.DATABASE_URL
    : "";

export const ENV = {
  appId: process.env.VITE_APP_ID || "apiforge",
  cookieSecret:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === "production" ? "" : "apiforge-dev-secret-change-me"),
  mongoUri: process.env.MONGODB_URI || mongoFromDbUrl,
  mongoDbName: process.env.MONGODB_DB_NAME || "apiforge",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey:
    process.env.BUILT_IN_FORGE_API_KEY || process.env.OPENAI_API_KEY || "",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  githubClientId: process.env.GITHUB_CLIENT_ID ?? "",
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
  microsoftClientId: process.env.MICROSOFT_CLIENT_ID ?? "",
  microsoftClientSecret: process.env.MICROSOFT_CLIENT_SECRET ?? "",
  microsoftTenantId: process.env.MICROSOFT_TENANT_ID || "common",
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  resendFromEmail:
    process.env.RESEND_FROM_EMAIL || "APIForge <onboarding@resend.dev>",
  smtpHost: process.env.SMTP_HOST || "smtp.gmail.com",
  smtpPort: Number(process.env.SMTP_PORT || 465),
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  smtpFrom: process.env.SMTP_FROM ?? "",
};
