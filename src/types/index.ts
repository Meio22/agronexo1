export interface Member {
  id: string;
  name: string;
  email: string;
  phone?: string;
  address?: string;
  registration_date: string;
  member_type: string;
  status: string;
  created_at: string;
  updated_at: string;
  // Personal information
  birth_date?: string;
  cpf?: string;
  rg?: string;
  mother_name?: string;
  marital_status?: string;
  caf_dap_number?: string;
  caf_valid_until?: string | null;
  app_last_login_at?: string | null;
  app_password_set_at?: string | null;
  community_id?: string;
  project_id?: string;
  is_member?: boolean;
  // Address details
  street?: string;
  number?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  whatsapp?: string;
  // Bank details
  bank_name?: string;
  bank_code?: string;
  branch?: string;
  account_number?: string;
  account_type?: string;
  account_holder_name?: string;
  pix_key?: string;
  pix_key_type?: string;
  // Work & Organization
  work_regime?: string;
  organization_ref_id?: string;
  // Geolocation
  latitude?: number;
  longitude?: number;
  registration_number?: number;
  photo_url?: string;
  organization_id?: string;
  // Related data from joins
  communities?: {
    name: string;
  };
  projects?: {
    name: string;
  };
}

export interface MemberProduction {
  id: string;
  member_id: string;
  product_type: string;
  quantity: number;
  unit: string;
  production_date: string;
  quality_grade?: string;
  notes?: string;
  available_until?: string;
  acceptance_deadline?: string;
  status: string;
  created_at: string;
}

export interface PAAContract {
  id: string;
  production_id: string;
  contract_number: string;
  contract_type: string; // Changed from union type to string to fix TypeScript error
  value_per_kg: number;
  contract_value?: number; // Keep for backward compatibility
  expected_pickup_date: string;
  message_to_producer?: string;
  whatsapp_message_sent?: boolean;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ProductionDelivery {
  id: string;
  contract_id: string;
  delivery_location?: string;
  expected_delivery_date?: string;
  actual_delivery_date?: string;
  delivery_status: string;
  driver_id?: string;
  vehicle_id?: string;
  delivery_point_id?: string;
  created_at: string;
  updated_at: string;
}

export interface Crop {
  id: string;
  member_id: string;
  species_name: string;
  product_type: string;
  available_quantity?: number;
  quantity_unit: string;
  harvest_forecast_date?: string;
  planting_date?: string;
  cultivation_area?: number;
  area_unit?: string;
  notes?: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface LandInformation {
  id: string;
  member_id: string;
  productive_area?: number;
  area_unit?: string;
  property_location?: string;
  property_registration_number?: string;
  land_regularization_certificate?: string;
  possession_type?: string;
  property_sketch?: string;
  geographical_coordinates?: string;
  created_at: string;
  updated_at: string;
}

export interface MemberDocument {
  id: string;
  member_id: string;
  document_type: string;
  document_name: string;
  file_path?: string;
  uploaded_at: string;
}

export interface CooperativeParticipation {
  id: string;
  member_id: string;
  quota_value?: number;
  payment_date?: string;
  payment_proof_path?: string;
  created_at: string;
  updated_at: string;
}

export interface Community {
  id: string;
  name: string;
  city?: string;
  state?: string;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  city?: string;
  state?: string;
  created_at: string;
  updated_at: string;
}

export interface Contract {
  id: string;
  name: string;
  type: string;
  description?: string;
  is_active: boolean;
  contract_file_path?: string;
  start_date?: string;
  end_date?: string;
  total_value?: number;
  created_at: string;
  updated_at: string;
  etapa?: string;
  forma?: string;
  canal?: string;
}

export interface ContractProduct {
  id: string;
  contract_id: string;
  product_type: string;
  quantity: number;
  unit: string;
  value_per_unit: number;
  total_value?: number;
  used_quantity?: number;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface ProductionContractLink {
  id: string;
  production_id: string;
  contract_product_id: string;
  linked_quantity: number;
  created_at: string;
  updated_at: string;
}

export interface DeliveryPoint {
  id: string;
  contract_id: string;
  name: string;
  address: string;
  city?: string;
  state?: string;
  zip_code?: string;
  contact_person?: string;
  contact_phone?: string;
  contact_email?: string;
  delivery_instructions?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Driver {
  id: string;
  name: string;
  license_number?: string;
  phone?: string;
  email?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Vehicle {
  id: string;
  plate: string;
  model: string;
  brand?: string;
  year?: number;
  capacity_kg?: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DeliveryRoute {
  id: string;
  route_name: string;
  driver_id?: string;
  vehicle_id?: string;
  route_date: string;
  status: string;
  notes?: string;
  created_at: string;
  updated_at: string;
  // Joined data from related tables - only the fields we actually select
  drivers?: {
    name: string;
  };
  vehicles?: {
    model: string;
    plate: string;
  };
}

export interface RouteProduction {
  id: string;
  route_id: string;
  production_id: string;
  delivery_order: number;
  created_at: string;
}

export interface Store {
  id: string;
  name: string;
  description?: string;
  address?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  phone?: string;
  email?: string;
  manager_name?: string;
  is_active: boolean;
  store_type: string;
  created_at: string;
  updated_at: string;
}

export interface StoreProduct {
  id: string;
  store_id: string;
  name: string;
  description?: string;
  category?: string;
  unit: string;
  cost_price?: number;
  sale_price: number;
  current_stock: number;
  min_stock?: number;
  max_stock?: number;
  barcode?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StockMovement {
  id: string;
  store_id: string;
  product_id: string;
  movement_type: string;
  quantity: number;
  unit_cost?: number;
  unit_price?: number;
  total_cost?: number;
  total_revenue?: number;
  reason?: string;
  notes?: string;
  reference_document?: string;
  movement_date: string;
  integrated_to_cashflow: boolean;
  created_at: string;
  updated_at: string;
}
