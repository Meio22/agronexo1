
-- Criar tabela para projetos (similar à tabela communities)
CREATE TABLE projects (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR NOT NULL UNIQUE,
  description TEXT,
  city VARCHAR,
  state VARCHAR,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Adicionar campos project_id e is_member na tabela members
ALTER TABLE members 
ADD COLUMN project_id UUID REFERENCES projects(id),
ADD COLUMN is_member BOOLEAN DEFAULT true;

-- Habilitar RLS para a tabela projects
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

-- Criar políticas para projects (permitir todas as operações)
CREATE POLICY "Allow all operations on projects" 
ON projects FOR ALL 
USING (true) 
WITH CHECK (true);
