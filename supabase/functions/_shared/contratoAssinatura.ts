// Regras dos contratos para assinatura (Autentique). Usadas pela tela e pelas funções do servidor.
// Nomes de campos conferidos em docs.autentique.com.br/api (Creating a document, Signature Placement, Webhooks).

export const TIPOS_CONTRATO = { prestacao_servicos: "Prestação de serviços", adesao: "Adesão ao Agronexo", parceria: "Parceria", aditivo: "Aditivo", termo: "Termo", outro: "Outro" } as const;
export const ACOES = {
  SIGN: "Assinar", APPROVE: "Aprovar", SIGN_AS_A_WITNESS: "Assinar como testemunha", RECOGNIZE: "Reconhecer",
  ACKNOWLEDGE_RECEIPT: "Acusar recebimento", ENDORSE_IN_BLACK: "Endossar em preto", ENDORSE_IN_WHITE: "Endossar em branco",
} as const;
export const ENTREGAS = { email: "E-mail", link: "Link (você envia)", whatsapp: "WhatsApp", sms: "SMS" } as const;
export const VERIFICACOES = { SMS: "Código por SMS", UPLOAD: "Foto do documento", MANUAL: "Documento e selfie, você aprova", LIVE: "Documento, selfie e prova de vida", PF_FACIAL: "Selfie conferida no SERPRO" } as const;
export const ELEMENTOS = { SIGNATURE: "Assinatura", SQUARE_INITIALS: "Rubrica", NAME: "Nome", DATE: "Data", CPF: "CPF" } as const;

export type TipoContrato = keyof typeof TIPOS_CONTRATO;
export type Acao = keyof typeof ACOES;
export type Entrega = keyof typeof ENTREGAS;
export type Verificacao = keyof typeof VERIFICACOES;
export type Elemento = keyof typeof ELEMENTOS;
export type StatusContrato = "rascunho" | "enviado" | "visualizado" | "parcial" | "assinado" | "recusado" | "cancelado" | "expirado";
export type StatusSignatario = "aguardando" | "visualizado" | "em_analise" | "assinado" | "recusado";

/** Campo no papel. x e y em % da página; página é o número dela, todas ou todas menos a última. */
export interface Posicao { elemento: Elemento; pagina: number | "ALL" | "ALL_WITHOUT_LAST"; x: number; y: number }
export interface Signatario { nome: string; email: string | null; telefone: string | null; cpf: string | null; acao: Acao; entrega: Entrega; verificacao: Verificacao | null; posicoes: Posicao[] }
export interface Parametros {
  mensagem: string; prazo: string | null; avisar_dias_antes: number | null; lembrete: "DAILY" | "WEEKLY" | null;
  em_ordem: boolean; pode_recusar: boolean; parar_se_recusar: boolean; exigir_leitura: boolean; dispensar_cpf: boolean; dispensar_nascimento: boolean;
  rodape: "BOTTOM" | "LEFT" | "RIGHT" | null; pagina_auditoria: boolean; avisar_conclusao: boolean; avisar_assinatura: boolean;
  copias: string[]; acompanhantes: string[]; avisar_acompanhantes: boolean;
}
export const PARAMETROS_PADRAO: Parametros = {
  mensagem: "", prazo: null, avisar_dias_antes: null, lembrete: null, em_ordem: false, pode_recusar: true, parar_se_recusar: true, exigir_leitura: false,
  dispensar_cpf: false, dispensar_nascimento: false, rodape: null, pagina_auditoria: true, avisar_conclusao: true, avisar_assinatura: true, copias: [], acompanhantes: [], avisar_acompanhantes: false,
};

export const LIMITE_PDF = 20 * 1024 * 1024;
export const problemaPdf = (a: { size: number; type?: string; name?: string }) =>
  (a.type ? a.type !== "application/pdf" : !/\.pdf$/i.test(a.name || "")) ? "Escolha um arquivo PDF."
    : a.size === 0 ? "Este arquivo está vazio." : a.size > LIMITE_PDF ? "O PDF passa de 20 MB. Reduza o arquivo e tente de novo." : null;

const digitos = (s: string | null | undefined) => (s || "").replace(/\D/g, "");
export const emailValido = (s: string | null | undefined) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test((s || "").trim());
export const cpfValido = (s: string) => {
  const d = digitos(s);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const dv = (n: number) => { let t = 0; for (let i = 0; i < n; i++) t += +d[i] * (n + 1 - i); return (t * 10) % 11 % 10; };
  return dv(9) === +d[9] && dv(10) === +d[10];
};
/** Formato internacional pedido pela Autentique: +5554999999999. Null se não parecer um celular do Brasil. */
export function telefoneInternacional(s: string | null | undefined): string | null {
  let d = digitos(s);
  if (d.length === 13 && d.startsWith("55")) d = d.slice(2);
  return /^[1-9]{2}9\d{8}$/.test(d) ? `+55${d}` : null;
}
/** Fim do dia escolhido, no horário de Brasília. */
export const fimDoDia = (d: string) => new Date(`${d}T23:59:59.999-03:00`).toISOString();
export const separarEmails = (s: string) => [...new Set(s.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))];

/** O que impede o envio, pronto para mostrar. Null = pode enviar. */
export function problemaContrato(c: { titulo: string; parametros: Parametros; signatarios: Signatario[] }, agora = new Date()): string | null {
  const p = c.parametros;
  if (c.titulo.trim().length < 3) return "Informe o título do contrato.";
  if (!c.signatarios.length) return "Adicione pelo menos um signatário.";
  const vistos = new Set<string>();
  for (const [i, s] of c.signatarios.entries()) {
    const quem = s.nome.trim() || `Signatário ${i + 1}`;
    if (s.nome.trim().length < 3) return `Informe o nome completo do signatário ${i + 1}.`;
    if (s.entrega === "email" && !emailValido(s.email)) return `Informe um e-mail válido para ${quem}.`;
    if ((s.entrega === "whatsapp" || s.entrega === "sms") && !telefoneInternacional(s.telefone)) return `Informe o celular de ${quem} com DDD.`;
    if (s.verificacao === "SMS" && s.telefone && !telefoneInternacional(s.telefone)) return `Confira o celular de ${quem}.`;
    if (s.cpf && !cpfValido(s.cpf)) return `O CPF de ${quem} não é válido.`;
    if (s.posicoes.some((x) => !(x.x >= 0 && x.x <= 100 && x.y >= 0 && x.y <= 100) || (typeof x.pagina === "number" && !(Number.isInteger(x.pagina) && x.pagina >= 1)))) return `Confira as posições de ${quem} no papel.`;
    const chave = `${s.acao}|${s.entrega === "email" ? s.email!.trim().toLowerCase() : s.entrega === "link" ? s.nome.trim().toLowerCase() : telefoneInternacional(s.telefone)}`;
    if (vistos.has(chave)) return `${quem} aparece duas vezes com a mesma ação.`;
    vistos.add(chave);
  }
  if (p.prazo) {
    const falta = (new Date(fimDoDia(p.prazo)).getTime() - agora.getTime()) / 86_400_000;
    if (!(falta > 0)) return "O prazo para assinar precisa ser hoje ou uma data futura.";
    if (p.avisar_dias_antes != null && p.avisar_dias_antes >= falta) return "O aviso de vencimento cairia no passado. Diminua os dias ou aumente o prazo.";
  } else if (p.avisar_dias_antes != null) return "Para avisar antes do vencimento, escolha o prazo para assinar.";
  const ruim = [...p.copias, ...p.acompanhantes].find((e) => !emailValido(e));
  if (ruim) return `O e-mail "${ruim}" não é válido.`;
  return null;
}

/** Objeto "document" (DocumentInput). Só vai o que foi escolhido. */
export function montarDocumento(titulo: string, p: Parametros, temPosicoes: boolean): Record<string, unknown> {
  // Lembrete exige que o documento possa ser recusado
  const recusavel = p.pode_recusar || !!p.lembrete;
  const [a, m, d] = (p.prazo || "").split("-");
  return {
    name: titulo.trim(), refusable: recusavel, sortable: p.em_ordem, scrolling_required: p.exigir_leitura, ignore_cpf: p.dispensar_cpf, ignore_birthdate: p.dispensar_nascimento,
    ...(p.mensagem.trim() && { message: p.mensagem.trim() }),
    ...(p.lembrete && { reminder: p.lembrete }),
    ...(recusavel && { stop_on_rejected: p.parar_se_recusar }),
    ...(p.prazo && { deadline_at: fimDoDia(p.prazo) }),
    ...(p.prazo && p.avisar_dias_antes != null && { expiration: { days_before: p.avisar_dias_antes, notify_at: `${d}/${m}/${a}` } }),
    ...(p.rodape && { footer: p.rodape }),
    ...((temPosicoes || !p.pagina_auditoria) && { new_signature_style: true }),
    ...(!p.pagina_auditoria && { show_audit_page: false }),
    ...(p.copias.length && { cc: p.copias.map((email) => ({ email })) }),
    ...(p.acompanhantes.length && { watchers: p.acompanhantes }),
    configs: { notification_finished: p.avisar_conclusao, notification_signed: p.avisar_assinatura, ...(p.acompanhantes.length && p.avisar_acompanhantes && { notify_watchers: true }) },
  };
}

/** Lista "signers" (SignerInput). A Autentique recebe só um contato por pessoa: e-mail, nome (gera link) ou telefone. */
export const montarSignatarios = (l: Signatario[]): Record<string, unknown>[] => l.map((s) => {
  const fone = telefoneInternacional(s.telefone);
  return {
    ...(s.entrega === "email" ? { email: s.email!.trim().toLowerCase() } : s.entrega === "link" ? { name: s.nome.trim() }
      : { phone: fone, delivery_method: s.entrega === "sms" ? "DELIVERY_METHOD_SMS" : "DELIVERY_METHOD_WHATSAPP" }),
    action: s.acao,
    ...(s.cpf && { configs: { cpf: digitos(s.cpf) } }),
    ...(s.verificacao && { security_verifications: [{ type: s.verificacao, ...(s.verificacao === "SMS" && fone && { verify_phone: fone }) }] }),
    ...(s.posicoes.length && { positions: s.posicoes.map((x) => ({ x: x.x.toFixed(1), y: x.y.toFixed(1), ...(typeof x.pagina === "number" ? { z: x.pagina } : { mode: x.pagina }), element: x.elemento })) }),
  };
});

// ===== Leitura do que a Autentique devolve =====
// deno-lint-ignore no-explicit-any
type Solto = any;
export interface Assinatura {
  public_id: string; nome: string | null; email: string | null; telefone: string | null; acao: string | null; link: string | null;
  visualizado_em: string | null; assinado_em: string | null; recusado_em: string | null; motivo: string | null; em_analise: boolean; falha_entrega: string | null;
}
/** A consulta devolve { created_at }; o webhook, a data direta. */
const quando = (v: Solto): string | null => {
  const s = typeof v === "string" ? v : v?.created_at;
  if (!s) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? s.replace(" ", "T") + "Z" : s);
  return isNaN(+d) ? null : d.toISOString();
};
export function lerAssinatura(s: Solto): Assinatura {
  const assinado = quando(s.signed), recusado = quando(s.rejected), correio = s.email_events ?? s.mail;
  const analise = s.signed_unapproved ?? s.biometric_unapproved, negada = s.biometric_rejected ?? s.biometric_auto_rejected;
  return {
    public_id: String(s.public_id), nome: s.name ?? s.user?.name ?? null, email: (s.email ?? s.user?.email ?? null)?.toLowerCase() ?? null, telefone: s.user?.phone ?? s.phone ?? null,
    acao: (typeof s.action === "string" ? s.action : s.action?.name)?.toUpperCase().replace(/[\s-]+/g, "_") ?? null, link: s.link?.short_link ?? null,
    visualizado_em: quando(s.viewed), assinado_em: assinado, recusado_em: recusado,
    motivo: (recusado && (s.rejected?.reason ?? s.reason)) || (negada && !assinado ? "A verificação de identidade foi recusada." : null),
    em_analise: !assinado && !recusado && !!(analise || negada), falha_entrega: correio?.refused ? String(correio.reason || "O e-mail não foi entregue.") : null,
  };
}
/** O autor do documento pode vir na lista sem ação nenhuma: ele não é signatário. */
export const lerAssinaturas = (l: Solto): Assinatura[] => (Array.isArray(l) ? l : []).map(lerAssinatura).filter((a) => a.acao);

type Nosso = { id: string; nome: string; email: string | null; telefone: string | null; acao: string; entrega: string; autentique_public_id: string | null };
/** Liga cada signatário nosso à assinatura da Autentique: pelo código, pelo contato e, por último, pela ordem de envio. */
export function casarSignatarios(nossos: Nosso[], deles: Assinatura[]): [string, Assinatura][] {
  const pares: [string, Assinatura][] = [];
  let a = [...nossos], b = [...deles];
  const passo = (f: (n: Nosso, d: Assinatura) => boolean) => {
    for (const n of [...a]) { const d = b.find((x) => f(n, x)); if (d) { pares.push([n.id, d]); a = a.filter((x) => x !== n); b = b.filter((x) => x !== d); } }
  };
  passo((n, d) => n.autentique_public_id === d.public_id);
  a = a.filter((n) => !n.autentique_public_id);
  const contato = (n: Nosso, d: Assinatura) => n.entrega === "email" ? !!n.email && n.email.toLowerCase() === d.email
    : n.entrega === "link" ? !!d.nome && n.nome.trim().toLowerCase() === d.nome.trim().toLowerCase() : !!d.telefone && digitos(d.telefone).slice(-11) === digitos(n.telefone).slice(-11);
  passo((n, d) => contato(n, d) && n.acao === d.acao);
  passo(contato);
  if (a.length === b.length) a.forEach((n, i) => pares.push([n.id, b[i]]));
  return pares;
}

export const statusSignatario = (s: { assinado_em: string | null; recusado_em: string | null; visualizado_em: string | null; em_analise?: boolean }): StatusSignatario =>
  s.assinado_em ? "assinado" : s.recusado_em ? "recusado" : s.em_analise ? "em_analise" : s.visualizado_em ? "visualizado" : "aguardando";

export function statusContrato(l: StatusSignatario[], prazo: string | null, agora = new Date()): StatusContrato {
  if (l.length && l.every((s) => s === "assinado")) return "assinado";
  if (l.includes("recusado")) return "recusado";
  if (prazo && new Date(prazo) < agora) return "expirado";
  if (l.includes("assinado")) return "parcial";
  return l.some((s) => s !== "aguardando") ? "visualizado" : "enviado";
}
export const emAberto = (s: StatusContrato) => ["enviado", "visualizado", "parcial"].includes(s);
/** O prazo pode vencer sem a Autentique avisar: a tela já mostra como expirado. */
export const statusNaTela = (c: { status: StatusContrato; prazo_em: string | null }, agora = new Date()): StatusContrato => emAberto(c.status) && c.prazo_em && new Date(c.prazo_em) < agora ? "expirado" : c.status;

const ERROS: Record<string, string> = {
  unauthorized: "A Autentique recusou o token. Confira o secret AUTENTIQUE_API_TOKEN no Supabase.",
  document_not_found: "Este documento não existe mais na Autentique. Documentos de teste (sandbox) são apagados por ela depois de alguns dias.",
  unavailable_credits: "Os documentos do plano da Autentique acabaram.",
  unavailable_verifications_credits: "Faltam créditos de verificação na Autentique. Tire a verificação extra ou compre créditos.",
  too_many_resent_emails: "O aviso já foi reenviado há pouco. Espere alguns minutos e tente de novo.",
  document_signed: "Este documento já foi assinado.",
  without_permission: "A conta da Autentique não tem permissão para esta ação.",
  not_a_member_of_organization: "A conta da Autentique não faz parte da organização deste documento.",
  could_not_upload_file: "A Autentique não conseguiu receber o PDF. Tente de novo ou use outro arquivo.",
  failed_to_upload: "A Autentique não conseguiu receber o PDF. Tente de novo ou use outro arquivo.",
  file_sizes_exceeded: "O PDF passa do limite do plano da Autentique (5 MB no plano grátis, 20 MB no profissional).",
};
const REGRAS: Record<string, string> = {
  field_required: "é obrigatório", must_be_a_valid_email_address: "não é um e-mail válido", format_is_invalid: "está em um formato que a Autentique não aceita", invalid_date: "não é uma data válida", not_a_valid_date: "não é uma data válida",
  may_not_be_greater_than: "passa do tamanho permitido", must_be_at_least: "é curto demais", must_be_at_least_characters: "é curto demais", must_be_a_valid_file: "não é um arquivo aceito", must_be_a_file: "não é um arquivo aceito",
};
const CAMPOS: Record<string, string> = { name: "O nome", email: "O e-mail", phone: "O telefone", cpf: "O CPF", message: "A mensagem", deadline_at: "O prazo", notify_at: "A data do aviso", days_before: "O aviso de vencimento", file: "O arquivo", watchers: "A lista de acompanhantes", cc: "A lista de cópias", positions: "A posição no papel", security_verifications: "A verificação extra", reminder: "O lembrete", action: "A ação" };
const chaveErro = (s: string) => s.trim().split(/[:\s]/)[0];
/** Mensagem em português para o erro da Autentique. O texto original nunca traz o token. */
export function traduzirErro(status: number, corpo: Solto): string {
  const e = corpo?.errors?.[0], msg = String(e?.message ?? corpo?.message ?? "");
  if (status === 429 || /too many attempts/i.test(msg)) return "Muitas chamadas à Autentique em pouco tempo. Espere um minuto e tente de novo.";
  if (status === 401 || /^unauthori[sz]ed|unauthenticated/i.test(msg)) return ERROS.unauthorized;
  const v = e?.extensions?.validation as Record<string, string[]> | undefined;
  if (v && Object.keys(v).length) return Object.entries(v).slice(0, 3).map(([campo, regras]) => {
    const r = chaveErro(String(([] as string[]).concat(regras)[0] ?? "")), partes = campo.split("."), nome = [...partes].reverse().find((x) => CAMPOS[x]), n = campo.match(/signers\.(\d+)/)?.[1];
    return ERROS[r] ?? `${nome ? CAMPOS[nome] : `O campo "${campo}"`}${n ? ` do signatário ${+n + 1}` : ""} ${REGRAS[r] ?? `foi recusado pela Autentique (${r})`}.`;
  }).join(" ");
  if (/document not found/i.test(msg)) return ERROS.document_not_found;
  return ERROS[chaveErro(msg)] ?? (msg ? `A Autentique recusou o pedido: ${msg.slice(0, 200)}` : `A Autentique respondeu com erro (${status}).`);
}
