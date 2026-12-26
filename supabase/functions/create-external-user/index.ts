import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Não autorizado' }, 401);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const supabaseAuth = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: caller }, error: authError } = await supabaseAuth.auth.getUser();
    if (authError || !caller) return json({ error: 'Usuário não autenticado' }, 401);

    const { data: profile } = await supabaseAuth
      .from('profiles')
      .select('role, is_active')
      .eq('user_id', caller.id)
      .maybeSingle();

    if (!profile || profile.role !== 'admin' || profile.is_active === false) {
      return json({ error: 'Apenas administradores podem criar acessos de cliente' }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const name = String(body.name ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const contractId = String(body.contract_id ?? '');
    const isActive = body.is_active !== false;

    if (name.length < 2) return json({ error: 'Informe o nome completo' }, 400);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'E-mail inválido' }, 400);
    if (password.length < 6) return json({ error: 'A senha deve ter pelo menos 6 caracteres' }, 400);
    if (!/^[0-9a-f-]{36}$/i.test(contractId)) return json({ error: 'Selecione um contrato' }, 400);

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Contrato existe?
    const { data: contract } = await admin
      .from('contracts')
      .select('id, organization_id')
      .eq('id', contractId)
      .maybeSingle();
    if (!contract) return json({ error: 'Contrato não encontrado' }, 404);

    // Limite de 2 acessos ativos por contrato
    const { count } = await admin
      .from('external_users')
      .select('id', { count: 'exact', head: true })
      .eq('contract_id', contractId)
      .eq('is_active', true);
    if (isActive && (count ?? 0) >= 2) {
      return json({ error: 'Limite de 2 acessos ativos por contrato atingido.' }, 400);
    }

    // Usuário já existe?
    let userId: string | null = null;
    try {
      const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const match = list?.users?.find((u: any) => (u.email || '').toLowerCase() === email);
      if (match) userId = match.id;
    } catch (e) {
      console.warn('listUsers falhou:', e);
    }

    if (userId) {
      const { data: dup } = await admin
        .from('external_users')
        .select('id')
        .eq('user_id', userId)
        .eq('contract_id', contractId)
        .maybeSingle();
      if (dup) return json({ error: 'Este e-mail já possui acesso a este contrato.' }, 409);

      await admin.auth.admin.updateUserById(userId, { password, user_metadata: { name } });
    } else {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { name },
      });
      if (createError || !created?.user) {
        return json({ error: createError?.message || 'Erro ao criar usuário' }, 400);
      }
      userId = created.user.id;
    }

    // Perfil (o trigger handle_new_user já cria; garantir nome/e-mail)
    const { data: existingProfile } = await admin
      .from('profiles')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    if (existingProfile) {
      await admin.from('profiles').update({ name, email, role: 'external', is_active: true }).eq('user_id', userId);
    } else {
      await admin.from('profiles').insert({ user_id: userId, name, email, role: 'external', is_active: true });
    }

    // Cliente nunca recebe papel interno (exceto se já for membro de uma organização)
    const { count: orgLinks } = await admin
      .from('user_organizations').select('id', { count: 'exact', head: true }).eq('user_id', userId);
    if (!orgLinks) {
      await admin.from('user_roles').delete().eq('user_id', userId).in('role', ['user', 'admin']);
    }

    // Papel external
    const { data: existingRole } = await admin
      .from('user_roles')
      .select('id')
      .eq('user_id', userId)
      .eq('role', 'external')
      .maybeSingle();
    if (!existingRole) {
      await admin.from('user_roles').insert({ user_id: userId, role: 'external' });
    }

    // Vínculo com o contrato
    const { error: extError } = await admin
      .from('external_users')
      .insert({ user_id: userId, contract_id: contractId, is_active: isActive });

    if (extError) return json({ error: extError.message }, 400);

    return json({ success: true, user_id: userId });
  } catch (error: any) {
    console.error('create-external-user error:', error);
    return json({ error: error?.message || 'Erro inesperado' }, 500);
  }
});
