
-- Criar tabela para datas de pagamento das produções
CREATE TABLE public.production_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  production_id UUID NOT NULL,
  route_id UUID NOT NULL,
  payment_date DATE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  notes TEXT,
  status VARCHAR DEFAULT 'pending'
);

-- Adicionar RLS
ALTER TABLE public.production_payments ENABLE ROW LEVEL SECURITY;

-- Políticas RLS
CREATE POLICY "Users can view production payments" 
  ON public.production_payments 
  FOR SELECT 
  USING (true);

CREATE POLICY "Users can create production payments" 
  ON public.production_payments 
  FOR INSERT 
  WITH CHECK (true);

CREATE POLICY "Users can update production payments" 
  ON public.production_payments 
  FOR UPDATE 
  USING (true);

CREATE POLICY "Users can delete production payments" 
  ON public.production_payments 
  FOR DELETE 
  USING (true);
