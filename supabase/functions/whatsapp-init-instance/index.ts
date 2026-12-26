import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { organization_id, instance_name, instance_type } = await req.json();
    const type = instance_type || 'cooperativa';

    if (!organization_id || !instance_name) {
      return new Response(
        JSON.stringify({ success: false, error: "organization_id e instance_name são obrigatórios" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const UAZAPI_BASE_URL = Deno.env.get("UAZAPI_BASE_URL");
    const UAZAPI_ADMIN_TOKEN = Deno.env.get("UAZAPI_ADMIN_TOKEN");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!UAZAPI_BASE_URL || !UAZAPI_ADMIN_TOKEN) {
      return new Response(
        JSON.stringify({ success: false, error: "UAZAPI não configurada no servidor." }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const baseUrl = UAZAPI_BASE_URL.replace(/\/+$/, '');
    const normalizedName = instance_name.toLowerCase().replace(/[^a-z0-9]/g, '-').substring(0, 50);

    const response = await fetch(`${baseUrl}/instance/init`, {
      method: 'POST',
      headers: { 'admintoken': UAZAPI_ADMIN_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: normalizedName }),
    });

    const responseText = await response.text();
    console.log('[whatsapp-init] Response:', response.status, responseText.substring(0, 500));

    if (!response.ok && response.status !== 201) {
      let errorMessage = `Erro ao criar instância (HTTP ${response.status})`;
      try { const d = JSON.parse(responseText); errorMessage = d.error || d.message || errorMessage; } catch {}
      return new Response(JSON.stringify({ success: false, error: errorMessage }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    let result;
    try { result = JSON.parse(responseText); } catch {
      return new Response(JSON.stringify({ success: false, error: "Resposta inválida da UAZAPI" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const instanceToken = result.token || result.instance?.token;
    if (!instanceToken) {
      return new Response(JSON.stringify({ success: false, error: "Token não retornado pela UAZAPI" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: existing } = await supabase
      .from("whatsapp_instances")
      .select("id")
      .eq("organization_id", organization_id)
      .eq("instance_type", type)
      .maybeSingle();

    if (existing) {
      await supabase.from("whatsapp_instances").update({
        base_url: baseUrl, instance_name: normalizedName, api_key: instanceToken,
      }).eq("id", existing.id);
    } else {
      const { error: insertError } = await supabase.from("whatsapp_instances").insert({
        organization_id, instance_name: normalizedName, base_url: baseUrl, api_key: instanceToken, instance_type: type,
      });
      if (insertError) {
        return new Response(JSON.stringify({ success: false, error: `Erro ao salvar: ${insertError.message}` }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    const webhookUrl = `${SUPABASE_URL}/functions/v1/whatsapp-webhook-receiver`;
    let webhookConfigured = false;
    try {
      const wr = await fetch(`${baseUrl}/webhook`, {
        method: 'POST',
        headers: { 'token': instanceToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: webhookUrl, enabled: true, events: ["connection", "messages", "messages_update"], exclude: ["wasSentByApi", "isGroupYes"] }),
      });
      webhookConfigured = wr.ok;
    } catch {}

    // Auto-create commercial agent if instance_type is 'comercial'
    if (type === 'comercial') {
      const { data: existingAgent } = await supabase
        .from("chatbot_agents")
        .select("id")
        .eq("organization_id", organization_id)
        .eq("agent_type", "comercial")
        .maybeSingle();

      if (!existingAgent) {
        await supabase.from("chatbot_agents").insert({
          organization_id,
          agent_type: 'comercial',
          is_active: true,
          model: 'openai/gpt-5-mini',
          temperature: 0.7,
          max_tokens: 1000,
          system_prompt: `Você é um assistente comercial da cooperativa. Seu papel é atender clientes via WhatsApp com foco em vendas.

Suas capacidades:
1. **Catálogo**: Quando o cliente pedir para ver os produtos ou o catálogo, use a ferramenta "enviar_catalogo" para enviar o link.
2. **Consulta de produtos**: Use "listar_produtos_catalogo" para buscar produtos disponíveis, preços e estoque. Informe detalhes ao cliente.
3. **Pedidos**: Quando o cliente quiser comprar, colete os itens desejados, quantidades, nome completo e endereço de entrega. Confirme o resumo do pedido com o cliente ANTES de usar "criar_pedido_whatsapp".
4. **Dúvidas**: Responda sobre produtos, preços, disponibilidade e formas de entrega.

Regras:
- Sempre confirme o pedido completo (itens, quantidades, total) com o cliente antes de finalizar.
- Seja cordial, objetivo e use linguagem acessível.
- Se o cliente perguntar algo fora do escopo comercial, oriente educadamente.`,
        });
        console.log('[whatsapp-init] Auto-created commercial agent for org:', organization_id);
      }
    }

    return new Response(JSON.stringify({
      success: true, instance_name: normalizedName, token: instanceToken,
      webhook_configured: webhookConfigured, webhook_url: webhookUrl,
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (error) {
    console.error('[whatsapp-init] Error:', error);
    return new Response(JSON.stringify({ success: false, error: error instanceof Error ? error.message : "Erro interno" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
