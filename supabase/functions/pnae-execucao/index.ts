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

    // ══════════════════════════════════════════
    // PONTOS DE ENTREGA
    // ══════════════════════════════════════════

    if (action === 'list-pontos') {
      const { prefeitura_id } = params;
      const { data, error } = await supabase
        .from('pnae_pontos_entrega')
        .select('*')
        .eq('prefeitura_id', prefeitura_id)
        .order('nome');
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'create-ponto') {
      const { prefeitura_id, nome, tipo, endereco, responsavel_nome, telefone } = params;
      if (!prefeitura_id || !nome) {
        return new Response(JSON.stringify({ error: 'prefeitura_id e nome são obrigatórios' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data, error } = await supabase
        .from('pnae_pontos_entrega')
        .insert({ prefeitura_id, nome, tipo: tipo || 'escola', endereco, responsavel_nome, telefone })
        .select()
        .single();
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'update-ponto') {
      const { id, ...updateData } = params;
      if (!id) {
        return new Response(JSON.stringify({ error: 'id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data, error } = await supabase
        .from('pnae_pontos_entrega')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'delete-ponto') {
      const { id } = params;
      const { error } = await supabase
        .from('pnae_pontos_entrega')
        .update({ is_active: false })
        .eq('id', id);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ══════════════════════════════════════════
    // USUÁRIOS DO PONTO
    // ══════════════════════════════════════════

    if (action === 'list-usuarios') {
      const { ponto_entrega_id, prefeitura_id } = params;
      let query = supabase.from('pnae_ponto_usuarios').select('id, ponto_entrega_id, prefeitura_id, nome, email, tipo, is_active, created_at');
      if (ponto_entrega_id) query = query.eq('ponto_entrega_id', ponto_entrega_id);
      if (prefeitura_id) query = query.eq('prefeitura_id', prefeitura_id);
      const { data, error } = await query.order('nome');
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'create-usuario') {
      const { ponto_entrega_id, prefeitura_id, nome, email, senha, tipo } = params;
      if (!ponto_entrega_id || !prefeitura_id || !nome || !email || !senha) {
        return new Response(JSON.stringify({ error: 'Todos os campos são obrigatórios' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data, error } = await supabase
        .from('pnae_ponto_usuarios')
        .insert({ ponto_entrega_id, prefeitura_id, nome, email, senha, tipo: tipo || 'orgao_recebedor' })
        .select('id, ponto_entrega_id, prefeitura_id, nome, email, tipo, is_active, created_at')
        .single();
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'update-usuario') {
      const { id, ...updateData } = params;
      if (!id) {
        return new Response(JSON.stringify({ error: 'id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data, error } = await supabase
        .from('pnae_ponto_usuarios')
        .update(updateData)
        .eq('id', id)
        .select('id, ponto_entrega_id, prefeitura_id, nome, email, tipo, is_active, created_at')
        .single();
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ══════════════════════════════════════════
    // AUTENTICAÇÃO DO RESPONSÁVEL DO PONTO
    // ══════════════════════════════════════════

    if (action === 'auth-ponto') {
      const { email, senha } = params;
      if (!email || !senha) {
        return new Response(JSON.stringify({ error: 'Email e senha são obrigatórios' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data: user, error } = await supabase
        .from('pnae_ponto_usuarios')
        .select('id, ponto_entrega_id, prefeitura_id, nome, email, tipo, is_active, pnae_pontos_entrega(id, nome, tipo, prefeitura_id)')
        .eq('email', email)
        .eq('senha', senha)
        .eq('is_active', true)
        .maybeSingle();
      if (error) throw error;
      if (!user) {
        return new Response(JSON.stringify({ error: 'Credenciais inválidas' }), {
          status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(user), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ══════════════════════════════════════════
    // ENTREGAS
    // ══════════════════════════════════════════

    if (action === 'list-entregas') {
      const { prefeitura_id, cooperativa_id, contrato_id, ponto_entrega_id, status: statusFilter } = params;

      let query = supabase
        .from('pnae_entrega_itens')
        .select(`
          *,
          pnae_pontos_entrega(id, nome, tipo),
          pnae_contratos(id, numero_contrato, cooperativa_id),
          pnae_proposta_itens(id, preco_ofertado, pnae_edital_itens(nome_produto, unidade)),
          pnae_ponto_usuarios(id, nome)
        `)
        .order('data_prevista', { ascending: true });

      if (contrato_id) query = query.eq('contrato_id', contrato_id);
      if (ponto_entrega_id) query = query.eq('ponto_entrega_id', ponto_entrega_id);
      if (statusFilter) query = query.eq('status', statusFilter);

      // If filtering by cooperativa, get contratos first
      if (cooperativa_id && !contrato_id) {
        const { data: coopContratos } = await supabase
          .from('pnae_contratos')
          .select('id')
          .eq('cooperativa_id', cooperativa_id);
        if (coopContratos && coopContratos.length > 0) {
          query = query.in('contrato_id', coopContratos.map(c => c.id));
        } else {
          return new Response(JSON.stringify([]), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }

      // If filtering by prefeitura, get pontos first
      if (prefeitura_id && !ponto_entrega_id) {
        const { data: pontos } = await supabase
          .from('pnae_pontos_entrega')
          .select('id')
          .eq('prefeitura_id', prefeitura_id);
        if (pontos && pontos.length > 0) {
          query = query.in('ponto_entrega_id', pontos.map(p => p.id));
        } else {
          return new Response(JSON.stringify([]), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }

      const { data, error } = await query;
      if (error) throw error;

      // Enrich with cooperativa name
      if (data && data.length > 0) {
        const coopIds = [...new Set(data.map((d: any) => d.pnae_contratos?.cooperativa_id).filter(Boolean))];
        if (coopIds.length > 0) {
          const { data: coops, error: coopsError } = await supabase
            .from('pnae_cooperativas')
            .select('id, nome')
            .in('id', coopIds);
          if (coopsError) throw coopsError;
          const coopMap = Object.fromEntries((coops || []).map((c: any) => [c.id, c.nome]));
          data.forEach((d: any) => {
            if (d.pnae_contratos?.cooperativa_id) {
              d.cooperativa_nome = coopMap[d.pnae_contratos.cooperativa_id] || '';
            }
          });
        }
      }

      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'agendar-entrega') {
      const { contrato_id, ponto_entrega_id, proposta_item_id, data_prevista, quantidade } = params;
      if (!contrato_id || !ponto_entrega_id || !proposta_item_id || !data_prevista || !quantidade) {
        return new Response(JSON.stringify({ error: 'Campos obrigatórios não preenchidos (incluindo produto)' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Validate balance
      const { data: propostaItem } = await supabase
        .from('pnae_proposta_itens')
        .select('quantidade_ofertada')
        .eq('id', proposta_item_id)
        .single();

      if (!propostaItem) {
        return new Response(JSON.stringify({ error: 'Produto não encontrado' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: existingEntregas } = await supabase
        .from('pnae_entrega_itens')
        .select('quantidade')
        .eq('contrato_id', contrato_id)
        .eq('proposta_item_id', proposta_item_id)
        .neq('status', 'cancelada');

      const totalAgendado = (existingEntregas || []).reduce((s: number, e: any) => s + Number(e.quantidade), 0);
      const saldo = Number(propostaItem.quantidade_ofertada) - totalAgendado;

      if (Number(quantidade) > saldo) {
        return new Response(JSON.stringify({ error: `Quantidade excede o saldo disponível (${saldo})` }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data, error } = await supabase
        .from('pnae_entrega_itens')
        .insert({
          contrato_id,
          ponto_entrega_id,
          proposta_item_id,
          data_prevista,
          quantidade: Number(quantidade),
          status: 'agendada',
        })
        .select()
        .single();
      if (error) throw error;
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'atualizar-status') {
      const { id, status, quantidade_recebida, observacao, registrado_por } = params;
      if (!id || !status) {
        return new Response(JSON.stringify({ error: 'id e status são obrigatórios' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const updateObj: any = {
        status,
        data_efetiva: new Date().toISOString().split('T')[0],
        updated_at: new Date().toISOString(),
      };
      if (quantidade_recebida !== undefined) updateObj.quantidade_recebida = quantidade_recebida;
      if (observacao !== undefined) updateObj.observacao = observacao;
      if (registrado_por) updateObj.registrado_por = registrado_por;

      const { data, error } = await supabase
        .from('pnae_entrega_itens')
        .update(updateObj)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;

      // Update total_entregue on contract if status is 'entregue'
      if (status === 'entregue' && data) {
        const { data: allEntregas } = await supabase
          .from('pnae_entrega_itens')
          .select('quantidade_recebida')
          .eq('contrato_id', data.contrato_id)
          .eq('status', 'entregue');
        const totalEntregue = (allEntregas || []).reduce((s: number, e: any) => s + (Number(e.quantidade_recebida) || 0), 0);
        await supabase
          .from('pnae_contratos')
          .update({ total_entregue: totalEntregue })
          .eq('id', data.contrato_id);
      }

      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'dashboard') {
      const { prefeitura_id } = params;

      // 1. Cooperativas vinculadas
      const { data: links } = await supabase
        .from('pnae_cooperativa_prefeitura')
        .select('cooperativa_id')
        .eq('prefeitura_id', prefeitura_id);
      const coopIds = (links || []).map((l: any) => l.cooperativa_id);

      let cooperativasHomologadas = 0;
      let cooperativasPendentes = 0;
      if (coopIds.length > 0) {
        const { data: coops } = await supabase
          .from('pnae_cooperativas')
          .select('status_homologacao')
          .in('id', coopIds);
        (coops || []).forEach((c: any) => {
          if (c.status_homologacao === 'homologada') cooperativasHomologadas++;
          else cooperativasPendentes++;
        });
      }

      // 2. Editais ativos
      const { data: editais } = await supabase
        .from('pnae_editais')
        .select('id, status')
        .eq('prefeitura_id', prefeitura_id);
      const editaisAtivos = (editais || []).filter((e: any) => e.status === 'aberto').length;

      // 3. Total investido (contratos)
      const editalIds = (editais || []).map((e: any) => e.id);
      let totalInvestido = 0;
      if (editalIds.length > 0) {
        const { data: contratos } = await supabase
          .from('pnae_contratos')
          .select('total_contratado')
          .in('edital_id', editalIds);
        totalInvestido = (contratos || []).reduce((s: number, c: any) => s + Number(c.total_contratado || 0), 0);
      }

      // 4. Entregas do mês
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      const { data: pontos } = await supabase
        .from('pnae_pontos_entrega')
        .select('id')
        .eq('prefeitura_id', prefeitura_id);
      let entregasMes = 0;
      if (pontos && pontos.length > 0) {
        const { data: entregas } = await supabase
          .from('pnae_entrega_itens')
          .select('quantidade_recebida, data_efetiva')
          .in('ponto_entrega_id', pontos.map((p: any) => p.id))
          .eq('status', 'entregue')
          .gte('data_efetiva', startOfMonth);
        entregasMes = (entregas || []).reduce((s: number, e: any) => s + Number(e.quantidade_recebida || 0), 0);
      }

      // 5. Editais recentes
      const { data: recentEditais } = await supabase
        .from('pnae_editais')
        .select('id, titulo, data_fechamento, status, created_at')
        .eq('prefeitura_id', prefeitura_id)
        .order('created_at', { ascending: false })
        .limit(5);

      // 6. Propostas recentes
      let recentPropostas: any[] = [];
      if (editalIds.length > 0) {
        const { data: propostas } = await supabase
          .from('pnae_propostas')
          .select('id, status, created_at, cooperativa_id, edital_id, pnae_cooperativas(nome), pnae_editais(titulo)')
          .in('edital_id', editalIds)
          .order('created_at', { ascending: false })
          .limit(5);
        recentPropostas = propostas || [];
      }

      return new Response(JSON.stringify({
        cooperativasHomologadas,
        cooperativasPendentes,
        editaisAtivos,
        totalInvestido,
        entregasMes,
        recentEditais: recentEditais || [],
        recentPropostas,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── LIST CONTRATOS FOR ENTREGA (with items) ──
    if (action === 'list-contratos-entrega') {
      const { prefeitura_id } = params;
      // Get contratos linked to this prefeitura via editais
      const { data: editais } = await supabase
        .from('pnae_editais')
        .select('id')
        .eq('prefeitura_id', prefeitura_id);

      if (!editais || editais.length === 0) {
        return new Response(JSON.stringify([]), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: contratos, error } = await supabase
        .from('pnae_contratos')
        .select('id, numero_contrato, cooperativa_id, status, total_contratado, total_entregue, edital_id')
        .in('edital_id', editais.map(e => e.id))
        .in('status', ['ativo', 'vigente', 'em_execucao']);

      if (error) throw error;

      // Get cooperativa names
      if (contratos && contratos.length > 0) {
        const coopIds = [...new Set(contratos.map(c => c.cooperativa_id))];
        const { data: coops } = await supabase
          .from('pnae_cooperativas')
          .select('id, nome')
          .in('id', coopIds);
        const coopMap = Object.fromEntries((coops || []).map((c: any) => [c.id, c.nome]));
        contratos.forEach((c: any) => {
          c.cooperativa_nome = coopMap[c.cooperativa_id] || '';
        });
      }

      return new Response(JSON.stringify(contratos || []), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── LIST PROPOSTA ITENS FOR CONTRATO (with balance) ──
    if (action === 'list-proposta-itens') {
      const { contrato_id } = params;
      const { data: contrato } = await supabase
        .from('pnae_contratos')
        .select('proposta_id')
        .eq('id', contrato_id)
        .single();

      if (!contrato) {
        return new Response(JSON.stringify([]), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: itens, error } = await supabase
        .from('pnae_proposta_itens')
        .select('id, quantidade_ofertada, preco_ofertado, cronograma_entrega, pnae_edital_itens(nome_produto, unidade, preco_teto)')
        .eq('proposta_id', contrato.proposta_id);

      if (error) throw error;

      // Calculate already scheduled quantities per item
      const itemIds = (itens || []).map((i: any) => i.id);
      let agendadoMap: Record<string, number> = {};
      if (itemIds.length > 0) {
        const { data: entregas } = await supabase
          .from('pnae_entrega_itens')
          .select('proposta_item_id, quantidade')
          .eq('contrato_id', contrato_id)
          .in('proposta_item_id', itemIds)
          .neq('status', 'cancelada');

        (entregas || []).forEach((e: any) => {
          agendadoMap[e.proposta_item_id] = (agendadoMap[e.proposta_item_id] || 0) + Number(e.quantidade);
        });
      }

      const enriched = (itens || []).map((i: any) => {
        const ja_agendado = agendadoMap[i.id] || 0;
        return {
          ...i,
          quantidade_ja_agendada: ja_agendado,
          saldo_disponivel: Number(i.quantidade_ofertada) - ja_agendado,
        };
      });

      return new Response(JSON.stringify(enriched), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ══════════════════════════════════════════
    // METAS — EXECUÇÃO EM TEMPO REAL
    // ══════════════════════════════════════════
    if (action === 'metas-execucao') {
      const { prefeitura_id } = params;
      if (!prefeitura_id) {
        return new Response(JSON.stringify({ error: 'prefeitura_id obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Get all editais for this prefeitura
      const { data: editais } = await supabase
        .from('pnae_editais')
        .select('id')
        .eq('prefeitura_id', prefeitura_id);

      const editalIds = (editais || []).map((e: any) => e.id);

      let totalContratado = 0;
      let totalEntregue = 0;
      let totalContratos = 0;
      let contratosAtivos = 0;

      if (editalIds.length > 0) {
        // Get contracts linked to these editais
        const { data: contratos } = await supabase
          .from('pnae_contratos')
          .select('id, total_contratado, total_entregue, status, edital_id')
          .in('edital_id', editalIds);

        (contratos || []).forEach((c: any) => {
          totalContratos++;
          totalContratado += Number(c.total_contratado || 0);
          totalEntregue += Number(c.total_entregue || 0);
          if (c.status === 'ativo' || c.status === 'em_execucao') contratosAtivos++;
        });
      }

      // Get delivered items with value calculation
      // Sum from pnae_entrega_itens where status = 'recebida', joined with proposta_itens for price
      let valorExecutado = 0;
      if (editalIds.length > 0) {
        const { data: contratos } = await supabase
          .from('pnae_contratos')
          .select('id')
          .in('edital_id', editalIds);

        const contratoIds = (contratos || []).map((c: any) => c.id);
        
        if (contratoIds.length > 0) {
          const { data: entregas } = await supabase
            .from('pnae_entrega_itens')
            .select('quantidade_recebida, proposta_item_id, status')
            .in('contrato_id', contratoIds)
            .eq('status', 'recebida');

          if (entregas && entregas.length > 0) {
            // Get prices for delivered items
            const itemIds = [...new Set(entregas.map((e: any) => e.proposta_item_id).filter(Boolean))];
            const { data: itens } = await supabase
              .from('pnae_proposta_itens')
              .select('id, preco_ofertado')
              .in('id', itemIds);

            const precoMap: Record<string, number> = {};
            (itens || []).forEach((i: any) => { precoMap[i.id] = Number(i.preco_ofertado || 0); });

            entregas.forEach((e: any) => {
              const preco = precoMap[e.proposta_item_id] || 0;
              valorExecutado += Number(e.quantidade_recebida || 0) * preco;
            });
          }
        }
      }

      return new Response(JSON.stringify({
        totalContratado,
        totalEntregue,
        valorExecutado,
        totalContratos,
        contratosAtivos,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ══════════════════════════════════════════
    // SALDO POR PONTO DE ENTREGA
    // ══════════════════════════════════════════
    if (action === 'saldo-pontos') {
      const { prefeitura_id } = params;
      if (!prefeitura_id) {
        return new Response(JSON.stringify({ error: 'prefeitura_id obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Get active delivery points
      const { data: pontos } = await supabase
        .from('pnae_pontos_entrega')
        .select('id, nome, tipo')
        .eq('prefeitura_id', prefeitura_id)
        .eq('is_active', true)
        .order('nome');

      if (!pontos || pontos.length === 0) {
        return new Response(JSON.stringify([]), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const pontoIds = pontos.map((p: any) => p.id);

      // Get all entregas for these pontos with product info
      const { data: entregas } = await supabase
        .from('pnae_entrega_itens')
        .select('id, ponto_entrega_id, contrato_id, proposta_item_id, quantidade, quantidade_recebida, status')
        .in('ponto_entrega_id', pontoIds)
        .neq('status', 'cancelada');

      // Get unique proposta_item_ids and contrato_ids
      const itemIds = [...new Set((entregas || []).map((e: any) => e.proposta_item_id).filter(Boolean))];
      const contratoIds = [...new Set((entregas || []).map((e: any) => e.contrato_id).filter(Boolean))];

      // Fetch product names
      let itemMap: Record<string, any> = {};
      if (itemIds.length > 0) {
        const { data: itens } = await supabase
          .from('pnae_proposta_itens')
          .select('id, quantidade_ofertada, pnae_edital_itens(nome_produto, unidade)')
          .in('id', itemIds);
        (itens || []).forEach((i: any) => { itemMap[i.id] = i; });
      }

      // Fetch cooperativa names via contratos
      let contratoCoopMap: Record<string, string> = {};
      if (contratoIds.length > 0) {
        const { data: contratos } = await supabase
          .from('pnae_contratos')
          .select('id, cooperativa_id, numero_contrato')
          .in('id', contratoIds);
        const coopIds = [...new Set((contratos || []).map((c: any) => c.cooperativa_id).filter(Boolean))];
        let coopMap: Record<string, string> = {};
        if (coopIds.length > 0) {
          const { data: coops } = await supabase
            .from('pnae_cooperativas')
            .select('id, nome')
            .in('id', coopIds);
          coopMap = Object.fromEntries((coops || []).map((c: any) => [c.id, c.nome]));
        }
        (contratos || []).forEach((c: any) => {
          contratoCoopMap[c.id] = coopMap[c.cooperativa_id] || '';
        });
      }

      // Group by ponto → product
      const pontoData = pontos.map((ponto: any) => {
        const pontoEntregas = (entregas || []).filter((e: any) => e.ponto_entrega_id === ponto.id);
        
        // Group by proposta_item_id + contrato_id
        const grouped: Record<string, any> = {};
        pontoEntregas.forEach((e: any) => {
          const key = `${e.proposta_item_id}_${e.contrato_id}`;
          if (!grouped[key]) {
            const item = itemMap[e.proposta_item_id] || {};
            grouped[key] = {
              proposta_item_id: e.proposta_item_id,
              contrato_id: e.contrato_id,
              produto: item.pnae_edital_itens?.nome_produto || '—',
              unidade: item.pnae_edital_itens?.unidade || 'kg',
              cooperativa: contratoCoopMap[e.contrato_id] || '—',
              contratado: Number(item.quantidade_ofertada || 0),
              agendado: 0,
              entregue: 0,
            };
          }
          grouped[key].agendado += Number(e.quantidade || 0);
          if (e.status === 'entregue') {
            grouped[key].entregue += Number(e.quantidade_recebida || e.quantidade || 0);
          }
        });

        const itens = Object.values(grouped).map((g: any) => ({
          ...g,
          pendente: g.agendado - g.entregue,
          percentual: g.agendado > 0 ? Math.round((g.entregue / g.agendado) * 100) : 0,
        }));

        const totalPendente = itens.reduce((s: number, i: any) => s + Math.max(i.pendente, 0), 0);

        return {
          id: ponto.id,
          nome: ponto.nome,
          tipo: ponto.tipo,
          itens,
          totalPendente,
        };
      });

      return new Response(JSON.stringify(pontoData), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ══════════════════════════════════════════
    // SALDO CONTRATUAL POR PRODUTO
    // ══════════════════════════════════════════
    if (action === 'saldo-contratos') {
      const { prefeitura_id, cooperativa_id } = params;
      if (!prefeitura_id && !cooperativa_id) {
        return new Response(JSON.stringify({ error: 'prefeitura_id ou cooperativa_id obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      let contratos: any[] = [];

      if (cooperativa_id) {
        // Direct filter by cooperativa
        const { data } = await supabase
          .from('pnae_contratos')
          .select('id, numero_contrato, cooperativa_id, proposta_id, status, total_contratado')
          .eq('cooperativa_id', cooperativa_id)
          .in('status', ['ativo', 'vigente', 'em_execucao']);
        contratos = data || [];
      } else {
        // Filter by prefeitura via editais
        const { data: editais } = await supabase
          .from('pnae_editais')
          .select('id')
          .eq('prefeitura_id', prefeitura_id);

        if (!editais || editais.length === 0) {
          return new Response(JSON.stringify([]), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const { data } = await supabase
          .from('pnae_contratos')
          .select('id, numero_contrato, cooperativa_id, proposta_id, status, total_contratado')
          .in('edital_id', editais.map((e: any) => e.id))
          .in('status', ['ativo', 'vigente', 'em_execucao']);
        contratos = data || [];
      }

      if (!contratos || contratos.length === 0) {
        return new Response(JSON.stringify([]), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Get cooperativa names
      const coopIds = [...new Set(contratos.map((c: any) => c.cooperativa_id).filter(Boolean))];
      let coopMap: Record<string, string> = {};
      if (coopIds.length > 0) {
        const { data: coops } = await supabase
          .from('pnae_cooperativas')
          .select('id, nome')
          .in('id', coopIds);
        coopMap = Object.fromEntries((coops || []).map((c: any) => [c.id, c.nome]));
      }

      // For each contract, get proposta_itens and delivered quantities
      const result = await Promise.all(contratos.map(async (contrato: any) => {
        // Get proposta items
        const { data: itens } = await supabase
          .from('pnae_proposta_itens')
          .select('id, quantidade_ofertada, preco_ofertado, pnae_edital_itens(nome_produto, unidade)')
          .eq('proposta_id', contrato.proposta_id);

        if (!itens || itens.length === 0) return null;

        // Get all delivered entregas for this contract
        const { data: entregas } = await supabase
          .from('pnae_entrega_itens')
          .select('proposta_item_id, quantidade_recebida, status')
          .eq('contrato_id', contrato.id)
          .eq('status', 'entregue');

        // Sum delivered per item
        const entregueMap: Record<string, number> = {};
        (entregas || []).forEach((e: any) => {
          if (e.proposta_item_id) {
            entregueMap[e.proposta_item_id] = (entregueMap[e.proposta_item_id] || 0) + Number(e.quantidade_recebida || 0);
          }
        });

        const produtos = itens.map((item: any) => {
          const contratado = Number(item.quantidade_ofertada || 0);
          const entregue = entregueMap[item.id] || 0;
          const saldo = contratado - entregue;
          const percentual = contratado > 0 ? Math.round((entregue / contratado) * 100) : 0;
          return {
            proposta_item_id: item.id,
            produto: item.pnae_edital_itens?.nome_produto || '—',
            unidade: item.pnae_edital_itens?.unidade || 'kg',
            contratado,
            entregue,
            saldo,
            percentual,
          };
        });

        const totalContratado = produtos.reduce((s: number, p: any) => s + p.contratado, 0);
        const totalEntregue = produtos.reduce((s: number, p: any) => s + p.entregue, 0);
        const percentualGeral = totalContratado > 0 ? Math.round((totalEntregue / totalContratado) * 100) : 0;

        return {
          contrato_id: contrato.id,
          numero_contrato: contrato.numero_contrato || contrato.id.slice(0, 8),
          cooperativa: coopMap[contrato.cooperativa_id] || '—',
          percentualGeral,
          produtos,
        };
      }));

      return new Response(JSON.stringify(result.filter(Boolean)), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Ação não reconhecida' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('pnae-execucao error:', err);
    return new Response(JSON.stringify({ error: err.message || 'Erro interno' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
