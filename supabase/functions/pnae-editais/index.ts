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

    const { action, user_id: __uid, ...params } = await req.json();
    const user_id = __caller.pnae?.src === 'usuario' ? __caller.pnae.id : __uid;

    // list-by-cooperativa doesn't need pnae_usuarios validation
    if (action === 'list-by-cooperativa') {
      const { cooperativa_id } = params;
      if (!cooperativa_id) {
        return new Response(JSON.stringify({ error: 'cooperativa_id é obrigatório' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: vinculos } = await supabase
        .from('pnae_cooperativa_prefeitura')
        .select('prefeitura_id')
        .eq('cooperativa_id', cooperativa_id);

      const linkedPrefIds = (vinculos || []).map((v: any) => v.prefeitura_id);

      if (linkedPrefIds.length === 0) {
        return new Response(JSON.stringify({ editais: [] }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: editais, error } = await supabase
        .from('pnae_editais')
        .select('*')
        .in('prefeitura_id', linkedPrefIds)
        .order('created_at', { ascending: false });

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const prefIds = [...new Set((editais || []).map((e: any) => e.prefeitura_id).filter(Boolean))] as string[];
      let prefMap = new Map<string, string>();
      if (prefIds.length > 0) {
        const { data: prefs } = await supabase
          .from('pnae_usuarios')
          .select('id, nome, organization_name')
          .in('id', prefIds);
        prefMap = new Map((prefs || []).map((p: any) => [p.id, p.organization_name || p.nome]));
      }

      const enriched = (editais || []).map((e: any) => ({
        ...e,
        prefeitura_nome: e.prefeitura_id ? prefMap.get(e.prefeitura_id) || '' : '',
      }));

      return new Response(JSON.stringify({ editais: enriched }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    // ── DETAIL (no auth needed - used by cooperative dashboard) ──
    if (action === 'detail') {
      const { edital_id } = params;
      if (!edital_id) {
        return new Response(JSON.stringify({ error: 'edital_id é obrigatório' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: itens } = await supabase
        .from('pnae_edital_itens')
        .select('*')
        .eq('edital_id', edital_id);

      return new Response(JSON.stringify({ itens: itens || [] }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Validate PNAE user for all other actions
    if (!user_id) {
      return new Response(JSON.stringify({ error: 'user_id é obrigatório' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: pnaeUser, error: userError } = await supabase
      .from('pnae_usuarios')
      .select('id, nome, email, tipo, organization_name, prefeitura_id')
      .eq('id', user_id)
      .maybeSingle();

    if (userError || !pnaeUser) {
      return new Response(JSON.stringify({ error: 'Usuário PNAE não encontrado' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── LIST ──
    if (action === 'list') {
      let query = supabase.from('pnae_editais').select('*').order('created_at', { ascending: false });

      if (pnaeUser.tipo === 'prefeitura') {
        // Prefeitura sees only own editais - use prefeitura_id from user record
        query = query.eq('prefeitura_id', pnaeUser.prefeitura_id || pnaeUser.id);
      } else if (pnaeUser.tipo === 'cooperativa') {
        // Cooperativa sees editais from linked prefeituras
        const { data: myCoop } = await supabase
          .from('pnae_cooperativas')
          .select('id')
          .eq('email', pnaeUser.email)
          .maybeSingle();

        let linkedPrefIds: string[] = [];
        if (myCoop) {
          const { data: vinculos } = await supabase
            .from('pnae_cooperativa_prefeitura')
            .select('prefeitura_id')
            .eq('cooperativa_id', myCoop.id);
          linkedPrefIds = (vinculos || []).map((v: any) => v.prefeitura_id);
        }

        if (linkedPrefIds.length === 0) {
          return new Response(JSON.stringify({ editais: [] }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        query = query.in('prefeitura_id', linkedPrefIds);
      }
      // entidade_gestora sees all (no filter)

      const { data: editais, error } = await query;
      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Enrich with prefeitura names
      const prefIds = [...new Set((editais || []).map((e: any) => e.prefeitura_id).filter(Boolean))] as string[];
      let prefMap = new Map<string, string>();
      if (prefIds.length > 0) {
        const { data: prefs } = await supabase
          .from('pnae_usuarios')
          .select('id, nome, organization_name')
          .in('id', prefIds);
        prefMap = new Map((prefs || []).map((p: any) => [p.id, p.organization_name || p.nome]));
      }

      const enriched = (editais || []).map((e: any) => ({
        ...e,
        prefeitura_nome: e.prefeitura_id ? prefMap.get(e.prefeitura_id) || '' : '',
      }));

      return new Response(JSON.stringify({ editais: enriched }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // (detail action handled above, before auth check)

    // ── CREATE ──
    if (action === 'create') {
      if (pnaeUser.tipo !== 'prefeitura') {
        return new Response(JSON.stringify({ error: 'Apenas prefeituras podem criar editais' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { titulo, descricao, numero_edital, data_abertura, data_fechamento, itens } = params;

      if (!titulo || !data_abertura || !data_fechamento) {
        return new Response(JSON.stringify({ error: 'Campos obrigatórios: titulo, data_abertura, data_fechamento' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (!itens || !Array.isArray(itens) || itens.length === 0) {
        return new Response(JSON.stringify({ error: 'Adicione pelo menos um item ao edital' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Use a real organization_id from the DB
      const { data: anyOrg } = await supabase
        .from('organizations')
        .select('id')
        .limit(1)
        .single();

      const orgId = anyOrg?.id || 'a1587ecc-3608-44f5-8885-9310934c97d6';

      const { data: edital, error: editalError } = await supabase
        .from('pnae_editais')
        .insert({
          organization_id: orgId,
          titulo,
          descricao: descricao || null,
          numero_edital: numero_edital || null,
          data_abertura,
          data_fechamento,
          status: 'aberto',
          prefeitura_id: pnaeUser.prefeitura_id || pnaeUser.id,
        })
        .select()
        .single();

      if (editalError || !edital) {
        return new Response(JSON.stringify({ error: editalError?.message || 'Erro ao criar edital' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const itensBatch = itens.map((i: any) => ({
        edital_id: edital.id,
        nome_produto: i.nome_produto,
        quantidade: i.quantidade,
        unidade: i.unidade || 'kg',
        preco_teto: i.preco_teto,
        especificacao: i.especificacao || null,
      }));

      const { error: itensError } = await supabase.from('pnae_edital_itens').insert(itensBatch);

      return new Response(JSON.stringify({
        edital,
        itens_error: itensError?.message || null,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Ação inválida' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
