// npm run websites:save: writes the shop, owner and seller websites into three folders under websites/.
// Each folder gets its own pages and only the shared code those pages use. This project stays the original.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative, sep } from "node:path";
import { root } from "./lib.mjs";

const slash = (p) => p.split(sep).join("/");
const read = (file) => readFileSync(join(root, file), "utf8");
const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
const COMMON = ["src/proxy.ts", "src/app/layout.tsx", "src/app/error.tsx", "src/app/icon.svg", "src/app/api/health/route.ts", "src/app/media/[...key]/route.ts", "src/app/api/invoices/[id]/route.ts"];
const APPLY = "src/app/seller/(apply)";

export const WEBSITES = [
  { site: "shop", folder: "buyer-website", port: 3001, title: "Buyer website", about: "The shop: products, offers, cart, checkout and customer accounts.",
    files: ["src/app/not-found.tsx", "src/app/robots.ts", "src/app/sitemap.ts", ...walk("src/app/(store)"), ...walk("src/app/account"), ...walk(APPLY), ...walk("src/app/api/auth"), ...walk("src/app/api/cron"), ...walk("src/app/api/razorpay")] },
  { site: "admin", folder: "owner-website", port: 3002, title: "Owner website", about: "For the website owner: orders, payments, products, sellers and the look of the shop.",
    files: ["src/app/to-shop/route.ts", ...walk("src/app/admin"), ...walk("src/app/(login)/admin"), ...walk("src/app/api/documents")] },
  { site: "seller", folder: "seller-website", port: 3003, title: "Seller website", about: "For sellers: products, stock, prices, offers, projects, orders and payouts.",
    files: ["src/app/to-shop/route.ts", ...walk("src/app/seller/(portal)"), `${APPLY}/layout.tsx`, ...walk(`${APPLY}/verification`), ...walk("src/app/(login)/seller"), ...walk("src/app/api/auth")] },
];
export const addressOf = (w) => `http://${w.site === "shop" ? "" : `${w.site}.`}localhost:${w.port}`;

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|@import\s+)["']([^"']+)["']/g;
function resolveFile(from, spec) {
  const base = spec.startsWith("@/") ? `src/${spec.slice(2)}` : posix.join(posix.dirname(from), spec);
  const hit = ["", ".ts", ".tsx", ".mts", "/index.ts", "/index.tsx"].map((x) => base + x).find((f) => existsSync(join(root, f)) && statSync(join(root, f)).isFile());
  if (!hit) throw new Error(`${from} uses ${spec}, which was not found.`);
  return hit;
}
/** Follows every import, so a folder holds what its pages need and nothing else. */
function collect(start) {
  const files = new Set(), packages = new Set(), queue = [...start];
  while (queue.length) {
    const file = queue.pop();
    if (files.has(file)) continue;
    files.add(file);
    if (file.endsWith(".mjs") && existsSync(join(root, file.replace(/\.mjs$/, ".d.mts")))) files.add(file.replace(/\.mjs$/, ".d.mts"));
    if (!/\.(tsx?|mjs|css)$/.test(file)) continue;
    for (const [, spec] of read(file).matchAll(IMPORT)) {
      if (spec.startsWith("@/") || spec.startsWith(".")) queue.push(resolveFile(file, spec));
      else if (!spec.startsWith("node:")) packages.add(spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/"));
    }
  }
  return { files: [...files].sort(), packages };
}
function packageJson(w, used) {
  const main = JSON.parse(read("package.json"));
  // Exact versions, so a folder installed on its own runs the same code as this project.
  const pin = (names) => Object.fromEntries(names.sort().map((n) => [n, JSON.parse(read(`node_modules/${n}/package.json`)).version]));
  const need = Object.keys(main.dependencies).filter((n) => used.has(n) || ["next", "react", "react-dom", "sharp", "server-only"].includes(n));
  const types = ["typescript", ...Object.keys(main.devDependencies).filter((n) => n.startsWith("@types/") && (["node", "react", "react-dom"].includes(n.slice(7)) || need.includes(n.slice(7))))];
  return JSON.stringify({
    name: `electrohub-${w.folder}`, version: main.version, private: true, type: "module", engines: main.engines,
    scripts: { dev: `next dev -p ${w.port}`, build: "next build", start: `next start -p ${w.port}`, typecheck: "next typegen && tsc --noEmit" },
    dependencies: pin(need), devDependencies: pin(types),
  }, null, 2) + "\n";
}
/** On Vercel, pages the seller website does not have open the live shop's login page. Applying to sell continues after the login. */
const LIVE_SHOP = "https://ohmnest.vercel.app";
const sellerRedirects = JSON.stringify({
  $schema: "https://openapi.vercel.sh/vercel.json",
  redirects: [
    { source: "/become-a-supplier", destination: `${LIVE_SHOP}/login?next=%2Fbecome-a-supplier`, permanent: false },
    { source: "/((?!(?:seller|account|api|media|parts|to-shop|_next|_vercel)(?:/|$)|icon\\.svg).*)", destination: `${LIVE_SHOP}/login`, permanent: false },
  ],
}, null, 2) + "\n";
const notFound = (w) => `import Link from "next/link";

export const metadata = { title: "Page not found" };
export default function NotFound() {
  return <main id="main" className="wrap page"><div className="empty"><h1>Page not found</h1><p>The link may be old, or this account cannot open it.</p><Link className="btn" href="/${w.site}">Go to the dashboard</Link></div></main>;
}
`;
const readme = (w) => `# Ohmnest: ${w.title.toLowerCase()}

${w.about}

Address on this computer: ${addressOf(w)}

## Run it

The three websites share one database, which belongs to the main Ohmnest project two folders up. Start all three, with the database, from the main project:

\`\`\`
npm run websites
\`\`\`

To run only this website, start the main project first (\`npm run local\`). Then, in this folder:

\`\`\`
npm run dev
\`\`\`

## Move it somewhere else

Run \`npm install\` in this folder once. Check the addresses, the database and \`UPLOAD_DIR\` in \`.env\`. All three websites need the same database, the same \`APP_ENCRYPTION_KEY\` and the same file storage.

\`.env\` holds private keys. Do not share it or upload it.

## Change it

The main project is the original. Change the code there and run \`npm run websites:save\` to update these folders. It stops before replacing a file that was changed here.
`;
function envFile() {
  const drop = /^(DEV_\w+|DATABASE_ADMIN_URL|APP_URL|ADMIN_URL|SELLER_URL|UPLOAD_DIR|PORT)$/;
  const main = existsSync(join(root, ".env")) ? read(".env").split(/\r?\n/).filter((l) => { const m = /^\s*([A-Z0-9_]+)\s*=/.exec(l); return m && !drop.test(m[1]); }) : [];
  const uploads = /^\s*UPLOAD_DIR\s*=\s*(.*?)\s*$/m.exec(existsSync(join(root, ".env")) ? read(".env") : "")?.[1];
  return ["# Private keys. Do not share this file.", ...WEBSITES.map((w) => `${{ shop: "APP", admin: "ADMIN", seller: "SELLER" }[w.site]}_URL=${addressOf(w)}`), `UPLOAD_DIR=${slash(join(root, uploads ?? ".data/uploads"))}`, ...main, ""].join("\n");
}

const hash = (body) => createHash("sha256").update(body).digest("hex");
export function saveWebsites() {
  const plans = WEBSITES.map((w) => {
    const { files, packages } = collect([...COMMON, ...w.files]);
    const out = new Map([...files, ...walk("public")].map((f) => [f, readFileSync(join(root, f))]));
    if (w.site !== "shop") out.set("src/app/not-found.tsx", Buffer.from(notFound(w)));
    for (const f of ["next.config.ts", "tsconfig.json", ".gitignore"]) out.set(f, readFileSync(join(root, f)));
    out.set("package.json", Buffer.from(packageJson(w, packages)));
    out.set("README.md", Buffer.from(readme(w)));
    if (w.site === "seller") out.set("vercel.json", Buffer.from(sellerRedirects));
    const dir = join(root, "websites", w.folder), list = join(dir, ".saved.json"), before = existsSync(list) ? JSON.parse(readFileSync(list, "utf8")) : {};
    const touched = [...new Set([...Object.keys(before), ...out.keys()])].filter((f) => {
      if (!existsSync(join(dir, f))) return false;
      const now = hash(readFileSync(join(dir, f)));
      return now !== before[f] && !(out.has(f) && now === hash(out.get(f)));
    });
    return { w, dir, out, before, touched };
  });
  const touched = plans.flatMap((p) => p.touched.map((f) => slash(relative(root, join(p.dir, f)))));
  if (touched.length) throw new Error(`Nothing was saved, because these files were changed inside websites/:\n  ${touched.join("\n  ")}\nMove those changes to the main project, or move the files away, and run this again.`);
  for (const { w, dir, out, before } of plans) {
    for (const f of Object.keys(before)) if (!out.has(f)) rmSync(join(dir, f), { force: true });
    for (const [f, body] of out) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), body); }
    writeFileSync(join(dir, ".saved.json"), JSON.stringify(Object.fromEntries([...out].map(([f, b]) => [f, hash(b)])), null, 1));
    if (!existsSync(join(dir, ".env"))) writeFileSync(join(dir, ".env"), envFile());
    cpSync(join(root, ".env.example"), join(dir, ".env.example"));
    console.log(`websites/${w.folder}: ${out.size} files, ${addressOf(w)}`);
  }
}
if (process.argv[1]?.endsWith("save-websites.mjs")) {
  try { saveWebsites(); } catch (e) { console.error(e.message); process.exit(1); }
}
