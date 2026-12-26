
-- Criar tabela para vincular produções aceitas aos produtos dos contratos
CREATE TABLE public.production_contract_links (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  production_id UUID NOT NULL REFERENCES public.member_production(id) ON DELETE CASCADE,
  contract_product_id UUID NOT NULL REFERENCES public.contract_products(id) ON DELETE CASCADE,
  linked_quantity NUMERIC NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.production_contract_links ENABLE ROW LEVEL SECURITY;

-- Criar políticas
CREATE POLICY "Users can view production contract links" 
ON public.production_contract_links 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create production contract links" 
ON public.production_contract_links 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update production contract links" 
ON public.production_contract_links 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete production contract links" 
ON public.production_contract_links 
FOR DELETE 
USING (true);

-- Criar trigger para atualizar updated_at
CREATE TRIGGER update_production_contract_links_updated_at
BEFORE UPDATE ON public.production_contract_links
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Criar índices para melhor performance
CREATE INDEX idx_production_contract_links_production_id ON public.production_contract_links(production_id);
CREATE INDEX idx_production_contract_links_contract_product_id ON public.production_contract_links(contract_product_id);

-- Adicionar coluna para rastrear quantidade já utilizada nos produtos do contrato
ALTER TABLE public.contract_products 
ADD COLUMN used_quantity NUMERIC NOT NULL DEFAULT 0;

-- Função para calcular quantidade disponível
CREATE OR REPLACE FUNCTION public.get_available_quantity(contract_product_id UUID)
RETURNS NUMERIC
LANGUAGE plpgsql
AS $$
DECLARE
    total_qty NUMERIC;
    used_qty NUMERIC;
BEGIN
    SELECT quantity, COALESCE(used_quantity, 0)
    INTO total_qty, used_qty
    FROM public.contract_products
    WHERE id = contract_product_id;
    
    RETURN COALESCE(total_qty - used_qty, 0);
END;
$$;

-- Função para atualizar quantidade utilizada
CREATE OR REPLACE FUNCTION public.update_contract_product_usage()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE public.contract_products
        SET used_quantity = used_quantity + NEW.linked_quantity
        WHERE id = NEW.contract_product_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE public.contract_products
        SET used_quantity = used_quantity - OLD.linked_quantity
        WHERE id = OLD.contract_product_id;
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        UPDATE public.contract_products
        SET used_quantity = used_quantity - OLD.linked_quantity + NEW.linked_quantity
        WHERE id = NEW.contract_product_id;
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$;

-- Criar trigger para atualizar automaticamente a quantidade utilizada
CREATE TRIGGER trigger_update_contract_product_usage
AFTER INSERT OR UPDATE OR DELETE ON public.production_contract_links
FOR EACH ROW
EXECUTE FUNCTION public.update_contract_product_usage();
