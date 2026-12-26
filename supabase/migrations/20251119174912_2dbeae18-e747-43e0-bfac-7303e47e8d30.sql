-- Create table to link contract products with members (producers)
CREATE TABLE IF NOT EXISTS public.contract_product_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_product_id UUID NOT NULL REFERENCES public.contract_products(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  UNIQUE(contract_product_id, member_id)
);

-- Enable RLS
ALTER TABLE public.contract_product_members ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Users can view contract product members"
  ON public.contract_product_members
  FOR SELECT
  USING (true);

CREATE POLICY "Users can create contract product members"
  ON public.contract_product_members
  FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update contract product members"
  ON public.contract_product_members
  FOR UPDATE
  USING (true);

CREATE POLICY "Users can delete contract product members"
  ON public.contract_product_members
  FOR DELETE
  USING (true);

-- Create updated_at trigger
CREATE TRIGGER update_contract_product_members_updated_at
  BEFORE UPDATE ON public.contract_product_members
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();