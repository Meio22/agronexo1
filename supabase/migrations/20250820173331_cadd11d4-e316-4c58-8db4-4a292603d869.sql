-- Atualizar preços de venda dos itens em estoque baseado nos contratos
UPDATE stock_items 
SET 
  sale_price = COALESCE(
    (
      SELECT cp.value_per_unit 
      FROM route_productions rp
      JOIN member_production mp ON mp.id = rp.production_id
      JOIN production_contract_links pcl ON pcl.production_id = mp.id
      JOIN contract_products cp ON cp.id = pcl.contract_product_id
      WHERE rp.id = stock_items.route_production_id
      LIMIT 1
    ),
    value_per_unit,
    0
  ),
  total_value = COALESCE(
    (
      SELECT cp.value_per_unit * stock_items.quantity
      FROM route_productions rp
      JOIN member_production mp ON mp.id = rp.production_id
      JOIN production_contract_links pcl ON pcl.production_id = mp.id
      JOIN contract_products cp ON cp.id = pcl.contract_product_id
      WHERE rp.id = stock_items.route_production_id
      LIMIT 1
    ),
    value_per_unit * quantity,
    0
  )
WHERE sale_price IS NULL OR sale_price = 0;