/**
 * Petite base en mémoire qui répond aux requêtes Supabase utilisées par les
 * services : assez pour tester une règle sans jamais toucher la vraie base.
 */
export type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;
type Result = { data: Row[]; error: { message: string; code?: string } | null };

/** `fail(table, opération)` : renvoyer un message pour simuler un refus. */
export function fakeFrom(tables: () => Tables, fail: (table: string, op: string) => string | null = () => null) {
  return (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let value: Row = {};
    const run = (): Result => {
      const message = fail(table, op);
      if (message) return { data: [], error: { message } };
      const rows = (tables()[table] ??= []);
      if (op === 'insert') {
        const row = { id: `${table}-${rows.length + 1}`, attempts: 0, created_at: new Date().toISOString(), ...value };
        rows.push(row);
        return { data: [row], error: null };
      }
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      if (op === 'update') hit.forEach((r) => Object.assign(r, value));
      if (op === 'delete') tables()[table] = rows.filter((r) => !hit.includes(r));
      return { data: hit, error: null };
    };
    const one = async () => {
      const r = run();
      return { data: r.data[0] ?? null, error: r.error };
    };
    const where = (f: (r: Row) => boolean) => (filters.push(f), q);
    const q = {
      select: () => q,
      order: () => q,
      limit: () => q,
      insert: (v: Row) => ((op = 'insert'), (value = v), q),
      upsert: (v: Row) => ((op = 'insert'), (value = v), q),
      update: (v: Row) => ((op = 'update'), (value = v), q),
      delete: () => ((op = 'delete'), q),
      eq: (k: string, v: unknown) => where((r) => r[k] === v),
      neq: (k: string, v: unknown) => where((r) => r[k] !== v),
      is: (k: string, v: unknown) => where((r) => (r[k] ?? null) === v),
      in: (k: string, v: unknown[]) => where((r) => v.includes(r[k])),
      gt: (k: string, v: string) => where((r) => String(r[k]) > v),
      lt: (k: string, v: string) => where((r) => String(r[k]) < v),
      maybeSingle: one,
      single: one,
      then: (ok: (v: Result) => unknown) => Promise.resolve(run()).then(ok),
    };
    return q;
  };
}
