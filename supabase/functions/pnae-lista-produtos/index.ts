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

    if (!user_id) {
      return new Response(JSON.stringify({ error: 'user_id é obrigatório' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: pnaeUser, error: userError } = await supabase
      .from('pnae_usuarios')
      .select('id, nome, email, tipo, organization_name, prefeitura_id')
      .eq('id', user_id)
      .maybeSingle();

    if (userError || !pnaeUser) {
      return new Response(JSON.stringify({ error: 'Usuário PNAE não encontrado' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── LIST ──
    if (action === 'list') {
      let query = supabase.from('pnae_lista_produtos').select('*').eq('is_active', true).order('created_at', { ascending: false });

      if (pnaeUser.tipo === 'prefeitura') {
        query = query.eq('prefeitura_id', pnaeUser.id);
      } else if (pnaeUser.tipo === 'cooperativa') {
        const { data: myCoop } = await supabase
          .from('pnae_cooperativas').select('id').eq('email', pnaeUser.email).maybeSingle();
        let linkedPrefIds: string[] = [];
        if (myCoop) {
          const { data: vinculos } = await supabase
            .from('pnae_cooperativa_prefeitura').select('prefeitura_id').eq('cooperativa_id', myCoop.id);
          linkedPrefIds = (vinculos || []).map((v: any) => v.prefeitura_id);
        }
        if (linkedPrefIds.length === 0) {
          return new Response(JSON.stringify({ produtos: [] }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        query = query.in('prefeitura_id', linkedPrefIds);
      }

      const { data: produtos, error } = await query;
      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Enrich with prefeitura names for non-prefeitura users
      let enriched = produtos || [];
      if (pnaeUser.tipo !== 'prefeitura' && enriched.length > 0) {
        const prefIds = [...new Set(enriched.map((p: any) => p.prefeitura_id))] as string[];
        const { data: prefs } = await supabase
          .from('pnae_usuarios').select('id, nome, organization_name').in('id', prefIds);
        const prefMap = new Map((prefs || []).map((p: any) => [p.id, p.organization_name || p.nome]));
        enriched = enriched.map((p: any) => ({ ...p, prefeitura_nome: prefMap.get(p.prefeitura_id) || '' }));
      }

      return new Response(JSON.stringify({ produtos: enriched }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── CREATE ──
    if (action === 'create') {
      if (pnaeUser.tipo !== 'prefeitura') {
        return new Response(JSON.stringify({ error: 'Apenas prefeituras podem adicionar produtos' }), {
          status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { nome_produto, categoria, quantidade_estimada, unidade, periodicidade, observacoes } = params;
      if (!nome_produto) {
        return new Response(JSON.stringify({ error: 'nome_produto é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data, error } = await supabase.from('pnae_lista_produtos').insert({
        prefeitura_id: pnaeUser.id,
        nome_produto,
        categoria: categoria || null,
        quantidade_estimada: quantidade_estimada || 0,
        unidade: unidade || 'kg',
        periodicidade: periodicidade || 'mensal',
        observacoes: observacoes || null,
      }).select().single();

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ produto: data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── DELETE (soft) ──
    if (action === 'delete') {
      if (pnaeUser.tipo !== 'prefeitura') {
        return new Response(JSON.stringify({ error: 'Apenas prefeituras podem remover produtos' }), {
          status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { produto_id } = params;
      if (!produto_id) {
        return new Response(JSON.stringify({ error: 'produto_id é obrigatório' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { error } = await supabase.from('pnae_lista_produtos')
        .update({ is_active: false })
        .eq('id', produto_id)
        .eq('prefeitura_id', pnaeUser.id);

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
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
