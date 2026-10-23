import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const applicationsMigrationPath = join(
  process.cwd(),
  "supabase/migrations/20261015000000_create_applications.sql",
);
const followupsMigrationPath = join(
  process.cwd(),
  "supabase/migrations/20261021000000_add_application_followups.sql",
);
const contactsMigrationPath = join(
  process.cwd(),
  "supabase/migrations/20261021010000_create_contacts.sql",
);
const resumeReferencesMigrationPath = join(
  process.cwd(),
  "supabase/migrations/20261021020000_create_resume_references.sql",
);

const OWNER_A = "11111111-1111-1111-1111-111111111111";
const OWNER_B = "22222222-2222-2222-2222-222222222222";
const MISSING_APPLICATION_ID = "99999999-9999-4999-8999-999999999999";
const MIXED_HASH = "aB".repeat(32);

type DbRow = Record<string, unknown>;
type DbError = { code?: string; constraint?: string; message?: string };

const errorCode = (error: unknown): string | undefined =>
  (error as DbError | undefined)?.code;
const errorConstraint = (error: unknown): string | undefined =>
  (error as DbError | undefined)?.constraint;

const capture = async (run: () => Promise<unknown>): Promise<DbError | null> => {
  try {
    await run();
    return null;
  } catch (error) {
    return error as DbError;
  }
};

const expectSqlState = async (
  run: () => Promise<unknown>,
  code: string,
  constraint?: string,
): Promise<DbError> => {
  const error = await capture(run);
  expect(error, "expected the database to reject this statement").not.toBeNull();
  expect(errorCode(error)).toBe(code);
  if (constraint) expect(errorConstraint(error)).toBe(constraint);
  return error!;
};

const readMigration = (path: string): string =>
  existsSync(path) ? readFileSync(path, "utf8") : "";

async function createFixture(resumeReferencesMigration: string) {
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
  await db.exec(readFileSync(applicationsMigrationPath, "utf8"));
  await db.exec(readFileSync(followupsMigrationPath, "utf8"));
  await db.exec(readFileSync(contactsMigrationPath, "utf8"));
  // When Phase 2 has not created the migration yet, the harness applies a
  // no-op so the schema assertions below fail for the real reason (an absent
  // table/RLS/FK), not merely because a fixture file could not be read.
  await db.exec(
    resumeReferencesMigration.trim()
      ? resumeReferencesMigration
      : "-- resume_references migration is absent in this phase",
  );
  await db.query("INSERT INTO auth.users (id) VALUES ($1), ($2)", [
    OWNER_A,
    OWNER_B,
  ]);
  return db;
}

describe("resume references migration (in-memory PGlite, not hosted verification)", () => {
  let db: PGlite;
  let resumeReferencesMigration = "";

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

  const expectTable = async () => {
    const table = await db.query<DbRow>(
      `SELECT c.oid
       FROM pg_class c
       WHERE c.oid = to_regclass('public.resume_references')`,
    );
    expect(
      table.rows,
      "the resume_references migration must create public.resume_references",
    ).toHaveLength(1);
  };

  const insertApplication = async (
    owner: string,
    company = "Aurora",
    role = "Designer",
  ): Promise<string> => {
    const result = await db.query<DbRow>(
      "INSERT INTO public.applications (owner_id, company, role, stage) VALUES ($1, $2, $3, 'saved') RETURNING id",
      [owner, company, role],
    );
    return String(result.rows[0].id);
  };

  const insertReference = async (
    owner: string,
    applicationId: string,
    options: {
      versionKey?: string;
      sourceSha256?: string | null;
      rationale?: string;
    } = {},
  ): Promise<DbRow> => {
    const columns = ["owner_id", "application_id", "version_key"];
    const values: unknown[] = [
      owner,
      applicationId,
      options.versionKey ?? "v1",
    ];

    if (Object.prototype.hasOwnProperty.call(options, "sourceSha256")) {
      columns.push("source_sha256");
      values.push(options.sourceSha256);
    }
    if (Object.prototype.hasOwnProperty.call(options, "rationale")) {
      columns.push("rationale");
      values.push(options.rationale);
    }

    const placeholders = values.map((_, index) => `$${index + 1}`).join(", ");
    const result = await db.query<DbRow>(
      `INSERT INTO public.resume_references (${columns.join(", ")})
       VALUES (${placeholders}) RETURNING *`,
      values,
    );
    return result.rows[0];
  };

  beforeAll(async () => {
    resumeReferencesMigration = readMigration(resumeReferencesMigrationPath);
    db = await createFixture(resumeReferencesMigration);
  });

  beforeEach(async () => {
    await db.exec("RESET ROLE; RESET request.jwt.claim.sub;");
    const table = await db.query<DbRow>(
      "SELECT to_regclass('public.resume_references') AS reference_table",
    );
    if (table.rows[0]?.reference_table) {
      await db.exec("DELETE FROM public.resume_references;");
    }
    await db.exec("DELETE FROM public.contacts; DELETE FROM public.applications;");
  });

  afterAll(async () => {
    await db?.close();
  });

  it("creates the metadata table with required columns, defaults, and nullability", async () => {
    await expectTable();

    const columns = await db.query<DbRow>(
      `SELECT column_name, data_type, is_nullable, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'resume_references'
       ORDER BY ordinal_position`,
    );
    expect(columns.rows.map((row) => row.column_name)).toEqual([
      "id",
      "owner_id",
      "application_id",
      "version_key",
      "source_sha256",
      "rationale",
      "created_at",
    ]);

    const byName = new Map(
      columns.rows.map((row) => [String(row.column_name), row]),
    );
    expect(byName.get("id")).toMatchObject({
      data_type: "uuid",
      is_nullable: "NO",
    });
    expect(String(byName.get("id")?.column_default ?? "")).toContain(
      "gen_random_uuid",
    );
    expect(byName.get("owner_id")).toMatchObject({
      data_type: "uuid",
      is_nullable: "NO",
    });
    expect(byName.get("application_id")).toMatchObject({
      data_type: "uuid",
      is_nullable: "NO",
    });
    expect(byName.get("version_key")).toMatchObject({
      data_type: "text",
      is_nullable: "NO",
    });
    expect(byName.get("source_sha256")).toMatchObject({
      data_type: "text",
      is_nullable: "YES",
    });
    expect(byName.get("source_sha256")?.column_default).toBeNull();
    expect(byName.get("rationale")).toMatchObject({
      data_type: "text",
      is_nullable: "NO",
    });
    expect(String(byName.get("rationale")?.column_default ?? "")).toContain("''");
    expect(byName.get("created_at")).toMatchObject({
      data_type: "timestamp with time zone",
      is_nullable: "NO",
    });
    expect(String(byName.get("created_at")?.column_default ?? "")).toContain(
      "now()",
    );
  });

  it("forces owner-only RLS with SELECT/INSERT/DELETE grants and no UPDATE path", async () => {
    await expectTable();

    const rls = await db.query<DbRow>(
      "SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE oid = 'public.resume_references'::regclass",
    );
    expect(rls.rows[0]).toMatchObject({
      relrowsecurity: true,
      relforcerowsecurity: true,
    });

    const policies = await db.query<DbRow>(
      `SELECT policyname, cmd, roles::text AS roles, qual, with_check
       FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'resume_references'
       ORDER BY policyname`,
    );
    expect(policies.rows.map((row) => row.policyname)).toEqual([
      "resume_references_delete_own",
      "resume_references_insert_own",
      "resume_references_select_own",
    ]);
    expect(policies.rows).toHaveLength(3);

    const byCommand = new Map(
      policies.rows.map((row) => [String(row.cmd), row]),
    );
    expect([...byCommand.keys()].sort()).toEqual([
      "DELETE",
      "INSERT",
      "SELECT",
    ]);
    expect(byCommand.has("UPDATE")).toBe(false);

    for (const command of ["SELECT", "INSERT", "DELETE"]) {
      const policy = byCommand.get(command);
      expect(String(policy?.roles ?? ""), command).toContain("authenticated");
      expect(String(policy?.roles ?? ""), command).not.toContain("anon");
    }

    const selectPolicy = byCommand.get("SELECT");
    expect(String(selectPolicy?.qual ?? "")).toContain("auth.uid()");
    expect(String(selectPolicy?.qual ?? "")).toContain("owner_id");

    const insertPolicy = byCommand.get("INSERT");
    expect(String(insertPolicy?.with_check ?? "")).toContain("auth.uid()");
    expect(String(insertPolicy?.with_check ?? "")).toContain("owner_id");

    const deletePolicy = byCommand.get("DELETE");
    expect(String(deletePolicy?.qual ?? "")).toContain("auth.uid()");
    expect(String(deletePolicy?.qual ?? "")).toContain("owner_id");

    for (const privilege of ["SELECT", "INSERT", "DELETE"]) {
      const grants = await db.query<DbRow>(
        `SELECT has_table_privilege('anon', 'public.resume_references', $1) AS anon,
                has_table_privilege('authenticated', 'public.resume_references', $1) AS authenticated`,
        [privilege],
      );
      expect(grants.rows[0], privilege).toEqual({
        anon: false,
        authenticated: true,
      });
    }

    const update = await db.query<DbRow>(
      `SELECT has_table_privilege('anon', 'public.resume_references', 'UPDATE') AS anon,
              has_table_privilege('authenticated', 'public.resume_references', 'UPDATE') AS authenticated`,
    );
    expect(update.rows[0]).toEqual({ anon: false, authenticated: false });

    for (const privilege of ["TRUNCATE", "REFERENCES", "TRIGGER"]) {
      const grants = await db.query<DbRow>(
        "SELECT has_table_privilege('authenticated', 'public.resume_references', $1) AS allowed",
        [privilege],
      );
      expect(grants.rows[0].allowed, privilege).toBe(false);
    }

    const publicGrants = await db.query<DbRow>(
      `SELECT count(*)::int AS n
       FROM pg_class c
       CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
       WHERE c.oid = 'public.resume_references'::regclass AND a.grantee = 0`,
    );
    expect(publicGrants.rows[0].n).toBe(0);
  });

  it("adds a composite application FK with cascade without duplicating the existing unique key", async () => {
    await expectTable();

    const foreignKeys = await db.query<DbRow>(
      `SELECT c.conname,
              c.confdeltype,
              c.confrelid::regclass::text AS referenced_table,
              (SELECT array_agg(a.attname ORDER BY k.ordinality)
                 FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ordinality)
                 JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum) AS columns,
              (SELECT array_agg(a.attname ORDER BY k.ordinality)
                 FROM unnest(c.confkey) WITH ORDINALITY k(attnum, ordinality)
                 JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.attnum) AS referenced_columns,
              (SELECT array_agg(a.attname ORDER BY k.ordinality)
                 FROM unnest(c.confdelsetcols) WITH ORDINALITY k(attnum, ordinality)
                 JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum) AS delete_set_columns
       FROM pg_constraint c
       WHERE c.conrelid = 'public.resume_references'::regclass AND c.contype = 'f'`,
    );
    const composite = foreignKeys.rows.find(
      (row) =>
        JSON.stringify(row.columns) ===
        JSON.stringify(["application_id", "owner_id"]),
    );
    expect(composite).toBeTruthy();
    expect(composite).toMatchObject({
      confdeltype: "c",
      referenced_columns: ["id", "owner_id"],
    });
    expect(String(composite?.referenced_table)).toContain("applications");
    expect(composite?.delete_set_columns ?? []).toEqual([]);

    const unique = await db.query<DbRow>(
      `SELECT c.conname,
              array_agg(a.attname ORDER BY k.ordinality) AS columns
       FROM pg_constraint c
       JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS k(attnum, ordinality) ON true
       JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
       WHERE c.conrelid = 'public.applications'::regclass AND c.contype = 'u'
       GROUP BY c.conname
       ORDER BY c.conname`,
    );
    const applicationOwnerKey = unique.rows.filter(
      (row) =>
        JSON.stringify(row.columns) === JSON.stringify(["id", "owner_id"]),
    );
    expect(applicationOwnerKey).toHaveLength(1);
  });

  it("keeps existing application, contact, and follow-up constraints and policies intact", async () => {
    await expectTable();

    const applicationPolicies = await db.query<DbRow>(
      `SELECT policyname FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'applications'
       ORDER BY policyname`,
    );
    expect(applicationPolicies.rows.map((row) => row.policyname)).toEqual([
      "applications_delete_own",
      "applications_insert_own",
      "applications_select_own",
      "applications_update_own",
    ]);

    const contactPolicies = await db.query<DbRow>(
      `SELECT policyname FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'contacts'
       ORDER BY policyname`,
    );
    expect(contactPolicies.rows.map((row) => row.policyname)).toEqual([
      "contacts_delete_own",
      "contacts_insert_own",
      "contacts_select_own",
      "contacts_update_own",
    ]);

    const followUpColumns = await db.query<DbRow>(
      `SELECT column_name, is_nullable
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'applications'
         AND column_name IN ('follow_up_date', 'follow_up_completed')
       ORDER BY column_name`,
    );
    expect(followUpColumns.rows).toEqual([
      expect.objectContaining({
        column_name: "follow_up_completed",
        is_nullable: "NO",
      }),
      expect.objectContaining({
        column_name: "follow_up_date",
        is_nullable: "YES",
      }),
    ]);

    const followUpConstraint = await db.query<DbRow>(
      `SELECT conname FROM pg_constraint
       WHERE conrelid = 'public.applications'::regclass
         AND conname = 'applications_follow_up_completed_requires_date'`,
    );
    expect(followUpConstraint.rows).toHaveLength(1);

    const contactForeignKey = await db.query<DbRow>(
      `SELECT c.confdeltype,
              (SELECT array_agg(a.attname ORDER BY k.ordinality)
                 FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ordinality)
                 JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum) AS columns
       FROM pg_constraint c
       WHERE c.conrelid = 'public.contacts'::regclass
         AND c.contype = 'f'
         AND array_length(c.conkey, 1) = 2`,
    );
    expect(contactForeignKey.rows).toHaveLength(1);
    expect(contactForeignKey.rows[0]).toMatchObject({
      confdeltype: "n",
      columns: ["application_id", "owner_id"],
    });
  });

  it("denies updates and adds no triggers or security-definer helper functions", async () => {
    await expectTable();
    const applicationA = await insertApplication(OWNER_A);
    await asRole("authenticated", OWNER_A);
    const reference = await insertReference(OWNER_A, applicationA, {
      versionKey: "Release-2026.v1:Final",
      sourceSha256: MIXED_HASH,
      rationale: "Reviewed packaging",
    });

    await expectSqlState(
      () =>
        db.query(
          "UPDATE public.resume_references SET version_key = 'v2' WHERE id = $1 RETURNING id",
          [reference.id],
        ),
      "42501",
    );
    await expectSqlState(
      () =>
        db.query(
          "UPDATE public.resume_references SET owner_id = $1 WHERE id = $2 RETURNING id",
          [OWNER_B, reference.id],
        ),
      "42501",
    );

    const unchanged = await db.query<DbRow>(
      "SELECT * FROM public.resume_references WHERE id = $1",
      [reference.id],
    );
    expect(unchanged.rows).toHaveLength(1);
    expect(unchanged.rows[0]).toMatchObject({
      owner_id: OWNER_A,
      version_key: "Release-2026.v1:Final",
      source_sha256: MIXED_HASH,
    });

    const triggers = await db.query<DbRow>(
      `SELECT tgname FROM pg_trigger
       WHERE tgrelid = 'public.resume_references'::regclass AND NOT tgisinternal
       ORDER BY tgname`,
    );
    expect(triggers.rows).toEqual([]);

    const securityDefiners = await db.query<DbRow>(
      `SELECT p.proname
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'
         AND p.proname LIKE 'resume_references%'
         AND p.prosecdef`,
    );
    expect(securityDefiners.rows).toEqual([]);
    await resetRole();
  });

  it("lets each owner append, list, and delete only their own reference history", async () => {
    await expectTable();
    const applicationA = await insertApplication(OWNER_A, "Aurora", "Designer");
    const applicationB = await insertApplication(
      OWNER_B,
      "Imaginary Labs",
      "Moon Engineer",
    );

    await asRole("authenticated", OWNER_A);
    const first = await insertReference(OWNER_A, applicationA, {
      versionKey: "Release-2026.v1:Final",
      sourceSha256: MIXED_HASH,
      rationale: "Reviewed packaging",
    });
    const second = await insertReference(OWNER_A, applicationA, {
      versionKey: "draft-2",
    });
    expect(first).toMatchObject({
      owner_id: OWNER_A,
      application_id: applicationA,
      version_key: "Release-2026.v1:Final",
      source_sha256: MIXED_HASH,
      rationale: "Reviewed packaging",
    });
    expect(second).toMatchObject({
      owner_id: OWNER_A,
      application_id: applicationA,
      version_key: "draft-2",
      source_sha256: null,
      rationale: "",
    });
    expect(second.created_at).toBeTruthy();

    const historyA = await db.query<DbRow>(
      "SELECT id FROM public.resume_references WHERE application_id = $1",
      [applicationA],
    );
    expect(historyA.rows).toHaveLength(2);

    await asRole("authenticated", OWNER_B);
    const ownerB = await insertReference(OWNER_B, applicationB, {
      versionKey: "Owner-B-Only",
      rationale: "Owner B note",
    });
    const historyB = await db.query<DbRow>(
      "SELECT id FROM public.resume_references",
    );
    expect(historyB.rows.map((row) => row.id)).toEqual([ownerB.id]);
    expect(
      (
        await db.query("SELECT id FROM public.resume_references WHERE id = $1", [
          first.id,
        ])
      ).rows,
    ).toHaveLength(0);
    expect(
      (
        await db.query(
          "DELETE FROM public.resume_references WHERE id = $1 RETURNING id",
          [first.id],
        )
      ).rows,
    ).toHaveLength(0);

    await asRole("authenticated", OWNER_A);
    expect(
      (
        await db.query("SELECT id FROM public.resume_references WHERE id = $1", [
          first.id,
        ])
      ).rows,
    ).toHaveLength(1);
    expect(
      (
        await db.query(
          "DELETE FROM public.resume_references WHERE id = $1 RETURNING id",
          [second.id],
        )
      ).rows,
    ).toHaveLength(1);
    expect(
      (
        await db.query<DbRow>(
          "SELECT id FROM public.resume_references WHERE application_id = $1",
          [applicationA],
        )
      ).rows.map((row) => row.id),
    ).toEqual([first.id]);

    const third = await insertReference(OWNER_A, applicationA, {
      versionKey: "third",
    });
    const appended = await db.query<DbRow>(
      "SELECT id FROM public.resume_references WHERE application_id = $1",
      [applicationA],
    );
    expect(appended.rows.map((row) => row.id).sort()).toEqual(
      [first.id, third.id].sort(),
    );

    await asRole("authenticated", OWNER_B);
    expect(
      (
        await db.query("SELECT id FROM public.resume_references WHERE id = $1", [
          ownerB.id,
        ])
      ).rows,
    ).toHaveLength(1);
    await resetRole();
  });

  it("denies anonymous select, insert, update, and delete", async () => {
    await expectTable();
    const applicationA = await insertApplication(OWNER_A);
    await asRole("anon");

    await expectSqlState(
      () => db.query("SELECT id FROM public.resume_references"),
      "42501",
    );
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.resume_references (owner_id, application_id, version_key) VALUES ($1, $2, 'v1')",
          [OWNER_A, applicationA],
        ),
      "42501",
    );
    await expectSqlState(
      () =>
        db.query(
          "UPDATE public.resume_references SET version_key = 'v2'",
        ),
      "42501",
    );
    await expectSqlState(
      () => db.query("DELETE FROM public.resume_references"),
      "42501",
    );

    await resetRole();
  });

  it("rejects forged owners, reassignment, and silent rewrites", async () => {
    await expectTable();
    const applicationA = await insertApplication(OWNER_A);
    const applicationB = await insertApplication(OWNER_B);

    await asRole("authenticated", OWNER_A);
    const reference = await insertReference(OWNER_A, applicationA, {
      versionKey: "Owner-A-Key",
    });

    await asRole("authenticated", OWNER_B);
    for (const applicationId of [applicationA, applicationB]) {
      await expectSqlState(
        () =>
          db.query(
            "INSERT INTO public.resume_references (owner_id, application_id, version_key) VALUES ($1, $2, 'forged')",
            [OWNER_A, applicationId],
          ),
        "42501",
      );
    }
    await expectSqlState(
      () =>
        db.query(
          "UPDATE public.resume_references SET owner_id = $1 WHERE id = $2",
          [OWNER_A, reference.id],
        ),
      "42501",
    );

    await asRole("authenticated", OWNER_A);
    await expectSqlState(
      () =>
        db.query(
          "UPDATE public.resume_references SET owner_id = $1 WHERE id = $2",
          [OWNER_B, reference.id],
        ),
      "42501",
    );
    await expectSqlState(
      () =>
        db.query(
          "UPDATE public.resume_references SET version_key = 'rewritten' WHERE id = $1",
          [reference.id],
        ),
      "42501",
    );

    const unchanged = await db.query<DbRow>(
      "SELECT * FROM public.resume_references WHERE id = $1",
      [reference.id],
    );
    expect(unchanged.rows).toHaveLength(1);
    expect(unchanged.rows[0]).toMatchObject({
      owner_id: OWNER_A,
      version_key: "Owner-A-Key",
    });
    await resetRole();
  });

  it("rejects foreign-owned and nonexistent application links equally", async () => {
    await expectTable();
    const applicationA = await insertApplication(OWNER_A);
    const applicationB = await insertApplication(OWNER_B);

    const fk = await db.query<DbRow>(
      `SELECT conname FROM pg_constraint
       WHERE conrelid = 'public.resume_references'::regclass
         AND contype = 'f'
         AND array_length(conkey, 1) = 2`,
    );
    const fkName = String(fk.rows[0]?.conname ?? "");
    expect(fkName).toBeTruthy();

    await asRole("authenticated", OWNER_B);
    for (const applicationId of [applicationA, MISSING_APPLICATION_ID]) {
      await expectSqlState(
        () =>
          db.query(
            "INSERT INTO public.resume_references (owner_id, application_id, version_key) VALUES ($1, $2, 'foreign')",
            [OWNER_B, applicationId],
          ),
        "23503",
        fkName,
      );
    }

    await asRole("authenticated", OWNER_A);
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.resume_references (owner_id, application_id, version_key) VALUES ($1, $2, 'foreign')",
          [OWNER_A, applicationB],
        ),
      "23503",
      fkName,
    );

    const own = await insertReference(OWNER_A, applicationA, {
      versionKey: "own",
    });
    expect(own.application_id).toBe(applicationA);
    await resetRole();
  });

  it("cascades exactly when an application is deleted and preserves other owners' history", async () => {
    await expectTable();
    const applicationA1 = await insertApplication(OWNER_A, "Aurora", "Designer");
    const applicationA2 = await insertApplication(OWNER_A, "Aurora", "Engineer");
    const applicationB1 = await insertApplication(
      OWNER_B,
      "Imaginary Labs",
      "Moon Engineer",
    );

    await asRole("authenticated", OWNER_A);
    const first = await insertReference(OWNER_A, applicationA1, {
      versionKey: "first",
    });
    const second = await insertReference(OWNER_A, applicationA1, {
      versionKey: "second",
    });
    const otherApplication = await insertReference(OWNER_A, applicationA2, {
      versionKey: "other-application",
    });

    await asRole("authenticated", OWNER_B);
    const ownerB = await insertReference(OWNER_B, applicationB1, {
      versionKey: "owner-b",
    });

    await asRole("authenticated", OWNER_A);
    const deleted = await db.query<DbRow>(
      "DELETE FROM public.applications WHERE id = $1 RETURNING id",
      [applicationA1],
    );
    expect(deleted.rows).toHaveLength(1);
    for (const id of [first.id, second.id]) {
      expect(
        (
          await db.query(
            "SELECT id FROM public.resume_references WHERE id = $1",
            [id],
          )
        ).rows,
      ).toHaveLength(0);
    }
    expect(
      (
        await db.query("SELECT id FROM public.resume_references WHERE id = $1", [
          otherApplication.id,
        ])
      ).rows,
    ).toHaveLength(1);

    await asRole("authenticated", OWNER_B);
    expect(
      (
        await db.query("SELECT id FROM public.resume_references WHERE id = $1", [
          ownerB.id,
        ])
      ).rows,
    ).toHaveLength(1);

    await asRole("authenticated", OWNER_A);
    await db.query("DELETE FROM public.applications WHERE id = $1", [
      applicationA2,
    ]);
    expect(
      (
        await db.query("SELECT id FROM public.resume_references WHERE id = $1", [
          otherApplication.id,
        ])
      ).rows,
    ).toHaveLength(0);

    await asRole("authenticated", OWNER_B);
    expect(
      (
        await db.query("SELECT id FROM public.resume_references WHERE id = $1", [
          ownerB.id,
        ])
      ).rows,
    ).toHaveLength(1);
    await resetRole();
  });

  it("enforces strict version keys, exact SHA-256 shape, rationale limits, and required fields", async () => {
    await expectTable();
    const applicationA = await insertApplication(OWNER_A);
    await asRole("authenticated", OWNER_A);

    for (const versionKey of [
      "",
      "   ",
      " leading",
      "trailing ",
      ".hidden",
      "-leading",
      ":leading",
      "_leading",
      "bad key",
      "bad/key",
      "bad\\key",
      "https://example.com/resume",
      "resume?version=1",
      "a".repeat(121),
    ]) {
      await expectSqlState(
        () =>
          db.query(
            "INSERT INTO public.resume_references (owner_id, application_id, version_key) VALUES ($1, $2, $3)",
            [OWNER_A, applicationA, versionKey],
          ),
        "23514",
        "resume_references_version_key_check",
      );
    }

    const boundary = await insertReference(OWNER_A, applicationA, {
      versionKey: "a".repeat(120),
    });
    expect(boundary.version_key).toBe("a".repeat(120));

    const literal = await insertReference(OWNER_A, applicationA, {
      versionKey: "Release-2026.v1:Final",
      rationale: "",
    });
    expect(literal.version_key).toBe("Release-2026.v1:Final");
    expect(literal.rationale).toBe("");

    for (const sourceSha256 of [
      "",
      "a".repeat(63),
      "a".repeat(65),
      "g".repeat(64),
      ` ${"a".repeat(64)} `,
    ]) {
      await expectSqlState(
        () =>
          db.query(
            "INSERT INTO public.resume_references (owner_id, application_id, version_key, source_sha256) VALUES ($1, $2, 'hash-check', $3)",
            [OWNER_A, applicationA, sourceSha256],
          ),
        "23514",
        "resume_references_source_sha256_check",
      );
    }

    const mixedHash = await insertReference(OWNER_A, applicationA, {
      versionKey: "hash-ok",
      sourceSha256: MIXED_HASH,
    });
    expect(mixedHash.source_sha256).toBe(MIXED_HASH);

    const maxRationale = await insertReference(OWNER_A, applicationA, {
      versionKey: "rationale-max",
      rationale: "r".repeat(2000),
    });
    expect(maxRationale.rationale).toBe("r".repeat(2000));
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.resume_references (owner_id, application_id, version_key, rationale) VALUES ($1, $2, 'rationale-too-long', $3)",
          [OWNER_A, applicationA, "r".repeat(2001)],
        ),
      "23514",
      "resume_references_rationale_check",
    );

    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.resume_references (owner_id, application_id, version_key, rationale) VALUES ($1, $2, 'null-rationale', NULL)",
          [OWNER_A, applicationA],
        ),
      "23502",
    );
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.resume_references (owner_id, application_id, version_key) VALUES ($1, NULL, 'null-application')",
          [OWNER_A],
        ),
      "23502",
    );
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.resume_references (owner_id, application_id, version_key) VALUES ($1, $2, NULL)",
          [OWNER_A, applicationA],
        ),
      "23502",
    );

    await resetRole();
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.resume_references (owner_id, application_id, version_key) VALUES (NULL, $1, 'null-owner')",
          [applicationA],
        ),
      "23502",
    );
  });
});
