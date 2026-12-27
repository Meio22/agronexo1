import { checkLimit, logUsage } from "./usage.ts";

// A DeepSeek troca o nome dos modelos de tempos em tempos (deepseek-chat saiu em julho de 2026).
// Tenta o atual e, se o nome ou uma opção for recusado, o seguinte. DEEPSEEK_MODEL, nos secrets, tem prioridade.
const MODELOS = [Deno.env.get("DEEPSEEK_MODEL"), "deepseek-flash", "deepseek-v4-flash"].filter(Boolean) as string[];
const TENTATIVAS = [...MODELOS.map((model) => ({ model, thinking: { type: "disabled" } })), ...MODELOS.map((model) => ({ model }))];
let boa = 0;

const falha = (msg: string, status: number) => Object.assign(new Error(msg), { status });

export interface PedidoIA {
  // deno-lint-ignore no-explicit-any
  sb: any;
  org: string;
  /** Nome que aparece no registro de uso da API. */
  acao: string;
  sistema?: string;
  pedido: string;
  maxTokens?: number;
  temperatura?: number;
  segundos?: number;
}

async function chamar(p: PedidoIA, json: boolean): Promise<string> {
  // o segundo nome é como a chave foi gravada no projeto Agronexo
  const key = (Deno.env.get("DEEPSEEK_API_KEY") || Deno.env.get("DEPSEEK_API_KEY"))?.trim();
  if (!key) throw falha("A IA ainda não foi configurada.", 503);
  const bloqueio = await checkLimit(p.sb, p.org, "deepseek");
  if (bloqueio) throw falha(bloqueio, 429);
  const messages = [...(p.sistema ? [{ role: "system", content: p.sistema }] : []), { role: "user", content: p.pedido }];
  const sinal = AbortSignal.timeout((p.segundos ?? 110) * 1000);
  for (let i = boa; i < TENTATIVAS.length; i++) {
    let r: Response;
    try {
      r = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST", signal: sinal, headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ ...TENTATIVAS[i], messages, max_tokens: p.maxTokens ?? 4000, temperature: p.temperatura ?? 0.3, ...(json ? { response_format: { type: "json_object" } } : {}) }),
      });
    } catch {
      await logUsage(p.sb, p.org, "deepseek", p.acao, 1, false, "sem resposta");
      throw falha("A IA demorou demais para responder. Tente de novo.", 504);
    }
    if (r.ok) {
      boa = i;
      const d = await r.json();
      const texto = String(d.choices?.[0]?.message?.content ?? "").trim();
      const cortado = d.choices?.[0]?.finish_reason === "length";
      await logUsage(p.sb, p.org, "deepseek", p.acao, 1, !!texto && !cortado, cortado ? "resposta cortada" : texto ? undefined : "resposta vazia");
      if (cortado) throw falha("O conteúdo é longo demais para a IA responder de uma vez.", 422);
      if (!texto) throw falha("A IA respondeu vazio. Tente de novo.", 502);
      return texto;
    }
    const erro = (await r.text()).slice(0, 400);
    console.error("deepseek", r.status, JSON.stringify(TENTATIVAS[i]), erro);
    if ((r.status === 400 || r.status === 404 || r.status === 422) && i < TENTATIVAS.length - 1) continue;
    await logUsage(p.sb, p.org, "deepseek", p.acao, 1, false, `${r.status} ${erro}`);
    throw falha(r.status === 401 ? "A chave da DeepSeek foi recusada. Confira a chave nos secrets do Supabase." : r.status === 402 ? "O saldo da DeepSeek acabou. Coloque créditos na conta." : r.status === 429 ? "Muitos pedidos seguidos para a IA. Tente em alguns minutos." : `A IA não respondeu (erro ${r.status}). Tente de novo.`, 502);
  }
  throw falha("A IA não respondeu.", 502);
}

export const pedirTexto = (p: PedidoIA) => chamar(p, false);
// deno-lint-ignore no-explicit-any
export async function pedirJson(p: PedidoIA): Promise<any> {
  const t = await chamar(p, true);
  try { return JSON.parse(t.replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { throw falha("A IA respondeu fora do formato esperado. Tente de novo.", 502); }
}
