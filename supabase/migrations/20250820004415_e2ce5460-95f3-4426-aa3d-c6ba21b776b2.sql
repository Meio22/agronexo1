-- Create stock_items table for products available for delivery
CREATE TABLE public.stock_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  route_production_id UUID NOT NULL,
  product_type VARCHAR NOT NULL,
  quantity NUMERIC NOT NULL,
  unit VARCHAR NOT NULL DEFAULT 'kg',
  collection_date DATE NOT NULL,
  member_name VARCHAR NOT NULL,
  quality_grade VARCHAR DEFAULT 'A',
  value_per_unit NUMERIC,
  total_value NUMERIC,
  status VARCHAR NOT NULL DEFAULT 'available',
  reserved_quantity NUMERIC DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create delivery_routes_out table for outbound delivery routes
CREATE TABLE public.delivery_routes_out (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  route_code VARCHAR NOT NULL UNIQUE,
  route_date DATE NOT NULL,
  driver_id UUID,
  vehicle_id UUID,
  delivery_points TEXT[] NOT NULL,
  status VARCHAR NOT NULL DEFAULT 'planned',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  notes TEXT
);

-- Create delivery_route_items table to link stock items to delivery routes
CREATE TABLE public.delivery_route_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  delivery_route_id UUID NOT NULL,
  stock_item_id UUID NOT NULL,
  quantity NUMERIC NOT NULL,
  delivery_point VARCHAR NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.stock_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_routes_out ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_route_items ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for stock_items
CREATE POLICY "Users can view stock items" ON public.stock_items FOR SELECT USING (true);
CREATE POLICY "Users can create stock items" ON public.stock_items FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update stock items" ON public.stock_items FOR UPDATE USING (true);
CREATE POLICY "Users can delete stock items" ON public.stock_items FOR DELETE USING (true);

-- Create RLS policies for delivery_routes_out
CREATE POLICY "Users can view delivery routes out" ON public.delivery_routes_out FOR SELECT USING (true);
CREATE POLICY "Users can create delivery routes out" ON public.delivery_routes_out FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update delivery routes out" ON public.delivery_routes_out FOR UPDATE USING (true);
CREATE POLICY "Users can delete delivery routes out" ON public.delivery_routes_out FOR DELETE USING (true);

-- Create RLS policies for delivery_route_items
CREATE POLICY "Users can view delivery route items" ON public.delivery_route_items FOR SELECT USING (true);
CREATE POLICY "Users can create delivery route items" ON public.delivery_route_items FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update delivery route items" ON public.delivery_route_items FOR UPDATE USING (true);
CREATE POLICY "Users can delete delivery route items" ON public.delivery_route_items FOR DELETE USING (true);

-- Create triggers for updated_at
CREATE TRIGGER update_stock_items_updated_at
  BEFORE UPDATE ON public.stock_items
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_delivery_routes_out_updated_at
  BEFORE UPDATE ON public.delivery_routes_out
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to automatically create stock items from validated route productions
CREATE OR REPLACE FUNCTION public.create_stock_from_validated_production()
RETURNS TRIGGER AS $$
BEGIN
  -- Only create stock when validation_status changes to 'validated'
  IF NEW.validation_status = 'validated' AND (OLD.validation_status IS NULL OR OLD.validation_status != 'validated') THEN
    INSERT INTO public.stock_items (
      route_production_id,
      product_type,
      quantity,
      unit,
      collection_date,
      member_name,
      quality_grade,
      value_per_unit,
      total_value
    )
    SELECT 
      NEW.id,
      mp.product_type,
      COALESCE(NEW.validated_quantity, NEW.original_quantity),
      mp.unit,
      dr.route_date,
      m.name,
      mp.quality_grade,
      0, -- value_per_unit - to be set later
      0  -- total_value - to be calculated later
    FROM public.member_production mp
    JOIN public.delivery_routes dr ON dr.id = NEW.route_id
    JOIN public.members m ON m.id = mp.member_id
    WHERE mp.id = NEW.production_id;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-create stock items from validated productions
CREATE TRIGGER create_stock_from_validated_production_trigger
  AFTER UPDATE ON public.route_productions
  FOR EACH ROW
  EXECUTE FUNCTION public.create_stock_from_validated_production();