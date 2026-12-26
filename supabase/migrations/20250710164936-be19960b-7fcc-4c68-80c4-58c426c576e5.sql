-- Create stores table for cooperative stores
CREATE TABLE public.stores (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR NOT NULL,
  description TEXT,
  address TEXT,
  city VARCHAR,
  state VARCHAR,
  zip_code VARCHAR,
  phone VARCHAR,
  email VARCHAR,
  manager_name VARCHAR,
  is_active BOOLEAN NOT NULL DEFAULT true,
  store_type VARCHAR NOT NULL DEFAULT 'general', -- general, crafts, food, etc.
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create store_products table for products sold in stores
CREATE TABLE public.store_products (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name VARCHAR NOT NULL,
  description TEXT,
  category VARCHAR,
  unit VARCHAR NOT NULL DEFAULT 'un',
  cost_price NUMERIC(10,2),
  sale_price NUMERIC(10,2) NOT NULL,
  current_stock NUMERIC NOT NULL DEFAULT 0,
  min_stock NUMERIC DEFAULT 0,
  max_stock NUMERIC,
  barcode VARCHAR,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create stock_movements table for stock control
CREATE TABLE public.stock_movements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.store_products(id) ON DELETE CASCADE,
  movement_type VARCHAR NOT NULL, -- 'in', 'out', 'adjustment'
  quantity NUMERIC NOT NULL,
  unit_cost NUMERIC(10,2),
  unit_price NUMERIC(10,2),
  total_cost NUMERIC(10,2),
  total_revenue NUMERIC(10,2),
  reason VARCHAR, -- 'sale', 'purchase', 'return', 'loss', 'adjustment'
  notes TEXT,
  reference_document VARCHAR,
  movement_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  integrated_to_cashflow BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for stores
CREATE POLICY "Users can view stores" 
ON public.stores 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create stores" 
ON public.stores 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update stores" 
ON public.stores 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete stores" 
ON public.stores 
FOR DELETE 
USING (true);

-- Create RLS policies for store_products
CREATE POLICY "Users can view store products" 
ON public.store_products 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create store products" 
ON public.store_products 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update store products" 
ON public.store_products 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete store products" 
ON public.store_products 
FOR DELETE 
USING (true);

-- Create RLS policies for stock_movements
CREATE POLICY "Users can view stock movements" 
ON public.stock_movements 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create stock movements" 
ON public.stock_movements 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Users can update stock movements" 
ON public.stock_movements 
FOR UPDATE 
USING (true);

CREATE POLICY "Users can delete stock movements" 
ON public.stock_movements 
FOR DELETE 
USING (true);

-- Create function to update stock after movement
CREATE OR REPLACE FUNCTION public.update_stock_after_movement()
RETURNS TRIGGER
LANGUAGE plpgsql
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

-- Create trigger for stock updates
CREATE TRIGGER trigger_update_stock_after_movement
  AFTER INSERT OR DELETE ON public.stock_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.update_stock_after_movement();

-- Create trigger for updating timestamps
CREATE TRIGGER update_stores_updated_at
  BEFORE UPDATE ON public.stores
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_store_products_updated_at
  BEFORE UPDATE ON public.store_products
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_stock_movements_updated_at
  BEFORE UPDATE ON public.stock_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();