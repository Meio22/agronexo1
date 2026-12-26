import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceKey);

    // Block if any system_manager already exists
    const { data: existing, error: existErr } = await admin
      .from('user_roles')
      .select('id')
      .eq('role', 'system_manager')
      .limit(1);
    if (existErr) throw existErr;
    if (existing && existing.length > 0) {
      return new Response(
        JSON.stringify({ error: 'Já existe um Gestor do Sistema cadastrado. Use a tela de login.' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { email, password, name } = body ?? {};
    if (!email || !password || String(password).length < 8) {
      return new Response(
        JSON.stringify({ error: 'E-mail e senha (mín. 8 caracteres) são obrigatórios.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Try to create auth user (auto-confirmed)
    let userId: string | null = null;
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: name || 'Gestor do Sistema' },
    });

    if (created?.user) {
      userId = created.user.id;
    } else if (createErr && /already|registered|exists/i.test(createErr.message)) {
      // User already exists in auth — locate it and update password
      let page = 1;
      while (!userId) {
        const { data: list, error: listErr } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        if (listErr) throw listErr;
        const match = list.users.find((u) => u.email?.toLowerCase() === String(email).toLowerCase());
        if (match) {
          userId = match.id;
          await admin.auth.admin.updateUserById(userId, {
            password,
            email_confirm: true,
            user_metadata: { name: name || 'Gestor do Sistema' },
          });
          break;
        }
        if (list.users.length < 200) break;
        page += 1;
      }
      if (!userId) {
        return new Response(
          JSON.stringify({ error: 'E-mail já registrado mas não foi possível localizar o usuário.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    } else {
      return new Response(
        JSON.stringify({ error: createErr?.message ?? 'Falha ao criar usuário.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Assign system_manager role (idempotent)
    const { error: roleErr } = await admin
      .from('user_roles')
      .insert({ user_id: userId, role: 'system_manager' });
    if (roleErr && !/duplicate|unique/i.test(roleErr.message)) {
      return new Response(
        JSON.stringify({ error: roleErr.message }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, user_id: userId }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: (e as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
