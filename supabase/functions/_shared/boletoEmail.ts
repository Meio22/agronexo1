export interface DadosBoleto { cooperativa: string; descricao: string | null; valor: string; vencimento: string; linha: string | null; url: string | null; vencido?: boolean }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** E-mail do boleto na identidade do Agronexo, com versão em texto. */
export function boletoEmail(d: DadosBoleto): { subject: string; html: string; text: string } {
  const f = "font-family:Arial,Helvetica,sans-serif;";
  const url = d.url && /^https?:\/\//.test(d.url) ? d.url : null;
  const intro = d.vencido ? "O boleto abaixo está vencido. Se o pagamento já foi feito, desconsidere esta mensagem." : "Segue o boleto da sua cooperativa no Agronexo.";
  const linha = (r: string, v: string) => `<tr><td style="${f}padding:10px 0;border-bottom:1px solid #e3e1dd;font-size:14px;color:#5a6769;">${r}</td><td align="right" style="${f}padding:10px 0;border-bottom:1px solid #e3e1dd;font-size:15px;font-weight:bold;color:#1f2d30;">${esc(v)}</td></tr>`;
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Boleto Agronexo</title></head>
<body style="margin:0;padding:0;background-color:#f0efed;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f0efed"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:560px;background-color:#ffffff;border-radius:8px;">
<tr><td align="center" bgcolor="#134f58" style="${f}background-color:#134f58;padding:26px 24px;border-radius:8px 8px 0 0;color:#ffffff;font-size:26px;font-weight:bold;">Agronexo</td></tr>
<tr><td style="${f}padding:30px 28px 8px;color:#1f2d30;">
<h1 style="margin:0 0 12px;font-size:21px;line-height:1.3;color:#134f58;">Olá, ${esc(d.cooperativa)}</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.6;">${intro}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${d.descricao ? linha("Descrição", d.descricao) : ""}${linha("Valor", d.valor)}${linha("Vencimento", d.vencimento)}
</table></td></tr>
${url ? `<tr><td align="center" style="padding:22px 28px 8px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#f6aa42" style="background-color:#f6aa42;border-radius:6px;"><a href="${esc(url)}" target="_blank" style="${f}display:inline-block;padding:14px 26px;font-size:16px;font-weight:bold;color:#0b2f35;text-decoration:none;">Visualizar / Baixar Boleto</a></td></tr></table></td></tr>` : ""}
${d.linha ? `<tr><td style="${f}padding:20px 28px 8px;font-size:14px;color:#5a6769;">Linha digitável<div style="margin-top:6px;padding:12px 14px;background-color:#fdf3e3;border-radius:6px;font-family:'Courier New',monospace;font-size:14px;line-height:1.5;color:#1f2d30;word-break:break-all;">${esc(d.linha)}</div></td></tr>` : ""}
<tr><td style="${f}padding:22px 28px;font-size:12px;line-height:1.5;color:#5a6769;">Antes de pagar, confira no aplicativo do banco o valor e o nome do beneficiário. O banco pode levar até 2 dias úteis para confirmar o pagamento.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [`Olá, ${d.cooperativa}`, "", intro, "", d.descricao && `Descrição: ${d.descricao}`, `Valor: ${d.valor}`, `Vencimento: ${d.vencimento}`, d.linha && `Linha digitável: ${d.linha}`, url && `Boleto: ${url}`].filter((l) => l !== null).join("\n");
  return { subject: `${d.vencido ? "Boleto vencido" : "Boleto Agronexo"} — ${d.valor}, vencimento ${d.vencimento}`, html, text };
}
