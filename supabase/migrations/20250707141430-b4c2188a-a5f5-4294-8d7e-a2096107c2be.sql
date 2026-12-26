
-- Criar tabela para produtos dos contratos
CREATE TABLE public.contract_products (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  product_type VARCHAR NOT NULL,
  quantity NUMERIC NOT NULL,
  unit VARCHAR NOT NULL DEFAULT 'kg',
  value_per_unit NUMERIC NOT NULL,
  total_value NUMERIC GENERATED ALWAYS AS (quantity * value_per_unit) STORED,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.contract_products ENABLE ROW LEVEL SECURITY;

-- Criar políticas
CREATE POLICY "Users can view contract products" 
ON public.contract_products 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create contract products" 
ON public.contract_products 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update contract products" 
ON public.contract_products 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete contract products" 
ON public.contract_products 
FOR DELETE 
USING (true);

-- Criar trigger para atualizar updated_at
CREATE TRIGGER update_contract_products_updated_at
BEFORE UPDATE ON public.contract_products
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Criar índices para melhor performance
CREATE INDEX idx_contract_products_contract_id ON public.contract_products(contract_id);
CREATE INDEX idx_contract_products_product_type ON public.contract_products(product_type);
