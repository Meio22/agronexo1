import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getCaller } from "../_shared/callerAuth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-pnae-token',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const __caller = await getCaller(req);
    if (!__caller) return new Response(JSON.stringify({ error: 'Sessão expirada. Entre novamente.' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { action, ...params } = await req.json();

    // ── AVAILABLE PRODUCTIONS ──
    if (action === 'available-productions') {
      const { cooperativa_id } = params;
      if (!cooperativa_id) {
        return new Response(JSON.stringify({ error: 'cooperativa_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: coop } = await supabase
        .from('pnae_cooperativas')
        .select('organization_id')
        .eq('id', cooperativa_id)
        .single();

      if (!coop?.organization_id) {
        return new Response(JSON.stringify({ productions: [] }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: productions, error } = await supabase
        .from('member_production')
        .select('id, member_id, product_type, quantity, unit, production_date, quality_grade, status, members!member_production_member_id_fkey(name)')
        .eq('organization_id', coop.organization_id)
        .eq('status', 'pending')
        .order('product_type');

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const enriched = (productions || []).map((p: any) => ({
        ...p,
        member_name: p.members?.name || 'Produtor',
        members: undefined,
      }));

      return new Response(JSON.stringify({ productions: enriched }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── LIST BY PREFEITURA ──
    if (action === 'list-by-prefeitura') {
      const { prefeitura_id } = params;
      if (!prefeitura_id) {
        return new Response(JSON.stringify({ error: 'prefeitura_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Get editais from this prefeitura
      const { data: editais } = await supabase
        .from('pnae_editais')
        .select('id')
        .eq('prefeitura_id', prefeitura_id);

      const editalIds = (editais || []).map((e: any) => e.id);
      if (editalIds.length === 0) {
        return new Response(JSON.stringify({ propostas: [] }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: propostas, error } = await supabase
        .from('pnae_propostas')
        .select('*, pnae_editais(titulo, numero_edital), pnae_cooperativas(nome)')
        .in('edital_id', editalIds)
        .neq('status', 'rascunho')
        .order('created_at', { ascending: false });

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const enriched = (propostas || []).map((p: any) => ({
        ...p,
        edital_titulo: p.pnae_editais?.titulo || '—',
        edital_numero: p.pnae_editais?.numero_edital || '',
        cooperativa_nome: p.pnae_cooperativas?.nome || '—',
        pnae_editais: undefined,
        pnae_cooperativas: undefined,
      }));

      // Fetch itens for each proposta
      for (const p of enriched) {
        const { data: itens } = await supabase
          .from('pnae_proposta_itens')
          .select('*, pnae_edital_itens(nome_produto, unidade, preco_teto)')
          .eq('proposta_id', p.id);
        p.itens = itens || [];
        p.valor_total = (itens || []).reduce((sum: number, i: any) => sum + (Number(i.quantidade_ofertada) * Number(i.preco_ofertado)), 0);
      }

      return new Response(JSON.stringify({ propostas: enriched }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── LIST BY COOPERATIVA ──
    if (action === 'list-by-cooperativa') {
      const { cooperativa_id } = params;
      if (!cooperativa_id) {
        return new Response(JSON.stringify({ error: 'cooperativa_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: propostas, error } = await supabase
        .from('pnae_propostas')
        .select('*, pnae_editais(titulo, numero_edital)')
        .eq('cooperativa_id', cooperativa_id)
        .order('created_at', { ascending: false });

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      for (const p of (propostas || [])) {
        const { data: itens } = await supabase
          .from('pnae_proposta_itens')
          .select('*, pnae_edital_itens(nome_produto, unidade, preco_teto)')
          .eq('proposta_id', p.id);
        p.itens = itens || [];
        p.valor_total = (itens || []).reduce((sum: number, i: any) => sum + (Number(i.quantidade_ofertada) * Number(i.preco_ofertado)), 0);
      }

      return new Response(JSON.stringify({ propostas: propostas || [] }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── CREATE ──
    if (action === 'create') {
      const { cooperativa_id, edital_id, observacoes, itens, rascunho } = params;

      if (!cooperativa_id || !edital_id) {
        return new Response(JSON.stringify({ error: 'cooperativa_id e edital_id são obrigatórios' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (!itens || !Array.isArray(itens) || itens.length === 0) {
        return new Response(JSON.stringify({ error: 'Adicione pelo menos um item à proposta' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Validate prices against ceiling
      const editalItemIds = itens.map((i: any) => i.edital_item_id);
      const { data: editalItens } = await supabase
        .from('pnae_edital_itens')
        .select('id, preco_teto, nome_produto')
        .in('id', editalItemIds);

      const tetoMap = new Map((editalItens || []).map((ei: any) => [ei.id, ei]));

      for (const item of itens) {
        const editalItem = tetoMap.get(item.edital_item_id);
        if (editalItem && Number(item.preco_ofertado) > Number(editalItem.preco_teto)) {
          return new Response(JSON.stringify({
            error: `Preço ofertado para "${editalItem.nome_produto}" (R$ ${item.preco_ofertado}) excede o preço teto (R$ ${editalItem.preco_teto})`
          }), {
            status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }

      const valor_total = itens.reduce((sum: number, i: any) => sum + (Number(i.quantidade_ofertada) * Number(i.preco_ofertado)), 0);

      const { data: proposta, error: propostaError } = await supabase
        .from('pnae_propostas')
        .insert({
          edital_id,
          cooperativa_id,
          status: rascunho ? 'rascunho' : 'enviada',
          rascunho: !!rascunho,
          observacoes: observacoes || null,
          valor_total,
        })
        .select()
        .single();

      if (propostaError || !proposta) {
        return new Response(JSON.stringify({ error: propostaError?.message || 'Erro ao criar proposta' }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const itensBatch = itens.map((i: any) => ({
        proposta_id: proposta.id,
        edital_item_id: i.edital_item_id,
        quantidade_ofertada: i.quantidade_ofertada,
        preco_ofertado: i.preco_ofertado,
        production_ids: i.production_ids || [],
        cronograma_entrega: i.cronograma_entrega || null,
      }));

      const { error: itensError } = await supabase.from('pnae_proposta_itens').insert(itensBatch);

      return new Response(JSON.stringify({
        proposta,
        itens_error: itensError?.message || null,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── SIGN ──
    if (action === 'sign') {
      const { proposta_id, assinado_por } = params;
      if (!proposta_id || !assinado_por) {
        return new Response(JSON.stringify({ error: 'proposta_id e assinado_por são obrigatórios' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: proposta } = await supabase
        .from('pnae_propostas')
        .select('status')
        .eq('id', proposta_id)
        .single();

      if (!proposta || proposta.status !== 'rascunho') {
        return new Response(JSON.stringify({ error: 'Só é possível assinar propostas em rascunho' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { error } = await supabase
        .from('pnae_propostas')
        .update({ assinado_por, assinado_em: new Date().toISOString() })
        .eq('id', proposta_id);

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── SEND (sign + send in one step) ──
    if (action === 'send') {
      const { proposta_id } = params;
      if (!proposta_id) {
        return new Response(JSON.stringify({ error: 'proposta_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: proposta } = await supabase
        .from('pnae_propostas')
        .select('status, assinado_por')
        .eq('id', proposta_id)
        .single();

      if (!proposta) {
        return new Response(JSON.stringify({ error: 'Proposta não encontrada' }), {
          status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (!proposta.assinado_por) {
        return new Response(JSON.stringify({ error: 'A proposta precisa ser assinada antes do envio' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { error } = await supabase
        .from('pnae_propostas')
        .update({ status: 'enviada', rascunho: false })
        .eq('id', proposta_id);

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── LIST DOCUMENTOS ──
    if (action === 'list-documentos') {
      const { proposta_id } = params;
      if (!proposta_id) {
        return new Response(JSON.stringify({ error: 'proposta_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data, error } = await supabase
        .from('pnae_proposta_documentos')
        .select('*')
        .eq('proposta_id', proposta_id)
        .order('created_at', { ascending: false });

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ documentos: data || [] }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── ADD DOCUMENTO ──
    if (action === 'add-documento') {
      const { proposta_id, nome_arquivo, file_path, tipo_documento } = params;
      if (!proposta_id || !nome_arquivo || !file_path) {
        return new Response(JSON.stringify({ error: 'proposta_id, nome_arquivo e file_path são obrigatórios' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data, error } = await supabase
        .from('pnae_proposta_documentos')
        .insert({
          proposta_id,
          nome_arquivo,
          file_path,
          tipo_documento: tipo_documento || 'outro',
        })
        .select()
        .single();

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ documento: data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── DELETE DOCUMENTO ──
    if (action === 'delete-documento') {
      const { documento_id } = params;
      if (!documento_id) {
        return new Response(JSON.stringify({ error: 'documento_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Get file_path first for storage cleanup
      const { data: doc } = await supabase
        .from('pnae_proposta_documentos')
        .select('file_path')
        .eq('id', documento_id)
        .single();

      if (doc?.file_path) {
        await supabase.storage.from('pnae-documents').remove([doc.file_path]);
      }

      const { error } = await supabase
        .from('pnae_proposta_documentos')
        .delete()
        .eq('id', documento_id);

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── UPDATE STATUS ──
    if (action === 'update-status') {
      const { proposta_id, status: newStatus } = params;
      if (!proposta_id || !newStatus) {
        return new Response(JSON.stringify({ error: 'proposta_id e status são obrigatórios' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const validStatuses = ['enviada', 'em_analise', 'aceita', 'rejeitada'];
      if (!validStatuses.includes(newStatus)) {
        return new Response(JSON.stringify({ error: 'Status inválido' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { error: updateError } = await supabase
        .from('pnae_propostas')
        .update({ status: newStatus })
        .eq('id', proposta_id);

      if (updateError) {
        return new Response(JSON.stringify({ error: updateError.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // When accepting, mark linked productions as accepted
      if (newStatus === 'aceita') {
        const { data: itens } = await supabase
          .from('pnae_proposta_itens')
          .select('production_ids')
          .eq('proposta_id', proposta_id);

        const allProductionIds: string[] = [];
        for (const item of (itens || [])) {
          if (item.production_ids && Array.isArray(item.production_ids)) {
            allProductionIds.push(...item.production_ids);
          }
        }

        if (allProductionIds.length > 0) {
          await supabase
            .from('member_production')
            .update({ status: 'accepted' })
            .in('id', allProductionIds);
        }
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── ACCEPT PRODUCTIONS ──
    if (action === 'accept-productions') {
      const { proposta_id } = params;
      if (!proposta_id) {
        return new Response(JSON.stringify({ error: 'proposta_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: itens } = await supabase
        .from('pnae_proposta_itens')
        .select('production_ids')
        .eq('proposta_id', proposta_id);

      const allProductionIds: string[] = [];
      for (const item of (itens || [])) {
        if (item.production_ids && Array.isArray(item.production_ids)) {
          allProductionIds.push(...item.production_ids);
        }
      }

      if (allProductionIds.length > 0) {
        const { error } = await supabase
          .from('member_production')
          .update({ status: 'accepted' })
          .in('id', allProductionIds);

        if (error) {
          return new Response(JSON.stringify({ error: error.message }), {
            status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }

      return new Response(JSON.stringify({ success: true, updated: allProductionIds.length }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Ação inválida' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
