
-- Inserir registro na external_users para o usuário David vinculado ao contrato PNAE
INSERT INTO public.external_users (user_id, contract_id, is_active)
VALUES (
  '4d9d5931-eba3-47e3-b632-bd776cd85993',
  '2f612598-5ae7-4035-81fe-db84043d63bd',
  true
)
ON CONFLICT (user_id, contract_id) DO NOTHING;

-- Garantir que existe role external na tabela user_roles
INSERT INTO public.user_roles (user_id, role)
VALUES (
  '4d9d5931-eba3-47e3-b632-bd776cd85993',
  'external'
)
ON CONFLICT (user_id, role) DO NOTHING;
