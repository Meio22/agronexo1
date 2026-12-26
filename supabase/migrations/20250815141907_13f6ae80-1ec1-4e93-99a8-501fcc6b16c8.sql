-- Add validated quantity field to route_productions table
ALTER TABLE route_productions 
ADD COLUMN validated_quantity NUMERIC,
ADD COLUMN original_quantity NUMERIC,
ADD COLUMN validation_status CHARACTER VARYING DEFAULT 'pending',
ADD COLUMN validated_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN validated_by UUID,
ADD COLUMN validation_notes TEXT;

-- Add comment to explain the new fields
COMMENT ON COLUMN route_productions.validated_quantity IS 'Quantidade validada pelo motorista durante a coleta';
COMMENT ON COLUMN route_productions.original_quantity IS 'Quantidade original informada pelo produtor';
COMMENT ON COLUMN route_productions.validation_status IS 'Status da validação: pending, validated, discrepancy';
COMMENT ON COLUMN route_productions.validated_at IS 'Data e hora da validação';
COMMENT ON COLUMN route_productions.validated_by IS 'Usuário que fez a validação (motorista)';
COMMENT ON COLUMN route_productions.validation_notes IS 'Observações sobre a validação/discrepâncias';