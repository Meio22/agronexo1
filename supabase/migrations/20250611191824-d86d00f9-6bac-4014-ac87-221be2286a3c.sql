
-- Adicionar campo "available_until" na tabela member_production
ALTER TABLE member_production 
ADD COLUMN available_until date;

-- Criar tabela para armazenar contratos PAA
CREATE TABLE paa_contracts (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  production_id uuid NOT NULL REFERENCES member_production(id) ON DELETE CASCADE,
  contract_number character varying NOT NULL,
  contract_value numeric NOT NULL,
  expected_pickup_date date NOT NULL,
  message_to_producer text,
  whatsapp_message_sent boolean DEFAULT false,
  status character varying NOT NULL DEFAULT 'accepted',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Criar tabela para gestão de produções em rota
CREATE TABLE production_delivery (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id uuid NOT NULL REFERENCES paa_contracts(id) ON DELETE CASCADE,
  delivery_location text,
  expected_delivery_date date,
  actual_delivery_date date,
  delivery_status character varying NOT NULL DEFAULT 'in_transit',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Adicionar campo status na tabela member_production para controlar fluxo
ALTER TABLE member_production 
ADD COLUMN status character varying NOT NULL DEFAULT 'pending';

-- Índices para melhor performance
CREATE INDEX idx_paa_contracts_production_id ON paa_contracts(production_id);
CREATE INDEX idx_production_delivery_contract_id ON production_delivery(contract_id);
CREATE INDEX idx_member_production_status ON member_production(status);

-- Comentários para documentação
COMMENT ON TABLE paa_contracts IS 'Contratos PAA para produções aceitas';
COMMENT ON TABLE production_delivery IS 'Gestão de entregas para produções em rota';
COMMENT ON COLUMN member_production.available_until IS 'Data limite para disponibilidade do produto';
COMMENT ON COLUMN member_production.status IS 'Status da produção: pending, accepted, rejected, in_transit, delivered';
