// Conversa com a Autentique (GraphQL). O token só existe aqui, no servidor.
import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";
import { type Assinatura, casarSignatarios, lerAssinaturas, LIMITE_PDF, statusContrato, statusSignatario, type StatusSignatario, traduzirErro } from "./contratoAssinatura.ts";

const API = "https://api.autentique.com.br/v2/graphql";
export const BUCKET = "contratos-assinatura";
// deno-lint-ignore no-explicit-any
export type Linha = any;

/** Recado para o gestor. */
export class Aviso extends Error { constructor(m: string, public status = 400) { super(m); } }
/** incerto = não dá para saber se a Autentique executou o pedido. */
export class AutentiqueErro extends Error { constructor(m: string, public status = 502, public incerto = false) { super(m); } }

export function configuracao(): { token: string; sandbox: boolean; erro: string | null } {
  const token = Deno.env.get("AUTENTIQUE_API_TOKEN")?.trim() || "", modo = Deno.env.get("AUTENTIQUE_SANDBOX")?.trim().toLowerCase();
  // Sem o modo definido nada é enviado: um esquecimento não pode virar contrato de verdade
  const erro = !token ? "Falta o secret AUTENTIQUE_API_TOKEN no Supabase." : modo !== "true" && modo !== "false" ? "Defina o secret AUTENTIQUE_SANDBOX como true (teste) ou false (produção)." : null;
  return { token, sandbox: modo !== "false", erro };
}

async function chamar(body: BodyInit, json: boolean, espera: number): Promise<Linha> {
  const c = configuracao();
  if (c.erro) throw new Aviso(c.erro, 503);
  let r: Response, texto: string;
  try {
    r = await fetch(API, { method: "POST", headers: { Authorization: `Bearer ${c.token}`, Accept: "application/json", ...(json && { "Content-Type": "application/json" }) }, body, signal: AbortSignal.timeout(espera) });
    texto = await r.text();
  } catch (e) {
    console.error("autentique sem resposta", e instanceof Error ? e.name : "");
    throw new AutentiqueErro("A Autentique não respondeu. Tente de novo em instantes.", 502, true);
  }
  let d: Linha = null;
  try { d = JSON.parse(texto); } catch { /* resposta que não é JSON */ }
  // Erro em um campo secundário não desfaz o que foi criado: se o resultado principal veio, ele vale
  if (r.ok && d?.data && (!d.errors?.length || Object.values(d.data).some((v) => v != null))) return d.data;
  console.error("autentique", r.status, JSON.stringify(d?.errors ?? d?.message ?? "sem corpo").slice(0, 500));
  throw new AutentiqueErro(traduzirErro(r.status, d), r.status === 429 ? 429 : 502, r.status >= 500 || (r.ok && !d));
}
export const gql = (query: string, variables: Record<string, unknown> = {}) => chamar(JSON.stringify({ query, variables }), true, 25_000);

/** Códigos entram direto no texto da consulta, como na documentação. */
export const cod = (id: string) => { if (!/^[\w-]{6,120}$/.test(id)) throw new Aviso("Código do documento inválido."); return JSON.stringify(id); };

const ASSINATURAS = "signatures { public_id name email action { name } link { short_link } user { id name email phone } created_at }";

/** Envio do PDF: multipart com operations, map e file (graphql-multipart-request-spec). */
export async function criarDocumento(pdf: Blob, document: Record<string, unknown>, signers: Record<string, unknown>[], sandbox: boolean): Promise<Linha> {
  const query = `mutation CreateDocumentMutation($document: DocumentInput!, $signers: [SignerInput!]!, $file: Upload!) { createDocument(sandbox: ${sandbox}, document: $document, signers: $signers, file: $file) { id name created_at ${ASSINATURAS} } }`;
  const f = new FormData();
  f.append("operations", JSON.stringify({ query, variables: { document, signers, file: null } }));
  f.append("map", JSON.stringify({ file: ["variables.file"] }));
  f.append("file", pdf, "contrato.pdf");
  const d = (await chamar(f, false, 90_000)).createDocument;
  if (!d?.id) throw new AutentiqueErro("A Autentique não confirmou o envio.", 502, true);
  return d;
}

export async function lerDocumento(id: string): Promise<Linha> {
  const ev = "{ created_at reason }";
  const d = (await gql(`query { document(id: ${cod(id)}) { id name created_at deleted_at files { original signed pades } signatures { public_id name email action { name } link { short_link } user { id name email phone } email_events { sent opened delivered refused reason } viewed ${ev} signed ${ev} rejected ${ev} signed_unapproved ${ev} biometric_approved ${ev} biometric_rejected ${ev} } } }`)).document;
  if (!d?.id) throw new AutentiqueErro(traduzirErro(200, { message: "document_not_found" }), 404);
  return d;
}

/** Procura um documento criado por um envio que ficou sem resposta. */
export async function acharDocumento(titulo: string, desde: Date, sandbox: boolean, quantos: number): Promise<Linha | null> {
  const l = (await gql(`query { documents(limit: 60, page: 1${sandbox ? ", onlySandbox: true" : ""}) { data { id name created_at ${ASSINATURAS} } } }`)).documents?.data ?? [];
  return l.find((d: Linha) => {
    const t = new Date(d.created_at).getTime();
    return d.name === titulo.trim() && lerAssinaturas(d.signatures).length === quantos && (isNaN(t) || t > desde.getTime() - 120_000);
  }) ?? null;
}

async function baixarAssinado(url: string): Promise<Blob> {
  const u = new URL(url), daAutentique = u.hostname === "autentique.com.br" || u.hostname.endsWith(".autentique.com.br");
  if (u.protocol !== "https:" || !(daAutentique || u.hostname === "storage.googleapis.com")) throw new Error("endereço do PDF assinado não reconhecido");
  // O token só acompanha pedidos à própria Autentique; no redirecionamento para outro site o fetch o retira
  const r = await fetch(u, { headers: daAutentique ? { Authorization: `Bearer ${configuracao().token}` } : {}, signal: AbortSignal.timeout(40_000) });
  const b = await r.arrayBuffer();
  if (!r.ok || b.byteLength > 3 * LIMITE_PDF || !ehPdf(new Uint8Array(b))) throw new Error(`PDF assinado indisponível (${r.status})`);
  return new Blob([b], { type: "application/pdf" });
}
export const ehPdf = (b: Uint8Array) => new TextDecoder("latin1").decode(b.subarray(0, 1024)).includes("%PDF-");

// deno-lint-ignore no-explicit-any
export async function gravar<T = Linha>(q: PromiseLike<{ data: T; error: any }>): Promise<T> { const { data, error } = await q; if (error) throw error; return data; }

/** Grava no banco o que a Autentique informou. Serve para o envio, o botão "Atualizar status" e o webhook. */
export async function aplicarDocumento(sb: SupabaseClient, id: string, dados: { assinaturas: Assinatura[]; assinado?: string | null; apagado?: boolean }): Promise<Linha> {
  const c = await gravar(sb.from("contratos_assinatura").select("*").eq("id", id).single());
  const nossos: Linha[] = await gravar(sb.from("contratos_assinatura_signatarios").select("*").eq("contrato_id", id).order("ordem"));
  for (const [sid, a] of casarSignatarios(nossos as never, dados.assinaturas)) {
    const s = nossos.find((x) => x.id === sid);
    // Avisos chegam fora de ordem: uma data já gravada não é apagada
    const novo: Linha = {
      autentique_public_id: a.public_id, link_assinatura: a.link ?? s.link_assinatura, visualizado_em: s.visualizado_em ?? a.visualizado_em, assinado_em: s.assinado_em ?? a.assinado_em,
      recusado_em: s.recusado_em ?? a.recusado_em, motivo_recusa: a.motivo ?? s.motivo_recusa, falha_entrega: a.falha_entrega,
    };
    novo.status = statusSignatario({ ...novo, em_analise: a.em_analise });
    Object.assign(s, novo);
    await gravar(sb.from("contratos_assinatura_signatarios").update(novo).eq("id", sid));
  }
  const muda: Linha = { sincronizado_em: new Date().toISOString() };
  if (c.status !== "cancelado") {
    muda.status = c.status === "assinado" ? "assinado" : statusContrato(nossos.map((s) => s.status as StatusSignatario), c.prazo_em);
    // Teste concluído que a Autentique apaga sozinha continua concluído aqui
    if (dados.apagado && ["enviado", "visualizado", "parcial"].includes(muda.status)) muda.status = "cancelado";
    if (muda.status === "assinado") muda.completed_at = c.completed_at ?? nossos.map((s) => s.assinado_em).filter(Boolean).sort((x, y) => +new Date(x) - +new Date(y)).pop() ?? new Date().toISOString();
  }
  const r = await gravar(sb.from("contratos_assinatura").update(muda).eq("id", id).select("*").single());
  if (r.status === "assinado" && !r.caminho_assinado && dados.assinado) return await guardarAssinado(sb, r, dados.assinado);
  return r;
}

async function guardarAssinado(sb: SupabaseClient, c: Linha, url: string): Promise<Linha> {
  // Logo depois da última assinatura o PDF pode ainda estar sendo montado
  for (let i = 0; ; i++) {
    try {
      const caminho = `${c.id}/assinado.pdf`;
      const { error } = await sb.storage.from(BUCKET).upload(caminho, await baixarAssinado(url), { contentType: "application/pdf", upsert: true });
      if (error) throw error;
      return await gravar(sb.from("contratos_assinatura").update({ caminho_assinado: caminho, ultimo_erro: null }).eq("id", c.id).select("*").single());
    } catch (e) {
      console.error("pdf assinado", e instanceof Error ? e.message : e);
      if (i < 1) { await new Promise((r) => setTimeout(r, 4000)); continue; }
      return await gravar(sb.from("contratos_assinatura").update({ ultimo_erro: 'O contrato foi assinado, mas o PDF assinado ainda não pôde ser baixado. Clique em "Atualizar status" em alguns minutos.' }).eq("id", c.id).select("*").single());
    }
  }
}

export const doDocumento = (d: Linha) => ({ assinaturas: lerAssinaturas(d.signatures), assinado: d.files?.signed ?? null, apagado: !!d.deleted_at });

export async function registrar(sb: SupabaseClient, contrato_id: string, tipo: string, usuario: User, detalhe: string | null = null) {
  const { error } = await sb.from("contratos_assinatura_eventos").insert({ contrato_id, origem: "manual", tipo, usuario_email: usuario.email, detalhe, processado_em: new Date().toISOString() });
  if (error) console.error("histórico", error.message);
}

/** Só o gestor do sistema, com a verificação em duas etapas feita. Devolve a resposta de recusa ou os acessos. */
export async function exigirGestor(req: Request, json: (b: unknown, s?: number) => Response): Promise<Response | { sb: SupabaseClient; user: User }> {
  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Não autorizado" }, 401);
  const url = Deno.env.get("SUPABASE_URL")!;
  const uc = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await uc.auth.getUser();
  if (!user) return json({ error: "Sua sessão expirou. Entre de novo." }, 401);
  const { data: gestor } = await uc.rpc("is_system_manager");
  if (gestor !== true) return json({ error: "Acesso restrito ao Gestor do Sistema" }, 403);
  return { sb: createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } }), user };
}

export function falha(e: unknown, json: (b: unknown, s?: number) => Response): Response {
  if (e instanceof Aviso || e instanceof AutentiqueErro) return json({ error: e.message }, e.status);
  console.error(e);
  return json({ error: "Não foi possível concluir agora. Tente de novo." }, 500);
}

/** Um envio anterior ficou sem resposta? Confere na Autentique antes de criar, mudar ou descartar. True = já tinha sido enviado. */
export async function conferirEnvio(sb: SupabaseClient, c: Linha): Promise<boolean> {
  if (!c.envio_iniciado_em || c.status !== "rascunho") return false;
  const desde = new Date(c.envio_iniciado_em);
  if (Date.now() - desde.getTime() < 120_000) throw new Aviso("Este contrato ainda está sendo enviado. Espere 2 minutos e tente de novo.", 409);
  const quantos = (await gravar(sb.from("contratos_assinatura_signatarios").select("id").eq("contrato_id", c.id))).length;
  const d = await acharDocumento(c.titulo, desde, c.is_sandbox, quantos);
  const usado = d && await gravar(sb.from("contratos_assinatura").select("id").eq("autentique_document_id", d.id).maybeSingle());
  if (!d || usado) { await gravar(sb.from("contratos_assinatura").update({ envio_iniciado_em: null }).eq("id", c.id)); return false; }
  await marcarEnviado(sb, c.id, d);
  return true;
}
export async function marcarEnviado(sb: SupabaseClient, id: string, d: Linha): Promise<Linha> {
  await gravar(sb.from("contratos_assinatura").update({ autentique_document_id: d.id, status: "enviado", sent_at: new Date().toISOString(), envio_iniciado_em: null, ultimo_erro: null }).eq("id", id));
  return await aplicarDocumento(sb, id, doDocumento(d));
}
