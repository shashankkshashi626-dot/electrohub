import { createServer as http } from "node:http";
import { createServer as tcp, type AddressInfo } from "node:net";
import { afterEach, expect, it } from "vitest";
import { sendMail } from "@/server/mail";
import { getObject, savePrivateFile } from "@/server/storage";

const port = (s: { address(): unknown }) => (s.address() as AddressInfo).port;
const keys = ["SMTP_URL", "MAIL_FROM", "S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"];
afterEach(() => keys.forEach((k) => delete process.env[k]));

it("delivers mail over SMTP", async () => {
  let got = "";
  const server = tcp((c) => { let data = false; c.write("220 test\r\n"); c.on("data", (b) => { const s = b.toString(); if (data) { got += s; if (got.endsWith("\r\n.\r\n")) { data = false; c.write("250 ok\r\n"); } return; } if (/^DATA/i.test(s)) { data = true; c.write("354 go\r\n"); } else if (/^QUIT/i.test(s)) c.end("221 bye\r\n"); else c.write("250 ok\r\n"); }); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  Object.assign(process.env, { SMTP_URL: `smtp://127.0.0.1:${port(server)}?ignoreTLS=true`, MAIL_FROM: "store@test.example" });
  expect(await sendMail("a@test.example", "Hello", "Reset link")).toBe(true); expect(got).toContain("Subject: Hello"); server.close();
});
it("reports failure instead of pretending mail was sent", async () => { Object.assign(process.env, { SMTP_URL: "smtp://127.0.0.1:1", MAIL_FROM: "x@test.example" }); expect(await sendMail("a@test.example", "x", "y")).toBe(false); });
it("stores and reads files through the S3 protocol with signed requests", async () => {
  const files = new Map<string, Buffer>();
  const server = http((q, r) => { const parts: Buffer[] = []; q.on("data", (b) => parts.push(b)); q.on("end", () => { if (!q.headers.authorization?.startsWith("AWS4-HMAC-SHA256")) return r.writeHead(403).end(); if (q.method === "PUT") { files.set(q.url!, Buffer.concat(parts)); return r.end(); } const f = files.get(q.url!); return f ? r.end(f) : r.writeHead(404).end(); }); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  Object.assign(process.env, { S3_ENDPOINT: `http://127.0.0.1:${port(server)}`, S3_BUCKET: "bucket", S3_ACCESS_KEY_ID: "id", S3_SECRET_ACCESS_KEY: "secret" });
  const f = await savePrivateFile(new File(["%PDF-1.4 hi"], "a.pdf")); expect((await getObject(f.key))!.toString()).toBe("%PDF-1.4 hi"); expect(await getObject("private/../secret")).toBeNull(); server.close();
});
