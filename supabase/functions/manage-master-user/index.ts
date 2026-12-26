import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function generatePassword(length = 14) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  let out = '';
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  for (let i = 0; i < length; i++) out += chars[arr[i] % chars.length];
  return out;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Não autorizado' }, 401);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userErr } = await supabaseAuth.auth.getUser();
    if (userErr || !user) return json({ error: 'Usuário não autenticado' }, 401);

    const { data: isMgr } = await supabaseAuth.rpc('is_system_manager');
    if (!isMgr) return json({ error: 'Acesso restrito ao Gestor do Sistema' }, 403);

    const body = await req.json();
    const { action, userId, organizationId } = body || {};
    if (!action || !userId) return json({ error: 'action e userId são obrigatórios' }, 400);

    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    if (action === 'reset_password') {
      const tempPassword = generatePassword();
      const { error } = await admin.auth.admin.updateUserById(userId, {
        password: tempPassword,
        user_metadata: { must_change_password: true },
      });
      if (error) return json({ error: error.message }, 400);
      return json({ success: true, temporary_password: tempPassword });
    }

    if (action === 'set_active') {
      const { isActive } = body;
      const { error } = await admin.from('profiles').update({ is_active: !!isActive }).eq('user_id', userId);
      if (error) return json({ error: error.message }, 400);
      return json({ success: true });
    }

    if (action === 'remove') {
      if (!organizationId) return json({ error: 'organizationId é obrigatório' }, 400);
      // Remove link in this org
      const { error: delErr } = await admin
        .from('user_organizations')
        .delete()
        .eq('user_id', userId)
        .eq('organization_id', organizationId);
      if (delErr) return json({ error: delErr.message }, 400);

      // If user has no remaining orgs, delete the auth user entirely
      const { data: remaining } = await admin
        .from('user_organizations')
        .select('id')
        .eq('user_id', userId)
        .limit(1);
      if (!remaining || remaining.length === 0) {
        await admin.auth.admin.deleteUser(userId);
      }
      return json({ success: true });
    }

    return json({ error: 'Ação inválida' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'Erro interno' }, 500);
  }
});
