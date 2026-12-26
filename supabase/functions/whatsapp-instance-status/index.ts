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
      return new Response(JSON.stringify({ success: false, configured: false, status: 'unknown', is_connected: false }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: config } = await supabase
      .from("whatsapp_instances")
      .select("*")
      .eq("organization_id", organization_id)
      .eq("instance_type", type)
      .maybeSingle();

    if (!config) {
      return new Response(JSON.stringify({ success: true, configured: false, status: 'not_configured', is_connected: false }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const baseUrl = config.base_url.replace(/\/+$/, '');

    try {
      const response = await fetch(`${baseUrl}/instance/status`, {
        method: 'GET',
        headers: { 'token': config.api_key, 'Accept': 'application/json' },
      });

      if (response.ok) {
        const data = JSON.parse(await response.text());
        const instanceData = data.instance || {};
        const statusData = data.status || {};
        const isConnected = instanceData.status === "connected" || (statusData.connected === true && statusData.loggedIn === true);

        return new Response(JSON.stringify({
          success: true, configured: true,
          status: isConnected ? 'connected' : (instanceData.status || 'disconnected'),
          is_connected: isConnected,
          instance_name: config.instance_name,
          profile_name: instanceData.profileName || null,
        }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    } catch {}

    return new Response(JSON.stringify({
      success: true, configured: true, status: 'unknown', is_connected: false, instance_name: config.instance_name,
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (error) {
    return new Response(JSON.stringify({ success: false, configured: false, status: 'error', is_connected: false }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
