import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ─── Model helpers ───
function normalizeModel(model: string): string {
  const legacy: Record<string, string> = {
    'gpt-4o-mini': 'openai/gpt-5-mini',
    'gpt-4.1-mini': 'openai/gpt-5-mini',
    'gpt-4o': 'openai/gpt-5',
  };
  return legacy[model] || model;
}

function buildModelParams(model: string, temperature: number, tokenLimit: number): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  // GPT-5 family only supports temperature=1
  if (!model.startsWith('openai/gpt-5')) {
    params.temperature = temperature;
    params.max_tokens = tokenLimit;
  } else {
    params.max_completion_tokens = tokenLimit;
  }
  return params;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// ─── Tools: Cooperativa ───
const cooperativaTools = [
  {
    type: "function" as const,
    function: {
      name: "registrar_producao",
      description: "Registra produção de um beneficiário da cooperativa. O sistema validará o produto contra a lista cadastrada e usará o nome oficial se encontrar correspondência. A unidade é sempre kg.",
      parameters: {
        type: "object",
        properties: {
          produto: { type: "string", description: "Nome do produto (ex: mandioca, banana, alface)" },
          quantidade: { type: "number", description: "Quantidade produzida em kg" },
          data_producao: { type: "string", description: "Data da produção no formato YYYY-MM-DD" },
          disponivel_ate: { type: "string", description: "Data até quando o produto estará disponível, formato YYYY-MM-DD" },
          cpf: { type: "string", description: "CPF do membro para identificação alternativa" },
        },
        required: ["produto", "quantidade", "data_producao"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "orientar_caf",
      description: "Orientar o beneficiário sobre como tirar a CAF (Cadastro da Agricultura Familiar).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "info_pnae_paa",
      description: "Informações sobre os programas PNAE e PAA.",
      parameters: {
        type: "object",
        properties: {
          programa: { type: "string", enum: ["PNAE", "PAA", "ambos"], description: "Qual programa deseja informações" },
        },
      },
    },
  },
];

// ─── Tools: Comercial ───
const comercialTools = [
  {
    type: "function" as const,
    function: {
      name: "enviar_catalogo",
      description: "Retorna o link do catálogo público de produtos da cooperativa para enviar ao cliente.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "listar_produtos_catalogo",
      description: "Lista os produtos disponíveis no catálogo com nome, preço, unidade, descrição e estoque. Pode filtrar por categoria ou busca textual.",
      parameters: {
        type: "object",
        properties: {
          busca: { type: "string", description: "Termo de busca para filtrar produtos pelo nome" },
          categoria: { type: "string", description: "Categoria para filtrar produtos" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "criar_pedido_whatsapp",
      description: "Cria um pedido de compra via WhatsApp. Deve ser chamado após confirmação do cliente com os itens, quantidades, nome, telefone e endereço.",
      parameters: {
        type: "object",
        properties: {
          cliente_nome: { type: "string", description: "Nome do cliente" },
          itens: {
            type: "array",
            description: "Lista de itens do pedido",
            items: {
              type: "object",
              properties: {
                produto: { type: "string", description: "Nome do produto" },
                quantidade: { type: "number", description: "Quantidade desejada" },
              },
              required: ["produto", "quantidade"],
            },
          },
          endereco: { type: "string", description: "Endereço de entrega do cliente" },
          observacoes: { type: "string", description: "Observações adicionais do pedido" },
        },
        required: ["cliente_nome", "itens"],
      },
    },
  },
];

function getSupabase() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

function normalize(str: string): string {
  return str.toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
}

// Normaliza telefone BR para DDD + 8 últimos dígitos (remove DDI 55 e o 9 do celular).
// Ex: 556392373660 -> 6392373660 ; 63992373660 -> 6392373660 ; 6392373660 -> 6392373660
function normalizePhoneBR(num: string | null | undefined): string {
  if (!num) return '';
  let d = String(num).replace(/\D/g, '');
  if (d.startsWith('55') && d.length >= 12) d = d.substring(2);
  // Se ficou com 11 dígitos (DDD + 9XXXXXXXX), remove o 9 logo após o DDD
  if (d.length === 11) d = d.substring(0, 2) + d.substring(3);
  return d;
}

// Verifica se a automação (IA) está desativada para a conversa deste contato.
// Tolerante ao formato do telefone (DDI 55 e nono dígito).
async function isBotDisabledForConversation(
  supabase: ReturnType<typeof getSupabase>,
  orgId: string,
  phone: string,
  instanceType: string,
): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('conversas_whatsapp')
      .select('contato_telefone, bot_enabled')
      .eq('organization_id', orgId)
      .eq('instance_type', instanceType);
    if (error) {
      console.error('[chatbot] Erro ao verificar bot_enabled:', error.message);
      return false;
    }
    const target = normalizePhoneBR(phone);
    const conv = (data || []).find((c) => normalizePhoneBR(c.contato_telefone) === target);
    return !!conv && conv.bot_enabled === false;
  } catch (e) {
    console.error('[chatbot] Exceção ao verificar bot_enabled:', e);
    return false;
  }
}

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

function getSimilarity(a: string, b: string): number {
  const na = normalize(a), nb = normalize(b);
  if (na === nb) return 1.0;
  if (na.includes(nb) || nb.includes(na)) return 0.85;
  const maxLen = Math.max(na.length, nb.length);
  if (maxLen === 0) return 1.0;
  return 1 - levenshtein(na, nb) / maxLen;
}

async function findOrCreateProduct(supabase: ReturnType<typeof getSupabase>, orgId: string, inputProduct: string) {
  const { data: products } = await supabase
    .from("products").select("id, name, unit").eq("organization_id", orgId).eq("is_active", true);

  if (products && products.length > 0) {
    let best = { name: "", unit: "kg", similarity: 0 };
    for (const p of products) {
      const sim = getSimilarity(inputProduct, p.name);
      if (sim > best.similarity) best = { name: p.name, unit: p.unit || "kg", similarity: sim };
    }
    if (best.similarity >= 0.7) return { name: best.name, unit: best.unit, similarity: best.similarity, isNew: false };
  }

  const capitalizedName = inputProduct.charAt(0).toUpperCase() + inputProduct.slice(1).toLowerCase();
  await supabase.from("products").insert({ name: capitalizedName, unit: "kg", is_active: true, organization_id: orgId });
  return { name: capitalizedName, unit: "kg", similarity: 0, isNew: true };
}

// ─── Cooperativa tool execution ───
async function executeCooperativaToolCall(name: string, args: Record<string, unknown>, orgId: string, phone: string): Promise<string> {
  const supabase = getSupabase();
  switch (name) {
    case "registrar_producao": {
      const normalizedIncoming = normalizePhoneBR(phone);
      const { data: members } = await supabase.from("members").select("id, name, whatsapp, cpf").eq("organization_id", orgId);
      let member = members?.find(m => normalizePhoneBR(m.whatsapp) === normalizedIncoming && normalizedIncoming.length >= 10);
      console.log(`[chatbot] registrar_producao lookup: phone=${phone} normalized=${normalizedIncoming} foundByPhone=${!!member}`);
      if (!member && args.cpf) {
        const cpfDigits = (args.cpf as string).replace(/\D/g, '');
        member = members?.find(m => (m.cpf || '').replace(/\D/g, '') === cpfDigits);
        console.log(`[chatbot] registrar_producao lookup by cpf=${cpfDigits} foundByCpf=${!!member}`);
      }
      if (!member) return JSON.stringify({ error: "Membro não encontrado pelo telefone. Peça o CPF para tentar identificar." });

      const productMatch = await findOrCreateProduct(supabase, orgId, args.produto as string);
      const prodDate = args.data_producao as string;
      const prodDateObj = new Date(prodDate + 'T00:00:00');
      prodDateObj.setDate(prodDateObj.getDate() - 15);
      const acceptanceDeadline = prodDateObj.toISOString().split('T')[0];

      const insertPayload: Record<string, unknown> = {
        organization_id: orgId, member_id: member.id, product_type: productMatch.name,
        quantity: args.quantidade as number, unit: productMatch.unit, production_date: prodDate,
        quality_grade: 'A', status: 'pending', acceptance_deadline: acceptanceDeadline,
      };
      if (args.disponivel_ate) insertPayload.available_until = args.disponivel_ate as string;

      const { error: insertError } = await supabase.from("member_production").insert(insertPayload);
      if (insertError) return JSON.stringify({ error: `Erro ao registrar: ${insertError.message}` });

      const result: Record<string, unknown> = {
        sucesso: true, membro: member.name, produto: productMatch.name,
        quantidade: `${args.quantidade} ${productMatch.unit}`, data: prodDate,
        disponivel_ate: args.disponivel_ate || 'não informado', data_limite_aceite: acceptanceDeadline,
      };
      if (productMatch.isNew) result.produto_info = `Novo produto '${productMatch.name}' cadastrado automaticamente.`;
      else if (productMatch.similarity < 1.0) result.produto_info = `Produto identificado como: ${productMatch.name}`;
      return JSON.stringify(result);
    }
    case "orientar_caf":
      return JSON.stringify({
        titulo: "Como tirar a CAF", passos: [
          "1. Procure o sindicato rural ou ATER do seu município",
          "2. Documentos: CPF, RG, comprovante de residência",
          "3. Técnico fará visita à propriedade",
          "4. Cadastro feito no sistema federal",
          "5. CAF emitida em até 30 dias úteis",
          "6. CAF substitui a antiga DAP, válida por 1 ano",
        ], dica: "A CAF é gratuita e obrigatória para PNAE e PAA",
      });
    case "info_pnae_paa": {
      const programa = (args.programa as string) || 'ambos';
      const info: Record<string, unknown> = {};
      if (programa === 'PNAE' || programa === 'ambos') {
        info.pnae = {
          nome: "PNAE - Programa Nacional de Alimentação Escolar",
          descricao: "Fornece alimentos para escolas públicas. Min 30% da agricultura familiar.",
          como_participar: ["Ter CAF ativa", "Estar vinculado a cooperativa", "Participar das chamadas públicas"],
          limite: "Até R$ 40.000,00 por CAF por ano",
        };
      }
      if (programa === 'PAA' || programa === 'ambos') {
        info.paa = {
          nome: "PAA - Programa de Aquisição de Alimentos",
          descricao: "Compra de alimentos da agricultura familiar para doação.",
          modalidades: ["Compra com Doação Simultânea", "Compra Institucional", "PAA Leite"],
          como_participar: ["Ter CAF ativa", "Estar em cooperativa", "Cadastrar-se junto à CONAB ou prefeitura"],
          limite: "Geralmente até R$ 12.000,00 por unidade familiar/ano",
        };
      }
      return JSON.stringify(info);
    }
    default:
      return JSON.stringify({ message: "Função não reconhecida" });
  }
}

// ─── Comercial tool execution ───
async function executeComercialToolCall(name: string, args: Record<string, unknown>, orgId: string, phone: string): Promise<string> {
  const supabase = getSupabase();
  switch (name) {
    case "enviar_catalogo": {
      const catalogUrl = `https://agronexo.institutomeio.app.br/catalogo/${orgId}`;
      return JSON.stringify({
        sucesso: true,
        link: catalogUrl,
        mensagem: `Aqui está o link do nosso catálogo: ${catalogUrl}`,
      });
    }
    case "listar_produtos_catalogo": {
      let query = supabase
        .from("products")
        .select("name, price_per_unit, unit, category, descricao_catalogo, estoque_venda")
        .eq("organization_id", orgId)
        .eq("is_active", true)
        .eq("disponivel_catalogo", true)
        .gt("estoque_venda", 0);

      if (args.categoria) {
        query = query.eq("category", args.categoria as string);
      }
      if (args.busca) {
        query = query.ilike("name", `%${args.busca}%`);
      }

      const { data: products, error } = await query.order("name").limit(30);
      if (error) return JSON.stringify({ error: `Erro ao buscar produtos: ${error.message}` });
      if (!products || products.length === 0) return JSON.stringify({ mensagem: "Nenhum produto encontrado com esses filtros." });

      return JSON.stringify({
        total: products.length,
        produtos: products.map(p => ({
          nome: p.name,
          preco: `R$ ${Number(p.price_per_unit).toFixed(2)}`,
          unidade: p.unit,
          categoria: p.category || 'Geral',
          descricao: p.descricao_catalogo || '',
          estoque: p.estoque_venda,
        })),
      });
    }
    case "criar_pedido_whatsapp": {
      const clienteNome = args.cliente_nome as string;
      const itensInput = args.itens as Array<{ produto: string; quantidade: number }>;
      const endereco = (args.endereco as string) || '';
      const observacoes = (args.observacoes as string) || '';

      // Validate products against catalog
      const { data: products } = await supabase
        .from("products")
        .select("name, price_per_unit, unit, estoque_venda")
        .eq("organization_id", orgId)
        .eq("is_active", true)
        .eq("disponivel_catalogo", true)
        .gt("estoque_venda", 0);

      if (!products || products.length === 0) {
        return JSON.stringify({ error: "Nenhum produto disponível no catálogo no momento." });
      }

      const pedidoItens: Array<{ nome: string; quantidade: number; preco_unitario: number; unidade: string; subtotal: number }> = [];
      const erros: string[] = [];

      for (const item of itensInput) {
        // Fuzzy match product
        let bestMatch = { name: "", price: 0, unit: "", estoque: 0, similarity: 0 };
        for (const p of products) {
          const sim = getSimilarity(item.produto, p.name);
          if (sim > bestMatch.similarity) {
            bestMatch = { name: p.name, price: Number(p.price_per_unit), unit: p.unit, estoque: Number(p.estoque_venda || 0), similarity: sim };
          }
        }

        if (bestMatch.similarity < 0.5) {
          erros.push(`Produto "${item.produto}" não encontrado no catálogo.`);
          continue;
        }

        if (item.quantidade > bestMatch.estoque) {
          erros.push(`Estoque insuficiente para "${bestMatch.name}": disponível ${bestMatch.estoque} ${bestMatch.unit}, pedido ${item.quantidade}.`);
          continue;
        }

        pedidoItens.push({
          nome: bestMatch.name,
          quantidade: item.quantidade,
          preco_unitario: bestMatch.price,
          unidade: bestMatch.unit,
          subtotal: bestMatch.price * item.quantidade,
        });
      }

      if (pedidoItens.length === 0) {
        return JSON.stringify({ error: "Nenhum item válido no pedido.", detalhes: erros });
      }

      const total = pedidoItens.reduce((sum, i) => sum + i.subtotal, 0);

      const { error: insertError } = await supabase.from("pedidos_whatsapp").insert({
        organization_id: orgId,
        cliente_nome: clienteNome,
        cliente_telefone: phone,
        endereco: endereco || null,
        itens: pedidoItens,
        total,
        status: 'pendente',
        observacoes: observacoes || null,
        origem: 'whatsapp',
      });

      if (insertError) return JSON.stringify({ error: `Erro ao criar pedido: ${insertError.message}` });

      return JSON.stringify({
        sucesso: true,
        cliente: clienteNome,
        itens: pedidoItens.map(i => `${i.quantidade} ${i.unidade} de ${i.nome} - R$ ${i.subtotal.toFixed(2)}`),
        total: `R$ ${total.toFixed(2)}`,
        endereco: endereco || 'Não informado',
        observacoes: observacoes || 'Nenhuma',
        avisos: erros.length > 0 ? erros : undefined,
      });
    }
    default:
      return JSON.stringify({ message: "Função não reconhecida" });
  }
}

// Unified tool executor
async function executeToolCall(name: string, args: Record<string, unknown>, orgId: string, phone: string, agentType: string): Promise<string> {
  if (agentType === 'comercial') {
    return executeComercialToolCall(name, args, orgId, phone);
  }
  return executeCooperativaToolCall(name, args, orgId, phone);
}

// ─── Audio download from UAZAPI ───

async function downloadAudioFromUazapi(baseUrl: string, apiKey: string, messageId: string): Promise<string | null> {
  const downloadId = messageId.includes(':') ? messageId.split(':').pop()! : messageId;
  console.log(`[chatbot] Download ID (short): ${downloadId}, original: ${messageId}`);

  try {
    const postUrl = `${baseUrl}/message/download`;
    console.log(`[chatbot] POST ${postUrl} with id=${downloadId}`);
    const resp = await fetch(postUrl, {
      method: 'POST',
      headers: { 'Token': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: downloadId, return_base64: true, return_link: false }),
    });
    console.log(`[chatbot] Download status: ${resp.status}`);

    if (resp.ok) {
      const data = await resp.json();
      console.log(`[chatbot] Download response keys: ${Object.keys(data || {}).join(', ')}`);
      const b64 = (data?.base64Data || data?.base64) as string | null;
      if (b64 && b64.length >= 100) {
        console.log(`[chatbot] Download success: base64 length=${b64.length}`);
        return b64;
      }
      const resolvedUrl = (data?.fileURL || data?.url) as string | null;
      if (resolvedUrl && resolvedUrl.startsWith('http')) {
        console.log(`[chatbot] Trying resolved URL: ${resolvedUrl.substring(0, 100)}`);
        const urlResp = await fetch(resolvedUrl);
        if (urlResp.ok) {
          const arrayBuf = await urlResp.arrayBuffer();
          const bytes = new Uint8Array(arrayBuf);
          if (bytes.length > 100) {
            const b64FromUrl = btoa(String.fromCharCode(...bytes));
            console.log(`[chatbot] URL download success: base64 length=${b64FromUrl.length}`);
            return b64FromUrl;
          }
        }
      }
    } else {
      const errText = await resp.text();
      console.error(`[chatbot] Download failed: ${errText.substring(0, 300)}`);
    }
  } catch (e) {
    console.error('[chatbot] Download error:', e);
  }

  console.error('[chatbot] All download attempts failed');
  return null;
}

async function transcribeAudio(base64Audio: string): Promise<string> {
  const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
  if (!OPENAI_API_KEY) { console.error('[chatbot] OPENAI_API_KEY not set'); return '[áudio não processado]'; }

  try {
    const binaryStr = atob(base64Audio);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);

    const blob = new Blob([bytes], { type: "audio/ogg" });
    const formData = new FormData();
    formData.append("file", blob, "audio.ogg");
    formData.append("model", "whisper-1");
    formData.append("language", "pt");

    const resp = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
      body: formData,
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`[chatbot] Whisper error: ${resp.status} ${errText.substring(0, 300)}`);
      return '[áudio não reconhecido]';
    }

    const data = await resp.json();
    const text = data.text?.trim();
    console.log(`[chatbot] Transcribed: ${text?.substring(0, 100)}`);
    return text || '[áudio não reconhecido]';
  } catch (e) {
    console.error('[chatbot] Transcription error:', e);
    return '[áudio não processado]';
  }
}

// ─── Main handler ───

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if ((req.headers.get("Authorization") || "") !== `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`) {
    return new Response(JSON.stringify({ error: "Chamada não autorizada" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  try {
    const { organization_id, phone, contact_name, content, agent, audio_meta, agent_type: passedAgentType } = await req.json();

    if (!organization_id || !phone || !agent) {
      return new Response(JSON.stringify({ success: false, error: "Dados incompletos" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      console.error('[chatbot] LOVABLE_API_KEY not configured');
      return new Response(JSON.stringify({ success: false, error: "API key not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const agentType = passedAgentType || agent.agent_type || 'cooperativa';
    const selectedTools = agentType === 'comercial' ? comercialTools : cooperativaTools;

    const supabase = getSupabase();

    // ─── Trava definitiva: automação desativada para esta conversa ───
    const conversationInstanceType = agentType === 'comercial' ? 'comercial' : 'cooperativa';
    if (await isBotDisabledForConversation(supabase, organization_id, phone, conversationInstanceType)) {
      console.log(`[chatbot] automação desligada — resposta bloqueada para ${phone} (${conversationInstanceType})`);
      return new Response(JSON.stringify({ success: true, skipped: true, reason: 'bot_disabled' }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    let finalContent = content || '';

    // ─── Audio processing ───
    if (audio_meta && audio_meta.message_type === 'audio') {
      console.log(`[chatbot] Processing audio: messageId=${audio_meta.message_id} dbId=${audio_meta.db_message_id}`);

      const base64Audio = await downloadAudioFromUazapi(
        audio_meta.base_url, audio_meta.api_key, audio_meta.message_id
      );

      if (base64Audio) {
        const transcription = await transcribeAudio(base64Audio);
        finalContent = `[Áudio transcrito]: ${transcription}`;

        if (audio_meta.db_message_id) {
          await supabase.from("whatsapp_messages")
            .update({ content: finalContent })
            .eq("id", audio_meta.db_message_id);
          console.log(`[chatbot] Updated DB message with transcription: ${audio_meta.db_message_id}`);
        }
      } else {
        finalContent = '[Áudio recebido, mas não foi possível processar]';
        if (audio_meta.db_message_id) {
          await supabase.from("whatsapp_messages")
            .update({ content: finalContent })
            .eq("id", audio_meta.db_message_id);
        }
      }
    }

    if (!finalContent) {
      return new Response(JSON.stringify({ success: true, reply: '' }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ─── Build conversation history ───
    const { data: recentMessages } = await supabase
      .from("whatsapp_messages")
      .select("direction, content, message_type, created_at")
      .eq("organization_id", organization_id)
      .eq("phone", phone)
      .order("created_at", { ascending: false })
      .limit(20);

    const history: Array<Record<string, unknown>> = [];
    for (const m of (recentMessages || []).reverse()) {
      if (m.direction === 'out' && m.message_type === 'tool_call') {
        try {
          const parsed = JSON.parse(m.content || '{}');
          if (parsed.assistant_message) history.push(parsed.assistant_message);
          if (Array.isArray(parsed.tool_results)) {
            for (const tr of parsed.tool_results) history.push(tr);
          }
          if (parsed.final_text) history.push({ role: 'assistant', content: parsed.final_text });
        } catch { /* ignore malformed */ }
      } else {
        history.push({
          role: m.direction === 'in' ? 'user' : 'assistant',
          content: m.content || '',
        });
      }
    }

    const systemPrompt = `${agent.system_prompt}\n\nO contato atual é: ${contact_name || phone} (telefone: ${phone})\n\nREGRA CRÍTICA: NUNCA confirme ao usuário que uma produção foi registrada sem ter chamado a função 'registrar_producao' e recebido sucesso=true como retorno. Se o membro não for encontrado pelo telefone, peça o CPF e chame a função novamente passando o CPF como argumento.`;

    // Remove a última mensagem do histórico se for o user message atual (já presente em finalContent)
    const historyForLLM = history.length > 0 && (history[history.length - 1] as any).role === 'user'
      ? history.slice(0, -1)
      : history;

    const messages = [
      { role: "system", content: systemPrompt },
      ...historyForLLM,
      { role: "user", content: finalContent },
    ];

    // ─── AI call ───
    const finalModel = normalizeModel(agent.model || "google/gemini-3-flash-preview");
    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: finalModel,
        messages, tools: selectedTools, tool_choice: "auto",
        ...buildModelParams(finalModel, agent.temperature || 0.7, agent.max_tokens || 1000),
      }),
    });

    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      console.error('[chatbot] AI error:', aiResponse.status, errText);
      return new Response(JSON.stringify({ success: false, error: "AI error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    let aiResult = await aiResponse.json();
    let assistantMessage = aiResult.choices?.[0]?.message;

    // ─── Tool calls ───
    let toolCallRecord: { assistant_message: unknown; tool_results: unknown[] } | null = null;
    if (assistantMessage?.tool_calls) {
      const toolResults = [];
      for (const tc of assistantMessage.tool_calls) {
        let args: Record<string, unknown> = {};
        try { args = JSON.parse(tc.function.arguments); } catch { args = {}; }
        const result = await executeToolCall(tc.function.name, args, organization_id, phone, agentType);
        console.log(`[chatbot] tool=${tc.function.name} args=${JSON.stringify(args)} result=${result.substring(0, 300)}`);
        toolResults.push({ role: "tool", tool_call_id: tc.id, content: result });
      }
      toolCallRecord = { assistant_message: assistantMessage, tool_results: toolResults };

      const followUp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: finalModel,
          messages: [...messages, assistantMessage, ...toolResults],
          ...buildModelParams(finalModel, agent.temperature || 0.7, agent.max_tokens || 1000),
        }),
      });

      if (followUp.ok) {
        aiResult = await followUp.json();
        assistantMessage = aiResult.choices?.[0]?.message;
      }
    }

    const replyText = assistantMessage?.content || "Desculpe, não consegui processar sua mensagem. Tente novamente.";

    // ─── Send reply via UAZAPI ───
    const instanceTypeFilter = agentType === 'comercial' ? 'comercial' : 'cooperativa';
    const { data: config } = await supabase
      .from("whatsapp_instances")
      .select("*")
      .eq("organization_id", organization_id)
      .eq("instance_type", instanceTypeFilter)
      .maybeSingle();

    if (config) {
      const baseUrl = config.base_url.replace(/\/+$/, '');
      let formattedNumber = phone.replace(/\D/g, '');
      if (!formattedNumber.startsWith('55') && formattedNumber.length <= 11) {
        formattedNumber = '55' + formattedNumber;
      }

      await fetch(`${baseUrl}/send/text`, {
        method: 'POST',
        headers: { 'token': config.api_key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ number: formattedNumber, text: replyText, delay: 1000, readchat: true }),
      });

      if (toolCallRecord) {
        await supabase.from("whatsapp_messages").insert({
          organization_id, phone, direction: 'out', message_type: 'tool_call',
          content: JSON.stringify({ ...toolCallRecord, final_text: replyText }),
          instance_type: instanceTypeFilter,
        });
      } else {
        await supabase.from("whatsapp_messages").insert({
          organization_id, phone, direction: 'out', content: replyText,
          instance_type: instanceTypeFilter,
        });
      }
    }

    return new Response(JSON.stringify({ success: true, reply: replyText }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (error) {
    console.error('[chatbot] Error:', error);
    return new Response(JSON.stringify({ success: false, error: error instanceof Error ? error.message : "Erro interno" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
