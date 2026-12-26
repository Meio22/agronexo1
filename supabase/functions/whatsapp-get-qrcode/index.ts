import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callerHasOrg } from "../_shared/callerAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { organization_id, instance_type } = await req.json();
    if (!(await callerHasOrg(req, organization_id))) {
      return new Response(JSON.stringify({ success: false, error: "Sem acesso a esta organização" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const type = instance_type || 'cooperativa';

    if (!organization_id) {
      return new Response(JSON.stringify({ success: false, error: "organization_id é obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: config } = await supabase.from("whatsapp_instances").select("*")
      .eq("organization_id", organization_id).eq("instance_type", type).maybeSingle();

    if (!config) {
      return new Response(JSON.stringify({ success: false, error: "UAZAPI não configurada" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const baseUrl = config.base_url.replace(/\/+$/, '');
    const response = await fetch(`${baseUrl}/instance/connect`, {
      method: 'POST',
      headers: { 'token': config.api_key, 'Accept': 'application/json', 'Content-Type': 'application/json' },
    });

    if (response.ok) {
      const data = JSON.parse(await response.text());
      if (data.connected === true && data.loggedIn === true) {
        return new Response(JSON.stringify({ success: true, already_connected: true }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const instanceData = data.instance || data;
      const qrCode = instanceData.qrcode || instanceData.QRCode || instanceData.qr;
      if (qrCode) {
        return new Response(JSON.stringify({
          success: true,
          qrcode: qrCode.startsWith('data:') ? qrCode : `data:image/png;base64,${qrCode}`,
          paircode: instanceData.paircode || null,
        }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    return new Response(JSON.stringify({ success: false, error: "QR Code não disponível. Tente novamente." }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ success: false, error: error instanceof Error ? error.message : "Erro interno" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
