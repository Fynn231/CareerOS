import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const applicationsMigrationPath = join(
  process.cwd(),
  "supabase/migrations/20261015000000_create_applications.sql",
);
const contactsMigrationPath = join(
  process.cwd(),
  "supabase/migrations/20261021010000_create_contacts.sql",
);

const OWNER_A = "11111111-1111-1111-1111-111111111111";
const OWNER_B = "22222222-2222-2222-2222-222222222222";
const MISSING_APPLICATION_ID = "99999999-9999-4999-8999-999999999999";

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

async function createFixture(contactsMigration: string) {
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
  await db.exec(contactsMigration);
  await db.query("INSERT INTO auth.users (id) VALUES ($1), ($2)", [
    OWNER_A,
    OWNER_B,
  ]);
  return db;
}

describe("contacts migration (in-memory PGlite, not hosted verification)", () => {
  let db: PGlite;
  let contactsMigration = "";
  let fkName = "";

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

  const insertContact = async (
    owner: string,
    name = "Ada Lovelace",
    applicationId: string | null = null,
  ): Promise<DbRow> => {
    const result = await db.query<DbRow>(
      `INSERT INTO public.contacts (owner_id, name, company, email, notes, application_id)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [
        owner,
        name,
        "Analytical Engines",
        "ada@example.com",
        "Met at conference",
        applicationId,
      ],
    );
    return result.rows[0];
  };

  beforeAll(async () => {
    contactsMigration = readFileSync(contactsMigrationPath, "utf8");
    db = await createFixture(contactsMigration);
    const fk = await db.query<DbRow>(
      `SELECT conname FROM pg_constraint
       WHERE conrelid = 'public.contacts'::regclass
         AND contype = 'f'
         AND array_length(conkey, 1) = 2`,
    );
    fkName = String(fk.rows[0]?.conname ?? "");
  });

  beforeEach(async () => {
    await db.exec("RESET ROLE; RESET request.jwt.claim.sub;");
  });

  afterAll(async () => {
    await db?.close();
  });

  it("creates forced RLS with exactly four owner-only CRUD policies and narrow authenticated grants", async () => {
    const rls = await db.query<DbRow>(
      "SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE oid = 'public.contacts'::regclass",
    );
    expect(rls.rows[0]).toMatchObject({
      relrowsecurity: true,
      relforcerowsecurity: true,
    });

    const policies = await db.query<DbRow>(
      `SELECT policyname, cmd, roles::text AS roles, qual, with_check
       FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'contacts'
       ORDER BY policyname`,
    );
    expect(policies.rows.map((row) => row.policyname)).toEqual([
      "contacts_delete_own",
      "contacts_insert_own",
      "contacts_select_own",
      "contacts_update_own",
    ]);
    expect(policies.rows).toHaveLength(4);

    const byCommand = new Map(
      policies.rows.map((row) => [String(row.cmd), row]),
    );
    for (const command of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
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

    const updatePolicy = byCommand.get("UPDATE");
    expect(String(updatePolicy?.qual ?? "")).toContain("auth.uid()");
    expect(String(updatePolicy?.qual ?? "")).toContain("owner_id");
    expect(String(updatePolicy?.with_check ?? "")).toContain("auth.uid()");
    expect(String(updatePolicy?.with_check ?? "")).toContain("owner_id");

    const deletePolicy = byCommand.get("DELETE");
    expect(String(deletePolicy?.qual ?? "")).toContain("auth.uid()");
    expect(String(deletePolicy?.qual ?? "")).toContain("owner_id");

    for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      const grants = await db.query<DbRow>(
        `SELECT has_table_privilege('anon', 'public.contacts', $1) AS anon,
                has_table_privilege('authenticated', 'public.contacts', $1) AS authenticated`,
        [privilege],
      );
      expect(grants.rows[0], privilege).toEqual({
        anon: false,
        authenticated: true,
      });
    }
    for (const privilege of ["TRUNCATE", "REFERENCES", "TRIGGER"]) {
      const grants = await db.query<DbRow>(
        "SELECT has_table_privilege('authenticated', 'public.contacts', $1) AS allowed",
        [privilege],
      );
      expect(grants.rows[0].allowed, privilege).toBe(false);
    }

    const publicGrants = await db.query<DbRow>(
      `SELECT count(*)::int AS n
       FROM pg_class c
       CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
       WHERE c.oid = 'public.contacts'::regclass AND a.grantee = 0`,
    );
    expect(publicGrants.rows[0].n).toBe(0);
  });

  it("adds the composite key without weakening existing application RLS or grants", async () => {
    const rls = await db.query<DbRow>(
      "SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE oid = 'public.applications'::regclass",
    );
    expect(rls.rows[0]).toMatchObject({
      relrowsecurity: true,
      relforcerowsecurity: true,
    });

    const policies = await db.query<DbRow>(
      `SELECT policyname, cmd, roles::text AS roles, qual, with_check
       FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'applications'
       ORDER BY policyname`,
    );
    expect(policies.rows.map((row) => row.policyname)).toEqual([
      "applications_delete_own",
      "applications_insert_own",
      "applications_select_own",
      "applications_update_own",
    ]);
    for (const row of policies.rows) {
      expect(String(row.roles)).toContain("authenticated");
      expect(String(row.roles)).not.toContain("anon");
    }

    for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      const grants = await db.query<DbRow>(
        `SELECT has_table_privilege('anon', 'public.applications', $1) AS anon,
                has_table_privilege('authenticated', 'public.applications', $1) AS authenticated`,
        [privilege],
      );
      expect(grants.rows[0], privilege).toEqual({
        anon: false,
        authenticated: true,
      });
    }
  });

  it("declares unique applications(id, owner_id) and a composite column-list SET NULL foreign key", async () => {
    const unique = await db.query<DbRow>(
      `SELECT c.conname,
              c.contype,
              array_agg(a.attname ORDER BY k.ordinality) AS columns
       FROM pg_constraint c
       JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS k(attnum, ordinality) ON true
       JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
       WHERE c.conrelid = 'public.applications'::regclass AND c.contype = 'u'
       GROUP BY c.conname, c.contype
       ORDER BY c.conname`,
    );
    expect(unique.rows).toContainEqual(
      expect.objectContaining({ columns: ["id", "owner_id"] }),
    );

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
       WHERE c.conrelid = 'public.contacts'::regclass AND c.contype = 'f'`,
    );
    const composite = foreignKeys.rows.find(
      (row) =>
        JSON.stringify(row.columns) ===
        JSON.stringify(["application_id", "owner_id"]),
    );
    expect(composite).toBeTruthy();
    expect(composite).toMatchObject({
      confdeltype: "n",
      referenced_columns: ["id", "owner_id"],
      delete_set_columns: ["application_id"],
    });
    expect(String(composite?.referenced_table)).toContain("applications");
    expect(fkName).toBe(String(composite?.conname));
  });

  it("hardens the timestamp trigger function and revokes execute from exposed roles", async () => {
    const functions = await db.query<DbRow>(
      `SELECT p.prosecdef, p.proconfig,
              pg_get_function_identity_arguments(p.oid) AS args
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'contacts_set_updated_at'`,
    );
    expect(functions.rows).toHaveLength(1);
    const fn = functions.rows[0];
    expect(fn.prosecdef).toBe(false);
    expect(fn.proconfig).toContain("search_path=pg_catalog");
    expect(fn.args).toBe("");

    for (const role of ["anon", "authenticated"]) {
      const grants = await db.query<DbRow>(
        "SELECT has_function_privilege($1, 'public.contacts_set_updated_at()', 'EXECUTE') AS allowed",
        [role],
      );
      expect(grants.rows[0].allowed, role).toBe(false);
    }

    const publicExecute = await db.query<DbRow>(
      `SELECT count(*)::int AS n
       FROM pg_proc p
       CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
       WHERE p.oid = 'public.contacts_set_updated_at()'::regprocedure
         AND a.grantee = 0
         AND a.privilege_type = 'EXECUTE'`,
    );
    expect(publicExecute.rows[0].n).toBe(0);

    const triggers = await db.query<DbRow>(
      "SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.contacts'::regclass AND NOT tgisinternal ORDER BY tgname",
    );
    expect(triggers.rows.map((row) => row.tgname)).toContain(
      "contacts_set_updated_at",
    );
  });

  it("lets each owner create, read, update, and delete their own contacts", async () => {
    const applicationA = await insertApplication(OWNER_A, "Aurora", "Designer");
    await insertApplication(OWNER_B, "Imaginary Labs", "Moon Engineer");

    await asRole("authenticated", OWNER_A);
    const createdA = await db.query<DbRow>(
      `INSERT INTO public.contacts
         (owner_id, name, company, email, notes, application_id, updated_at)
       VALUES ($1, 'Ada Lovelace', 'Analytical Engines', 'ada@example.com',
               'Met at conference', $2, now() - interval '10 minutes')
       RETURNING *`,
      [OWNER_A, applicationA],
    );
    const contactA = createdA.rows[0];

    const selectedA = await db.query<DbRow>(
      "SELECT * FROM public.contacts WHERE id = $1",
      [contactA.id],
    );
    expect(selectedA.rows).toHaveLength(1);
    expect(selectedA.rows[0]).toMatchObject({
      name: "Ada Lovelace",
      owner_id: OWNER_A,
      application_id: applicationA,
    });
    const beforeUpdate = selectedA.rows[0].updated_at;

    await db.query("SELECT pg_sleep(0.02)");
    const updatedA = await db.query<DbRow>(
      `UPDATE public.contacts
       SET name = $1, company = $2, email = $3, notes = $4
       WHERE id = $5
       RETURNING *`,
      [
        "Ada Byron",
        "New Co",
        "ada.byron@example.com",
        "Updated note",
        contactA.id,
      ],
    );
    expect(updatedA.rows).toHaveLength(1);
    expect(updatedA.rows[0]).toMatchObject({
      name: "Ada Byron",
      company: "New Co",
      email: "ada.byron@example.com",
      notes: "Updated note",
      owner_id: OWNER_A,
      application_id: applicationA,
    });
    expect(String(updatedA.rows[0].updated_at)).not.toBe(String(beforeUpdate));
    await resetRole();

    await asRole("authenticated", OWNER_B);
    const createdB = await db.query<DbRow>(
      "INSERT INTO public.contacts (owner_id, name) VALUES ($1, 'Grace Hopper') RETURNING *",
      [OWNER_B],
    );
    expect(
      (
        await db.query("SELECT id FROM public.contacts WHERE id = $1", [
          contactA.id,
        ])
      ).rows,
    ).toHaveLength(0);
    await db.query(
      "UPDATE public.contacts SET notes = $1 WHERE id = $2",
      ["Owner B note", createdB.rows[0].id],
    );
    await db.query("DELETE FROM public.contacts WHERE id = $1", [
      createdB.rows[0].id,
    ]);
    expect(
      (
        await db.query("SELECT id FROM public.contacts WHERE id = $1", [
          createdB.rows[0].id,
        ])
      ).rows,
    ).toHaveLength(0);
    await resetRole();

    await asRole("authenticated", OWNER_A);
    const finalA = await db.query<DbRow>(
      "SELECT * FROM public.contacts WHERE id = $1",
      [contactA.id],
    );
    expect(finalA.rows).toHaveLength(1);
    expect(finalA.rows[0]).toMatchObject({
      name: "Ada Byron",
      owner_id: OWNER_A,
      application_id: applicationA,
    });
    await resetRole();
  });

  it("denies anonymous select, insert, update, and delete", async () => {
    await asRole("anon");

    await expectSqlState(
      () => db.query("SELECT id FROM public.contacts"),
      "42501",
    );
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.contacts (owner_id, name) VALUES ($1, 'Anon')",
          [OWNER_A],
        ),
      "42501",
    );
    await expectSqlState(
      () => db.query("UPDATE public.contacts SET name = 'Anon'"),
      "42501",
    );
    await expectSqlState(
      () => db.query("DELETE FROM public.contacts"),
      "42501",
    );

    await resetRole();
  });

  it("hides cross-owner rows, rejects spoofed owners, and prevents owner reassignment", async () => {
    const contactA = await insertContact(OWNER_A, "Isolation Contact");
    const contactB = await insertContact(OWNER_B, "Owner B Control");

    await asRole("authenticated", OWNER_B);
    expect(
      (
        await db.query("SELECT id FROM public.contacts WHERE id = $1", [
          contactA.id,
        ])
      ).rows,
    ).toHaveLength(0);
    expect(
      (
        await db.query(
          "UPDATE public.contacts SET name = 'stolen' WHERE id = $1 RETURNING id",
          [contactA.id],
        )
      ).rows,
    ).toHaveLength(0);
    expect(
      (
        await db.query("DELETE FROM public.contacts WHERE id = $1 RETURNING id", [
          contactA.id,
        ])
      ).rows,
    ).toHaveLength(0);
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.contacts (owner_id, name) VALUES ($1, 'Forged')",
          [OWNER_A],
        ),
      "42501",
    );
    await expectSqlState(
      () =>
        db.query(
          "UPDATE public.contacts SET owner_id = $1 WHERE id = $2",
          [OWNER_A, contactB.id],
        ),
      "42501",
    );
    await resetRole();

    await asRole("authenticated", OWNER_A);
    await expectSqlState(
      () =>
        db.query(
          "UPDATE public.contacts SET owner_id = $1 WHERE id = $2",
          [OWNER_B, contactA.id],
        ),
      "42501",
    );
    const unchanged = await db.query<DbRow>(
      "SELECT * FROM public.contacts WHERE id = $1",
      [contactA.id],
    );
    expect(unchanged.rows).toHaveLength(1);
    expect(unchanged.rows[0]).toMatchObject({
      name: "Isolation Contact",
      owner_id: OWNER_A,
    });
    await resetRole();
  });

  it("rejects foreign and nonexistent application links equally on insert and update", async () => {
    const applicationA = await insertApplication(OWNER_A, "Aurora", "Designer");
    const applicationB = await insertApplication(
      OWNER_B,
      "Imaginary Labs",
      "Moon Engineer",
    );
    const contactA = await insertContact(OWNER_A, "Linked Contact", applicationA);
    expect(fkName).toBeTruthy();

    await asRole("authenticated", OWNER_B);
    for (const applicationId of [applicationA, MISSING_APPLICATION_ID]) {
      await expectSqlState(
        () =>
          db.query(
            "INSERT INTO public.contacts (owner_id, name, application_id) VALUES ($1, 'Foreign Link', $2)",
            [OWNER_B, applicationId],
          ),
        "23503",
        fkName,
      );
    }

    const contactB = (
      await db.query<DbRow>(
        "INSERT INTO public.contacts (owner_id, name) VALUES ($1, 'Owner B Link') RETURNING *",
        [OWNER_B],
      )
    ).rows[0];
    for (const applicationId of [applicationA, MISSING_APPLICATION_ID]) {
      await expectSqlState(
        () =>
          db.query(
            "UPDATE public.contacts SET application_id = $1 WHERE id = $2 RETURNING id",
            [applicationId, contactB.id],
          ),
        "23503",
        fkName,
      );
    }
    await resetRole();

    await asRole("authenticated", OWNER_A);
    for (const applicationId of [applicationB, MISSING_APPLICATION_ID]) {
      await expectSqlState(
        () =>
          db.query(
            "UPDATE public.contacts SET application_id = $1 WHERE id = $2 RETURNING id",
            [applicationId, contactA.id],
          ),
        "23503",
        fkName,
      );
    }
    const unchanged = await db.query<DbRow>(
      "SELECT application_id FROM public.contacts WHERE id = $1",
      [contactA.id],
    );
    expect(unchanged.rows[0].application_id).toBe(applicationA);
    await resetRole();
  });

  it("preserves the contact and owner when a linked application is deleted", async () => {
    const applicationA = await insertApplication(OWNER_A, "Aurora", "Designer");
    const contact = await insertContact(
      OWNER_A,
      "Persistent Contact",
      applicationA,
    );

    await asRole("authenticated", OWNER_A);
    const deleted = await db.query(
      "DELETE FROM public.applications WHERE id = $1 RETURNING id",
      [applicationA],
    );
    expect(deleted.rows).toHaveLength(1);

    const preserved = await db.query<DbRow>(
      "SELECT * FROM public.contacts WHERE id = $1",
      [contact.id],
    );
    expect(preserved.rows).toHaveLength(1);
    expect(preserved.rows[0]).toMatchObject({
      name: "Persistent Contact",
      company: "Analytical Engines",
      email: "ada@example.com",
      notes: "Met at conference",
      owner_id: OWNER_A,
      application_id: null,
    });
    await resetRole();
  });

  it("enforces the required name and documented optional field limits", async () => {
    await asRole("authenticated", OWNER_A);

    await expectSqlState(
      () =>
        db.query("INSERT INTO public.contacts (owner_id, name) VALUES ($1, $2)", [
          OWNER_A,
          "",
        ]),
      "23514",
      "contacts_name_check",
    );
    await expectSqlState(
      () =>
        db.query("INSERT INTO public.contacts (owner_id, name) VALUES ($1, $2)", [
          OWNER_A,
          "   ",
        ]),
      "23514",
      "contacts_name_check",
    );
    await expectSqlState(
      () =>
        db.query("INSERT INTO public.contacts (owner_id, name) VALUES ($1, $2)", [
          OWNER_A,
          "a".repeat(201),
        ]),
      "23514",
      "contacts_name_check",
    );
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.contacts (owner_id, name, company) VALUES ($1, 'Ada', $2)",
          [OWNER_A, "c".repeat(201)],
        ),
      "23514",
      "contacts_company_check",
    );
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.contacts (owner_id, name, email) VALUES ($1, 'Ada', $2)",
          [OWNER_A, `${"a".repeat(309)}@example.com`],
        ),
      "23514",
      "contacts_email_check",
    );
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.contacts (owner_id, name, notes) VALUES ($1, 'Ada', $2)",
          [OWNER_A, "n".repeat(5001)],
        ),
      "23514",
      "contacts_notes_check",
    );
    await expectSqlState(
      () =>
        db.query(
          "INSERT INTO public.contacts (owner_id, name) VALUES ($1, NULL)",
          [OWNER_A],
        ),
      "23502",
    );

    const boundary = await db.query<DbRow>(
      `INSERT INTO public.contacts (owner_id, name, company, email, notes)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [
        OWNER_A,
        "a".repeat(200),
        "c".repeat(200),
        `${"a".repeat(308)}@example.com`,
        "n".repeat(5000),
      ],
    );
    expect(boundary.rows).toHaveLength(1);
    await db.query("DELETE FROM public.contacts WHERE id = $1", [
      boundary.rows[0].id,
    ]);
    await resetRole();
  });
});
