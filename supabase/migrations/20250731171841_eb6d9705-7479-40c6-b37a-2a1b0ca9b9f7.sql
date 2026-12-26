-- Modificar tabela members para tornar WhatsApp obrigatório e email opcional
-- Primeiro, remover a constraint de NOT NULL do email
ALTER TABLE members ALTER COLUMN email DROP NOT NULL;

-- Adicionar constraint de NOT NULL para WhatsApp
ALTER TABLE members ALTER COLUMN whatsapp SET NOT NULL;

-- Atualizar membros que não têm WhatsApp com um valor temporário (se necessário)
UPDATE members SET whatsapp = 'pendente' WHERE whatsapp IS NULL OR whatsapp = '';

-- Remover qualquer constraint de unicidade do WhatsApp se existir
-- (Permitir que múltiplos membros tenham o mesmo WhatsApp)
ALTER TABLE members DROP CONSTRAINT IF EXISTS members_whatsapp_key;