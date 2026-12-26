-- Create contracts table
CREATE TABLE public.contracts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR NOT NULL,
  type VARCHAR NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;

-- Create policies for contracts
CREATE POLICY "Users can view contracts" 
ON public.contracts 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create contracts" 
ON public.contracts 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update contracts" 
ON public.contracts 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete contracts" 
ON public.contracts 
FOR DELETE 
USING (true);

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for automatic timestamp updates
CREATE TRIGGER update_contracts_updated_at
BEFORE UPDATE ON public.contracts
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default contract types
INSERT INTO public.contracts (name, type, description) VALUES
('PAA', 'PAA', 'Programa de Aquisição de Alimentos'),
('PNAE', 'PNAE', 'Programa Nacional de Alimentação Escolar'),
('Venda Direta', 'Venda Direta', 'Venda direta ao consumidor'),
('Atacadista', 'atacadista', 'Venda para atacadistas'),
('Varejo', 'varejo', 'Venda para varejo'),
('Feira', 'feira', 'Venda em feiras'),
('Evento', 'evento', 'Venda em eventos');