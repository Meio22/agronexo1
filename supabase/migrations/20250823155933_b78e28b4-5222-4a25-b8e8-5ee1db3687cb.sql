-- Create accounts payable table
CREATE TABLE public.accounts_payable (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  bank_account_id UUID REFERENCES public.bank_accounts(id),
  supplier VARCHAR NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  due_date DATE NOT NULL,
  payment_date DATE,
  payment_method VARCHAR,
  document_number VARCHAR,
  notes TEXT,
  status VARCHAR NOT NULL DEFAULT 'pending',
  integrated_to_cashflow BOOLEAN NOT NULL DEFAULT false,
  cashflow_integration_id UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create accounts receivable table
CREATE TABLE public.accounts_receivable (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  bank_account_id UUID REFERENCES public.bank_accounts(id),
  customer VARCHAR NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  due_date DATE NOT NULL,
  receipt_date DATE,
  payment_method VARCHAR,
  document_number VARCHAR,
  notes TEXT,
  status VARCHAR NOT NULL DEFAULT 'pending',
  integrated_to_cashflow BOOLEAN NOT NULL DEFAULT false,
  cashflow_integration_id UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS for both tables
ALTER TABLE public.accounts_payable ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts_receivable ENABLE ROW LEVEL SECURITY;

-- Create policies for accounts_payable
CREATE POLICY "Users can view accounts payable" 
ON public.accounts_payable 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create accounts payable" 
ON public.accounts_payable 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update accounts payable" 
ON public.accounts_payable 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete accounts payable" 
ON public.accounts_payable 
FOR DELETE 
USING (true);

-- Create policies for accounts_receivable
CREATE POLICY "Users can view accounts receivable" 
ON public.accounts_receivable 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create accounts receivable" 
ON public.accounts_receivable 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update accounts receivable" 
ON public.accounts_receivable 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete accounts receivable" 
ON public.accounts_receivable 
FOR DELETE 
USING (true);

-- Add triggers for updating timestamps
CREATE TRIGGER update_accounts_payable_updated_at
BEFORE UPDATE ON public.accounts_payable
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_accounts_receivable_updated_at
BEFORE UPDATE ON public.accounts_receivable
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();