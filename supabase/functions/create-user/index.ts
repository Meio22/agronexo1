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
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: callingUser }, error: authError } = await supabaseAuth.auth.getUser();
    if (authError || !callingUser) return json({ error: 'Usuário não autenticado' }, 401);

    const { data: profile, error: profileError } = await supabaseAuth
      .from('profiles')
      .select('role')
      .eq('user_id', callingUser.id)
      .single();

    if (profileError || !profile) return json({ error: 'Perfil não encontrado' }, 403);
    if (profile.role !== 'admin') return json({ error: 'Apenas administradores podem criar usuários' }, 403);

    const { email, password, name, organizationId, orgRole, linkExisting } = await req.json();

    if (!email || !name) {
      return json({ error: 'Nome e e-mail são obrigatórios' }, 400);
    }
    if (!linkExisting && (!password || password.length < 6)) {
      return json({ error: 'A senha deve ter pelo menos 6 caracteres' }, 400);
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Check if user exists already
    const emailLower = String(email).trim().toLowerCase();
    let existingUserId: string | null = null;
    try {
      // listUsers supports filter by email via query, but to be safe iterate first page
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const match = list?.users?.find((u: any) => (u.email || '').toLowerCase() === emailLower);
      if (match) existingUserId = match.id;
    } catch (e) {
      console.warn('listUsers lookup failed:', e);
    }

    // Existing user path
    if (existingUserId) {
      if (!linkExisting) {
        return json({
          error: 'Este e-mail já está cadastrado no sistema.',
          code: 'email_exists',
          existing_user_id: existingUserId,
        }, 409);
      }

      if (!organizationId) {
        return json({ error: 'Selecione uma organização para vincular o usuário existente.', code: 'org_required' }, 400);
      }

      // Update name in metadata
      try {
        await supabaseAdmin.auth.admin.updateUserById(existingUserId, { user_metadata: { name } });
      } catch (e) { console.warn('updateUserById name failed:', e); }

      // Ensure profile has organization_id (only set if missing — don't override existing default)
      const { data: existingProfile } = await supabaseAdmin
        .from('profiles')
        .select('organization_id')
        .eq('user_id', existingUserId)
        .maybeSingle();

      if (existingProfile && !existingProfile.organization_id) {
        await supabaseAdmin.from('profiles').update({ organization_id: organizationId }).eq('user_id', existingUserId);
      }

      // Upsert user_organizations
      const { data: existingLink } = await supabaseAdmin
        .from('user_organizations')
        .select('id, role')
        .eq('user_id', existingUserId)
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (existingLink) {
        if (existingLink.role !== (orgRole || 'user')) {
          await supabaseAdmin
            .from('user_organizations')
            .update({ role: orgRole || 'user' })
            .eq('id', existingLink.id);
        }
      } else {
        const { data: hasDefault } = await supabaseAdmin
          .from('user_organizations')
          .select('id')
          .eq('user_id', existingUserId)
          .eq('is_default', true)
          .maybeSingle();

        await supabaseAdmin.from('user_organizations').insert({
          user_id: existingUserId,
          organization_id: organizationId,
          role: orgRole || 'user',
          is_default: !hasDefault,
        });
      }

      return json({ success: true, linked: true, user: { id: existingUserId, email: emailLower } });
    }

    // Create new user
    const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    });

    if (createError) {
      console.error('Create user error:', createError);
      const code = (createError as any).code;
      if (code === 'email_exists') {
        return json({ error: 'Este e-mail já está cadastrado no sistema.', code: 'email_exists' }, 409);
      }
      return json({ error: createError.message }, 400);
    }

    await new Promise((r) => setTimeout(r, 1000));

    if (organizationId && newUser.user) {
      const { error: linkError } = await supabaseAdmin.from('user_organizations').insert({
        user_id: newUser.user.id,
        organization_id: organizationId,
        role: orgRole || 'user',
        is_default: true,
      });
      if (linkError) console.error('Link error:', linkError);

      const { error: profileUpdateError } = await supabaseAdmin
        .from('profiles')
        .update({ organization_id: organizationId })
        .eq('user_id', newUser.user.id);
      if (profileUpdateError) console.error('Profile update error:', profileUpdateError);
    }

    return json({ success: true, user: { id: newUser.user?.id, email: newUser.user?.email } });
  } catch (error: any) {
    console.error('Unexpected error:', error);
    return json({ error: 'Erro interno do servidor' }, 500);
  }
});
