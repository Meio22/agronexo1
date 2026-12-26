
-- Adicionar campo Nº Caf/Dap na tabela members
ALTER TABLE members 
ADD COLUMN caf_dap_number VARCHAR;

-- Criar tabela para comunidades
CREATE TABLE communities (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR NOT NULL UNIQUE,
  city VARCHAR,
  state VARCHAR,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Adicionar campo community_id na tabela members
ALTER TABLE members 
ADD COLUMN community_id UUID REFERENCES communities(id);

-- Habilitar RLS para a tabela communities
ALTER TABLE communities ENABLE ROW LEVEL SECURITY;

-- Criar políticas para communities (permitir todas as operações)
CREATE POLICY "Allow all operations on communities" 
ON communities FOR ALL 
USING (true) 
WITH CHECK (true);
