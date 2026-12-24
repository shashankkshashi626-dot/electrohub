import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { env } from "./env";

pg.types.setTypeParser(20, Number); // bigint: paise and counts stay well inside the safe integer range

const holder = globalThis as unknown as { __ehPool?: pg.Pool };
function pool() {
  if (!holder.__ehPool) {
    const url = env.databaseUrl, address = new URL(url);
    address.searchParams.delete("sslmode"); // handled by ssl below
    holder.__ehPool = new pg.Pool({
      connectionString: address.toString(),
      ssl: /[?&]sslmode=(require|verify)/.test(url) ? { rejectUnauthorized: process.env.DATABASE_SSL_NO_VERIFY !== "true" } : undefined,
      max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    });
    holder.__ehPool.on("error", (e) => console.error("idle database connection failed:", e.message));
  }
  return holder.__ehPool;
}

export class Sql { constructor(readonly parts: string[], readonly values: unknown[]) {} }
/** Tagged template. Interpolated values always become bound parameters; nested sql`` is spliced in. */
export function sql(strings: TemplateStringsArray, ...args: unknown[]): Sql {
  const parts = [strings[0]], values: unknown[] = [];
  args.forEach((arg, i) => {
    if (arg instanceof Sql) {
      parts[parts.length - 1] += arg.parts[0];
      arg.values.forEach((v, j) => { values.push(v); parts.push(arg.parts[j + 1]); });
      parts[parts.length - 1] += strings[i + 1];
    } else { values.push(arg); parts.push(strings[i + 1]); }
  });
  return new Sql(parts, values);
}
export const joinSql = (list: Sql[], sep: Sql) => list.reduce((a, b, i) => (i ? sql`${a}${sep}${b}` : b), sql``);

export class Db {
  constructor(private client: pg.PoolClient) {}
  async run(q: Sql) { return this.client.query(q.parts.reduce((a, p, i) => (i ? `${a}$${i}${p}` : p), ""), q.values); }
  async many<T>(q: Sql): Promise<T[]> { return (await this.run(q)).rows as T[]; }
  async maybe<T>(q: Sql): Promise<T | null> { return ((await this.run(q)).rows[0] as T) ?? null; }
  async one<T>(q: Sql): Promise<T> {
    const row = await this.maybe<T>(q);
    if (!row) throw new Error("Expected one row");
    return row;
  }
}

/** Who a transaction acts for. Row-level security policies read these values. */
export type Actor = { role: string; userId?: string | null; sellerId?: string | null; guest?: string | null };
export const SYSTEM: Actor = { role: "system" };
export const PUBLIC: Actor = { role: "public" };

const inTransaction = new AsyncLocalStorage<true>();

export async function asActor<T>(actor: Actor, fn: (db: Db) => Promise<T>): Promise<T> {
  if (inTransaction.getStore()) throw new Error("Nested transaction: pass the existing db instead");
  const client = await pool().connect();
  let broken: Error | undefined;
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT set_config('app.role',$1,true), set_config('app.user_id',$2,true), set_config('app.seller_id',$3,true), set_config('app.guest',$4,true)",
      [actor.role, actor.userId ?? "", actor.sellerId ?? "", actor.guest ?? ""]);
    const out = await inTransaction.run(true, () => fn(new Db(client)));
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch((err: Error) => { broken = err; });
    throw e;
  } finally {
    client.release(broken);
  }
}
export const asSystem = <T,>(fn: (db: Db) => Promise<T>) => asActor(SYSTEM, fn);
export const asPublic = <T,>(fn: (db: Db) => Promise<T>) => asActor(PUBLIC, fn);
export const closePool = async () => { await holder.__ehPool?.end(); holder.__ehPool = undefined; };
