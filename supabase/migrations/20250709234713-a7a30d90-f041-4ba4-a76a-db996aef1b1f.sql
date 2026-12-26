
-- Criar tabela para pontos de entrega
CREATE TABLE public.delivery_points (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  name VARCHAR NOT NULL,
  address TEXT NOT NULL,
  city VARCHAR,
  state VARCHAR,
  zip_code VARCHAR,
  contact_person VARCHAR,
  contact_phone VARCHAR,
  contact_email VARCHAR,
  delivery_instructions TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.delivery_points ENABLE ROW LEVEL SECURITY;

-- Criar políticas
CREATE POLICY "Users can view delivery points" 
ON public.delivery_points 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create delivery points" 
ON public.delivery_points 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update delivery points" 
ON public.delivery_points 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete delivery points" 
ON public.delivery_points 
FOR DELETE 
USING (true);

-- Criar trigger para atualizar updated_at
CREATE TRIGGER update_delivery_points_updated_at
BEFORE UPDATE ON public.delivery_points
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Criar índices para melhor performance
CREATE INDEX idx_delivery_points_contract_id ON public.delivery_points(contract_id);
CREATE INDEX idx_delivery_points_active ON public.delivery_points(is_active);
