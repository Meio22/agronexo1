
-- Add missing columns to paa_contracts table
ALTER TABLE paa_contracts 
ADD COLUMN contract_type VARCHAR DEFAULT 'PAA',
ADD COLUMN value_per_kg NUMERIC;

-- Update existing records to have a default contract type
UPDATE paa_contracts 
SET contract_type = 'PAA' 
WHERE contract_type IS NULL;

-- For existing records, calculate value_per_kg from contract_value and production quantity
UPDATE paa_contracts 
SET value_per_kg = CASE 
  WHEN mp.quantity > 0 THEN paa_contracts.contract_value / mp.quantity
  ELSE 0
END
FROM member_production mp
WHERE paa_contracts.production_id = mp.id 
AND paa_contracts.value_per_kg IS NULL;
