import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import type { PGlite } from "@electric-sql/pglite";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

/**
 * DATABASE_URL=postgres…       → Neon over HTTP (production and real dev).
 * DATABASE_URL=pglite:memory   → in-process PGlite, in memory (dev/test only).
 * DATABASE_URL=pglite:<path>   → in-process PGlite with its data in <path> (dev/test only).
 */
export const usingPglite = url.startsWith("pglite:");

// `next build` runs with NODE_ENV=production and imports this module to collect page data, so the
// import-time check skips the build phase; the first query re-checks with no exemption.
function refusePgliteInProduction() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL=pglite:… is for dev/test only, never production");
  }
}
if (usingPglite && process.env.NEXT_PHASE !== "phase-production-build") refusePgliteInProduction();

export type DB = NeonHttpDatabase<typeof schema>;

// The PGlite drizzle instance is cast to the neon-http type so callers see one query-builder surface.
// Neon-only methods (db.batch) don't exist at runtime on PGlite — new code uses atomic() instead.
export const db: DB = usingPglite ? (pgliteDb(url.slice("pglite:".length)) as unknown as DB) : drizzle(neon(url), { schema });

function pgliteDb(target: string) {
  // Lazy: nothing (not even the WASM) is loaded until the first query. Every query and transaction
  // awaits the opened database, which has applied every drizzle/*.sql. The open PGlite is cached on
  // globalThis so Next dev's module reloads (HMR) reuse one database per process; a failed open is
  // forgotten so the next query retries.
  const g = globalThis as unknown as { __magkanoPglite?: Map<string, Promise<PGlite>> };
  const opened = (g.__magkanoPglite ??= new Map());
  const open = () => {
    let p = opened.get(target);
    if (!p) {
      p = openPglite(target);
      opened.set(target, p);
      p.catch(() => opened.delete(target));
    }
    return p;
  };
  const client = {
    query: async (...args: Parameters<PGlite["query"]>) => (await open()).query(...args),
    transaction: async (...args: Parameters<PGlite["transaction"]>) => (await open()).transaction(...args),
  };
  // drizzle-orm/pglite only calls client.query and client.transaction.
  return drizzlePglite(client as unknown as PGlite, { schema });
}

// Loaded with require so the neon path (and `next build` without pglite) never touches the package.
function drizzlePglite(client: PGlite, config: { schema: typeof schema }) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/pglite") as typeof import("drizzle-orm/pglite");
  return drizzle(client, config);
}

async function openPglite(target: string): Promise<PGlite> {
  refusePgliteInProduction();
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { PGlite } = await import("@electric-sql/pglite");

  let pg: PGlite;
  if (target === "memory") {
    pg = new PGlite();
  } else {
    const dir = path.resolve(target);
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    pg = new PGlite(dir);
  }

  // Apply drizzle/*.sql in filename order, each once (tracked, so a data dir survives restarts).
  await pg.exec(`create table if not exists "__pglite_migrations" ("name" text primary key, "applied_at" timestamptz not null default now())`);
  const done = new Set((await pg.query<{ name: string }>(`select name from "__pglite_migrations"`)).rows.map((r) => r.name));
  const migrationsDir = path.join(process.cwd(), "drizzle");
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    if (done.has(file)) continue;
    const body = fs.readFileSync(path.join(migrationsDir, file), "utf8").replaceAll("--> statement-breakpoint", "");
    try {
      await pg.exec(body);
      await pg.query(`insert into "__pglite_migrations" (name) values ($1)`, [file]);
    } catch (err) {
      await pg.exec("rollback"); // a migration's own BEGIN may still be open (aborted)
      throw new Error(`pglite: applying drizzle/${file} failed: ${(err as Error).message}`);
    }
  }
  return pg;
}
