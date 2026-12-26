
-- Add foreign key constraints to production_payments table
ALTER TABLE public.production_payments 
ADD CONSTRAINT fk_production_payments_production 
FOREIGN KEY (production_id) REFERENCES public.member_production(id);

ALTER TABLE public.production_payments 
ADD CONSTRAINT fk_production_payments_route 
FOREIGN KEY (route_id) REFERENCES public.delivery_routes(id);
