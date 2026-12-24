import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkPassword, registerUser } from "@/server/auth";
import { asSystem, closePool, sql } from "@/server/db";
import { finishGoogle, type GoogleProfile, googleUser, startGoogle } from "@/server/google";

const ID = "client-1.apps.googleusercontent.com", PASS = "a-long-password-1";
let claims: Record<string, unknown> = {}, sent = new URLSearchParams();
const server = createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { sent = new URLSearchParams(b); r.end(JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x` })); }); });
beforeAll(async () => { await new Promise<void>((r) => server.listen(0, "127.0.0.1", r)); Object.assign(process.env, { GOOGLE_CLIENT_ID: ID, GOOGLE_CLIENT_SECRET: "s", GOOGLE_TOKEN_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }); });
afterAll(async () => { server.close(); for (const k of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_TOKEN_URL"]) delete process.env[k]; await closePool(); });

const begin = () => { const s = startGoogle("/cart"), q = new URL(s.url).searchParams; claims = { iss: "https://accounts.google.com", aud: ID, exp: Date.now() / 1000 + 600, nonce: q.get("nonce"), sub: "1", email: "a@gmail.com", email_verified: true }; return { ...s, q, ok: { state: q.get("state"), code: "c", error: null } }; };
const person = (sub: string, email: string, more: Partial<GoogleProfile> = {}): GoogleProfile => ({ sub, email, email_verified: true, name: "Test Person", ...more });
const code = (c: string) => expect.objectContaining({ code: c });

describe("the exchange with Google", () => {
  it("accepts a matching reply and proves it asked", async () => {
    const s = begin(), r = await finishGoogle(s.attempt, s.ok);
    expect(r.profile.sub).toBe("1"); expect(r.next).toBe("/cart"); expect(sent.get("code_verifier")).toBe(s.attempt.split(".")[1]);
    expect(s.q.get("redirect_uri")).toBe("http://localhost:3100/api/auth/google/callback"); expect(s.url).not.toContain(s.attempt.split(".")[1]);
  });
  it("refuses replies from another browser and cancelled logins", async () => {
    const s = begin();
    await expect(finishGoogle(undefined, s.ok)).rejects.toEqual(code("failed")); await expect(finishGoogle(begin().attempt, s.ok)).rejects.toEqual(code("failed"));
    await expect(finishGoogle(s.attempt, { ...s.ok, code: null, error: "access_denied" })).rejects.toEqual(code("cancelled"));
  });
  it.each([["aud", "someone-else"], ["iss", "https://evil.example"], ["exp", 1], ["nonce", "replayed"]])("refuses a token with a wrong %s", async (k, v) => {
    const s = begin(); claims[k] = v; await expect(finishGoogle(s.attempt, s.ok)).rejects.toEqual(code("failed"));
  });
});
describe("accounts", () => {
  it("creates a confirmed customer once, and follows the Google ID when the email changes", async () => {
    const id = await googleUser(person("10", "New.Person@gmail.com"));
    expect(await googleUser(person("10", "renamed@gmail.com"))).toBe(id);
    expect(await asSystem((db) => db.one(sql`SELECT email, role, email_verified_at IS NOT NULL AS ok FROM users WHERE id = ${id}`))).toEqual({ email: "new.person@gmail.com", role: "customer", ok: true });
  });
  it("links a confirmed account and keeps its password", async () => {
    const id = await registerUser({ name: "A", email: "linked@gmail.com", password: PASS, phone: null }); await asSystem((db) => db.run(sql`UPDATE users SET email_verified_at = now() WHERE id = ${id}`));
    expect(await googleUser(person("11", "linked@gmail.com"))).toBe(id); expect(await checkPassword("linked@gmail.com", PASS)).toBe(id);
    await expect(googleUser(person("12", "linked@gmail.com"))).rejects.toEqual(code("password"));
  });
  it("locks out someone who registered another person's address first", async () => {
    const id = await registerUser({ name: "Squatter", email: "victim@gmail.com", password: PASS, phone: null }); await asSystem((db) => db.run(sql`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('squat', ${id}, now() + interval '1 day')`));
    expect(await googleUser(person("13", "victim@gmail.com"))).toBe(id); expect(await checkPassword("victim@gmail.com", PASS)).toBeNull(); expect(await asSystem((db) => db.maybe(sql`SELECT 1 FROM sessions WHERE token_hash = 'squat'`))).toBeNull();
  });
  it("refuses unconfirmed emails, mailboxes Google does not run, disabled accounts and administrators", async () => {
    await expect(googleUser(person("14", "x@gmail.com", { email_verified: false }))).rejects.toEqual(code("unverified"));
    const id = await registerUser({ name: "B", email: "b@company.example", password: PASS, phone: null });
    await expect(googleUser(person("15", "b@company.example"))).rejects.toEqual(code("password")); expect(await googleUser(person("15", "b@company.example", { hd: "company.example" }))).toBe(id);
    await asSystem((db) => db.run(sql`UPDATE users SET status = 'disabled' WHERE id = ${id}`)); await expect(googleUser(person("15", "b@company.example"))).rejects.toEqual(code("disabled"));
    await asSystem((db) => db.run(sql`UPDATE users SET status = 'active', role = 'admin' WHERE id = ${id}`)); await expect(googleUser(person("15", "b@company.example"))).rejects.toEqual(code("admin"));
  });
});
