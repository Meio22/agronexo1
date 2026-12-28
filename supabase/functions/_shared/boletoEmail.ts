export interface DadosBoleto {
  cooperativa: string; descricao: string | null; valor: string; vencimento: string; regras?: string[]; linha: string | null;
  pdfUrl: string | null; faturaUrl?: string | null; vencido?: boolean;
  /** Há chave Pix ativa na conta do Asaas, então o PDF sai com QR Code */
  pix?: boolean;
  /** "3 de 12", quando é uma parcela */
  parcela?: string | null;
  /** Só no envio do carnê inteiro */
  parcelas?: { numero: number; vencimento: string; valor: string }[]; anexo?: boolean;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const seguro = (u?: string | null) => (u && /^https?:\/\//.test(u) ? u : null);
const MAX_LISTA = 24;

/** E-mail do boleto na identidade do Agronexo, com versão em texto. */
export function boletoEmail(d: DadosBoleto): { subject: string; html: string; text: string } {
  const f = "font-family:Arial,Helvetica,sans-serif;";
  const pdf = seguro(d.pdfUrl), fatura = seguro(d.faturaUrl), regras = d.regras || [], n = d.parcelas?.length || 0;
  const intro = d.vencido ? "O boleto abaixo está vencido. Se o pagamento já foi feito, desconsidere esta mensagem."
    : n ? `Segue o carnê da sua cooperativa no Agronexo, com ${n} parcelas.${d.anexo ? " O PDF com todos os boletos está anexado." : ""} Abaixo estão os dados da primeira parcela.`
    : "Segue o boleto da sua cooperativa no Agronexo.";
  const avisoPix = d.pix ? "Se preferir, pague com Pix: o QR Code está impresso no PDF do boleto." : null;
  const linha = (r: string, v: string) => `<tr><td valign="top" style="${f}padding:10px 12px 10px 0;border-bottom:1px solid #e3e1dd;font-size:14px;color:#5a6769;">${r}</td><td align="right" style="${f}padding:10px 0;border-bottom:1px solid #e3e1dd;font-size:15px;font-weight:bold;color:#1f2d30;">${esc(v)}</td></tr>`;
  const lista = (d.parcelas || []).slice(0, MAX_LISTA);
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Boleto Agronexo</title></head>
<body style="margin:0;padding:0;background-color:#f0efed;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f0efed"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:560px;background-color:#ffffff;border-radius:8px;">
<tr><td align="center" bgcolor="#134f58" style="${f}background-color:#134f58;padding:26px 24px;border-radius:8px 8px 0 0;color:#ffffff;font-size:26px;font-weight:bold;">Agronexo</td></tr>
<tr><td style="${f}padding:30px 28px 8px;color:#1f2d30;">
<h1 style="margin:0 0 12px;font-size:21px;line-height:1.3;color:#134f58;">Olá, ${esc(d.cooperativa)}</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.6;">${intro}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${d.descricao ? linha("Descrição", d.descricao) : ""}${d.parcela ? linha("Parcela", d.parcela) : ""}${linha("Valor", d.valor)}${linha("Vencimento", d.vencimento)}
</table>
${regras.length ? `<p style="margin:14px 0 0;font-size:14px;line-height:1.7;color:#5a6769;">${regras.map(esc).join("<br>")}</p>` : ""}</td></tr>
${d.linha ? `<tr><td style="${f}padding:20px 28px 8px;font-size:14px;color:#5a6769;">Linha digitável${n ? " da primeira parcela" : ""}<div style="margin-top:6px;padding:14px;background-color:#fdf3e3;border-radius:6px;font-family:'Courier New',monospace;font-size:15px;font-weight:bold;line-height:1.5;color:#1f2d30;word-break:break-all;">${esc(d.linha)}</div></td></tr>` : ""}
${pdf ? `<tr><td align="center" style="padding:22px 28px 8px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#f6aa42" style="background-color:#f6aa42;border-radius:6px;"><a href="${esc(pdf)}" target="_blank" style="${f}display:inline-block;padding:14px 26px;font-size:16px;font-weight:bold;color:#0b2f35;text-decoration:none;">Baixar Boleto em PDF</a></td></tr></table></td></tr>` : ""}
${fatura ? `<tr><td align="center" style="${f}padding:8px 28px;font-size:14px;"><a href="${esc(fatura)}" target="_blank" style="color:#134f58;">Acessar Fatura Online</a></td></tr>` : ""}
${avisoPix ? `<tr><td align="center" style="${f}padding:8px 28px;font-size:14px;line-height:1.5;color:#5a6769;">${avisoPix}</td></tr>` : ""}
${n ? `<tr><td style="${f}padding:18px 28px 0;font-size:14px;color:#5a6769;"><b style="color:#1f2d30;">Parcelas</b><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:6px;">${lista.map((p) => `<tr><td style="${f}padding:6px 0;border-bottom:1px solid #e3e1dd;font-size:14px;color:#1f2d30;">${p.numero}ª</td><td style="${f}padding:6px 0;border-bottom:1px solid #e3e1dd;font-size:14px;color:#1f2d30;">${esc(p.vencimento)}</td><td align="right" style="${f}padding:6px 0;border-bottom:1px solid #e3e1dd;font-size:14px;color:#1f2d30;">${esc(p.valor)}</td></tr>`).join("")}</table>${n > MAX_LISTA ? `<div style="margin-top:6px;">E mais ${n - MAX_LISTA} parcelas.</div>` : ""}</td></tr>` : ""}
<tr><td style="${f}padding:22px 28px;font-size:12px;line-height:1.5;color:#5a6769;">Antes de pagar, confira no aplicativo do banco o valor e o nome do beneficiário. O banco pode levar até 2 dias úteis para confirmar o pagamento.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [`Olá, ${d.cooperativa}`, "", intro, "", d.descricao && `Descrição: ${d.descricao}`, d.parcela && `Parcela: ${d.parcela}`, `Valor: ${d.valor}`, `Vencimento: ${d.vencimento}`, ...regras, d.linha && `Linha digitável: ${d.linha}`, pdf && `Boleto em PDF: ${pdf}`, fatura && `Fatura online: ${fatura}`, avisoPix,
    ...lista.map((p) => `${p.numero}ª parcela: ${p.vencimento}, ${p.valor}`), n > MAX_LISTA ? `E mais ${n - MAX_LISTA} parcelas.` : null].filter((l) => l !== null && l !== undefined).join("\n");
  return { subject: d.vencido ? `Boleto vencido — ${d.valor}, vencimento ${d.vencimento}` : n ? `Carnê Agronexo — ${n} parcelas, primeira em ${d.vencimento}` : `Boleto Agronexo — ${d.valor}, vencimento ${d.vencimento}`, html, text };
}
