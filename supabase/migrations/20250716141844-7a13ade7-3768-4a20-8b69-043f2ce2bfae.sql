
-- Criar tabela para tipos de receita
CREATE TABLE public.revenue_types (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(name)
);

-- Criar tabela para tipos de despesa
CREATE TABLE public.expense_types (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(name)
);

-- Adicionar colunas nas tabelas existentes
ALTER TABLE public.cash_inflows 
ADD COLUMN revenue_type_id UUID REFERENCES public.revenue_types(id);

ALTER TABLE public.cash_outflows 
ADD COLUMN expense_type_id UUID REFERENCES public.expense_types(id);

-- Habilitar RLS nas novas tabelas
ALTER TABLE public.revenue_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_types ENABLE ROW LEVEL SECURITY;

-- Criar políticas para revenue_types
CREATE POLICY "Users can view revenue types" 
ON public.revenue_types 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create revenue types" 
ON public.revenue_types 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update revenue types" 
ON public.revenue_types 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete revenue types" 
ON public.revenue_types 
FOR DELETE 
USING (true);

-- Criar políticas para expense_types
CREATE POLICY "Users can view expense types" 
ON public.expense_types 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create expense types" 
ON public.expense_types 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update expense types" 
ON public.expense_types 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete expense types" 
ON public.expense_types 
FOR DELETE 
USING (true);

-- Inserir alguns tipos padrão de receita
INSERT INTO public.revenue_types (name, description) VALUES 
('Venda de Produtos', 'Receitas provenientes da venda de produtos agrícolas'),
('Cotas de Membros', 'Pagamento de cotas pelos membros da cooperativa'),
('Doações', 'Doações recebidas de terceiros'),
('Subsídios Governamentais', 'Recursos recebidos do governo'),
('Prestação de Serviços', 'Receitas de serviços prestados pela cooperativa'),
('Outros', 'Outras receitas não especificadas');

-- Inserir alguns tipos padrão de despesa
INSERT INTO public.expense_types (name, description) VALUES 
('Compra de Insumos', 'Aquisição de sementes, fertilizantes, defensivos'),
('Pagamento de Funcionários', 'Salários e encargos trabalhistas'),
('Combustível e Transporte', 'Gastos com combustível e transportes'),
('Manutenção de Equipamentos', 'Reparos e manutenção de máquinas e equipamentos'),
('Energia Elétrica', 'Conta de luz das instalações'),
('Telefone e Internet', 'Despesas com comunicação'),
('Material de Escritório', 'Papelaria e materiais administrativos'),
('Taxas e Impostos', 'Taxas governamentais e impostos'),
('Outros', 'Outras despesas não especificadas');

-- Criar trigger para atualizar updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_revenue_types_updated_at 
  BEFORE UPDATE ON public.revenue_types 
  FOR EACH ROW EXECUTE PROCEDURE public.update_updated_at_column();

CREATE TRIGGER update_expense_types_updated_at 
  BEFORE UPDATE ON public.expense_types 
  FOR EACH ROW EXECUTE PROCEDURE public.update_updated_at_column();
