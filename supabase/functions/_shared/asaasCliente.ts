// Cooperativa como cliente do Asaas e ajudantes comuns a asaas-boletos, asaas-invoices e asaas-webhook.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { AsaasErro, asaas, asaasAcesso } from "./asaas.ts";
import { cnpjValido, normalizarDocumento } from "./documento.ts";
import { faltaEndereco } from "./notaFiscal.ts";

/** Recusa com a mensagem pronta para o gestor. */
export class Aviso extends Error { constructor(m: string, public status = 400) { super(m); } }
// deno-lint-ignore no-explicit-any
export type Linha = any;

export const um = async (q: PromiseLike<{ data: Linha; error: unknown }>, falta: string): Promise<Linha> => {
  const { data, error } = await q;
  if (error) throw error;
  if (!data) throw new Aviso(falta, 404);
  return data;
};
export const gravar = async (q: PromiseLike<{ data: Linha; error: unknown }>): Promise<Linha> => { const { data, error } = await q; if (error) throw error; return data; };

export async function cooperativa(sb: SupabaseClient, cid: string) {
  const org = await um(sb.from("organizations").select("id, name, cnpj, phone, address, address_number, address_complement, neighborhood, city, state, zip_code").eq("id", cid).maybeSingle(), "Cooperativa não encontrada.");
  const cnpj = normalizarDocumento(org.cnpj);
  if (!cnpj) throw new Aviso(`${org.name} está sem CNPJ. Preencha em Organizações > Abrir > Dados cadastrais.`, 422);
  if (!cnpjValido(cnpj)) throw new Aviso(`O CNPJ de ${org.name} não é válido. Corrija em Organizações > Abrir > Dados cadastrais.`, 422);
  return { ...org, cnpj };
}
export const deOutroAmbiente = (x: Linha) => !!x.ambiente && x.ambiente !== asaasAcesso().ambiente;
export const nomeAmbiente = (a: string) => (a === "producao" ? "produção" : "teste");

/** Cria e, se o Asaas não responder, confere se criou mesmo assim antes de dar erro. */
export async function criarSemDuplicar(criar: () => Promise<Linha>, achar: () => Promise<Linha>): Promise<Linha> {
  try { return await criar(); } catch (e) {
    if (!(e instanceof AsaasErro && e.incerto)) throw e;
    // Se nem a consulta responder, continua valendo o erro incerto
    const achado = await achar().catch(() => null);
    if (achado) return achado;
    throw e;
  }
}

/** Endereço no formato do Asaas. O município é definido lá pelo CEP. */
const enderecoAsaas = (o: Linha) => ({ address: o.address.trim(), addressNumber: o.address_number.trim(), complement: (o.address_complement || "").trim(), province: o.neighborhood.trim(), postalCode: o.zip_code.replace(/\D/g, "") });
export function exigeEndereco(o: Linha) {
  const f = faltaEndereco(o);
  if (f.length) throw new Aviso(`O endereço de ${o.name} está incompleto. Falta: ${f.join(", ")}. Preencha em Organizações > Abrir > Dados cadastrais.`, 422);
}

/** Acha ou cria o cliente no ambiente atual e guarda o código. Com mudarEmail, o e-mail financeiro passa a valer também para os avisos do próprio Asaas. Com comEndereco, o cadastro no Asaas recebe o endereço, exigido na nota fiscal. */
export async function garantirCliente(sb: SupabaseClient, org: Linha, mail: string, mudarEmail: boolean, comEndereco = false): Promise<string> {
  const { ambiente } = asaasAcesso();
  const salvo = await gravar(sb.from("asaas_clientes").select("asaas_customer_id").eq("cooperativa_id", org.id).eq("ambiente", ambiente).maybeSingle());
  let c: Linha = null;
  if (salvo) {
    try { c = await asaas("GET", `/customers/${salvo.asaas_customer_id}`); } catch (e) { if (!(e instanceof AsaasErro && e.status === 404)) throw e; }
    if (c?.deleted) c = null;
  }
  const achar = async () => (await asaas("GET", `/customers?externalReference=${org.id}&limit=10`))?.data?.find((x: Linha) => !x.deleted) ?? null;
  c ??= await achar();
  const dados = { name: org.name, cpfCnpj: org.cnpj, notificationDisabled: false, ...(comEndereco ? enderecoAsaas(org) : {}) };
  const enderecoMudou = comEndereco && !!c && Object.entries(enderecoAsaas(org)).some(([k, v]) => String(c[k] ?? "").replace(k === "postalCode" ? /\D/g : /$^/, "") !== v);
  if (!c) c = await criarSemDuplicar(() => asaas("POST", "/customers", { ...dados, email: mail, externalReference: org.id }), achar);
  else if (c.name !== org.name || normalizarDocumento(c.cpfCnpj) !== org.cnpj || c.notificationDisabled || enderecoMudou || (mudarEmail && c.email !== mail))
    await asaas("PUT", `/customers/${c.id}`, { ...dados, email: mudarEmail ? mail : c.email || mail });
  if (c.id !== salvo?.asaas_customer_id) await gravar(sb.from("asaas_clientes").upsert({ cooperativa_id: org.id, ambiente, asaas_customer_id: c.id, updated_at: new Date().toISOString() }));
  return c.id;
}

