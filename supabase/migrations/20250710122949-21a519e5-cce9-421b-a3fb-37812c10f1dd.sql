
-- Criar tabela para produtos cadastrados
CREATE TABLE public.products (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR NOT NULL,
  category VARCHAR,
  unit VARCHAR NOT NULL DEFAULT 'kg',
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

-- Criar políticas
CREATE POLICY "Users can view products" 
ON public.products 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create products" 
ON public.products 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update products" 
ON public.products 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete products" 
ON public.products 
FOR DELETE 
USING (true);

-- Criar trigger para atualizar updated_at
CREATE TRIGGER update_products_updated_at
BEFORE UPDATE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Criar índices para melhor performance
CREATE INDEX idx_products_name ON public.products(name);
CREATE INDEX idx_products_category ON public.products(category);
CREATE INDEX idx_products_is_active ON public.products(is_active);
