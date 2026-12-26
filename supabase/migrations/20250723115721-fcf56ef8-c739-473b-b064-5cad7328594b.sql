
-- Enable Row Level Security on tables that currently lack it
ALTER TABLE public.member_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paa_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_delivery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cooperative_participation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.land_information ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for member_documents
CREATE POLICY "Users can view member documents" 
ON public.member_documents 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create member documents" 
ON public.member_documents 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update member documents" 
ON public.member_documents 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete member documents" 
ON public.member_documents 
FOR DELETE 
USING (true);

-- Create RLS policies for paa_contracts
CREATE POLICY "Users can view paa contracts" 
ON public.paa_contracts 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create paa contracts" 
ON public.paa_contracts 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update paa contracts" 
ON public.paa_contracts 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete paa contracts" 
ON public.paa_contracts 
FOR DELETE 
USING (true);

-- Create RLS policies for production_delivery
CREATE POLICY "Users can view production delivery" 
ON public.production_delivery 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create production delivery" 
ON public.production_delivery 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update production delivery" 
ON public.production_delivery 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete production delivery" 
ON public.production_delivery 
FOR DELETE 
USING (true);

-- Create RLS policies for cooperative_participation
CREATE POLICY "Users can view cooperative participation" 
ON public.cooperative_participation 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create cooperative participation" 
ON public.cooperative_participation 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update cooperative participation" 
ON public.cooperative_participation 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete cooperative participation" 
ON public.cooperative_participation 
FOR DELETE 
USING (true);

-- Create RLS policies for land_information
CREATE POLICY "Users can view land information" 
ON public.land_information 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create land information" 
ON public.land_information 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update land information" 
ON public.land_information 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete land information" 
ON public.land_information 
FOR DELETE 
USING (true);

-- Fix database functions by adding proper search path
CREATE OR REPLACE FUNCTION public.get_available_quantity(contract_product_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER 
SET search_path = public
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

CREATE OR REPLACE FUNCTION public.update_contract_product_usage()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER 
SET search_path = public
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

CREATE OR REPLACE FUNCTION public.update_stock_after_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER 
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Update stock based on movement type
    IF NEW.movement_type = 'in' THEN
      UPDATE public.store_products 
      SET current_stock = current_stock + NEW.quantity
      WHERE id = NEW.product_id;
    ELSIF NEW.movement_type = 'out' THEN
      UPDATE public.store_products 
      SET current_stock = current_stock - NEW.quantity
      WHERE id = NEW.product_id;
    ELSIF NEW.movement_type = 'adjustment' THEN
      UPDATE public.store_products 
      SET current_stock = NEW.quantity
      WHERE id = NEW.product_id;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    -- Reverse the stock movement
    IF OLD.movement_type = 'in' THEN
      UPDATE public.store_products 
      SET current_stock = current_stock - OLD.quantity
      WHERE id = OLD.product_id;
    ELSIF OLD.movement_type = 'out' THEN
      UPDATE public.store_products 
      SET current_stock = current_stock + OLD.quantity
      WHERE id = OLD.product_id;
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, name, email, role)
  VALUES (
    NEW.id, 
    COALESCE(NEW.raw_user_meta_data ->> 'name', 'Usuário'),
    NEW.email,
    CASE 
      WHEN NOT EXISTS (SELECT 1 FROM public.profiles) THEN 'admin'
      ELSE 'user'
    END
  );
  RETURN NEW;
END;
$$;

-- Add missing foreign key constraints where needed
ALTER TABLE public.production_contract_links 
ADD CONSTRAINT fk_production_contract_links_production 
FOREIGN KEY (production_id) REFERENCES public.member_production(id) ON DELETE CASCADE;

ALTER TABLE public.production_contract_links 
ADD CONSTRAINT fk_production_contract_links_contract_product 
FOREIGN KEY (contract_product_id) REFERENCES public.contract_products(id) ON DELETE CASCADE;

ALTER TABLE public.contract_products 
ADD CONSTRAINT fk_contract_products_contract 
FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE public.delivery_points 
ADD CONSTRAINT fk_delivery_points_contract 
FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE public.route_productions 
ADD CONSTRAINT fk_route_productions_route 
FOREIGN KEY (route_id) REFERENCES public.delivery_routes(id) ON DELETE CASCADE;

ALTER TABLE public.route_productions 
ADD CONSTRAINT fk_route_productions_production 
FOREIGN KEY (production_id) REFERENCES public.member_production(id) ON DELETE CASCADE;

ALTER TABLE public.delivery_routes 
ADD CONSTRAINT fk_delivery_routes_driver 
FOREIGN KEY (driver_id) REFERENCES public.drivers(id);

ALTER TABLE public.delivery_routes 
ADD CONSTRAINT fk_delivery_routes_vehicle 
FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id);

ALTER TABLE public.production_delivery 
ADD CONSTRAINT fk_production_delivery_contract 
FOREIGN KEY (contract_id) REFERENCES public.paa_contracts(id) ON DELETE CASCADE;

ALTER TABLE public.production_delivery 
ADD CONSTRAINT fk_production_delivery_driver 
FOREIGN KEY (driver_id) REFERENCES public.drivers(id);

ALTER TABLE public.production_delivery 
ADD CONSTRAINT fk_production_delivery_vehicle 
FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id);

ALTER TABLE public.production_delivery 
ADD CONSTRAINT fk_production_delivery_point 
FOREIGN KEY (delivery_point_id) REFERENCES public.delivery_points(id);

ALTER TABLE public.paa_contracts 
ADD CONSTRAINT fk_paa_contracts_production 
FOREIGN KEY (production_id) REFERENCES public.member_production(id) ON DELETE CASCADE;

ALTER TABLE public.member_production 
ADD CONSTRAINT fk_member_production_member 
FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE public.member_documents 
ADD CONSTRAINT fk_member_documents_member 
FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE public.cooperative_participation 
ADD CONSTRAINT fk_cooperative_participation_member 
FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE public.land_information 
ADD CONSTRAINT fk_land_information_member 
FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE public.crops 
ADD CONSTRAINT fk_crops_member 
FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;

ALTER TABLE public.members 
ADD CONSTRAINT fk_members_community 
FOREIGN KEY (community_id) REFERENCES public.communities(id);

ALTER TABLE public.members 
ADD CONSTRAINT fk_members_project 
FOREIGN KEY (project_id) REFERENCES public.projects(id);

-- Add triggers that were missing
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER update_stock_after_movement_trigger
AFTER INSERT OR DELETE ON public.stock_movements
FOR EACH ROW
EXECUTE FUNCTION public.update_stock_after_movement();

-- Add missing indexes for better performance
CREATE INDEX IF NOT EXISTS idx_member_production_member_id ON public.member_production(member_id);
CREATE INDEX IF NOT EXISTS idx_member_documents_member_id ON public.member_documents(member_id);
CREATE INDEX IF NOT EXISTS idx_cooperative_participation_member_id ON public.cooperative_participation(member_id);
CREATE INDEX IF NOT EXISTS idx_land_information_member_id ON public.land_information(member_id);
CREATE INDEX IF NOT EXISTS idx_paa_contracts_production_id ON public.paa_contracts(production_id);
CREATE INDEX IF NOT EXISTS idx_production_delivery_contract_id ON public.production_delivery(contract_id);
CREATE INDEX IF NOT EXISTS idx_members_community_id ON public.members(community_id);
CREATE INDEX IF NOT EXISTS idx_members_project_id ON public.members(project_id);
