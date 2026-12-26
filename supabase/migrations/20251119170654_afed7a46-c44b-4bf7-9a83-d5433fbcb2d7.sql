-- Create function to update product names across all tables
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
  
  -- Update marketplace_offers through member_production
  -- (marketplace_offers references production_id, so no direct update needed)
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger on products table
DROP TRIGGER IF EXISTS sync_product_name_changes ON products;
CREATE TRIGGER sync_product_name_changes
AFTER UPDATE OF name ON products
FOR EACH ROW
WHEN (OLD.name IS DISTINCT FROM NEW.name)
EXECUTE FUNCTION update_product_references();

-- Create function to update category across tables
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
$$ LANGUAGE plpgsql;

-- Create trigger for category updates
DROP TRIGGER IF EXISTS sync_category_changes ON products;
CREATE TRIGGER sync_category_changes
AFTER UPDATE OF category ON products
FOR EACH ROW
WHEN (OLD.category IS DISTINCT FROM NEW.category)
EXECUTE FUNCTION update_category_references();