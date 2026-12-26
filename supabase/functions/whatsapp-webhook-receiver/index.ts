import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function extractPhone(chatId: string | undefined): string {
  if (!chatId) return '';
  return chatId.split('@')[0].replace(/\D/g, '');
}

// Normaliza telefone BR para DDD + 8 últimos dígitos (remove DDI 55 e o nono dígito)
function normalizePhoneBR(num: string | null | undefined): string {
  if (!num) return '';
  let d = String(num).replace(/\D/g, '');
  if (d.startsWith('55') && d.length >= 12) d = d.substring(2);
  if (d.length === 11) d = d.substring(0, 2) + d.substring(3);
  return d;
}

// Busca a conversa do contato tolerando diferenças de formatação do telefone
async function findConversa(
  supabase: any,
  orgId: string,
  phone: string,
  instanceType: string,
): Promise<{ id: string; nao_lidas: number | null; bot_enabled: boolean } | null> {
  const { data, error } = await supabase
    .from("conversas_whatsapp")
    .select("id, nao_lidas, bot_enabled, contato_telefone")
    .eq("organization_id", orgId)
    .eq("instance_type", instanceType);
  if (error) {
    console.error('[webhook] Error fetching conversa:', error.message);
    return null;
  }
  const target = normalizePhoneBR(phone);
  const found = (data || []).find((c: any) => normalizePhoneBR(c.contato_telefone) === target);
  return found || null;
}

function isAudioMessage(msg: Record<string, any>): boolean {
  const mediaType = ((msg.mediaType || '') as string).toLowerCase();
  const messageType = ((msg.messageType || '') as string).toLowerCase();
  const type = ((msg.type || '') as string).toLowerCase();
  const mimetype = (msg.content?.mimetype || msg.mimetype || '').toLowerCase();

  if (['ptt', 'audio'].includes(mediaType)) return true;
  if (messageType.includes('audio')) return true;
  if (['audio', 'ptt', 'voice', 'ptv', 'myaudio'].includes(type)) return true;
  if (type === 'media' && mimetype.startsWith('audio/')) return true;
  return false;
}

function classifyMessageType(msg: Record<string, any>): string {
  if (isAudioMessage(msg)) return 'audio';
  const t = ((msg.type || '') as string).toLowerCase();
  const mt = ((msg.mediaType || '') as string).toLowerCase();
  if (['image', 'video', 'document', 'sticker', 'media'].includes(t) || ['image', 'video', 'document', 'sticker'].includes(mt)) return 'media';
  return 'text';
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const rawBody = await req.text();
    let payload: Record<string, any> = {};
    try { payload = JSON.parse(rawBody); } catch {
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const eventType = (payload.EventType || 'unknown') as string;
    const instanceName = (payload.instanceName || 'unknown') as string;

    console.log(`[webhook] Event: ${eventType} instance: ${instanceName}`);

    if (eventType !== 'messages' && eventType !== 'messages_update') {
      return new Response(JSON.stringify({ success: true, event: eventType }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: instance } = await supabase
      .from("whatsapp_instances")
      .select("organization_id, instance_type, base_url, api_key")
      .eq("instance_name", instanceName)
      .maybeSingle();

    if (!instance) {
      console.log(`[webhook] Instance not mapped: ${instanceName}`);
      return new Response(JSON.stringify({ success: true }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const orgId = instance.organization_id;
    const instanceType = (instance as any).instance_type || 'cooperativa';
    const instanceBaseUrl = ((instance as any).base_url || '').replace(/\/+$/, '');
    const instanceToken = (instance as any).api_key || '';
    const msg = payload.message || {};
    const chat = payload.chat;
    const isFromMe = msg.fromMe === true || msg.wasSentByApi === true;
    const isGroup = !!(msg.isGroup || chat?.wa_isGroup || (msg.chatid && String(msg.chatid).includes('@g.us')));
    const phone = extractPhone(chat?.wa_chatid || msg.chatid);
    const contactName = msg.senderName || chat?.wa_name || chat?.wa_contactName || phone;
    const messageId = (msg.id || msg.messageid || '') as string;
    const messageType = classifyMessageType(msg);
    const content = msg.text || (typeof msg.content === 'string' ? msg.content : msg.content?.caption) || '';

    console.log(`[webhook] event=${eventType} msgType=${messageType} fromMe=${isFromMe} isGroup=${isGroup} phone=${phone} contentLen=${content.length} messageId=${messageId}`);

    // Skip rules
    if (isFromMe || isGroup || !phone) {
      console.log(`[webhook] Skipping: fromMe=${isFromMe} group=${isGroup} phone=${!!phone}`);
      return new Response(JSON.stringify({ success: true, skipped: true }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Deduplication
    if (messageId) {
      const { data: existing } = await supabase
        .from("whatsapp_messages")
        .select("id, content, message_type")
        .eq("message_id", messageId)
        .eq("organization_id", orgId)
        .maybeSingle();

      if (existing) {
        // messages_update for pending audio: re-trigger chatbot
        if (eventType === 'messages_update' && existing.message_type === 'audio' &&
            existing.content === '[Áudio pendente de transcrição]') {
          const convForAudio = await findConversa(supabase, orgId, phone, instanceType);
          if (convForAudio && convForAudio.bot_enabled === false) {
            console.log(`[webhook] automação desligada — retry de áudio bloqueado para ${phone}`);
          } else {
            console.log(`[webhook] messages_update retry for pending audio: ${existing.id}`);
            await triggerChatbot(supabase, orgId, instanceType, phone, contactName, '', {
              message_type: 'audio',
              message_id: messageId,
              base_url: instanceBaseUrl,
              api_key: instanceToken,
              db_message_id: existing.id,
            });
          }
        } else {
          console.log(`[webhook] Duplicate skipped: ${messageId}`);
        }
        return new Response(JSON.stringify({ success: true, dedup: true }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // For non-audio, require content
    if (!content && messageType !== 'audio') {
      console.log(`[webhook] Skipping: no content and type=${messageType}`);
      return new Response(JSON.stringify({ success: true, skipped: true }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Insert message immediately
    const insertContent = messageType === 'audio' && !content ? '[Áudio pendente de transcrição]' : content;

    // Upsert conversa_whatsapp
    const existingConversa = await findConversa(supabase, orgId, phone, instanceType);

    let botEnabled = true;
    if (existingConversa) {
      botEnabled = existingConversa.bot_enabled !== false;
      const { error: updateErr } = await supabase.from("conversas_whatsapp").update({
        contato_nome: contactName,
        ultima_mensagem: insertContent.substring(0, 200),
        ultima_mensagem_at: new Date().toISOString(),
        nao_lidas: (existingConversa.nao_lidas || 0) + 1,
      }).eq("id", existingConversa.id);
      if (updateErr) console.error('[webhook] Error updating conversa:', updateErr);
    } else {
      const { error: insertErr } = await supabase.from("conversas_whatsapp").insert({
        organization_id: orgId,
        contato_telefone: phone,
        contato_nome: contactName,
        ultima_mensagem: insertContent.substring(0, 200),
        ultima_mensagem_at: new Date().toISOString(),
        nao_lidas: 1,
        status: 'open',
        instance_type: instanceType,
      });
      if (insertErr) console.error('[webhook] Error inserting conversa:', insertErr);
    }

    const { data: inserted } = await supabase.from("whatsapp_messages").insert({
      organization_id: orgId,
      phone,
      contact_name: contactName,
      direction: 'in',
      content: insertContent,
      message_id: messageId,
      message_type: messageType,
      instance_type: instanceType,
    }).select('id').single();

    const dbMessageId = inserted?.id || '';
    console.log(`[webhook] Inserted message: type=${messageType} dbId=${dbMessageId} messageId=${messageId} botEnabled=${botEnabled}`);

    // Trigger chatbot only if automation is enabled for this conversation
    if (!botEnabled) {
      console.log(`[webhook] Bot disabled for conversation with ${phone} — skipping chatbot trigger.`);
    } else if (messageType === 'audio') {
      // Audio: pass metadata so chatbot downloads, transcribes, updates, and responds
      await triggerChatbot(supabase, orgId, instanceType, phone, contactName, '', {
        message_type: 'audio',
        message_id: messageId,
        base_url: instanceBaseUrl,
        api_key: instanceToken,
        db_message_id: dbMessageId,
      });
    } else if (content) {
      // Text: trigger chatbot with content directly
      await triggerChatbot(supabase, orgId, instanceType, phone, contactName, content, null);
    }

    return new Response(JSON.stringify({ success: true }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error('[webhook] Error:', error);
    return new Response(JSON.stringify({ success: true }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});

// Trigger chatbot function
async function triggerChatbot(
  supabase: any, orgId: string, instanceType: string,
  phone: string, contactName: string, content: string,
  audioMeta: { message_type: string; message_id: string; base_url: string; api_key: string; db_message_id: string } | null
) {
  const agentType = instanceType === 'comercial' ? 'comercial' : 'cooperativa';
  const { data: agent } = await supabase
    .from("chatbot_agents")
    .select("id, is_active, system_prompt, model, temperature, max_tokens")
    .eq("organization_id", orgId)
    .eq("agent_type", agentType)
    .eq("is_active", true)
    .maybeSingle();

  if (agent) {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const body: Record<string, any> = {
      organization_id: orgId, phone, contact_name: contactName, content, agent,
      agent_type: agentType,
    };
    if (audioMeta) {
      body.audio_meta = audioMeta;
    }

    fetch(`${SUPABASE_URL}/functions/v1/whatsapp-chatbot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
      body: JSON.stringify(body),
    }).catch(e => console.error('[webhook] Chatbot trigger error:', e));
  }
}
