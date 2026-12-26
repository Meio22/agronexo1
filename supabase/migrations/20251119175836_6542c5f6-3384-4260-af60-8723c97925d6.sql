-- Remove duplicate producers keeping only the first one for each contract product
DELETE FROM contract_product_members
WHERE id NOT IN (
  SELECT DISTINCT ON (contract_product_id) id
  FROM contract_product_members
  ORDER BY contract_product_id, created_at ASC
);

-- Now add unique constraint to ensure only one producer per contract product
ALTER TABLE contract_product_members 
ADD CONSTRAINT contract_product_members_contract_product_id_unique 
UNIQUE (contract_product_id);

-- Add comment to clarify the constraint
COMMENT ON CONSTRAINT contract_product_members_contract_product_id_unique 
ON contract_product_members 
IS 'Ensures each contract product has only one linked producer';