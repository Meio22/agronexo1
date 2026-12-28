// Consulta a situação do contrato na Autentique, atualiza o banco e guarda o PDF assinado. Só o gestor do sistema chama.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { aplicarDocumento, Aviso, conferirEnvio, doDocumento, exigirGestor, falha, gravar, lerDocumento } from "../_shared/autentique.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const Body = z.object({ contrato_id: z.string().uuid() });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const g = await exigirGestor(req, json);
    if (g instanceof Response) return g;
    const b = Body.safeParse(await req.json().catch(() => null));
    if (!b.success) return json({ error: "Contrato não informado." }, 400);
    const c = await gravar(g.sb.from("contratos_assinatura").select("*").eq("id", b.data.contrato_id).maybeSingle());
    if (!c) throw new Aviso("Contrato não encontrado.", 404);
    let doc = c.autentique_document_id;
    if (!doc) {
      if (!await conferirEnvio(g.sb, c)) throw new Aviso("Este contrato ainda não foi enviado.", 409);
      doc = (await gravar(g.sb.from("contratos_assinatura").select("autentique_document_id").eq("id", c.id).single())).autentique_document_id;
    }
    const r = await aplicarDocumento(g.sb, c.id, doDocumento(await lerDocumento(doc)));
    return json({ success: true, status: r.status, pdf_assinado: !!r.caminho_assinado, aviso: r.status === "assinado" && !r.caminho_assinado ? r.ultimo_erro : null });
  } catch (e) { return falha(e, json); }
});
