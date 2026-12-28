// Regras do código de acesso por e-mail (verificação em duas etapas). Usado pela função auth-2fa e pela tela.
export const VALIDADE_MIN = 10;
export const REENVIO_SEG = 60;

/** Seis dígitos sorteados com gerador criptográfico, sem favorecer nenhum número. */
export function gerarCodigo(): string {
  const limite = 4_294_000_000; // maior múltiplo de 1.000.000 que cabe em 32 bits
  const n = new Uint32Array(1);
  do crypto.getRandomValues(n); while (n[0] >= limite);
  return String(n[0] % 1_000_000).padStart(6, "0");
}

/** HMAC-SHA256 em hexadecimal. O id do usuário entra na conta: o mesmo código gera marcas diferentes para cada pessoa. */
export async function hashCodigo(segredo: string, userId: string, codigo: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(`2fa:${userId}:${codigo}`)));
  return Array.from(s, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compara sem parar na primeira diferença, para o tempo de resposta não dar pistas. */
export function iguais(a: string, b: string): boolean {
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

/** joao@dominio.com → j***o@dominio.com */
export function mascararEmail(email: string): string {
  const i = email.lastIndexOf("@");
  if (i < 1) return "***";
  const nome = email.slice(0, i);
  return `${nome[0]}***${nome.length > 2 ? nome[nome.length - 1] : ""}${email.slice(i)}`;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** E-mail do código na identidade do Agronexo, com versão em texto. */
export function codigoEmail(nome: string, codigo: string): { subject: string; html: string; text: string } {
  const f = "font-family:Arial,Helvetica,sans-serif;";
  const ola = nome.trim() ? `Olá, ${nome.trim()}` : "Olá";
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Código de acesso Agronexo</title></head>
<body style="margin:0;padding:0;background-color:#f0efed;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f0efed"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:560px;background-color:#ffffff;border-radius:8px;">
<tr><td align="center" bgcolor="#134f58" style="${f}background-color:#134f58;padding:26px 24px;border-radius:8px 8px 0 0;color:#ffffff;font-size:26px;font-weight:bold;">Agronexo</td></tr>
<tr><td style="${f}padding:30px 28px 8px;color:#1f2d30;">
<h1 style="margin:0 0 12px;font-size:21px;line-height:1.3;color:#134f58;">${esc(ola)}</h1>
<p style="margin:0;font-size:16px;line-height:1.6;">Use o código abaixo para concluir sua entrada no Agronexo.</p></td></tr>
<tr><td style="padding:20px 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#fdf3e3" style="background-color:#fdf3e3;border-radius:6px;padding:22px 8px;font-family:'Courier New',monospace;font-size:36px;font-weight:bold;letter-spacing:8px;line-height:1.2;color:#134f58;">${codigo}</td></tr></table></td></tr>
<tr><td style="${f}padding:0 28px 28px;font-size:14px;line-height:1.6;color:#5a6769;">
<p style="margin:0 0 12px;"><strong style="color:#1f2d30;">O código vale por ${VALIDADE_MIN} minutos</strong> e só pode ser usado uma vez. Não passe este código para ninguém.</p>
<p style="margin:0;">Se não foi você que tentou entrar, ignore este e-mail e troque sua senha: alguém pode estar usando a senha atual.</p></td></tr>
</table></td></tr></table></body></html>`;
  const text = `${ola}\n\nSeu código de acesso ao Agronexo: ${codigo}\n\nO código vale por ${VALIDADE_MIN} minutos e só pode ser usado uma vez. Não passe este código para ninguém.\n\nSe não foi você que tentou entrar, ignore este e-mail e troque sua senha: alguém pode estar usando a senha atual.`;
  return { subject: "Seu código de acesso — Agronexo", html, text };
}
