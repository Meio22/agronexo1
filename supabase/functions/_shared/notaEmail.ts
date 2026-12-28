export interface DadosNota { cooperativa: string; numero: string | null; descricao: string; valor: string; emissao: string; pdfUrl: string; xmlUrl: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** E-mail da nota de serviço na identidade do Agronexo, com versão em texto. */
export function notaEmail(d: DadosNota): { subject: string; html: string; text: string } {
  if (![d.pdfUrl, d.xmlUrl].every((u) => /^https?:\/\//.test(u))) throw new Error("endereço da nota inválido");
  const f = "font-family:Arial,Helvetica,sans-serif;";
  const intro = "A nota fiscal de serviço da sua cooperativa no Agronexo foi emitida. Os arquivos estão nos botões abaixo.";
  const linhas: [string, string][] = [...(d.numero ? [["Número da nota", d.numero] as [string, string]] : []), ["Serviço", d.descricao], ["Valor", d.valor], ["Data de emissão", d.emissao]];
  const botao = (url: string, texto: string, fundo: string, cor: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 12px;"><tr><td align="center" bgcolor="${fundo}" style="background-color:${fundo};border:1px solid ${cor === "#134f58" ? cor : fundo};border-radius:6px;"><a href="${esc(url)}" target="_blank" style="${f}display:inline-block;padding:14px 26px;font-size:16px;font-weight:bold;color:${cor};text-decoration:none;">${texto}</a></td></tr></table>`;
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nota fiscal Agronexo</title></head>
<body style="margin:0;padding:0;background-color:#f0efed;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f0efed"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:560px;background-color:#ffffff;border-radius:8px;">
<tr><td align="center" bgcolor="#134f58" style="${f}background-color:#134f58;padding:26px 24px;border-radius:8px 8px 0 0;color:#ffffff;font-size:26px;font-weight:bold;">Agronexo</td></tr>
<tr><td style="${f}padding:30px 28px 8px;color:#1f2d30;">
<h1 style="margin:0 0 12px;font-size:21px;line-height:1.3;color:#134f58;">Olá, ${esc(d.cooperativa)}</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.6;">${intro}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${linhas.map(([r, v]) => `<tr><td valign="top" style="${f}padding:10px 12px 10px 0;border-bottom:1px solid #e3e1dd;font-size:14px;color:#5a6769;white-space:nowrap;">${r}</td><td align="right" style="${f}padding:10px 0;border-bottom:1px solid #e3e1dd;font-size:15px;font-weight:bold;color:#1f2d30;">${esc(v).replace(/\n/g, "<br>")}</td></tr>`).join("")}
</table></td></tr>
<tr><td align="center" style="padding:24px 28px 4px;">${botao(d.pdfUrl, "Baixar PDF da Nota Fiscal", "#f6aa42", "#0b2f35")}${botao(d.xmlUrl, "Baixar XML", "#ffffff", "#134f58")}</td></tr>
<tr><td style="${f}padding:12px 28px 24px;font-size:12px;line-height:1.5;color:#5a6769;">Guarde o PDF e o XML: a contabilidade da cooperativa pode precisar dos dois.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [`Olá, ${d.cooperativa}`, "", intro, "", ...linhas.map(([r, v]) => `${r}: ${v}`), "", `PDF da nota fiscal: ${d.pdfUrl}`, `XML: ${d.xmlUrl}`].join("\n");
  return { subject: `Nota fiscal Agronexo${d.numero ? ` nº ${d.numero}` : ""} — ${d.valor}`, html, text };
}
