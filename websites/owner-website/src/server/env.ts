import "server-only";

const need = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set. See .env.example.`);
  return v;
};
export const env = {
  get databaseUrl() { return need("DATABASE_URL"); },
  get encryptionKey() {
    const k = Buffer.from(need("APP_ENCRYPTION_KEY"), "hex");
    if (k.length !== 32) throw new Error("APP_ENCRYPTION_KEY must be 64 hexadecimal characters.");
    return k;
  },
  get appUrl() { return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, ""); },
  get secureCookies() { return this.appUrl.startsWith("https://"); },
  /** Google login. The two addresses only change in tests. */
  get google() {
    const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret } = process.env;
    if (!id || !secret) return null;
    return { id, secret, authUrl: process.env.GOOGLE_AUTH_URL ?? "https://accounts.google.com/o/oauth2/v2/auth", tokenUrl: process.env.GOOGLE_TOKEN_URL ?? "https://oauth2.googleapis.com/token" };
  },
  get razorpay() {
    const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret, RAZORPAY_WEBHOOK_SECRET: webhook } = process.env;
    if (!id || !secret) return null;
    const test = id.startsWith("rzp_test_");
    if (!test && process.env.RAZORPAY_LIVE !== "true") {
      console.error("Razorpay live keys are ignored until RAZORPAY_LIVE=true is set.");
      return null;
    }
    return { id, secret, webhook: webhook ?? null, test, api: process.env.RAZORPAY_API_BASE ?? "https://api.razorpay.com" };
  },
};
