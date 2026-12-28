// Grava o rascunho do contrato e o envia para assinatura na Autentique. Só o gestor do sistema chama.
import type { SupabaseClient, User } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { AutentiqueErro, Aviso, BUCKET, conferirEnvio, configuracao, criarDocumento, ehPdf, exigirGestor, falha, gravar, type Linha, marcarEnviado, registrar } from "../_shared/autentique.ts";
import { ACOES, ELEMENTOS, ENTREGAS, fimDoDia, LIMITE_PDF, montarDocumento, montarSignatarios, type Parametros, problemaContrato, type Signatario, telefoneInternacional, TIPOS_CONTRATO, VERIFICACOES } from "../_shared/contratoAssinatura.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const id = z.string().uuid();
const chaves = <T extends Record<string, string>>(o: T) => z.enum(Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]);
const texto = (n: number) => z.string().trim().max(n);
const emails = z.array(texto(200).toLowerCase()).max(20);

const Contrato = z.object({
  acao: z.enum(["salvar", "enviar"]),
  // Vem da tela: repetir o mesmo pedido não cria outro contrato
  contrato_id: id, organization_id: id, titulo: texto(200).min(1, "Informe o título do contrato."), descricao: texto(2000), tipo: chaves(TIPOS_CONTRATO),
  // Arquivo novo já no Storage, PDF de outro contrato, ou null para manter o do rascunho
  arquivo: z.union([z.object({ caminho: texto(120), nome: texto(200) }), z.object({ de_contrato: id })]).nullable(),
  parametros: z.object({
    mensagem: texto(2000), prazo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), avisar_dias_antes: z.number().int().min(1).max(365).nullable(), lembrete: z.enum(["DAILY", "WEEKLY"]).nullable(),
    em_ordem: z.boolean(), pode_recusar: z.boolean(), parar_se_recusar: z.boolean(), exigir_leitura: z.boolean(), dispensar_cpf: z.boolean(), dispensar_nascimento: z.boolean(),
    rodape: z.enum(["BOTTOM", "LEFT", "RIGHT"]).nullable(), pagina_auditoria: z.boolean(), avisar_conclusao: z.boolean(), avisar_assinatura: z.boolean(), copias: emails, acompanhantes: emails, avisar_acompanhantes: z.boolean(),
  }),
  signatarios: z.array(z.object({
    nome: texto(150), email: texto(200).toLowerCase().nullable(), telefone: texto(30).nullable(), cpf: texto(20).nullable(), acao: chaves(ACOES), entrega: chaves(ENTREGAS), verificacao: chaves(VERIFICACOES).nullable(),
    posicoes: z.array(z.object({ elemento: chaves(ELEMENTOS), pagina: z.union([z.number().int().min(1).max(2000), z.enum(["ALL", "ALL_WITHOUT_LAST"])]), x: z.number().min(0).max(100), y: z.number().min(0).max(100) })).max(50),
  })).max(30),
});
const Body = z.union([z.object({ acao: z.literal("status") }), Contrato]);
type Pedido = z.infer<typeof Contrato>;

async function salvar(sb: SupabaseClient, b: Pedido, antes: Linha, user: User): Promise<Linha> {
  if (!await gravar(sb.from("organizations").select("id").eq("id", b.organization_id).maybeSingle())) throw new Aviso("Cooperativa não encontrada.", 404);
  let caminho = antes?.caminho_original ?? null, nome = antes?.nome_arquivo ?? null;
  if (b.arquivo && "caminho" in b.arquivo) {
    if (!new RegExp(`^${b.contrato_id}/original-\\d+\\.pdf$`).test(b.arquivo.caminho)) throw new Aviso("O arquivo informado não é deste contrato.");
    caminho = b.arquivo.caminho; nome = b.arquivo.nome;
  } else if (b.arquivo) {
    const o = await gravar(sb.from("contratos_assinatura").select("caminho_original, nome_arquivo").eq("id", (b.arquivo as { de_contrato: string }).de_contrato).maybeSingle());
    if (!o?.caminho_original) throw new Aviso("O contrato escolhido como modelo não tem PDF.", 404);
    caminho = `${b.contrato_id}/original-${Date.now()}.pdf`; nome = o.nome_arquivo;
    const { error } = await sb.storage.from(BUCKET).copy(o.caminho_original, caminho);
    if (error) throw error;
  }
  const p = b.parametros as Parametros;
  const campos = {
    organization_id: b.organization_id, titulo: b.titulo, descricao: b.descricao || null, tipo: b.tipo, parametros: p, prazo_em: p.prazo ? fimDoDia(p.prazo) : null,
    caminho_original: caminho, nome_arquivo: nome, is_sandbox: configuracao().sandbox, ultimo_erro: null,
  };
  const c = antes ? await gravar(sb.from("contratos_assinatura").update(campos).eq("id", antes.id).eq("status", "rascunho").is("envio_iniciado_em", null).select("*").maybeSingle())
    : await gravar(sb.from("contratos_assinatura").insert({ id: b.contrato_id, created_by: user.id, ...campos }).select("*").single());
  if (!c) throw new Aviso("Este contrato está sendo enviado em outra janela.", 409);
  await gravar(sb.from("contratos_assinatura_signatarios").delete().eq("contrato_id", c.id));
  if (b.signatarios.length) await gravar(sb.from("contratos_assinatura_signatarios").insert(b.signatarios.map((s, ordem) => ({ ...s, contrato_id: c.id, ordem: ordem + 1, email: s.email || null, cpf: s.cpf || null, telefone: telefoneInternacional(s.telefone) ?? (s.telefone || null) }))));
  // PDFs trocados no rascunho não ficam guardados
  const { data: velhos } = await sb.storage.from(BUCKET).list(c.id);
  const sobra = (velhos || []).map((f) => `${c.id}/${f.name}`).filter((x) => x !== caminho);
  if (sobra.length) await sb.storage.from(BUCKET).remove(sobra);
  return c;
}

async function enviar(sb: SupabaseClient, c: Linha, b: Pedido, user: User) {
  const cfg = configuracao();
  if (cfg.erro) throw new Aviso(cfg.erro, 503);
  const p = b.parametros as Parametros, signatarios = b.signatarios as Signatario[];
  if (!c.caminho_original) throw new Aviso("Escolha o PDF do contrato.");
  const { data: pdf, error } = await sb.storage.from(BUCKET).download(c.caminho_original);
  if (error || !pdf) throw new Aviso("O PDF não foi encontrado. Escolha o arquivo de novo.", 404);
  if (pdf.size > LIMITE_PDF || !ehPdf(new Uint8Array(await pdf.slice(0, 1024).arrayBuffer()))) throw new Aviso("O arquivo não é um PDF válido de até 20 MB. Escolha outro.");

  const documento = montarDocumento(c.titulo, p, signatarios.some((s) => s.posicoes.length > 0));
  // Quem marcar primeiro envia: dois cliques não viram dois documentos
  const vez = await gravar(sb.from("contratos_assinatura").update({ envio_iniciado_em: new Date().toISOString(), documento_enviado: documento, is_sandbox: cfg.sandbox }).eq("id", c.id).eq("status", "rascunho").is("envio_iniciado_em", null).select("id").maybeSingle());
  if (!vez) throw new Aviso("Este contrato já está sendo enviado.", 409);
  let d: Linha;
  try {
    d = await criarDocumento(new Blob([pdf], { type: "application/pdf" }), documento, montarSignatarios(signatarios), cfg.sandbox);
  } catch (e) {
    const incerto = e instanceof AutentiqueErro && e.incerto;
    const motivo = incerto ? "A Autentique não confirmou o envio. Espere 2 minutos e clique em enviar de novo: o sistema confere antes e não duplica." : e instanceof Error && (e instanceof AutentiqueErro || e instanceof Aviso) ? e.message : "O envio foi interrompido.";
    await sb.from("contratos_assinatura").update({ ultimo_erro: motivo, ...(!incerto && { envio_iniciado_em: null }) }).eq("id", c.id);
    await registrar(sb, c.id, "falha_envio", user, motivo);
    throw incerto ? new Aviso(motivo, 502) : e;
  }
  const r = await marcarEnviado(sb, c.id, d);
  await registrar(sb, c.id, "enviado", user, cfg.sandbox ? "Modo sandbox (teste)" : null);
  return { success: true, contrato_id: c.id, status: r.status, sandbox: cfg.sandbox };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const g = await exigirGestor(req, json);
    if (g instanceof Response) return g;
    const { sb, user } = g;
    const lido = Body.safeParse(await req.json().catch(() => null));
    if (!lido.success) return json({ error: "Confira os dados do contrato e tente de novo." }, 400);
    const b = lido.data;
    if (b.acao === "status") { const c = configuracao(); return json({ configurado: !c.erro, erro: c.erro, sandbox: c.sandbox, webhook: !!Deno.env.get("AUTENTIQUE_WEBHOOK_SECRET")?.trim() }); }

    const antes = await gravar(sb.from("contratos_assinatura").select("*").eq("id", b.contrato_id).maybeSingle());
    if (antes && antes.status !== "rascunho") {
      if (b.acao === "enviar") return json({ success: true, repetido: true, contrato_id: antes.id, status: antes.status, sandbox: antes.is_sandbox });
      throw new Aviso("Este contrato já foi enviado e não pode mais ser alterado.", 409);
    }
    if (antes && await conferirEnvio(sb, antes)) {
      await registrar(sb, antes.id, "enviado", user, "O envio anterior tinha dado certo e foi recuperado");
      return json({ success: true, repetido: true, recuperado: true, contrato_id: antes.id, status: "enviado", sandbox: antes.is_sandbox });
    }
    if (b.acao === "enviar") {
      const p = problemaContrato(b as { titulo: string; parametros: Parametros; signatarios: Signatario[] });
      if (p) throw new Aviso(p);
    }
    const c = await salvar(sb, b, antes, user);
    if (b.acao === "salvar") return json({ success: true, contrato_id: c.id, status: "rascunho", sandbox: c.is_sandbox });
    return json(await enviar(sb, c, b, user));
  } catch (e) { return falha(e, json); }
});
