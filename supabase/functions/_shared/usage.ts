import { usageStatus } from "./usageRules.ts";
export type Service = "deepseek" | "linkfy" | "uazapi" | "notaas" | "app_cooperado";
const NOMES: Record<Service, string> = { deepseek: "DeepSeek (IA)", linkfy: "Linkfy", uazapi: "WhatsApp", notaas: "Notas fiscais", app_cooperado: "App do cooperado" };

function monthStart() {
  const sp = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  return new Date(Date.UTC(sp.getFullYear(), sp.getMonth(), 1, 3)).toISOString();
}

/** Retorna mensagem de bloqueio, ou null se pode usar. */
// deno-lint-ignore no-explicit-any
export async function checkLimit(sb: any, orgId: string, service: Service, qty = 1): Promise<string | null> {
  try {
    const { data: lim } = await sb.from("organization_api_limits").select("enabled,monthly_limit").eq("organization_id", orgId).eq("service", service).maybeSingle();
    if (!lim) return null;
    let used = 0;
    if (lim.enabled && lim.monthly_limit !== null) {
      if (service === "notaas") {
        const { count } = await sb.from("nfe_documents").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("status", "autorizada").gte("created_at", monthStart());
        used = count || 0;
      } else {
        const { data } = await sb.from("api_usage_log").select("quantity").eq("organization_id", orgId).eq("service", service).eq("success", true).gte("created_at", monthStart());
        used = (data || []).reduce((s: number, r: { quantity: number }) => s + (r.quantity || 0), 0);
        if (service === "linkfy") {
          const { data: pc } = await sb.from("prospeccao_credits").select("creditos_usados").eq("organization_id", orgId).eq("mes_referencia", new Date().toISOString().slice(0, 7)).maybeSingle();
          used += pc?.creditos_usados || 0;
        }
      }
    }
    const st = usageStatus(used, lim.monthly_limit, lim.enabled, qty);
    if (!st.blocked) return null;
    return lim.enabled ? `Limite mensal de ${NOMES[service]} atingido. Fale com o gestor do sistema.` : `${NOMES[service]} não está liberado para esta cooperativa. Fale com o gestor do sistema.`;
  } catch (_) { return null; }
}

// deno-lint-ignore no-explicit-any
export async function logUsage(sb: any, orgId: string, service: Service, action: string, quantity = 1, success = true, error?: string) {
  try { await sb.from("api_usage_log").insert({ organization_id: orgId, service, action, quantity, success, error: error?.slice(0, 500) ?? null }); } catch (_) { /* ignora */ }
}
