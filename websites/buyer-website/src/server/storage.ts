import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { AwsClient } from "aws4fetch";
import sharp from "sharp";
import { UserError } from "./errors";

/**
 * Private object storage. Keys are always generated here, never taken from a file name.
 * Local disk by default; any S3-compatible bucket when S3_ENDPOINT and S3_BUCKET are set.
 */
const root = () => resolve(/* turbopackIgnore: true */ process.cwd(), process.env.UPLOAD_DIR ?? ".data/uploads");
const KEY = /^(product|private)\/[0-9a-f-]{36}\.(webp|pdf|png|jpg)$/;

function s3() {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_REGION } = process.env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) return null;
  const client = new AwsClient({ accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY, region: S3_REGION ?? "auto", service: "s3" });
  /** The body goes to fetch as it is. Inside Next.js a signed Request turns into a stream without a length, and storage providers refuse those with status 501. */
  return async (method: "GET" | "PUT" | "DELETE", key: string, body?: Uint8Array<ArrayBuffer>, mime?: string) => {
    const url = `${S3_ENDPOINT.replace(/\/$/, "")}/${S3_BUCKET}/${key}`;
    for (let attempt = 1; ; attempt++) {
      const { headers } = await client.sign(url, { method, body, headers: mime ? { "Content-Type": mime } : undefined });
      const res = await fetch(url, { method, headers, body, cache: "no-store", signal: AbortSignal.timeout(20_000) }).catch((e: Error) => e);
      if (!(res instanceof Error) && (res.status < 500 || attempt === 3)) return res;
      if (res instanceof Error && attempt === 3) throw res;
      await new Promise((done) => setTimeout(done, 200 * attempt));
    }
  };
}
const localPath = (key: string) => {
  const path = join(root(), key);
  if (!KEY.test(key) || !path.startsWith(root() + sep)) throw new Error("Invalid storage key");
  return path;
};
async function put(key: string, body: Buffer, mime: string) {
  const remote = s3();
  if (!remote) { await mkdir(dirname(localPath(key)), { recursive: true }); await writeFile(localPath(key), body); return; }
  const res = await remote("PUT", key, new Uint8Array(body), mime);
  if (!res.ok) throw new Error(`Storage upload failed with status ${res.status}`);
}
export async function getObject(key: string): Promise<Buffer | null> {
  if (!KEY.test(key)) return null;
  const remote = s3();
  if (!remote) return readFile(localPath(key)).catch(() => null);
  const res = await remote("GET", key);
  return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
}
export async function deleteObject(key: string) {
  const remote = s3();
  if (!remote) await rm(localPath(key), { force: true });
  else await remote("DELETE", key);
}

const MB = 1024 * 1024;
/** Decodes and re-encodes the image, which drops metadata and rejects anything that is not really an image. */
export async function saveProductImage(file: File): Promise<string> {
  if (file.size > 6 * MB) throw new UserError(`${file.name} is larger than 6 MB.`);
  const input = Buffer.from(await file.arrayBuffer());
  let out: Buffer;
  try {
    const img = sharp(input, { limitInputPixels: 40_000_000 });
    const meta = await img.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format ?? "")) throw new Error("format");
    out = await img.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
  } catch { throw new UserError(`${file.name} is not a JPG, PNG or WebP image.`); }
  const key = `product/${randomUUID()}.webp`;
  await put(key, out, "image/webp");
  return key;
}
const SIGNATURES = [
  { ext: "pdf", mime: "application/pdf", ok: (b: Buffer) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { ext: "png", mime: "image/png", ok: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  { ext: "jpg", mime: "image/jpeg", ok: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
];
/** Business documents and invoices. The type is read from the file's own bytes, not its name. */
export async function savePrivateFile(file: File, allow: ("pdf" | "png" | "jpg")[] = ["pdf", "png", "jpg"]) {
  if (file.size > 4 * MB) throw new UserError(`${file.name} is larger than 4 MB.`);
  const body = Buffer.from(await file.arrayBuffer());
  const type = SIGNATURES.find((s) => s.ok(body));
  if (!type || !allow.includes(type.ext as "pdf")) throw new UserError(`${file.name} must be a ${allow.map((a) => a.toUpperCase()).join(", ")} file.`);
  const key = `private/${randomUUID()}.${type.ext}`;
  await put(key, body, type.mime);
  return { key, mime: type.mime, size: body.length, name: file.name.replace(/[^\w .()-]/g, "_").slice(0, 120) };
}
export const mimeFor = (key: string) => ({ webp: "image/webp", pdf: "application/pdf", png: "image/png", jpg: "image/jpeg" })[key.split(".").pop()!] ?? "application/octet-stream";
export const isUpload = (f: unknown): f is File => f instanceof File && f.size > 0;
