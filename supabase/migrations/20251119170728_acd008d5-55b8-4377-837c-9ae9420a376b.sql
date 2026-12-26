-- Fix security warnings by setting search_path for the functions
CREATE OR REPLACE FUNCTION update_product_references()
RETURNS TRIGGER AS $$
BEGIN
  -- Update member_production table
  UPDATE member_production
  SET product_type = NEW.name
  WHERE product_type = OLD.name;
  
  -- Update contract_products table
  UPDATE contract_products
  SET product_type = NEW.name
  WHERE product_type = OLD.name;
  
  -- Update crops table
  UPDATE crops
  SET product_type = NEW.name
  WHERE product_type = OLD.name;
  
  -- Update stock_items table
  UPDATE stock_items
  SET product_type = NEW.name
  WHERE product_type = OLD.name;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;

CREATE OR REPLACE FUNCTION update_category_references()
RETURNS TRIGGER AS $$
BEGIN
  -- Update store_products table category when product category changes
  UPDATE store_products sp
  SET category = NEW.category
  FROM products p
  WHERE sp.name = p.name AND p.id = NEW.id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public;