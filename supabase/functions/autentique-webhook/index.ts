// Recebe os avisos da Autentique. Público, mas só aceita corpo assinado com AUTENTIQUE_WEBHOOK_SECRET (HMAC-SHA256 em x-autentique-signature).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { aplicarDocumento, doDocumento, gravar, type Linha, lerDocumento } from "../_shared/autentique.ts";
import { lerAssinaturas } from "../_shared/contratoAssinatura.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

async function assinaturaConfere(corpo: Uint8Array, recebida: string | null, segredo: string): Promise<boolean> {
  const hex = (recebida || "").trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hex)) return false;
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return await crypto.subtle.verify("HMAC", chave, Uint8Array.from(hex.match(/../g)!, (x) => parseInt(x, 16)), corpo as BufferSource);
}

async function processar(sb: SupabaseClient, contrato: Linha, eventoId: string, tipo: string, dados: Linha) {
  try {
    if (tipo === "document.deleted") await aplicarDocumento(sb, contrato.id, { assinaturas: lerAssinaturas(dados.signatures), apagado: true });
    else {
      // Avisos chegam fora de ordem: vale a situação atual, e o conteúdo do aviso só se a consulta falhar
      let d: Parameters<typeof aplicarDocumento>[2];
      try { d = doDocumento(await lerDocumento(contrato.autentique_document_id)); } catch (e) {
        console.error("consulta do aviso", e instanceof Error ? e.message : e);
        d = { assinaturas: lerAssinaturas(dados.object === "signature" || dados.public_id ? [dados] : dados.signatures), assinado: dados.files?.signed ?? null, apagado: !!dados.deleted_at };
      }
      await aplicarDocumento(sb, contrato.id, d);
    }
    await gravar(sb.from("contratos_assinatura_eventos").update({ processado_em: new Date().toISOString(), erro: null }).eq("autentique_evento_id", eventoId));
  } catch (e) {
    console.error("aviso da autentique", e);
    await sb.from("contratos_assinatura_eventos").update({ erro: (e instanceof Error ? e.message : String((e as Linha)?.message ?? e)).slice(0, 300) }).eq("autentique_evento_id", eventoId);
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "método" }, 405);
  const segredo = Deno.env.get("AUTENTIQUE_WEBHOOK_SECRET")?.trim();
  const corpo = new Uint8Array(await req.arrayBuffer());
  if (!segredo || !(await assinaturaConfere(corpo, req.headers.get("x-autentique-signature"), segredo))) return json({ error: "não autorizado" }, 401);
  try {
    let ev: Linha = null;
    try { ev = JSON.parse(new TextDecoder().decode(corpo)).event; } catch { /* corpo que não é JSON */ }
    const tipo = String(ev?.type || ""), dados = ev?.data?.object && typeof ev.data.object === "object" ? ev.data.object : ev?.data;
    if (!/^(document|signature)\./.test(tipo) || !dados || !ev.id) return json({ ignored: true });
    const doc = tipo.startsWith("document.") ? dados.id : dados.document;
    if (typeof doc !== "string") return json({ ignored: true });
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    // A conta da Autentique pode ter documentos que não saíram do Agronexo
    const contrato = await gravar(sb.from("contratos_assinatura").select("id, autentique_document_id").eq("autentique_document_id", doc).maybeSingle());
    if (!contrato) return json({ ignored: true });
    const quem = tipo.startsWith("signature.") ? dados.user?.name || dados.user?.email || null : null;
    const { error } = await sb.from("contratos_assinatura_eventos").insert({ contrato_id: contrato.id, origem: "webhook", tipo, autentique_evento_id: String(ev.id), detalhe: quem });
    if (error?.code === "23505") {
      const ja = await gravar(sb.from("contratos_assinatura_eventos").select("processado_em").eq("autentique_evento_id", String(ev.id)).single());
      if (ja.processado_em) return json({ received: true, duplicate: true });
    } else if (error) throw error;
    // A Autentique pede resposta rápida: o trabalho continua depois do 200
    const t = processar(sb, contrato, String(ev.id), tipo, dados);
    // deno-lint-ignore no-explicit-any
    const rt = (globalThis as any).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(t); else await t;
    return json({ received: true });
  } catch (e) {
    console.error(e);
    return json({ error: "erro interno" }, 500);
  }
});
