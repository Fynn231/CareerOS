import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const baseMigration = readFileSync(
  join(process.cwd(), "supabase/migrations/20261015000000_create_applications.sql"),
  "utf8",
);
const followUpMigration = readFileSync(
  join(process.cwd(), "supabase/migrations/20261021000000_add_application_followups.sql"),
  "utf8",
);

type DbRow = Record<string, unknown>;
type DbError = { code?: string; constraint?: string; message?: string };

const errorCode = (error: unknown): string | undefined => (error as DbError | undefined)?.code;
const errorConstraint = (error: unknown): string | undefined =>
  (error as DbError | undefined)?.constraint;
// PGlite's default date parser returns a JS Date; compare date-only text instead.
const dateOnly = (value: unknown): string =>
  value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);

async function createFixture() {
  const db = new PGlite();
  await db.exec("CREATE SCHEMA auth;");
  await db.exec("CREATE TABLE auth.users (id uuid primary key);");
  await db.exec(`
    CREATE OR REPLACE FUNCTION auth.uid()
    RETURNS uuid
    LANGUAGE sql
    STABLE
    AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `);
  await db.exec("CREATE ROLE anon NOLOGIN;");
  await db.exec("CREATE ROLE authenticated NOLOGIN;");
  await db.exec(baseMigration);
  await db.exec(followUpMigration);
  await db.query("INSERT INTO auth.users (id) VALUES ($1), ($2)", [
    "11111111-1111-1111-1111-111111111111",
    "22222222-2222-2222-2222-222222222222",
  ]);
  return db;
}

describe("follow-up migration (in-memory PGlite, not hosted verification)", () => {
  let db: PGlite;
  const ownerA = "11111111-1111-1111-1111-111111111111";
  const ownerB = "22222222-2222-2222-2222-222222222222";

  const asRole = async (role: "anon" | "authenticated", subject?: string) => {
    await db.exec("RESET ROLE;");
    await db.exec(`SET ROLE ${role};`);
    if (subject) await db.exec(`SET request.jwt.claim.sub = '${subject}';`);
    else await db.exec("RESET request.jwt.claim.sub;");
  };
  const resetRole = async () => {
    await db.exec("RESET ROLE;");
    await db.exec("RESET request.jwt.claim.sub;");
  };
  const insertOwned = async (owner: string, company = "Fictional Aurora") =>
    (
      await db.query<DbRow>(
        "INSERT INTO public.applications (owner_id, company, role, stage) VALUES ($1, $2, 'Designer', 'saved') RETURNING *",
        [owner, company],
      )
    ).rows[0];

  beforeAll(async () => { db = await createFixture(); });
  afterAll(async () => { await db?.close(); });

  it("adds nullable date and nonnull false completion without disturbing legacy columns", async () => {
    const columns = await db.query<DbRow>(
      "SELECT column_name, is_nullable, column_default, data_type FROM information_schema.columns WHERE table_name = 'applications' AND column_name IN ('follow_up_date', 'follow_up_completed') ORDER BY column_name",
    );
    expect(columns.rows).toEqual([
      expect.objectContaining({ column_name: "follow_up_completed", is_nullable: "NO", data_type: "boolean" }),
      expect.objectContaining({ column_name: "follow_up_date", is_nullable: "YES", data_type: "date" }),
    ]);
    const legacy = await db.query<DbRow>(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'applications' AND column_name IN ('company','role','stage','notes','posting_url','applied_date')",
    );
    expect(legacy.rows).toHaveLength(6);
    const rls = await db.query<DbRow>("SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'applications'");
    expect(rls.rows[0]).toMatchObject({ relrowsecurity: true, relforcerowsecurity: true });
    const policies = await db.query<DbRow>("SELECT polname FROM pg_policy ORDER BY polname");
    expect(policies.rows.map((row) => row.polname)).toEqual([
      "applications_delete_own",
      "applications_insert_own",
      "applications_select_own",
      "applications_update_own",
    ]);
  });

  it("lets an owner schedule, edit, clear, complete, and reopen their follow-up", async () => {
    const row = await insertOwned(ownerA);
    await asRole("authenticated", ownerA);
    await db.query("UPDATE public.applications SET follow_up_date = $1 WHERE id = $2 AND owner_id = $3", ["2026-10-21", row.id, ownerA]);
    let read = await db.query<DbRow>("SELECT follow_up_date, follow_up_completed FROM public.applications WHERE id = $1", [row.id]);
    expect(dateOnly(read.rows[0].follow_up_date)).toBe("2026-10-21");

    await db.query("UPDATE public.applications SET follow_up_date = $1 WHERE id = $2 AND owner_id = $3", ["2026-10-25", row.id, ownerA]);
    read = await db.query<DbRow>("SELECT follow_up_date FROM public.applications WHERE id = $1", [row.id]);
    expect(dateOnly(read.rows[0].follow_up_date)).toBe("2026-10-25");

    await db.query("UPDATE public.applications SET follow_up_date = NULL WHERE id = $1 AND owner_id = $2", [row.id, ownerA]);
    read = await db.query<DbRow>("SELECT follow_up_date, follow_up_completed FROM public.applications WHERE id = $1", [row.id]);
    expect(read.rows[0]).toMatchObject({ follow_up_date: null, follow_up_completed: false });

    await db.query("UPDATE public.applications SET follow_up_date = $1, follow_up_completed = true WHERE id = $2 AND owner_id = $3", ["2026-10-25", row.id, ownerA]);
    read = await db.query<DbRow>("SELECT follow_up_completed FROM public.applications WHERE id = $1", [row.id]);
    expect(read.rows[0].follow_up_completed).toBe(true);

    await db.query("UPDATE public.applications SET follow_up_completed = false WHERE id = $1 AND owner_id = $2", [row.id, ownerA]);
    read = await db.query<DbRow>("SELECT follow_up_date, follow_up_completed FROM public.applications WHERE id = $1", [row.id]);
    expect(read.rows[0].follow_up_completed).toBe(false);
    expect(dateOnly(read.rows[0].follow_up_date)).toBe("2026-10-25");
    await resetRole();
  });

  it("enforces completed requires date at the database invariant", async () => {
    const row = await insertOwned(ownerA, "Invariant Corp");
    await asRole("authenticated", ownerA);
    let error: unknown;
    try {
      await db.query("UPDATE public.applications SET follow_up_completed = true, follow_up_date = NULL WHERE id = $1", [row.id]);
    } catch (caught) {
      error = caught;
    }
    expect(errorCode(error)).toBe("23514");
    expect(errorConstraint(error)).toBe("applications_follow_up_completed_requires_date");
    await resetRole();
  });

  it("denies owner B schedule/completion changes and leaves owner A originals untouched", async () => {
    const row = await insertOwned(ownerA, "Isolation Corp");
    await asRole("authenticated", ownerA);
    await db.query("UPDATE public.applications SET follow_up_date = $1 WHERE id = $2", ["2026-10-21", row.id]);
    await resetRole();

    await asRole("authenticated", ownerB);
    const ownB = await insertOwned(ownerB, "Owner B control");
    await db.query("UPDATE public.applications SET follow_up_date = '2026-10-22' WHERE id = $1", [ownB.id]);
    expect((await db.query("SELECT id FROM public.applications WHERE id = $1", [ownB.id])).rows).toHaveLength(1);
    expect((await db.query("SELECT id FROM public.applications WHERE id = $1", [row.id])).rows).toHaveLength(0);
    const update = await db.query(
      "UPDATE public.applications SET follow_up_date = '2026-12-31', follow_up_completed = true WHERE id = $1 RETURNING id",
      [row.id],
    );
    expect(update.rows).toHaveLength(0);
    const forgedInsert = await db.query(
      "INSERT INTO public.applications (owner_id, company, role, stage, follow_up_date) VALUES ($1, 'Forged', 'Engineer', 'saved', '2026-12-31')",
      [ownerA],
    ).catch((error: unknown) => error);
    expect(errorCode(forgedInsert)).toBe("42501");
    await resetRole();

    await asRole("authenticated", ownerA);
    const unchanged = await db.query<DbRow>("SELECT follow_up_date, follow_up_completed FROM public.applications WHERE id = $1", [row.id]);
    expect(unchanged.rows[0].follow_up_completed).toBe(false);
    expect(dateOnly(unchanged.rows[0].follow_up_date)).toBe("2026-10-21");
    await resetRole();
  });

  it("denies anonymous follow-up access", async () => {
    await asRole("anon");
    let error: unknown;
    try {
      await db.query("SELECT follow_up_date, follow_up_completed FROM public.applications");
    } catch (caught) {
      error = caught;
    }
    expect(errorCode(error)).toBe("42501");
    error = undefined;
    try {
      await db.query("UPDATE public.applications SET follow_up_completed = true WHERE true");
    } catch (caught2) {
      error = caught2;
    }
    expect(errorCode(error)).toBe("42501");
    await resetRole();
  });
});
