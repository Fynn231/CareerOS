import type { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';

// Test-only subset of the query builder for in-process server action tests.
// Every read/write goes to PostgreSQL under the current RLS role. No HTTP or Auth.
type Row = Record<string, unknown>;
function name(value: string) {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error('Unexpected identifier');
  return '"' + value + '"';
}

class Query {
  private projection = '';
  private predicates: string[] = [];
  private values: unknown[] = [];
  private write = '';
  private sort = '';
  private cap?: number;
  private single = false;
  constructor(private db: PGlite, private table: string) {}

  private bind(value: unknown) {
    this.values.push(value);
    return '$' + this.values.length;
  }
  select(columns: string) {
    this.projection = columns.split(',').map(field => name(field.trim())).join(',');
    return this;
  }
  eq(column: string, value: string) {
    this.predicates.push(name(column) + '=' + this.bind(value));
    return this;
  }
  is(column:string,value:null) {
    if (value!==null) throw Error('Only null checks supported');
    this.predicates.push(name(column)+' is null');
    return this;
  }
  not(column:string,operator:string,value:null) {
    if (operator!=='is' || value!==null) throw Error('Only non-null checks supported');
    this.predicates.push(name(column)+' is not null');
    return this;
  }
  in(column: string, values: string[]) {
    this.predicates.push(name(column) + ' in (' + values.map(v => this.bind(v)).join(',') + ')');
    return this;
  }
  order(column: string, options: { ascending: boolean }) {
    this.sort += (this.sort ? ',' : ' order by ') + name(column) + (options.ascending ? ' asc' : ' desc');
    return this;
  }
  limit(n: number) { this.cap = n; return this; }
  maybeSingle() { this.single = true; return this; }
  insert(input: Row | Row[]) {
    const rows = Array.isArray(input) ? input : [input];
    const keys = Object.keys(rows[0]);
    const tuples = rows.map(row => '(' + keys.map(key => this.bind(row[key])).join(',') + ')');
    this.write = `insert into ${this.table} (${keys.map(name).join(',')}) values ${tuples.join(',')}`;
    return this;
  }
  upsert(row: Row, options: { onConflict: string }) {
    this.insert(row);
    this.write += ' on conflict (' + name(options.onConflict) + ') do update set ' +
      Object.keys(row).map(key => name(key) + '=excluded.' + name(key)).join(',');
    return this;
  }
  update(row: Row) {
    this.write = 'update ' + this.table + ' set ' +
      Object.entries(row).map(([key, value]) => name(key) + '=' + this.bind(value)).join(',');
    return this;
  }
  delete() { this.write = 'delete from ' + this.table; return this; }

  private async execute() {
    const where = this.predicates.length ? ' where ' + this.predicates.join(' and ') : '';
    const sql = this.write ? this.write + where + ' returning ' + this.projection :
      `select ${this.projection} from ${this.table}${where}${this.sort}`;
    try {
      const result = await this.db.query<Row>(sql, this.values);
      const rows = JSON.parse(JSON.stringify(result.rows.slice(0, this.cap))) as Row[];
      if (this.single && rows.length > 1) throw new Error('Expected at most one record');
      return { data: this.single ? rows[0] ?? null : rows, count: result.rows.length, error: null };
    } catch (error) { return { data: null, error }; }
  }
  then(resolve: (value: unknown) => void, reject: (error: unknown) => void) {
    return this.execute().then(resolve, reject);
  }
}

export function actionClient(db: PGlite) {
  return {
    async rpc(fn: string, args: Row) {
      if (fn === 'sandbox_capture_job') {
        try {
          const result=await db.query<{job:unknown}>('select public.sandbox_capture_job($1,$2,$3) job',
            [args.p_company,args.p_role,args.p_url]);
          return {data:result.rows[0].job,error:null};
        } catch (error) {return {data:null,error};}
      }
      if (fn === 'record_prepared') {
        try {
          const result = await db.query<{status:string}>(
            'select public.record_prepared($1,$2,$3,$4) as status',
            [args.p_job, args.p_document, JSON.stringify(args.p_fields), JSON.stringify(args.p_rules)]);
          return { data: result.rows[0].status, error: null };
        } catch (error) { return { data: null, error }; }
      }
      if (fn !== 'import_application_records') throw Error('Unexpected RPC');
      try {
        const r = await db.query<{result: unknown}>('select public.import_application_records($1::jsonb, $2::jsonb) as result',
          [JSON.stringify(args.app_rows), JSON.stringify(args.event_rows)]);
        return { data: r.rows[0].result, error: null };
      } catch (error) { return { data: null, error }; }
    },
    from: (table: string) => new Query(db, name(table)),
    storage: { from: (bucket: string) => ({
      async upload(path: string, bytes: Uint8Array) {
        const result = await db.query('insert into storage.objects values ($1,$2,$3) returning name', [bucket, path, bytes]);
        return { data: result.rows[0], error: null };
      },
      async download(path: string) {
        const result = await db.query<{bytes: Uint8Array}>('select bytes from storage.objects where bucket_id=$1 and name=$2', [bucket, path]);
        const bytes = result.rows[0]?.bytes;
        return { data: bytes ? new Blob([Uint8Array.from(bytes)]) : null, error: null };
      },
      async remove(paths: string[]) {
        const result = await db.query('delete from storage.objects where bucket_id=$1 and name=any($2::text[]) returning name', [bucket, paths]);
        return { data: result.rows, error: null };
      },
      async list(owner: string) {
        const result = await db.query('select name from storage.objects where bucket_id=$1 and name like $2', [bucket, owner + '/%']);
        return { data: result.rows, error: null };
      },
    }) },
  } as unknown as SupabaseClient;
}
