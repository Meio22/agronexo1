
-- Criar tabela para motoristas
CREATE TABLE public.drivers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR NOT NULL,
  license_number VARCHAR,
  phone VARCHAR,
  email VARCHAR,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Criar tabela para veículos
CREATE TABLE public.vehicles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  plate VARCHAR NOT NULL,
  model VARCHAR NOT NULL,
  brand VARCHAR,
  year INTEGER,
  capacity_kg NUMERIC,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Criar tabela para rotas de entrega
CREATE TABLE public.delivery_routes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  route_name VARCHAR NOT NULL,
  driver_id UUID REFERENCES public.drivers(id),
  vehicle_id UUID REFERENCES public.vehicles(id),
  route_date DATE NOT NULL,
  status VARCHAR NOT NULL DEFAULT 'planned',
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Criar tabela para vincular produções às rotas
CREATE TABLE public.route_productions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  route_id UUID NOT NULL REFERENCES public.delivery_routes(id) ON DELETE CASCADE,
  production_id UUID NOT NULL REFERENCES public.member_production(id),
  delivery_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Adicionar campos de motorista e veículo na tabela production_delivery
ALTER TABLE public.production_delivery 
ADD COLUMN driver_id UUID REFERENCES public.drivers(id),
ADD COLUMN vehicle_id UUID REFERENCES public.vehicles(id),
ADD COLUMN delivery_point_id UUID REFERENCES public.delivery_points(id);

-- Habilitar RLS nas novas tabelas
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_productions ENABLE ROW LEVEL SECURITY;

-- Criar políticas para drivers
CREATE POLICY "Users can view drivers" ON public.drivers FOR SELECT USING (true);
CREATE POLICY "Users can create drivers" ON public.drivers FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update drivers" ON public.drivers FOR UPDATE USING (true);
CREATE POLICY "Users can delete drivers" ON public.drivers FOR DELETE USING (true);

-- Criar políticas para vehicles
CREATE POLICY "Users can view vehicles" ON public.vehicles FOR SELECT USING (true);
CREATE POLICY "Users can create vehicles" ON public.vehicles FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update vehicles" ON public.vehicles FOR UPDATE USING (true);
CREATE POLICY "Users can delete vehicles" ON public.vehicles FOR DELETE USING (true);

-- Criar políticas para delivery_routes
CREATE POLICY "Users can view delivery routes" ON public.delivery_routes FOR SELECT USING (true);
CREATE POLICY "Users can create delivery routes" ON public.delivery_routes FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update delivery routes" ON public.delivery_routes FOR UPDATE USING (true);
CREATE POLICY "Users can delete delivery routes" ON public.delivery_routes FOR DELETE USING (true);

-- Criar políticas para route_productions
CREATE POLICY "Users can view route productions" ON public.route_productions FOR SELECT USING (true);
CREATE POLICY "Users can create route productions" ON public.route_productions FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update route productions" ON public.route_productions FOR UPDATE USING (true);  
CREATE POLICY "Users can delete route productions" ON public.route_productions FOR DELETE USING (true);

-- Criar triggers para atualizar updated_at
CREATE TRIGGER update_drivers_updated_at
BEFORE UPDATE ON public.drivers
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_vehicles_updated_at
BEFORE UPDATE ON public.vehicles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_delivery_routes_updated_at
BEFORE UPDATE ON public.delivery_routes
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Criar índices para melhor performance
CREATE INDEX idx_drivers_active ON public.drivers(is_active);
CREATE INDEX idx_vehicles_active ON public.vehicles(is_active);
CREATE INDEX idx_delivery_routes_date ON public.delivery_routes(route_date);
CREATE INDEX idx_route_productions_route_id ON public.route_productions(route_id);
CREATE INDEX idx_route_productions_production_id ON public.route_productions(production_id);
