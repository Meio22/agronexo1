-- Criar tabela para registrar pagamentos parcelados da cota da cooperativa
CREATE TABLE public.cooperative_quota_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cooperative_participation_id UUID NOT NULL REFERENCES public.cooperative_participation(id) ON DELETE CASCADE,
  installment_number INTEGER NOT NULL,
  amount NUMERIC NOT NULL,
  due_date DATE NOT NULL,
  payment_date DATE,
  payment_method CHARACTER VARYING,
  payment_proof_file_path TEXT,
  status CHARACTER VARYING NOT NULL DEFAULT 'pending',
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.cooperative_quota_payments ENABLE ROW LEVEL SECURITY;

-- Create policies for cooperative quota payments
CREATE POLICY "Users can view cooperative quota payments" 
ON public.cooperative_quota_payments 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create cooperative quota payments" 
ON public.cooperative_quota_payments 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update cooperative quota payments" 
ON public.cooperative_quota_payments 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete cooperative quota payments" 
ON public.cooperative_quota_payments 
FOR DELETE 
USING (true);

-- Adicionar campos na tabela cooperative_participation para controle de parcelamento
ALTER TABLE public.cooperative_participation 
ADD COLUMN total_installments INTEGER DEFAULT 1,
ADD COLUMN installment_type CHARACTER VARYING DEFAULT 'single',
ADD COLUMN payment_start_date DATE;

-- Create trigger for automatic timestamp updates
CREATE TRIGGER update_cooperative_quota_payments_updated_at
  BEFORE UPDATE ON public.cooperative_quota_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();