import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { checkLimit, logUsage } from "../_shared/usage.ts";
import { callerHasOrg } from "../_shared/callerAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { organization_id, number, text } = await req.json();
    if (!(await callerHasOrg(req, organization_id))) {
      return new Response(JSON.stringify({ success: false, error: "Sem acesso a esta organização" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (!organization_id || !number || !text) {
      return new Response(JSON.stringify({ success: false, error: "organization_id, number e text são obrigatórios" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: config } = await supabase.from("whatsapp_instances").select("*").eq("organization_id", organization_id).maybeSingle();

    if (!config) {
      return new Response(JSON.stringify({ success: false, error: "UAZAPI não configurada" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const bloqueio = await checkLimit(supabase, organization_id, "uazapi");
    if (bloqueio) return new Response(JSON.stringify({ success: false, error: bloqueio }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    let formattedNumber = number.replace(/\D/g, '');
    if (!formattedNumber.startsWith('55') && formattedNumber.length <= 11) {
      formattedNumber = '55' + formattedNumber;
    }

    const baseUrl = config.base_url.replace(/\/+$/, '');
    const response = await fetch(`${baseUrl}/send/text`, {
      method: 'POST',
      headers: { 'token': config.api_key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ number: formattedNumber, text, delay: 1000, readchat: true }),
    });

    const result = await response.json();

    await logUsage(supabase, organization_id, "uazapi", "send_text", 1, !result.error, result.error ? String(result.error) : undefined);
    if (result.error) {
      return new Response(JSON.stringify({ success: false, error: result.error }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Save outgoing message
    await supabase.from("whatsapp_messages").insert({
      organization_id, phone: formattedNumber, direction: 'out', content: text, message_id: result.key?.id || null,
    });

    return new Response(JSON.stringify({ success: true, message: "Mensagem enviada" }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ success: false, error: error instanceof Error ? error.message : "Erro interno" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
