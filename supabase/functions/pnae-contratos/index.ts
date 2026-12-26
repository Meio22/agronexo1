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

    // ── CREATE FROM PROPOSTA ──
    if (action === 'create-from-proposta') {
      const { proposta_id } = params;
      if (!proposta_id) {
        return new Response(JSON.stringify({ error: 'proposta_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Check if contract already exists for this proposal
      const { data: existing } = await supabase
        .from('pnae_contratos')
        .select('id')
        .eq('proposta_id', proposta_id)
        .maybeSingle();

      if (existing) {
        return new Response(JSON.stringify({ contrato: existing, already_exists: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Fetch proposta
      const { data: proposta, error: propError } = await supabase
        .from('pnae_propostas')
        .select('*')
        .eq('id', proposta_id)
        .single();

      if (propError || !proposta) {
        return new Response(JSON.stringify({ error: 'Proposta não encontrada' }), {
          status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (proposta.status !== 'aceita') {
        return new Response(JSON.stringify({ error: 'Só é possível criar contrato de proposta aceita' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Calculate total from proposta itens
      const { data: itens } = await supabase
        .from('pnae_proposta_itens')
        .select('quantidade_ofertada, preco_ofertado')
        .eq('proposta_id', proposta_id);

      const totalContratado = (itens || []).reduce(
        (sum: number, i: any) => sum + (Number(i.quantidade_ofertada) * Number(i.preco_ofertado)), 0
      );

      const { data: contrato, error: createError } = await supabase
        .from('pnae_contratos')
        .insert({
          proposta_id: proposta.id,
          edital_id: proposta.edital_id,
          cooperativa_id: proposta.cooperativa_id,
          status: 'rascunho',
          total_contratado: totalContratado,
          total_entregue: 0,
        })
        .select()
        .single();

      if (createError) {
        return new Response(JSON.stringify({ error: createError.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ contrato }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── UPDATE ──
    if (action === 'update') {
      const { contrato_id, numero_contrato, objeto, vigencia_inicio, vigencia_fim, observacoes } = params;
      if (!contrato_id) {
        return new Response(JSON.stringify({ error: 'contrato_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const updateData: any = {};
      if (numero_contrato !== undefined) updateData.numero_contrato = numero_contrato;
      if (objeto !== undefined) updateData.objeto = objeto;
      if (vigencia_inicio !== undefined) updateData.vigencia_inicio = vigencia_inicio;
      if (vigencia_fim !== undefined) updateData.vigencia_fim = vigencia_fim;
      if (observacoes !== undefined) updateData.observacoes = observacoes;
      if (params.documento_path !== undefined) updateData.documento_path = params.documento_path;

      const { error } = await supabase
        .from('pnae_contratos')
        .update(updateData)
        .eq('id', contrato_id);

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── SEND TO COOPERATIVE ──
    if (action === 'send-to-cooperative') {
      const { contrato_id, assinado_prefeitura_por } = params;
      if (!contrato_id) {
        return new Response(JSON.stringify({ error: 'contrato_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: contrato } = await supabase
        .from('pnae_contratos')
        .select('status')
        .eq('id', contrato_id)
        .single();

      if (!contrato || contrato.status !== 'rascunho') {
        return new Response(JSON.stringify({ error: 'Contrato precisa estar em rascunho' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const updateData: any = {
        status: 'aguardando_assinatura',
      };
      if (assinado_prefeitura_por) {
        updateData.assinado_prefeitura_por = assinado_prefeitura_por;
        updateData.assinado_prefeitura_em = new Date().toISOString();
      }

      const { error } = await supabase
        .from('pnae_contratos')
        .update(updateData)
        .eq('id', contrato_id);

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── SIGN COOPERATIVE ──
    if (action === 'sign-cooperative') {
      const { contrato_id, assinado_cooperativa_por } = params;
      if (!contrato_id || !assinado_cooperativa_por) {
        return new Response(JSON.stringify({ error: 'contrato_id e assinado_cooperativa_por são obrigatórios' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: contrato } = await supabase
        .from('pnae_contratos')
        .select('status')
        .eq('id', contrato_id)
        .single();

      if (!contrato || contrato.status !== 'aguardando_assinatura') {
        return new Response(JSON.stringify({ error: 'Contrato precisa estar aguardando assinatura' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { error } = await supabase
        .from('pnae_contratos')
        .update({
          status: 'ativo',
          assinado_cooperativa_por,
          assinado_cooperativa_em: new Date().toISOString(),
        })
        .eq('id', contrato_id);

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── LIST ──
    if (action === 'list') {
      const { prefeitura_id, cooperativa_id } = params;

      let query = supabase.from('pnae_contratos').select('*').order('created_at', { ascending: false });

      if (cooperativa_id) {
        query = query.eq('cooperativa_id', cooperativa_id);
      } else if (prefeitura_id) {
        // Get editais from this prefeitura, then filter contracts
        const { data: editais } = await supabase
          .from('pnae_editais')
          .select('id')
          .eq('prefeitura_id', prefeitura_id);
        const editalIds = (editais || []).map((e: any) => e.id);
        if (editalIds.length === 0) {
          return new Response(JSON.stringify({ contratos: [] }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        query = query.in('edital_id', editalIds);
      }

      const { data: contratos, error } = await query;

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Enrich with edital and cooperativa info
      const editalIds = [...new Set((contratos || []).map((c: any) => c.edital_id))];
      const coopIds = [...new Set((contratos || []).map((c: any) => c.cooperativa_id))];

      const [editaisRes, coopsRes] = await Promise.all([
        editalIds.length > 0 ? supabase.from('pnae_editais').select('id, titulo, numero_edital').in('id', editalIds) : { data: [] },
        coopIds.length > 0 ? supabase.from('pnae_cooperativas').select('id, nome, cnpj').in('id', coopIds) : { data: [] },
      ]);

      const editaisMap = new Map((editaisRes.data || []).map((e: any) => [e.id, e]));
      const coopsMap = new Map((coopsRes.data || []).map((c: any) => [c.id, c]));

      const enriched = (contratos || []).map((c: any) => ({
        ...c,
        edital_titulo: editaisMap.get(c.edital_id)?.titulo || '—',
        edital_numero: editaisMap.get(c.edital_id)?.numero_edital || '',
        cooperativa_nome: coopsMap.get(c.cooperativa_id)?.nome || '—',
        cooperativa_cnpj: coopsMap.get(c.cooperativa_id)?.cnpj || '',
      }));

      return new Response(JSON.stringify({ contratos: enriched }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── GET DETAIL ──
    if (action === 'get-detail') {
      const { contrato_id } = params;
      if (!contrato_id) {
        return new Response(JSON.stringify({ error: 'contrato_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: contrato, error } = await supabase
        .from('pnae_contratos')
        .select('*')
        .eq('id', contrato_id)
        .single();

      if (error || !contrato) {
        return new Response(JSON.stringify({ error: 'Contrato não encontrado' }), {
          status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Get proposta itens
      const { data: propostaItens } = await supabase
        .from('pnae_proposta_itens')
        .select('*, pnae_edital_itens(nome_produto, unidade, preco_teto, quantidade)')
        .eq('proposta_id', contrato.proposta_id);

      // Get cooperativa info
      const { data: coop } = await supabase
        .from('pnae_cooperativas')
        .select('nome, cnpj')
        .eq('id', contrato.cooperativa_id)
        .single();

      // Get edital info
      const { data: edital } = await supabase
        .from('pnae_editais')
        .select('titulo, numero_edital')
        .eq('id', contrato.edital_id)
        .single();

      return new Response(JSON.stringify({
        contrato: {
          ...contrato,
          cooperativa_nome: coop?.nome || '—',
          cooperativa_cnpj: coop?.cnpj || '',
          edital_titulo: edital?.titulo || '—',
          edital_numero: edital?.numero_edital || '',
        },
        itens: (propostaItens || []).map((i: any) => ({
          ...i,
          nome_produto: i.pnae_edital_itens?.nome_produto || '—',
          unidade: i.pnae_edital_itens?.unidade || 'kg',
          preco_teto: i.pnae_edital_itens?.preco_teto,
          quantidade_demandada: i.pnae_edital_itens?.quantidade,
          pnae_edital_itens: undefined,
        })),
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── GET DOCUMENT URL (signed) ──
    if (action === 'get-document-url') {
      const { contrato_id } = params;
      if (!contrato_id) {
        return new Response(JSON.stringify({ error: 'contrato_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: contrato } = await supabase
        .from('pnae_contratos')
        .select('documento_path')
        .eq('id', contrato_id)
        .single();

      if (!contrato?.documento_path) {
        return new Response(JSON.stringify({ error: 'Nenhum documento anexado' }), {
          status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: signedData, error: signError } = await supabase.storage
        .from('pnae-documents')
        .createSignedUrl(contrato.documento_path, 3600);

      if (signError) {
        return new Response(JSON.stringify({ error: signError.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ url: signedData.signedUrl }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Ação inválida' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: 'Erro interno do servidor' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
