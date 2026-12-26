import { supabase } from '@/integrations/supabase/client';

/** Acesso às tabelas do Hub PNAE via função segura do servidor (as tabelas não aceitam acesso direto). */
const PNAE_STORAGE_KEY = 'pnae_session';

type Op = 'select' | 'insert' | 'update' | 'delete' | 'upsert';
type Res<T = any> = { data: T | null; error: { message: string; code?: string } | null };

class PnaeQuery<T = any> implements PromiseLike<Res<T>> {
  private b: any;
  constructor(table: string) { this.b = { table, filters: [], order: [] }; }
  private set(op: Op, extra: any = {}) { Object.assign(this.b, { op }, extra); return this; }
  select(columns = '*') { if (this.b.op && this.b.op !== 'select') this.b.returning = columns; else this.set('select', { columns }); return this; }
  insert(values: any) { return this.set('insert', { values }); }
  upsert(values: any, opts?: { onConflict?: string }) { return this.set('upsert', { values, onConflict: opts?.onConflict }); }
  update(values: any) { return this.set('update', { values }); }
  delete() { return this.set('delete'); }
  private f(op: string, col: string, val: any) { this.b.filters.push({ op, col, val }); return this; }
  eq(c: string, v: any) { return this.f('eq', c, v); }
  neq(c: string, v: any) { return this.f('neq', c, v); }
  in(c: string, v: any[]) { return this.f('in', c, v); }
  gte(c: string, v: any) { return this.f('gte', c, v); }
  lte(c: string, v: any) { return this.f('lte', c, v); }
  gt(c: string, v: any) { return this.f('gt', c, v); }
  lt(c: string, v: any) { return this.f('lt', c, v); }
  is(c: string, v: any) { return this.f('is', c, v); }
  ilike(c: string, v: any) { return this.f('ilike', c, v); }
  order(col: string, o?: { ascending?: boolean }) { this.b.order.push({ col, ascending: o?.ascending ?? true }); return this; }
  limit(n: number) { this.b.limit = n; return this; }
  single() { this.b.single = 'single'; return this as unknown as PnaeQuery<any>; }
  maybeSingle() { this.b.single = 'maybe'; return this as unknown as PnaeQuery<any>; }
  async exec(): Promise<Res<T>> {
    let token: string | undefined;
    try { token = JSON.parse(localStorage.getItem(PNAE_STORAGE_KEY) || 'null')?.token; } catch { /* */ }
    const { data, error } = await supabase.functions.invoke('pnae-hub-data', { body: this.b, headers: token ? { 'x-pnae-token': token } : undefined });
    if (error) {
      let msg = error.message;
      try { const j = await (error as any).context?.json?.(); if (j?.error) msg = j.error; } catch { /* */ }
      return { data: null, error: { message: msg } };
    }
    return data as Res<T>;
  }
  then<A = Res<T>, B = never>(ok?: ((v: Res<T>) => A | PromiseLike<A>) | null, err?: ((e: any) => B | PromiseLike<B>) | null) { return this.exec().then(ok, err); }
}

export const pnaeDb = { from: (table: string) => new PnaeQuery(table) };

/** Chama uma função do Hub PNAE enviando o crachá do login do Hub. */
export const invokePnae = (name: string, options: { body?: any; headers?: Record<string, string> } = {}) => {
  let token: string | undefined;
  try { token = JSON.parse(localStorage.getItem(PNAE_STORAGE_KEY) || 'null')?.token; } catch { /* */ }
  return supabase.functions.invoke(name, { ...options, headers: { ...(options.headers || {}), ...(token ? { 'x-pnae-token': token } : {}) } });
};
