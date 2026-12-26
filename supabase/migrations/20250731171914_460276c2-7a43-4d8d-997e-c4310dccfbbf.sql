-- Primeiro, verificar e atualizar membros sem WhatsApp
UPDATE members SET whatsapp = 'a-ser-informado' WHERE whatsapp IS NULL OR whatsapp = '';

-- Agora remover a constraint NOT NULL do email
ALTER TABLE members ALTER COLUMN email DROP NOT NULL;

-- Adicionar constraint NOT NULL para WhatsApp
ALTER TABLE members ALTER COLUMN whatsapp SET NOT NULL;

-- Remover qualquer constraint de unicidade do WhatsApp se existir
ALTER TABLE members DROP CONSTRAINT IF EXISTS members_whatsapp_key;