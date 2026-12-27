// Automações ligadas pela cooperativa. Chamada pelo agendamento do banco (código interno) ou por "Enviar agora" (gerente).
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { enviarFila, instancia, podeReceber, publicarAviso, type Pessoa } from "../_shared/avisos.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const url = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

interface Conteudo { titulo: string; texto: string; tipo?: string; rotulo?: string; link?: string; ids?: string[]; refs?: string[] }
interface Execucao { run_id: string; organization_id: string; key: string; emails: string[]; conteudo: Conteudo }

const emailLigado = () => !!Deno.env.get("RESEND_API_KEY") && !!Deno.env.get("EMAIL_REMETENTE");
async function enviarEmail(para: string[], assunto: string, texto: string): Promise<string | null> {
  if (!emailLigado()) return "O serviço de e-mail ainda não foi configurado";
  try {
    // bcc: cada pessoa recebe sem ver o endereço das outras
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: Deno.env.get("EMAIL_REMETENTE"), to: [Deno.env.get("EMAIL_REMETENTE")], bcc: para, subject: assunto, text: texto }),
    });
    return r.ok ? null : `O e-mail foi recusado (erro ${r.status})`;
  } catch { return "Sem resposta do serviço de e-mail"; }
}

async function executar(x: Execucao): Promise<{ ok: boolean; erro?: string; people: number; whatsapp: number; campaign_id?: string }> {
  const c = x.conteudo;
  const fim = async (r: { ok: boolean; erro?: string; people: number; whatsapp: number; campaign_id?: string }) => {
    await admin.from("automation_runs").update({ status: r.ok ? "ok" : "erro", error: r.erro ?? null, people: r.people, campaign_id: r.campaign_id ?? null }).eq("id", x.run_id);
    return r;
  };
  try {
    if (!c.tipo) {
      const { data: o } = await admin.from("organizations").select("name").eq("id", x.organization_id).maybeSingle();
      const erro = await enviarEmail(x.emails, `${c.titulo} · ${o?.name ?? "Agronexo"}`, c.texto);
      return fim({ ok: !erro, erro: erro ?? undefined, people: erro ? 0 : x.emails.length, whatsapp: 0 });
    }
    const { data, error } = await admin.rpc("aviso_grupo", { _org: x.organization_id, _tipo: c.tipo, _valor: null, _ids: c.ids ?? null });
    if (error) return fim({ ok: false, erro: error.message, people: 0, whatsapp: 0 });
    const pessoas = data as Pessoa[], channels = (await instancia(admin, x.organization_id)) ? ["app", "whatsapp"] : ["app"];
    const { noApp, noWhats } = podeReceber(pessoas, channels);
    if (!noApp.length && !noWhats.length) return fim({ ok: false, erro: channels.length > 1 ? "Ninguém deste grupo tem o app nem WhatsApp válido" : "Ninguém deste grupo tem o app, e o WhatsApp não está conectado", people: 0, whatsapp: 0 });
    const r = await publicarAviso(admin, {
      organization_id: x.organization_id, title: c.titulo, body: c.texto, link: c.link, audience: c.tipo, audience_filter: c.ids ? { member_ids: c.ids } : {}, audience_label: c.rotulo, channels, pessoas, automation_key: x.key,
    });
    if ("erro" in r) return fim({ ok: false, erro: r.erro, people: 0, whatsapp: 0 });
    return fim({ ok: true, erro: r.warning, people: new Set([...noApp, ...noWhats].map((p) => p.id)).size, whatsapp: r.whatsapp, campaign_id: r.campaign.id });
  } catch (e) {
    console.error("automacoes", x.key, e);
    return fim({ ok: false, erro: "Falha inesperada no envio", people: 0, whatsapp: 0 });
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders } });
  try {
    const codigo = req.headers.get("x-cron-token");
    if (codigo) {
      const { data } = await admin.from("radar_cron_token").select("token").eq("id", 1).maybeSingle();
      if (!data?.token || data.token !== codigo) return json({ error: "Não autorizado" }, 401);
      const inicio = Date.now();
      const { data: devidas, error } = await admin.rpc("automacoes_devidas", { _reservar: true });
      if (error) throw error;
      let ok = 0;
      for (const x of devidas as Execucao[]) if ((await executar(x)).ok) ok++;
      // O WhatsApp sai aos poucos; o que não couber neste horário segue no próximo
      const { data: fila } = await admin.rpc("automacoes_fila");
      for (const id of (fila ?? []) as string[]) {
        const { data: c } = await admin.from("notification_campaigns").select("id, organization_id, title, body").eq("id", id).maybeSingle();
        while (c && Date.now() - inicio < 90_000) {
          const r = await enviarFila(admin, c, 4);
          if ("erro" in r || !r.pendentes || !(r.enviados + r.erros)) break;
          await new Promise((s) => setTimeout(s, 4000));
        }
      }
      return json({ executadas: (devidas as Execucao[]).length, ok });
    }

    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: u } = await user.auth.getUser();
    if (!u?.user) return json({ error: "Entre novamente." }, 401);
    const b = await req.json().catch(() => ({}));
    const org = String(b.organization_id ?? ""), key = String(b.key ?? "");
    const { data: gerente } = await user.rpc("has_org_role", { org_id: org, required_role: "manager" });
    if (b.action === "situacao") {
      const { data: acesso } = await user.rpc("user_has_org_access", { org_id: org });
      return acesso ? json({ email: emailLigado(), whatsapp: !!(await instancia(admin, org)) }) : json({ error: "Sem acesso a esta cooperativa." }, 403);
    }
    if (!gerente) return json({ error: "Só gerentes e administradores enviam pelas automações." }, 403);
    if (b.action !== "executar") return json({ error: "Ação inválida." }, 400);
    const { data: a } = await admin.from("automations").select("emails").eq("organization_id", org).eq("key", key).maybeSingle();
    const { data: conteudo } = await admin.rpc("automacao_conteudo", { _org: org, _key: key, _agora: new Date().toISOString(), _previa: true });
    if (!conteudo) return json({ error: "Não há o que avisar agora." }, 422);
    if (!conteudo.tipo && !a?.emails?.length) return json({ error: "Informe ao menos um e-mail da equipe." }, 422);
    const { data: run, error } = await admin.from("automation_runs").insert({ organization_id: org, key, slot: `manual:${crypto.randomUUID()}`, message: conteudo.texto, audience_label: conteudo.rotulo ?? null, refs: conteudo.refs ?? [] }).select("id").single();
    if (error) throw error;
    const r = await executar({ run_id: run.id, organization_id: org, key, emails: a?.emails ?? [], conteudo });
    return r.ok ? json(r) : json({ error: r.erro }, 400);
  } catch (e) {
    console.error("automacoes", e);
    return json({ error: "Não foi possível concluir. Tente de novo." }, 500);
  }
});
