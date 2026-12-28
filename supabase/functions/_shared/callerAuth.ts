import { createClient } from "npm:@supabase/supabase-js@2";
import { verifyPnaeToken, type PnaeClaims } from "./pnaeToken.ts";

export type Caller = { service: boolean; userId: string | null; pnae: PnaeClaims | null };

function bearer(req: Request) { return (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""); }

/** Identificador da sessão dentro do token. Só use depois de conferir o token com getUser. */
export function sessaoDoToken(t: string): string | null {
  try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).session_id || null; } catch { return null; }
}

/** A sessão já passou pela verificação em duas etapas (ou não precisa dela)? Obrigatório em toda função que não consulta o banco como o próprio usuário. */
export async function sessaoLiberada(t: string): Promise<boolean> {
  const uc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: `Bearer ${t}` } } });
  const { data } = await uc.rpc("sessao_liberada");
  return data === true;
}

async function sessionUser(req: Request): Promise<string | null> {
  const t = bearer(req);
  if (!t) return null;
  const uc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: `Bearer ${t}` } } });
  const { data } = await uc.auth.getUser();
  return data.user && await sessaoLiberada(t) ? data.user.id : null;
}

export async function getCaller(req: Request): Promise<Caller | null> {
  if (bearer(req) && bearer(req) === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return { service: true, userId: null, pnae: null };
  const pnae = await verifyPnaeToken(req.headers.get("x-pnae-token"));
  if (pnae) return { service: false, userId: null, pnae };
  const userId = await sessionUser(req);
  return userId ? { service: false, userId, pnae: null } : null;
}

/** Exige chamada do sistema interno ou de usuário com acesso à organização. */
export async function callerHasOrg(req: Request, orgId: string | null | undefined): Promise<boolean> {
  if (!orgId) return false;
  const c = await getCaller(req);
  if (!c) return false;
  if (c.service) return true;
  if (!c.userId) return false;
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data } = await sb.from("user_organizations").select("id").eq("user_id", c.userId).eq("organization_id", orgId).maybeSingle();
  return !!data;
}
