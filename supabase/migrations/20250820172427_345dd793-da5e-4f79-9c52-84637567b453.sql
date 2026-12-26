-- Add sale_price column to stock_items table
ALTER TABLE public.stock_items 
ADD COLUMN sale_price numeric;