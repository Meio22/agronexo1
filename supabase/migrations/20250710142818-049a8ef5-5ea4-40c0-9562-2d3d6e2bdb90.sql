
-- Criar tabela para armazenar os pagamentos confirmados aos membros
CREATE TABLE public.member_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  route_id UUID NOT NULL,
  production_id UUID NOT NULL,
  member_id UUID NOT NULL,
  predicted_payment_date DATE NOT NULL,
  confirmed_payment_date DATE NULL,
  base_value NUMERIC NOT NULL,
  logistics_cost NUMERIC NOT NULL,
  cooperative_margin NUMERIC NOT NULL,
  final_value NUMERIC NOT NULL,
  unit_price NUMERIC NOT NULL,
  logistics_percentage NUMERIC NOT NULL,
  cooperative_margin_percentage NUMERIC NOT NULL,
  payment_proof_file_path TEXT NULL,
  status VARCHAR NOT NULL DEFAULT 'pending',
  notes TEXT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT member_payments_route_id_fkey FOREIGN KEY (route_id) REFERENCES delivery_routes(id),
  CONSTRAINT member_payments_production_id_fkey FOREIGN KEY (production_id) REFERENCES member_production(id),
  CONSTRAINT member_payments_member_id_fkey FOREIGN KEY (member_id) REFERENCES members(id)
);

-- Habilitar RLS
ALTER TABLE public.member_payments ENABLE ROW LEVEL SECURITY;

-- Criar políticas RLS
CREATE POLICY "Users can view member payments" 
  ON public.member_payments 
  FOR SELECT 
  USING (true);

CREATE POLICY "Users can create member payments" 
  ON public.member_payments 
  FOR INSERT 
  WITH CHECK (true);

CREATE POLICY "Users can update member payments" 
  ON public.member_payments 
  FOR UPDATE 
  USING (true);

CREATE POLICY "Users can delete member payments" 
  ON public.member_payments 
  FOR DELETE 
  USING (true);

-- Criar bucket de storage para comprovantes de pagamento se não existir
INSERT INTO storage.buckets (id, name, public)
VALUES ('payment-proofs', 'payment-proofs', false)
ON CONFLICT (id) DO NOTHING;

-- Criar políticas para o bucket de comprovantes
CREATE POLICY "Allow authenticated users to upload payment proofs"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'payment-proofs');

CREATE POLICY "Allow authenticated users to view payment proofs"
ON storage.objects FOR SELECT
USING (bucket_id = 'payment-proofs');

CREATE POLICY "Allow authenticated users to delete payment proofs"
ON storage.objects FOR DELETE
USING (bucket_id = 'payment-proofs');
