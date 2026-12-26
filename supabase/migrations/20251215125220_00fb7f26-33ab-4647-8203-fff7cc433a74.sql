-- 1. Corrigir o user_id na tabela external_users (reverter para o correto)
UPDATE external_users 
SET user_id = '4d9d5931-eba3-47e3-b632-bd776cd85993'
WHERE id = 'b17543b2-38d4-458a-8d37-b08229bb0e1a';

-- 2. Criar perfil para o usuário caiomd19@yahoo.com.br
INSERT INTO profiles (user_id, name, email, role)
VALUES (
  '4d9d5931-eba3-47e3-b632-bd776cd85993',
  'Caio (PNAE)',
  'caiomd19@yahoo.com.br',
  'external'
)
ON CONFLICT (user_id) DO UPDATE SET
  name = 'Caio (PNAE)',
  email = 'caiomd19@yahoo.com.br',
  role = 'external';