import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fixture } from '../../scripts/sandbox/fixtures.mjs';

// Platform contracts for the offline SQL suite only. This is not an Auth server.
const platform = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  create schema storage;
  create table storage.buckets(id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(bucket_id text references storage.buckets, name text, bytes bytea,
    primary key(bucket_id, name));
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'),1)-1]
  $$;
  grant usage on schema auth, storage to authenticated, anon;
  grant select, insert, delete on storage.objects to authenticated;
`;

export async function migratedDatabase() {
  const db = new PGlite();
  try {
    await db.exec(platform);
    await db.exec(readFileSync('scripts/sandbox/prerequisite.sql', 'utf8'));
    const migrations = readdirSync('supabase/migrations').filter(name => name.endsWith('.sql')).sort();
    for (const name of migrations) await db.exec(readFileSync('supabase/migrations/' + name, 'utf8'));
    return { db, migrations };
  } catch (error) {
    await db.close();
    throw error;
  }
}

export async function asOwner(db: PGlite, owner: string | null) {
  await db.exec('reset role; reset request.jwt.claim.sub;');
  if (!owner) return db.exec('set role anon');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  return db.exec('set role authenticated');
}

export async function seedOwner(db: PGlite) {
  const owner = randomUUID();
  await db.exec('reset role');
  await db.query('insert into auth.users values ($1)', [owner]);
  await asOwner(db, owner);
  const { rows, bytes } = fixture(owner);
  await db.query("insert into storage.objects values ('careeros-resumes', $1, $2)",
    [rows.resume_documents[0].object_path, bytes]);
  // Keys and tables come only from the fixed local seed module.
  for (const [table, entries] of Object.entries(rows)) {
    for (const row of entries) {
      const keys = Object.keys(row);
      const params = keys.map((_, i) => '$' + (i + 1)).join(',');
      await db.query(`insert into public.${table} (${keys.join(',')}) values (${params})`, Object.values(row));
    }
  }
  return { owner, rows, bytes };
}
