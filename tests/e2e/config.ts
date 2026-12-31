import path from "path";

export const PORT = 3100;
export const POSTGRES_PORT = 54329;
export const FAKES_PORT = 3101;
export const MAIL_DIR = path.resolve("test-results", "mail");

// Never your own database: TEST_DATABASE_URL has to be set on purpose.
export const DATABASE_URL =
  process.env.TEST_DATABASE_URL || `postgres://postgres:postgres@127.0.0.1:${POSTGRES_PORT}/finwise_test`;

/** Everything the app needs. These values win over .env.local. */
export const appEnv = {
  DATABASE_URL,
  NEXTAUTH_URL: `http://localhost:${PORT}`,
  NEXTAUTH_SECRET: "only-for-tests",
  GEMINI_API_KEY: "only-for-tests",
  GEMINI_MODEL: "main-model",
  GEMINI_FALLBACK_MODEL: "backup-model",
  GOOGLE_GEMINI_BASE_URL: `http://127.0.0.1:${FAKES_PORT}`,
  RATES_API_URL: `http://127.0.0.1:${FAKES_PORT}`,
  GOOGLE_CLIENT_ID: "only-for-tests",
  GOOGLE_CLIENT_SECRET: "only-for-tests",
  CRON_SECRET: "only-for-tests",
  SMTP_HOST: "",
  MAIL_FROM: "",
  MAIL_DIR,
  AI_DAILY_LIMIT_PER_USER: "3",
  ADMIN_EMAILS: "boss@example.com, chief@example.com",
  ASK_DAILY_LIMIT_PER_USER: "8",
};
