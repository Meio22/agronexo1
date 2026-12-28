// Envio de e-mail pelo SMTP do projeto. A senha cadastrada em Authentication > SMTP não é visível para as funções,
// por isso os mesmos dados precisam estar nos secrets SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS e SMTP_FROM.
import { Buffer } from "node:buffer";
import nodemailer from "npm:nodemailer@6.9.16";

const env = (k: string) => Deno.env.get(k)?.trim() || "";
export const emailConfigurado = () => ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"].every((k) => !!env(k));

export async function enviarEmail(m: { to: string; subject: string; html: string; text: string; attachments?: { filename: string; content: Uint8Array; contentType: string }[] }): Promise<void> {
  if (!emailConfigurado()) throw new Error("SMTP não configurado");
  const port = Number(env("SMTP_PORT")) || 465;
  const t = nodemailer.createTransport({
    host: env("SMTP_HOST"), port, secure: port === 465,
    auth: { user: env("SMTP_USER"), pass: Deno.env.get("SMTP_PASS")! },
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000,
  });
  try { await t.sendMail({ from: env("SMTP_FROM") || `Agronexo <${env("SMTP_USER")}>`, ...m, attachments: m.attachments?.map((a) => ({ ...a, content: Buffer.from(a.content) })) }); } finally { t.close(); }
}
