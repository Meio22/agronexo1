-- Create marketplace_offers table
CREATE TABLE public.marketplace_offers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  production_id UUID NOT NULL,
  title VARCHAR NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  featured BOOLEAN NOT NULL DEFAULT false,
  max_quantity_per_entity NUMERIC,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create government_entities table
CREATE TABLE public.government_entities (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR NOT NULL,
  cnpj VARCHAR NOT NULL UNIQUE,
  entity_type VARCHAR NOT NULL, -- 'municipal', 'state', 'federal'
  contact_person VARCHAR,
  contact_email VARCHAR,
  contact_phone VARCHAR,
  address TEXT,
  city VARCHAR,
  state VARCHAR,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create shopping_cart table
CREATE TABLE public.shopping_cart (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  government_entity_id UUID NOT NULL,
  production_id UUID NOT NULL,
  requested_quantity NUMERIC NOT NULL,
  unit_price NUMERIC,
  total_price NUMERIC,
  session_id VARCHAR, -- For temporary sessions before entity registration
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create producer_limits table
CREATE TABLE public.producer_limits (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  member_id UUID NOT NULL,
  program_type VARCHAR NOT NULL, -- 'PAA', 'PNAE'
  annual_limit NUMERIC NOT NULL,
  used_amount NUMERIC NOT NULL DEFAULT 0,
  year INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(member_id, program_type, year)
);

-- Create marketplace_contracts table to track auto-generated contracts
CREATE TABLE public.marketplace_contracts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id UUID NOT NULL,
  government_entity_id UUID NOT NULL,
  total_amount NUMERIC NOT NULL,
  program_type VARCHAR NOT NULL, -- 'PAA', 'PNAE'
  generated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  status VARCHAR NOT NULL DEFAULT 'active', -- 'active', 'completed', 'cancelled'
  notes TEXT
);

-- Enable RLS on all tables
ALTER TABLE public.marketplace_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.government_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_cart ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.producer_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_contracts ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Users can view marketplace offers" ON public.marketplace_offers FOR SELECT USING (true);
CREATE POLICY "Users can create marketplace offers" ON public.marketplace_offers FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update marketplace offers" ON public.marketplace_offers FOR UPDATE USING (true);
CREATE POLICY "Users can delete marketplace offers" ON public.marketplace_offers FOR DELETE USING (true);

CREATE POLICY "Users can view government entities" ON public.government_entities FOR SELECT USING (true);
CREATE POLICY "Users can create government entities" ON public.government_entities FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update government entities" ON public.government_entities FOR UPDATE USING (true);
CREATE POLICY "Users can delete government entities" ON public.government_entities FOR DELETE USING (true);

CREATE POLICY "Users can view shopping cart" ON public.shopping_cart FOR SELECT USING (true);
CREATE POLICY "Users can create shopping cart" ON public.shopping_cart FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update shopping cart" ON public.shopping_cart FOR UPDATE USING (true);
CREATE POLICY "Users can delete shopping cart" ON public.shopping_cart FOR DELETE USING (true);

CREATE POLICY "Users can view producer limits" ON public.producer_limits FOR SELECT USING (true);
CREATE POLICY "Users can create producer limits" ON public.producer_limits FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update producer limits" ON public.producer_limits FOR UPDATE USING (true);
CREATE POLICY "Users can delete producer limits" ON public.producer_limits FOR DELETE USING (true);

CREATE POLICY "Users can view marketplace contracts" ON public.marketplace_contracts FOR SELECT USING (true);
CREATE POLICY "Users can create marketplace contracts" ON public.marketplace_contracts FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update marketplace contracts" ON public.marketplace_contracts FOR UPDATE USING (true);
CREATE POLICY "Users can delete marketplace contracts" ON public.marketplace_contracts FOR DELETE USING (true);

-- Create triggers for updated_at columns
CREATE TRIGGER update_marketplace_offers_updated_at
  BEFORE UPDATE ON public.marketplace_offers
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_government_entities_updated_at
  BEFORE UPDATE ON public.government_entities
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_shopping_cart_updated_at
  BEFORE UPDATE ON public.shopping_cart
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_producer_limits_updated_at
  BEFORE UPDATE ON public.producer_limits
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();