// Cancelar, reenviar o aviso, gerar link de assinatura e descartar rascunho. Só o gestor do sistema chama.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { aplicarDocumento, AutentiqueErro, Aviso, BUCKET, cod, conferirEnvio, doDocumento, exigirGestor, falha, gql, gravar, type Linha, lerDocumento, registrar } from "../_shared/autentique.ts";
import { emAberto } from "../_shared/contratoAssinatura.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const id = z.string().uuid();
const Body = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("cancelar"), contrato_id: id }),
  z.object({ acao: z.literal("descartar"), contrato_id: id }),
  // Sem signatario_id, reenvia para todos que ainda não assinaram
  z.object({ acao: z.literal("reenviar"), contrato_id: id, signatario_id: id.optional() }),
  z.object({ acao: z.literal("gerar_link"), contrato_id: id, signatario_id: id }),
]);
const sumiu = (e: unknown) => e instanceof AutentiqueErro && /não existe mais/.test(e.message);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const g = await exigirGestor(req, json);
    if (g instanceof Response) return g;
    const { sb, user } = g;
    const lido = Body.safeParse(await req.json().catch(() => null));
    if (!lido.success) return json({ error: "Pedido inválido." }, 400);
    const b = lido.data;
    const c = await gravar(sb.from("contratos_assinatura").select("*").eq("id", b.contrato_id).maybeSingle());
    if (!c) throw new Aviso("Contrato não encontrado.", 404);

    if (b.acao === "descartar") {
      if (c.status !== "rascunho") throw new Aviso("Só rascunhos podem ser descartados. Use Cancelar.", 409);
      if (await conferirEnvio(sb, c)) throw new Aviso("Este contrato já tinha chegado à Autentique. Ele agora aparece como enviado.", 409);
      const { data: arquivos } = await sb.storage.from(BUCKET).list(c.id);
      const foi = await gravar(sb.from("contratos_assinatura").delete().eq("id", c.id).eq("status", "rascunho").is("envio_iniciado_em", null).select("id").maybeSingle());
      if (!foi) throw new Aviso("Este contrato está sendo enviado.", 409);
      if (arquivos?.length) await sb.storage.from(BUCKET).remove(arquivos.map((f) => `${c.id}/${f.name}`));
      return json({ success: true });
    }
    if (!c.autentique_document_id) throw new Aviso("Este contrato ainda não foi enviado.", 409);

    if (b.acao === "cancelar") {
      if (c.status === "cancelado") return json({ success: true, status: "cancelado" });
      try {
        // A situação daqui pode estar atrasada: confere antes de cancelar
        const r = await aplicarDocumento(sb, c.id, doDocumento(await lerDocumento(c.autentique_document_id)));
        if (r.status === "assinado") throw new Aviso("Todos já assinaram este contrato. Ele não pode mais ser cancelado.", 409);
        // Excluir não bloqueia o documento se alguém já assinou; a documentação manda encerrar o prazo antes
        if (r.status !== "cancelado") {
          const { count } = await sb.from("contratos_assinatura_signatarios").select("id", { count: "exact", head: true }).eq("contrato_id", c.id).not("assinado_em", "is", null);
          if (count) await gql("mutation($id: UUID!, $document: UpdateDocumentInput!) { updateDocument(id: $id, document: $document) { id deadline_at } }", { id: c.autentique_document_id, document: { deadline_at: new Date().toISOString() } });
          const d = await gql(`mutation { deleteDocument(id: ${cod(c.autentique_document_id)}) }`);
          if (d.deleteDocument !== true) throw new AutentiqueErro("A Autentique não confirmou o cancelamento. Tente de novo.");
        }
      } catch (e) { if (!sumiu(e)) throw e; }
      await gravar(sb.from("contratos_assinatura").update({ status: "cancelado", ultimo_erro: null }).eq("id", c.id));
      await registrar(sb, c.id, "cancelado", user);
      return json({ success: true, status: "cancelado" });
    }

    if (!emAberto(c.status)) throw new Aviso("Este contrato não está mais esperando assinaturas.", 409);
    const todos: Linha[] = await gravar(sb.from("contratos_assinatura_signatarios").select("*").eq("contrato_id", c.id).order("ordem"));
    const pendentes = todos.filter((s) => ["aguardando", "visualizado"].includes(s.status) && s.autentique_public_id && (!b.signatario_id || s.id === b.signatario_id));

    if (b.acao === "gerar_link") {
      const s = pendentes[0];
      if (!s) throw new Aviso("Este signatário não está mais pendente.", 409);
      const link = (await gql(`mutation { createLinkToSignature(public_id: ${cod(s.autentique_public_id)}) { short_link } }`)).createLinkToSignature?.short_link;
      if (!link) throw new AutentiqueErro("A Autentique não devolveu o link. Tente de novo.");
      await gravar(sb.from("contratos_assinatura_signatarios").update({ link_assinatura: link }).eq("id", s.id));
      await registrar(sb, c.id, "link_gerado", user, s.nome);
      return json({ success: true, link });
    }
    // Quem recebe por link não tem contato cadastrado na Autentique
    const avisar = pendentes.filter((s) => s.entrega !== "link");
    if (!avisar.length) throw new Aviso("Não há ninguém para avisar: quem falta assinar recebe o link por você.", 409);
    const d = await gql(`mutation { resendSignatures(public_ids: [${avisar.map((s) => cod(s.autentique_public_id)).join(", ")}]) }`);
    if (d.resendSignatures !== true) throw new AutentiqueErro("A Autentique não confirmou o reenvio. Tente de novo.");
    await registrar(sb, c.id, "reenviado", user, avisar.map((s) => s.nome).join(", "));
    return json({ success: true, avisados: avisar.length });
  } catch (e) { return falha(e, json); }
});
