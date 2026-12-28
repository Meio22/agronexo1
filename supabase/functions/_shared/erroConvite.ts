/** Traduz o erro do Supabase Auth para algo que o gestor consiga resolver. */
export function erroConvite(e: { code?: string; message?: string; status?: number }): { status: number; error: string } {
  const m = (e.message || "").toLowerCase();
  if (e.code === "email_exists" || e.code === "user_already_exists" || m.includes("already been registered"))
    return { status: 409, error: "Este e-mail já tem cadastro no sistema. Use outro e-mail para o usuário master." };
  if (e.code === "over_email_send_rate_limit" || e.status === 429)
    return { status: 429, error: "Muitos envios em pouco tempo. Aguarde alguns minutos e tente de novo." };
  if (e.code === "email_address_invalid" || e.code === "validation_failed" || m.includes("invalid format"))
    return { status: 400, error: "E-mail inválido. Confira se foi digitado corretamente." };
  if (e.code === "email_address_not_authorized") return { status: 502, error: "O serviço de e-mail não está autorizado a enviar para este endereço." };
  return { status: 502, error: "O e-mail não pôde ser enviado. Confira a configuração de SMTP no Supabase e tente de novo." };
}
